#!/usr/bin/env bash
set -euo pipefail

ACCOUNT_ID="868737223037"
REGION="ap-south-1"
PROFILE="${AWS_PROFILE:-rasoigo-iam}"
CLUSTER="rasoigo-staging"
SERVICE="rasoigo-staging"
INSTANCE="i-0a8c6fd2e1877ccfc"
SITE="https://d2eq98f988anmp.cloudfront.net"

usage() {
  echo "Usage: bash scripts/staging-power.sh {status|stop|start} [--apply]"
  echo "stop and start are previews unless --apply is supplied."
}

if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
  usage >&2
  exit 1
fi

action="$1"
apply="${2:-}"
case "$action" in
  status|stop|start) ;;
  *) usage >&2; exit 1 ;;
esac
if [ -n "$apply" ] && [ "$apply" != "--apply" ]; then
  usage >&2
  exit 1
fi
if [ "$action" = "status" ] && [ -n "$apply" ]; then
  usage >&2
  exit 1
fi

for tool in aws jq curl; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Missing required tool: $tool" >&2
    exit 1
  fi
done

aws_staging() {
  command aws --profile "$PROFILE" --region "$REGION" "$@"
}

account="$(aws_staging sts get-caller-identity --query Account --output text)"
if [ "$account" != "$ACCOUNT_ID" ]; then
  echo "Wrong AWS account ($account); expected the RasoiGo staging account." >&2
  exit 1
fi

instance="$(aws_staging ec2 describe-instances --instance-ids "$INSTANCE" --output json)"
if ! echo "$instance" | jq -e --arg id "$INSTANCE" '
  [.Reservations[].Instances[]] |
  length == 1 and
  (.[0] | .InstanceId == $id and .RootDeviceType == "ebs" and
    (.InstanceLifecycle == null) and
    any(.Tags[]?; .Key == "Environment" and .Value == "staging") and
    any(.Tags[]?; .Key == "Name" and .Value == "rasoigo-staging-supabase"))
' >/dev/null; then
  echo "The Supabase instance does not match the expected staging EBS host." >&2
  exit 1
fi
instance_state="$(echo "$instance" | jq -r '.Reservations[0].Instances[0].State.Name')"

service="$(aws_staging ecs describe-services --cluster "$CLUSTER" --services "$SERVICE" --output json)"
if ! echo "$service" | jq -e '
  (.failures | length == 0) and (.services | length == 1) and
  (.services[0] | .status == "ACTIVE" and .deploymentController.type == "ECS")
' >/dev/null; then
  echo "The staging ECS service is missing or not active." >&2
  exit 1
fi
desired="$(echo "$service" | jq -r '.services[0].desiredCount')"
running="$(echo "$service" | jq -r '.services[0].runningCount')"
pending="$(echo "$service" | jq -r '.services[0].pendingCount')"

echo "Staging account: $ACCOUNT_ID ($REGION)"
echo "Supabase instance: $instance_state"
echo "App tasks: desired=$desired running=$running pending=$pending"

if [ "$action" = "status" ]; then
  exit 0
fi

if [ "$desired" != "0" ] && [ "$desired" != "1" ]; then
  echo "Expected zero or one desired app task; refusing to change a custom scale." >&2
  exit 1
fi
if [ "$instance_state" != "running" ] && [ "$instance_state" != "stopped" ]; then
  echo "Instance is transitioning; wait for it to finish and retry." >&2
  exit 1
fi

autoscaling="$(aws_staging application-autoscaling describe-scalable-targets \
  --service-namespace ecs --resource-ids "service/$CLUSTER/$SERVICE" --output json)"
if ! echo "$autoscaling" | jq -e '.ScalableTargets | length == 0' >/dev/null; then
  echo "ECS autoscaling is configured; refusing to change the service." >&2
  exit 1
fi

if [ "$apply" != "--apply" ]; then
  if [ "$action" = "stop" ]; then
    echo "Preview: scale the staging app to zero, then stop the Supabase instance."
  else
    echo "Preview: start Supabase, wait for its target, then scale the app to one."
  fi
  echo "No changes made. Add --apply to proceed."
  exit 0
fi

if [ "$action" = "stop" ]; then
  if ! echo "$service" | jq -e '
    (.services[0].deployments | length == 1) and
    (.services[0].deployments[0].rolloutState == "COMPLETED")
  ' >/dev/null; then
    echo "An ECS deployment is in progress or unhealthy; wait or resolve it before retrying." >&2
    exit 1
  fi
  if [ "$desired" != "0" ]; then
    aws_staging ecs update-service --cluster "$CLUSTER" --service "$SERVICE" \
      --desired-count 0 --query 'service.serviceName' --output text
  fi
  aws_staging ecs wait services-stable --cluster "$CLUSTER" --services "$SERVICE"
  stopped_service="$(aws_staging ecs describe-services --cluster "$CLUSTER" --services "$SERVICE" --output json)"
  if ! echo "$stopped_service" | jq -e '
    (.failures | length == 0) and (.services | length == 1) and
    (.services[0] | .desiredCount == 0 and .runningCount == 0 and .pendingCount == 0)
  ' >/dev/null; then
    echo "App tasks have not stopped; leaving Supabase running." >&2
    exit 1
  fi
  if [ "$instance_state" = "running" ]; then
    aws_staging ec2 stop-instances --instance-ids "$INSTANCE" \
      --query 'StoppingInstances[].InstanceId' --output text
  fi
  aws_staging ec2 wait instance-stopped --instance-ids "$INSTANCE"
  echo "Staging compute is stopped. EBS data remains attached; other resources may still incur charges."
else
  if [ "$instance_state" = "stopped" ]; then
    aws_staging ec2 start-instances --instance-ids "$INSTANCE" \
      --query 'StartingInstances[].InstanceId' --output text
  fi
  aws_staging ec2 wait instance-status-ok --instance-ids "$INSTANCE"
  target_group="$(aws_staging elbv2 describe-target-groups \
    --names rasoigo-staging-supabase --query 'TargetGroups[0].TargetGroupArn' --output text)"
  if [ -z "$target_group" ] || [ "$target_group" = "None" ]; then
    echo "Supabase target group not found; leaving the app at its current scale." >&2
    exit 1
  fi
  aws_staging elbv2 wait target-in-service --target-group-arn "$target_group" \
    --targets "Id=$INSTANCE"
  if [ "$desired" != "1" ]; then
    aws_staging ecs update-service --cluster "$CLUSTER" --service "$SERVICE" \
      --desired-count 1 --query 'service.serviceName' --output text
  fi
  aws_staging ecs wait services-stable --cluster "$CLUSTER" --services "$SERVICE"
  started_service="$(aws_staging ecs describe-services --cluster "$CLUSTER" --services "$SERVICE" --output json)"
  if ! echo "$started_service" | jq -e '
    (.failures | length == 0) and (.services | length == 1) and
    (.services[0] | .desiredCount == 1 and .runningCount == 1 and .pendingCount == 0 and
      (.deployments | length == 1) and .deployments[0].rolloutState == "COMPLETED")
  ' >/dev/null; then
    echo "App did not reach the expected healthy state." >&2
    exit 1
  fi
  if ! curl --fail --silent --show-error --max-time 30 "$SITE/api/service-areas" |
    jq -e '.data | type == "array"' >/dev/null; then
    echo "Staging started, but the public database-backed service-area check failed." >&2
    exit 1
  fi
  echo "Staging is running and its public database-backed service-area check passed."
fi
