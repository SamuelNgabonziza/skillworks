#!/usr/bin/env bash
# Exports local Supabase stack credentials (from `supabase status`) for integration tests.
set -euo pipefail
eval "$(supabase status -o env 2>/dev/null | sed -n 's/^\(API_URL\|ANON_KEY\|SERVICE_ROLE_KEY\)=/export SUPABASE_\1=/p')"
export SUPABASE_URL="${SUPABASE_API_URL}"
exec "$@"
