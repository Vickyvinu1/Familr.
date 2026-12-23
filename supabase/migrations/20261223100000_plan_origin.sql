-- F01. Where each plan came from, so made-up ones can be kept out of real participation.
-- Applying this changes nothing anyone sees: where made-up people already exist, their plans stay open until someone turns the switch off.
-- To undo what it does without removing it: update private.switches set is_on = true where name = 'demo_plans_open';

-- 'review' is for older plans nobody is sure about. They are set aside, never deleted.
alter table public.plans add column origin text not null default 'member' check (origin in ('member', 'demo', 'review'));

/** Made-up people carry a mark on their account that they can’t set themselves */
create function private.is_made_up(p_member uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where id = p_member and raw_app_meta_data ->> 'sample' = 'true');
$$;

insert into private.switches select 'demo_plans_open', exists (select 1 from auth.users where raw_app_meta_data ->> 'sample' = 'true');

-- By where they came from, never by what they say
update public.plans set origin = 'demo' where private.is_made_up(host_id);
do $$
begin
  if to_regclass('samples.added') is not null then
    execute 'update public.plans set origin = ''demo'' where id::text in (select id from samples.added where kind = ''plan'')';
  end if;
end $$;

create function private.note_origin() returns trigger language plpgsql set search_path = '' as $$
begin
  if private.is_made_up(new.host_id) then new.origin := 'demo'; end if;
  return new;
end $$;
create trigger note_origin before insert on public.plans for each row execute function private.note_origin();

/** Can a plan like this be found and joined? */
create function private.is_listed(p_origin text) returns boolean language sql stable security definer set search_path = '' as $$
  select p_origin = 'member' or (p_origin = 'demo' and coalesce((select is_on from private.switches where name = 'demo_plans_open'), false));
$$;

-- People with a place in one still see it, so nobody loses a booking without knowing
drop policy "Anyone sees open plans" on public.plans;
create policy "Anyone sees open plans" on public.plans for select to anon
  using (cancelled_at is null and circle_id is null and private.is_listed(origin));
drop policy "Members see open plans, circle plans and their own" on public.plans;
create policy "Members see open plans, circle plans and their own" on public.plans for select to authenticated
  using ((cancelled_at is null and private.is_listed(origin) and (circle_id is null or private.am_in_circle(circle_id))) or private.is_involved(id));

create or replace function private.check_welcome(p_plan_id bigint, p_member uuid) returns void language plpgsql stable set search_path = '' as $$
declare
  v_plan public.plans;
begin
  select * into v_plan from public.plans where id = p_plan_id;
  if (v_plan.circle_id is not null and not private.in_circle(v_plan.circle_id, p_member)) or not private.is_listed(v_plan.origin) then
    raise exception 'We couldn’t find that plan.' using errcode = 'P0002';
  end if;
  if private.is_blocked(v_plan.host_id, p_member) then
    raise exception 'This plan isn’t open to you.' using errcode = '22023';
  end if;
end $$;

create or replace function private.demand_totals()
returns table (interest public.interest, locality public.locality, slot public.slot, people integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.member_id();
  -- Null means “fewer than 3”, so that nobody can be singled out. Made-up people count only while their plans are open.
  return query
    select demand.interest, demand.locality, demand.slot, case when count(*) >= 3 then count(*)::integer end
    from public.demand
    where private.is_listed('demo') or not private.is_made_up(demand.member_id)
    group by demand.interest, demand.locality, demand.slot
    order by 4 desc nulls last, 1, 2, 3;
end $$;

-- For whoever runs familr, from the SQL editor. Nobody can call these through the app.

/** Sets plans aside until someone has looked. Bookings stay as they are, and the count says whom to tell. */
create function private.set_aside(p_plan_ids bigint[]) returns table (plan_id bigint, title text, real_bookings bigint)
language sql set search_path = '' as $$
  with moved as (update public.plans set origin = 'review' where id = any (p_plan_ids) and origin = 'member' returning id, plans.title, host_id)
  select moved.id, moved.title, count(distinct places.member_id) filter (where places.status in ('confirmed', 'offered', 'waitlisted') and places.member_id <> moved.host_id and not private.is_made_up(places.member_id))
  from moved left join public.stages on stages.plan_id = moved.id left join public.places on places.stage_id = stages.id
  group by moved.id, moved.title order by moved.id;
$$;
/** Puts back what set_aside moved */
create function private.put_back(p_plan_ids bigint[]) returns setof bigint language sql set search_path = '' as $$
  update public.plans set origin = 'member' where id = any (p_plan_ids) and origin = 'review' returning id;
$$;

revoke execute on function private.is_made_up(uuid), private.note_origin(), private.is_listed(text), private.set_aside(bigint[]), private.put_back(bigint[]) from public, anon, authenticated;
grant execute on function private.is_listed(text) to anon, authenticated;
