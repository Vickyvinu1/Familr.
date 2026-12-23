#!/usr/bin/env bash
# Tests the migration on a throwaway Postgres (version 15 or later). Nothing outside a temporary folder is touched.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
bin="${PG_BIN:-$(pg_config --bindir 2>/dev/null || true)}"
[ -x "$bin/initdb" ] || bin="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
[ -x "$bin/initdb" ] || { echo "Install Postgres, or set PG_BIN to its bin folder." >&2; exit 1; }

work="$(mktemp -d)"
as_owner() { "$@"; }
if [ "$(id -u)" = 0 ]; then # Postgres refuses to run as root
  chown postgres "$work"
  as_owner() { runuser -u postgres -- "$@"; }
fi
cleanup() {
  as_owner "$bin/pg_ctl" -D "$work/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

cd "$work"
as_owner "$bin/initdb" -D "$work/data" -U postgres -A trust -E UTF8 --no-sync >/dev/null
as_owner "$bin/pg_ctl" -D "$work/data" -o "-c listen_addresses='' -k $work" -l "$work/log" -w start >/dev/null

sql() { "$bin/psql" -X -q -v ON_ERROR_STOP=1 -h "$work" -U postgres "$@"; }
sql -f "$here/supabase_shim.sql"
for migration in "$here"/../migrations/*.sql; do sql -1 -f "$migration"; done
sql -f "$here/rules.sql" 2>&1 >/dev/null | sed -n 's/.*NOTICE:  //p; /ERROR\|FAILED/p' | tee "$work/result"
if grep -q "ERROR\|FAILED" "$work/result"; then exit 1; fi

# Nine people reach for the last place at the same moment.
sql >/dev/null <<'SQL'
insert into auth.users select md5('racer' || n)::uuid from generate_series(1, 10) n;
insert into public.profiles (id, first_name) select md5('racer' || n)::uuid, 'Racer' from generate_series(1, 10) n;
insert into public.plans (host_id, title, interest, locality, format, ends_at) values (md5('racer1')::uuid, 'Race', 'badminton', 'hsr', 'open-plan', now() + interval '2 days');
insert into public.stages (plan_id, position, title, starts_at, ends_at, venue, cost_kind, capacity)
select max(id), 1, 'Race', now() + interval '1 day', now() + interval '2 days', 'Demo', 'free', 2 from public.plans;
SQL
for n in $(seq 2 10); do
  sql -c "select test.act_as('racer$n')" -c "begin" -c "select pg_sleep(0.3)" \
    -c "select public.confirm_places(array[(select max(id) from public.stages)])" -c "select pg_sleep(0.1)" -c "commit" >/dev/null 2>&1 &
done
wait
taken="$(sql -At -c "select count(*) from public.places where stage_id = (select max(id) from public.stages) and status = 'confirmed'")"
[ "$taken" = 2 ] || { echo "FAILED: $taken people hold 2 places" >&2; exit 1; }
echo "ok: nine people raced for the last place and one got it"

sql -v here="$here" -f "$here/first_week.sql" 2>&1 >/dev/null | sed -n 's/.*NOTICE:  //p; /ERROR\|FAILED/p' | tee "$work/result"
if grep -q "ERROR\|FAILED" "$work/result"; then exit 1; fi

sql -v here="$here" -f "$here/my_places.sql" 2>&1 >/dev/null | sed -n 's/.*NOTICE:  //p; /ERROR\|FAILED/p' | tee "$work/result"
if grep -q "ERROR\|FAILED" "$work/result"; then exit 1; fi

sql -v here="$here" -f "$here/circle_tips.sql" 2>&1 >/dev/null | sed -n 's/.*NOTICE:  //p; /ERROR\|FAILED/p' | tee "$work/result"
if grep -q "ERROR\|FAILED" "$work/result"; then exit 1; fi

sql -v here="$here" -f "$here/tastes.sql" 2>&1 >/dev/null | sed -n 's/.*NOTICE:  //p; /ERROR\|FAILED/p' | tee "$work/result"
if grep -q "ERROR\|FAILED" "$work/result"; then exit 1; fi

sql -v here="$here" -f "$here/samples.sql" 2>&1 >/dev/null | sed -n 's/.*NOTICE:  //p; /ERROR\|FAILED/p' | tee "$work/result"
if grep -q "ERROR\|FAILED" "$work/result"; then exit 1; fi
echo "All database checks passed."
