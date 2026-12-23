-- F09. What happened on the way to joining, for familr’s own totals. Off until someone turns it on:
--   update private.switches set is_on = true where name = 'measurement';
-- The app also needs NEXT_PUBLIC_MEASURE=on, and each person has to say yes. What came of it is read from places, visits,
-- demand and notes, which already exist, so nothing is counted twice.

insert into private.switches values ('measurement', false);

create table private.events (
  -- The visit and its place in it, so sending one again changes nothing
  id text primary key check (id ~ '^[0-9a-f-]{36}-[0-9]{1,3}$'),
  name text not null check (name in ('onboarding_completed', 'onboarding_skipped', 'search_completed', 'no_exact_match', 'alternative_opened', 'detail_viewed', 'join_started', 'auth_completed')),
  -- Empty for someone who isn’t signed in. Deleting an account deletes these too.
  member_id uuid references public.profiles (id) on delete cascade,
  plan_id bigint references public.plans (id) on delete cascade,
  surface text check (surface in ('welcome', 'explore', 'home', 'plan', 'sign-in')),
  category text check (category in ('badminton', 'food', 'walks', 'games', 'any', 'several')),
  results text check (results in ('0', '1-3', '4-9', '10+')),
  at timestamptz not null default now()
);
create index events_member_id_idx on private.events (member_id);
create index events_plan_id_idx on private.events (plan_id);
create index events_at_idx on private.events (at);
alter table private.events enable row level security;

create function private.note_event(e jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := (select id from public.profiles where id = (select auth.uid()));
  v_plan bigint := (e ->> 'plan_id')::bigint;
begin
  if not coalesce((select is_on from private.switches where name = 'measurement'), false) or private.is_made_up(v_member) then return; end if;
  if v_plan is not null and not exists (select 1 from public.plans where id = v_plan and origin = 'member') then return; end if;
  insert into private.events (id, name, member_id, plan_id, surface, category, results)
  values (e ->> 'id', e ->> 'name', v_member, v_plan, e ->> 'surface', e ->> 'category', e ->> 'results')
  on conflict (id) do nothing;
  delete from private.events where at < now() - interval '180 days';
exception when check_violation or not_null_violation then return;
end $$;
create function public.note_event(event jsonb) returns void language sql security invoker set search_path = '' as $$ select private.note_event(event) $$;

/** Everyone who took part in a real plan, once for each day there */
create function private.attendance() returns table (member_id uuid, plan_id bigint, on_day date, ended timestamptz) language sql stable set search_path = '' as $$
  select places.member_id, stages.plan_id, (min(stages.starts_at) at time zone 'Asia/Kolkata')::date, min(stages.ends_at)
  from public.places join public.stages on stages.id = places.stage_id join public.plans on plans.id = stages.plan_id
  where places.status = 'confirmed' and stages.ends_at <= now() and plans.cancelled_at is null and plans.origin = 'member'
    and (places.absent_at is null or places.disputed_at is not null) and not private.is_made_up(places.member_id)
  group by places.member_id, stages.plan_id;
$$;

/** The five measures for a period, both days included. Totals only, and only for whoever runs the database. */
create function private.measures(p_from date, p_to date) returns table (measure text, part bigint, whole bigint, share numeric)
language sql stable set search_path = '' as $$
  with span as (select p_from::timestamp at time zone 'Asia/Kolkata' as a, (p_to + 1)::timestamp at time zone 'Asia/Kolkata' as b),
  seen as (select events.* from private.events, span where at >= a and at < b),
  starts as (select member_id, plan_id, min(at) as at from seen where name = 'join_started' and member_id is not null and plan_id is not null group by 1, 2),
  signups as (select id, created_at from public.profiles, span where created_at >= a and created_at < b and created_at <= now() - interval '14 days' and not private.is_made_up(id)),
  went as (select * from private.attendance() where on_day between p_from and p_to),
  alone as (select member_id, outing_id, visited_on from public.visits where visited_on between p_from and p_to and not private.is_made_up(member_id)),
  counts (n, measure, part, whole) as (
    select 1, 'Searches with no exact match', count(*) filter (where name = 'no_exact_match'), count(*) filter (where name = 'search_completed') from seen
    union all
    select 2, 'Joins started that were confirmed', count(*) filter (where exists (
      select 1 from public.places join public.stages on stages.id = places.stage_id
      -- The click is noted just before the booking it leads to, but may arrive just after
      where stages.plan_id = starts.plan_id and places.member_id = starts.member_id and places.confirmed_at >= starts.at - interval '1 minute')), count(*) from starts
    union all
    select 3, 'New members who took part within 14 days', count(*) filter (where exists (
      select 1 from private.attendance() x where x.member_id = signups.id and x.ended <= signups.created_at + interval '14 days')), count(*) from signups
    union all
    select 4, 'Members who met someone again within 30 days', (
      select count(distinct one.member_id) from went one
      join went two on two.member_id = one.member_id and two.on_day > one.on_day and two.on_day <= one.on_day + 30
      join went other_one on other_one.plan_id = one.plan_id and other_one.member_id <> one.member_id
      join went other_two on other_two.plan_id = two.plan_id and other_two.member_id = other_one.member_id), count(distinct member_id) from went
    union all
    select 5, 'Members who went back to a place alone within 30 days', (
      select count(distinct one.member_id) from alone one
      join alone two on two.member_id = one.member_id and two.outing_id = one.outing_id and two.visited_on > one.visited_on and two.visited_on <= one.visited_on + 30), count(distinct member_id) from alone
    union all
    select 6, 'Visits without signing in, and members seen', count(distinct left(id, 36)) filter (where not exists (select 1 from seen s where s.member_id is not null and left(s.id, 36) = left(seen.id, 36))), count(distinct member_id) from seen
  )
  -- The last line is two separate counts, so it has no share
  select measure, part, whole, case when n < 6 then round(part::numeric / nullif(whole, 0), 3) end from counts order by n;
$$;

revoke execute on function private.note_event(jsonb), public.note_event(jsonb), private.attendance(), private.measures(date, date) from public, anon, authenticated;
grant execute on function private.note_event(jsonb), public.note_event(jsonb) to anon, authenticated;
