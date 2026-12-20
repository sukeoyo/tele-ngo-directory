#!/usr/bin/env bash
# Applies every migration twice to a throwaway Postgres, then runs supabase/test/*_checks.sql.
set -euo pipefail
cd "$(dirname "$0")/.."
name="tele-ngo-sqlcheck-$$"
docker run -d --rm --name "$name" -e POSTGRES_PASSWORD=check pgvector/pgvector:pg17 >/dev/null
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
for _ in $(seq 1 60); do docker exec "$name" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
sleep 1
run() { docker exec -i "$name" psql -v ON_ERROR_STOP=1 -q -U postgres -d postgres < "$1" >/dev/null; }
run supabase/test/auth_stub.sql
for pass in 1 2; do
  for f in supabase/migrations/*.sql; do run "$f" || { echo "FAIL: $f (pass $pass)"; exit 1; }; done
done
for f in supabase/test/*_checks.sql; do
  [ -e "$f" ] || continue
  run "$f" || { echo "FAIL: $f"; exit 1; }
done
echo "migrations OK"
