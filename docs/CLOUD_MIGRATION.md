# AWS migration and deployment

The application remains local-first. The GitHub Actions staging pipeline
builds the Next.js container, pushes it to ECR and deploys an existing ECS
Fargate service when the `release/2.0.0` branch is pushed. It does not create
AWS infrastructure, deploy Supabase, apply database migrations or enable email OTP.

The staging network and edge templates are in `infra/aws/`. CloudFront provides
the public HTTPS hostname and connects to an internal load balancer through a
VPC origin. The approved staging design uses HTTP inside the VPC; it does not
provide end-to-end TLS. App tasks and the Supabase host use security groups
that accept application traffic only from the load balancer. Their public IPs
provide outbound access, not direct public application access.

The Supabase host template provisions an encrypted root disk and retains it
when the instance is terminated. Retention is not a backup: set up and test
database and file backup and recovery before storing important data. A stopped
instance's disk and the load balancer can continue to incur charges.

### Pause and resume staging compute

`scripts/staging-power.sh` is specific to the current RasoiGo staging account,
region, ECS service and Supabase instance. It requires the AWS CLI, `jq`,
`curl`, and AWS credentials with access to describe and update those resources.
It uses the `rasoigo-iam` profile by default; set `AWS_PROFILE` to use another
profile for the same account.

```sh
bash scripts/staging-power.sh status
bash scripts/staging-power.sh stop          # Preview only
bash scripts/staging-power.sh stop --apply  # Pause staging
bash scripts/staging-power.sh start         # Preview only
bash scripts/staging-power.sh start --apply # Resume staging
```

Stop scales the app to zero, waits for tasks to drain, then performs a normal
EC2 stop. PostgreSQL and uploaded files remain on the attached EBS volume;
no resources or data are deleted. This is not a backup: maintain and test
independent database and file backups before relying on the data. Staging is
unavailable while stopped. EBS, the application load balancer, CloudFront,
ECR, logs, secrets and other provisioned resources can still incur charges;
this procedure does not eliminate all AWS costs.

Start waits for EC2 and the Supabase load-balancer target before scaling the
app to one, then checks ECS and the public database-backed service-area API.
This script supports only the current zero-or-one task setup and refuses to
operate if ECS autoscaling is configured. Do not run it during a deployment,
CloudFormation update, or another start/stop operation. GitHub staging
deployments require a running service and will fail while paused. A failure may
leave staging partially stopped or started: review the error and `status`,
then rerun the intended command. Do not terminate the host or delete its EBS
volume to pause staging.

For this staging deployment, Supabase's documented legacy-key mode is used
with newly generated credentials; the optional asymmetric-key helper is not
run. Keep all signing and service-role keys server-only. Registration remains
disabled until an authentication delivery method is configured and tested.

The staging host uses Supabase's PgBouncer override in transaction mode instead
of Supavisor. In the Supabase Docker directory, `.env` sets
`COMPOSE_FILE=docker-compose.yml:docker-compose.pgbouncer.yml` so subsequent
Compose operations retain that choice. Transaction pooling does not preserve
session state between transactions; use a direct database connection for
session-dependent operations and migrations, for example
`docker compose exec db psql -U postgres -d postgres`. Do not expose PostgreSQL
publicly. This override does not provide Supavisor's session-pooling endpoint.

### Email OTP staging rollout

Email OTP is opt-in via the server-side `EMAIL_OTP_ENABLED` flag. Enable
`LEGACY_PHONE_OTP_ENABLED` separately if phone users need the existing login
option; enabling email does not migrate those identities. Admin email access
requires an explicitly configured `AdminEmails` stack parameter, passed to
the application as `ADMIN_EMAILS`. Use a comma-separated list and grant access
only to explicitly approved administrators.

Staging SES in `ap-south-1` is sandboxed. The verified sender and the current
SMTP IAM policy permit sending only to the verified staging address. Both a
test email and an Auth verification email have been received. Arbitrary users
cannot receive codes until SES production access is granted or their addresses
are verified, and the SMTP policy is intentionally broadened. Use a verified
domain and appropriate sender authentication for production.

SMTP credentials are in AWS Secrets Manager and the staging host's restricted
environment file; never print them or place them in source, build arguments,
browser configuration, or logs. The shared OTP template and
`infra/aws/supabase-email-otp.override.yaml` are installed on the host's
private Docker network; the existing PgBouncer override must remain enabled.
The pinned Auth version supports SMTP STARTTLS on port 587.

For the sandbox-only rollout, `infra/aws/staging-email-signup-hook.sql`
installs a staging-only Auth hook and allowlist; run it with psql's
`allowed_email` variable set to the verified address. Apply
`infra/aws/supabase-staging-signup.override.yaml` after installing the hook.
The hook rejects other addresses even if they access Auth directly. The
allowlist, SES sandbox and SMTP IAM policy must all be updated deliberately
before adding other testers. Remove or replace this staging-only hook when
public registration is ready.

Deploy the reviewed application image and configure `EmailOtpEnabled` in the
ECS stack, preserving the currently deployed image and desired count. Keep
public sign-up disabled until the hook is active and tested, then enable email
and sign-up in staging Auth. Verify registration and sign-in using the
approved recipient, service health, and logs without exposing codes or
credentials. Never create an administrator without explicit authorization.

The ECS service template is `infra/aws/staging-app.yaml`. Its initial desired
count is zero so CloudFormation can create the service before an application
image exists. The bootstrap image is not the application and cannot pass the
app health check. Scale the service to one immediately before the first
pipeline run; after a successful deployment, update the stack's `DesiredCount`
and `BootstrapImage` parameters to match the running service and image.
The deployment workflow updates the service outside CloudFormation, so before
later stack updates, use the currently deployed image to avoid restoring an
older image.

For the existing server-side address lookup, optionally set
`GoogleMapsServerKeySecretArn` to a Secrets Manager secret containing the
server-restricted Google Maps API key as a plaintext secret. The task execution
role then receives access to that secret and ECS injects it as
`GOOGLE_MAPS_API_KEY`; leave the parameter empty to leave lookup unconfigured.
Enable Geocoding API on that key. Do not use this key in browser code: any
Maps JavaScript integration requires a separate referrer-restricted browser key.
Store it as a plaintext Secrets Manager secret and set
`GoogleMapsBrowserKeySecretArn` to its ARN. Restrict its website referrers and
APIs to Maps JavaScript API, Places API (New), and Routes API. The browser key
is delivered to browsers and must never be the server key. A CloudFormation
update and new ECS tasks are required; changing a secret alone does not refresh
running tasks.

The address book can also show a temporary Google Places search result as a
reference when adding or editing an address. The result is not automatically
copied into the reusable saved address; customers enter their own details.

Staging's location migrations `20261226000100` and `20261226000200` and
split-availability migration `20261226000300` were selected ahead of the six
RISE migrations `20261224000300` through `20261224000800`. Before applying
those older migrations, review their compatibility with the current schema and
use Supabase CLI `--include-all` or an equivalent reviewed procedure for
out-of-order migrations.

## Staging deployment prerequisites

1. Prepare a separate staging AWS environment with a budget and billing
   alerts, ECR repository, ECS cluster, Fargate service, networking, load
   balancer and CloudFront distribution. Set the task architecture to Linux x86-64.
   The rolling-deployment service must have a desired count of at least one.
   Configure its target group and health checks for port `3000` and
   `/api/health`, plus an ECS deployment circuit breaker with rollback. Use
   restricted security groups and CloudWatch logging.
2. Deploy and secure a separate self-hosted Supabase staging stack and use an
   HTTPS API URL reachable from both the app and users' browsers. Apply reviewed
   migrations separately; do not copy local test accounts, development secrets,
   fixed OTPs, placeholder SMS configuration or demo records to production.
   Plan encrypted backups and test recovery before holding important data.
3. Create an initial ECS task definition and service with a named application
   container, port `3000`, task execution role and a bootstrap image. Its
   desired count must be at least one even if the bootstrap image is initially
   unhealthy. Configure server-only values such as `SUPABASE_SERVICE_ROLE_KEY`
   as ECS secrets from AWS Secrets Manager or Systems Manager, and grant the
   execution role access only to the required secrets. Set the admin allowlist
   through the task definition. Never put the service-role key into GitHub
   variables, Docker build arguments or browser code. The deployment workflow
   preserves the existing task definition's secret references. Do not retain
   bootstrap-specific command or entrypoint overrides on the app container;
   they would override the new image's startup command.
4. Configure GitHub's AWS OIDC provider and a dedicated IAM role for staging.
   Restrict the role's trust to audience `sts.amazonaws.com` and the exact
   repository's `staging` GitHub environment subject, matching its actual OIDC
   subject format. In GitHub, create the `staging`    environment, restrict it to
   the `release/2.0.0` branch, and configure required reviewers if available. Grant the
   role only ECR push, ECS describe/register/deploy and `iam:PassRole`
   permissions needed for this repository and the specific task roles.
   `ecr:GetAuthorizationToken`, `ecs:RegisterTaskDefinition` and
   `ecs:DescribeTaskDefinition` require `*` resources; scope other permissions
   wherever AWS supports it. See
   [GitHub's AWS OIDC guide](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)
   and the [ECS deployment action's permissions](https://github.com/aws-actions/amazon-ecs-deploy-task-definition#permissions).
5. Add these **environment variables** to the GitHub `staging` environment:

   | Variable | Value |
   | --- | --- |
   | `AWS_REGION` | AWS Region containing the staging resources |
   | `AWS_ROLE_ARN` | ARN of the staging GitHub OIDC role |
   | `ECR_REPOSITORY` | Existing ECR repository name |
   | `ECS_CLUSTER` | Existing ECS cluster name |
   | `ECS_SERVICE` | Existing rolling-deployment ECS service name |
   | `ECS_CONTAINER_NAME` | Application container name in its current task definition |
   | `NEXT_PUBLIC_SUPABASE_URL` | Browser-reachable staging Supabase HTTPS URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Staging Supabase public anon key, not the service-role key |

6. After configuring the infrastructure and GitHub environment, push reviewed
   changes to `release/2.0.0`. **Deploy AWS staging** runs CI, builds an x86-64 image,
   smoke-tests its health endpoint and home page, pushes a uniquely tagged image,
   deploys the current service task definition with the new image and checks the
   resulting service. If ECS rolls back, the final task-definition check fails.
   Independently verify the public staging URL, authenticated flows, logs and
   load-balancer health before treating the deployment as successful.

`NEXT_PUBLIC_*` values are embedded into the browser bundle at build time and
also set in the ECS container for server-side requests. Use staging values only:
build a separate image for production. The workflow does not deploy production.
Because app tasks have independent ephemeral filesystem caches, evaluate Next.js
cache coordination before scaling to multiple instances or using ISR. During
rolling deployments, old browser sessions may need a reload after an app update.
The health endpoint verifies the app process, not Supabase availability.

For initial setup, an ECS service needs a valid bootstrap task definition even
before the first pipeline run. The bootstrap image and any temporary staging
access must not be exposed as the production application. ECS, load balancers,
networking, storage and logs can incur charges even when idle.

## PostgreSQL and Supabase

1. Choose a managed PostgreSQL provider (for example, Amazon RDS/Aurora PostgreSQL or another PostgreSQL-compatible service) and verify extensions, connection limits, backups, and TLS requirements.
2. Take a tested backup of local/staging data and apply reviewed `supabase/migrations` to a staging database. Never use development seed data as production customer or cook records.
3. If retaining Supabase Auth/Storage, point the deployment at a hosted or self-hosted Supabase instance using environment configuration. If replacing them, plan explicit identity migration, password-reset strategy, object migration, and authorization-policy replacement; PostgreSQL compatibility alone does not migrate Auth users or Storage metadata.
4. Keep production secrets in the selected host's secret manager and use least-privilege credentials. Do not copy local keys into GitHub, source files, images, or `.env.example`.

## Application hosting

The Next.js Node runtime and Route Handlers can run on a Node-compatible container or managed application service, including AWS App Runner, ECS/Fargate, or another provider. Build a container and operate it behind HTTPS with health checks, structured logs, graceful shutdown, and a documented Node version. Vercel is optional and is not required by the app architecture.

## File storage

Supabase Storage can remain in place or be replaced behind a storage adapter implementing upload, download, and delete operations. For S3-compatible storage, use private buckets, short-lived signed URLs, server-side authorization, content-type/size validation, and a migration plan for existing object keys. Keep vendor SDKs in the storage adapter, not in UI or business rules.

## Background work

There are no background jobs in Phase 1. If cook assignment, notifications, or recurring booking processing needs asynchronous work later, define idempotent job contracts and retry/dead-letter behavior behind a provider-neutral service boundary. Evaluate SQS/EventBridge, a managed queue, or a workflow platform at that point; do not provision infrastructure before requirements are known.

## Rollout checklist

- Select a hosting, database, identity, and storage provider based on operational requirements.
- Review threat model, RLS, authentication settings, secrets, retention, and India privacy/legal obligations.
- Test migration, backup restore, rollback, health checks, and recovery from a clean checkout.
- Configure and verify the staging deployment workflow before adding a separate production deployment.
