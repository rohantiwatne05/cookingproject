#!/bin/sh
set -eu

# Only a specifically marked, network-isolated disposable Supabase container is supported.
# Example: sh scripts/reset-disposable-bookings.sh supabase_db_rasoigo_reset_example
if [ "$#" -ne 1 ]; then
  echo "Usage: $0 supabase_db_rasoigo_reset_<name>" >&2
  exit 1
fi

container=$1
case "$container" in
  supabase_db_rasoigo_reset_*) ;;
  *) echo "Refusing an unrecognized container name." >&2; exit 1 ;;
esac
case "$container" in
  *[!a-zA-Z0-9_-]*) echo "Invalid container name." >&2; exit 1 ;;
esac
if [ "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$container")" != "none" ] ||
  [ "$(docker inspect --format '{{range $name, $value := .NetworkSettings.Networks}}{{$name}} {{end}}' "$container")" != "none " ]; then
  echo "The disposable container must have networking disabled." >&2
  exit 1
fi
if [ "$(docker inspect --format '{{len .Mounts}}' "$container")" != "0" ]; then
  echo "The disposable container must not have mounted storage." >&2
  exit 1
fi

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
docker exec -i "$container" psql -X -U supabase_admin -d postgres \
  -v ON_ERROR_STOP=1 -f - < "$script_dir/reset-disposable-bookings.sql"
