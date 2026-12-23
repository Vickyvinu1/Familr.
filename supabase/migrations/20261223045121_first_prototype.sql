-- familr, first prototype. Enforces in the database what the prototype’s rules promise:
-- parts are joined separately, a waitlist entry is never a booking, the last place goes to one person,
-- only mutual choices are revealed, and hosts see demand as totals.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

create type public.interest as enum ('badminton', 'food', 'walks', 'games');
create type public.locality as enum ('hsr', 'indiranagar', 'koramangala', 'jayanagar', 'whitefield');
create type public.slot as enum ('saturday-morning', 'sunday-morning', 'weekday-evening');
create type public.plan_format as enum ('open-plan', 'community');
create type public.cost_kind as enum ('free', 'share', 'venue');
create type public.place_status as enum ('waitlisted', 'offered', 'confirmed', 'cancelled');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null check (char_length(btrim(first_name)) between 1 and 40),
  confirmed_adult_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.plans (
  id bigint generated always as identity primary key,
  host_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  summary text not null default '' check (char_length(summary) <= 400),
  interest public.interest not null,
  locality public.locality not null,
  format public.plan_format not null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);
create index plans_host_id_idx on public.plans (host_id);
create index plans_open_idx on public.plans (interest, locality) where cancelled_at is null;

create table public.stages (
  id bigint generated always as identity primary key,
  plan_id bigint not null references public.plans (id) on delete cascade,
  position smallint not null check (position between 1 and 3),
  title text not null check (char_length(btrim(title)) between 1 and 40),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  venue text not null check (char_length(btrim(venue)) between 1 and 80),
  cost_kind public.cost_kind not null,
  amount_rupees integer not null default 0,
  capacity smallint not null check (capacity between 2 and 20),
  check (ends_at > starts_at),
  check ((cost_kind = 'free' and amount_rupees = 0) or (cost_kind <> 'free' and amount_rupees between 1 and 2000)),
  unique (plan_id, position)
);
create index stages_starts_at_idx on public.stages (starts_at);

create table public.places (
  stage_id bigint not null references public.stages (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  status public.place_status not null,
  -- Order in the waitlist
  requested_at timestamptz not null default clock_timestamp(),
  primary key (stage_id, member_id)
);
create index places_member_id_idx on public.places (member_id);
create index places_waitlist_idx on public.places (stage_id, requested_at) where status = 'waitlisted';

create table public.demand (
  interest public.interest not null,
  locality public.locality not null,
  slot public.slot not null,
  member_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (interest, locality, slot, member_id)
);
create index demand_member_id_idx on public.demand (member_id);

-- Nobody can read these two tables, not even the people who wrote to them.
create table private.reconnection_answers (
  plan_id bigint not null references public.plans (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  answered_at timestamptz not null default now(),
  primary key (plan_id, member_id)
);
create index reconnection_answers_member_id_idx on private.reconnection_answers (member_id);

create table private.reconnection_choices (
  plan_id bigint not null,
  chooser_id uuid not null,
  chosen_id uuid not null references public.profiles (id) on delete cascade,
  primary key (plan_id, chooser_id, chosen_id),
  foreign key (plan_id, chooser_id) references private.reconnection_answers (plan_id, member_id) on delete cascade,
  check (chooser_id <> chosen_id)
);
create index reconnection_choices_chosen_id_idx on private.reconnection_choices (chosen_id, chooser_id);

-- Helpers. They bypass row security, so they live outside the exposed schema and check who is calling.

create function private.member_id() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in to continue.' using errcode = '42501';
  end if;
  return (select auth.uid());
end $$;

create function private.has_place(p_plan_id bigint, p_member_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.places
    join public.stages on stages.id = places.stage_id
    where stages.plan_id = p_plan_id and places.member_id = p_member_id and places.status = 'confirmed'
  );
$$;

create function private.attended(p_plan_id bigint, p_member_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.places
    join public.stages on stages.id = places.stage_id
    join public.plans on plans.id = stages.plan_id
    where stages.plan_id = p_plan_id and places.member_id = p_member_id
      and places.status = 'confirmed' and stages.ends_at <= now() and plans.cancelled_at is null
  );
$$;

/** First names are visible between people who both have a place in the same plan. */
create function private.can_see_name(p_profile_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.places mine
    join public.stages my_stage on my_stage.id = mine.stage_id
    join public.stages their_stage on their_stage.plan_id = my_stage.plan_id
    join public.places theirs on theirs.stage_id = their_stage.id
    where mine.member_id = (select auth.uid()) and mine.status = 'confirmed'
      and theirs.member_id = p_profile_id and theirs.status = 'confirmed'
  );
$$;

create function private.hosts_plan(p_plan_id bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.plans where id = p_plan_id and host_id = (select auth.uid()));
$$;

/** Locks a part so its places are counted by one person at a time. */
create function private.lock_open_stage(p_stage_id bigint) returns public.stages
language plpgsql security definer set search_path = '' as $$
declare
  v_stage public.stages;
begin
  select stages.* into v_stage from public.stages where id = p_stage_id for update;
  if not found or exists (select 1 from public.plans where id = v_stage.plan_id and cancelled_at is not null) then
    raise exception 'We couldn’t find that plan.' using errcode = 'P0002';
  end if;
  if v_stage.starts_at <= now() then
    raise exception 'This one has already started.' using errcode = '22023';
  end if;
  return v_stage;
end $$;

/** An offered place is held for that person, so it counts as taken. */
create function private.places_left(p_stage public.stages, p_except uuid default null) returns integer
language sql stable security definer set search_path = '' as $$
  select p_stage.capacity - count(*)::integer
  from public.places
  where stage_id = p_stage.id and status in ('confirmed', 'offered') and member_id is distinct from p_except;
$$;

create function private.confirm_places(p_stage_ids bigint[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
  v_id bigint;
  v_stage public.stages;
begin
  if coalesce(cardinality(p_stage_ids), 0) = 0 then
    raise exception 'Choose at least one part to join.' using errcode = '22023';
  end if;
  -- Always lock in the same order, so two people joining both parts can’t block each other.
  for v_id in select distinct unnest(p_stage_ids) order by 1 loop
    v_stage := private.lock_open_stage(v_id);
    continue when exists (
      select 1 from public.places where stage_id = v_id and member_id = v_member and status = 'confirmed'
    );
    if private.places_left(v_stage, v_member) <= 0 then
      raise exception '% is full, so nothing was booked.', v_stage.title using errcode = 'P0001';
    end if;
    insert into public.places (stage_id, member_id, status) values (v_id, v_member, 'confirmed')
    on conflict (stage_id, member_id) do update set status = 'confirmed';
  end loop;
end $$;

create function private.join_waitlist(p_stage_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
  v_stage public.stages := private.lock_open_stage(p_stage_id);
  v_status public.place_status;
begin
  select status into v_status from public.places where stage_id = p_stage_id and member_id = v_member;
  if v_status in ('waitlisted', 'offered', 'confirmed') then return; end if;
  if private.places_left(v_stage) > 0 then
    raise exception 'There are still places left, so you can join now.' using errcode = '22023';
  end if;
  insert into public.places (stage_id, member_id, status) values (p_stage_id, v_member, 'waitlisted')
  on conflict (stage_id, member_id) do update set status = 'waitlisted', requested_at = clock_timestamp();
end $$;

/** Gives up a place, an offer or a waitlist entry. A freed place is offered to whoever has waited longest. */
create function private.leave_stage(p_stage_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
  v_stage public.stages := private.lock_open_stage(p_stage_id);
  v_status public.place_status;
begin
  select status into v_status from public.places where stage_id = p_stage_id and member_id = v_member;
  if v_status is null or v_status = 'cancelled' then return; end if;
  update public.places set status = 'cancelled' where stage_id = p_stage_id and member_id = v_member;
  if v_status in ('confirmed', 'offered') and private.places_left(v_stage) > 0 then
    update public.places set status = 'offered'
    where stage_id = p_stage_id and member_id = (
      select member_id from public.places
      where stage_id = p_stage_id and status = 'waitlisted'
      order by requested_at limit 1
    );
  end if;
end $$;

create function private.demand_totals()
returns table (interest public.interest, locality public.locality, slot public.slot, people integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.member_id();
  -- Null means “fewer than 3”, so that nobody can be singled out.
  return query
    select demand.interest, demand.locality, demand.slot, case when count(*) >= 3 then count(*)::integer end
    from public.demand
    group by demand.interest, demand.locality, demand.slot
    order by 4 desc nulls last, 1, 2, 3;
end $$;

create function private.answer_reconnection(p_plan_id bigint, p_chosen_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
begin
  if not private.attended(p_plan_id, v_member) then
    raise exception 'Only people who took part can answer this.' using errcode = '42501';
  end if;
  if exists (
    select 1 from unnest(p_chosen_ids) as chosen (id)
    where chosen.id is null or chosen.id = v_member or not private.attended(p_plan_id, chosen.id)
  ) then
    raise exception 'Choose from people who took part.' using errcode = '22023';
  end if;
  insert into private.reconnection_answers (plan_id, member_id) values (p_plan_id, v_member);
  insert into private.reconnection_choices (plan_id, chooser_id, chosen_id)
  select distinct p_plan_id, v_member, chosen.id from unnest(p_chosen_ids) as chosen (id);
exception when unique_violation then
  raise exception 'You’ve already answered for this plan.' using errcode = '22023';
end $$;

create function private.my_connections() returns table (member_id uuid, first_name text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
begin
  return query
    select distinct profiles.id, profiles.first_name
    from private.reconnection_choices mine
    join private.reconnection_choices theirs
      on theirs.plan_id = mine.plan_id and theirs.chooser_id = mine.chosen_id and theirs.chosen_id = mine.chooser_id
    join public.profiles on profiles.id = mine.chosen_id
    where mine.chooser_id = v_member;
end $$;

/** Hosts take part too, so they get a place in every part they create. */
create function private.add_host_place() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.places (stage_id, member_id, status)
  select new.id, plans.host_id, 'confirmed' from public.plans where plans.id = new.plan_id;
  return new;
end $$;
create trigger add_host_place after insert on public.stages for each row execute function private.add_host_place();

-- What the app can call. These run as the caller and only pass the request on.
create function public.confirm_places(stage_ids bigint[]) returns void language sql security invoker set search_path = '' as $$ select private.confirm_places(stage_ids) $$;
create function public.join_waitlist(stage_id bigint) returns void language sql security invoker set search_path = '' as $$ select private.join_waitlist(stage_id) $$;
create function public.leave_stage(stage_id bigint) returns void language sql security invoker set search_path = '' as $$ select private.leave_stage(stage_id) $$;
create function public.demand_totals() returns table (interest public.interest, locality public.locality, slot public.slot, people integer) language sql stable security invoker set search_path = '' as $$ select * from private.demand_totals() $$;
create function public.answer_reconnection(plan_id bigint, chosen_ids uuid[]) returns void language sql security invoker set search_path = '' as $$ select private.answer_reconnection(plan_id, chosen_ids) $$;
create function public.my_connections() returns table (member_id uuid, first_name text) language sql stable security invoker set search_path = '' as $$ select * from private.my_connections() $$;
/** Guests can see how many places are left, never who has them. */
create function private.stage_places_left(p_stage_id bigint) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0, private.places_left(stages)) from public.stages where id = p_stage_id;
$$;
create function public.places_left(stage_id bigint) returns integer language sql stable security invoker set search_path = '' as $$ select private.stage_places_left(stage_id) $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function
  public.confirm_places(bigint[]), public.join_waitlist(bigint), public.leave_stage(bigint), public.demand_totals(),
  public.answer_reconnection(bigint, uuid[]), public.my_connections(), public.places_left(bigint)
from public, anon, authenticated;
grant execute on function private.stage_places_left(bigint), public.places_left(bigint) to anon, authenticated;
grant execute on function
  private.can_see_name(uuid), private.hosts_plan(bigint),
  private.confirm_places(bigint[]), private.join_waitlist(bigint), private.leave_stage(bigint), private.demand_totals(),
  private.answer_reconnection(bigint, uuid[]), private.my_connections(),
  public.confirm_places(bigint[]), public.join_waitlist(bigint), public.leave_stage(bigint), public.demand_totals(),
  public.answer_reconnection(bigint, uuid[]), public.my_connections()
to authenticated;

-- Row security. Places are written only through the functions above.
alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.stages enable row level security;
alter table public.places enable row level security;
alter table public.demand enable row level security;
alter table private.reconnection_answers enable row level security;
alter table private.reconnection_choices enable row level security;

revoke all on public.profiles, public.plans, public.stages, public.places, public.demand from anon, authenticated;
grant select on public.plans, public.stages to anon, authenticated;
grant select, insert (id, first_name), update (first_name) on public.profiles to authenticated;
grant insert (host_id, title, summary, interest, locality, format), update (title, summary, cancelled_at) on public.plans to authenticated;
grant insert (plan_id, position, title, starts_at, ends_at, venue, cost_kind, amount_rupees, capacity) on public.stages to authenticated;
grant select on public.places to authenticated;
grant select, delete, insert (interest, locality, slot, member_id) on public.demand to authenticated;

create policy "Members see themselves and people they share a plan with" on public.profiles for select to authenticated
  using ((select auth.uid()) = id or private.can_see_name(id));
create policy "Members create their own profile" on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id);
create policy "Members rename themselves" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "Anyone sees open plans" on public.plans for select to anon using (cancelled_at is null);
create policy "Members see open plans and their own" on public.plans for select to authenticated
  using (cancelled_at is null or (select auth.uid()) = host_id);
create policy "Members host as themselves" on public.plans for insert to authenticated
  with check ((select auth.uid()) = host_id);
create policy "Hosts edit their own plans" on public.plans for update to authenticated
  using ((select auth.uid()) = host_id) with check ((select auth.uid()) = host_id);

create policy "Parts are as visible as their plan" on public.stages for select to anon, authenticated
  using (exists (select 1 from public.plans where plans.id = stages.plan_id));
create policy "Hosts add future parts to their own plans" on public.stages for insert to authenticated
  with check (starts_at > now() and private.hosts_plan(plan_id));

create policy "Members see their own places" on public.places for select to authenticated
  using ((select auth.uid()) = member_id);

create policy "Members see their own requests" on public.demand for select to authenticated
  using ((select auth.uid()) = member_id);
create policy "Members ask as themselves" on public.demand for insert to authenticated
  with check ((select auth.uid()) = member_id);
create policy "Members withdraw their own requests" on public.demand for delete to authenticated
  using ((select auth.uid()) = member_id);
