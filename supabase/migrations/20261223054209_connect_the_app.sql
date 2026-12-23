-- Everything the screens need to run on the database: registering, publishing, saving, visits,
-- circles, offers that expire, and deleting an account.

-- Outings are places to go alone. The team curates them, so the app can only read them.
create table public.outings (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{1,60}$'),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  summary text not null check (char_length(summary) <= 400),
  interest public.interest not null,
  locality public.locality not null,
  scene text check (scene in ('coffee', 'thali', 'wall', 'puzzle')),
  best_from time not null,
  best_to time not null,
  minutes smallint not null check (minutes between 5 and 600),
  cost_kind public.cost_kind not null,
  amount_rupees integer not null default 0,
  good_for text not null,
  tip text not null,
  position smallint not null default 0,
  check (best_to > best_from),
  check ((cost_kind = 'free' and amount_rupees = 0) or (cost_kind <> 'free' and amount_rupees between 1 and 2000))
);

create table public.visits (
  member_id uuid not null references public.profiles (id) on delete cascade,
  outing_id text not null references public.outings (id) on delete cascade,
  visited_on date not null default (now() at time zone 'Asia/Kolkata')::date,
  primary key (member_id, outing_id, visited_on)
);
create index visits_outing_id_idx on public.visits (outing_id);

create table public.saved_items (
  member_id uuid not null references public.profiles (id) on delete cascade,
  -- A plan’s number or an outing’s name
  item_id text not null check (char_length(item_id) between 1 and 61),
  saved_at timestamptz not null default now(),
  primary key (member_id, item_id)
);

create table private.circle_answers (
  plan_id bigint not null references public.plans (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  joined boolean not null,
  primary key (plan_id, member_id)
);
create index circle_answers_member_id_idx on private.circle_answers (member_id);

-- When the last part ends, so that finished plans can be left out quickly
alter table public.plans add column ends_at timestamptz not null;
create index plans_ends_at_idx on public.plans (ends_at) where cancelled_at is null;

alter table public.places add column offer_expires_at timestamptz;
alter table public.places add constraint offers_expire check ((status = 'offered') = (offer_expires_at is not null));
create index places_offers_idx on public.places (offer_expires_at) where status = 'offered';

-- Registering

create function private.register(p_first_name text, p_adult boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
  v_name text := btrim(coalesce(p_first_name, ''));
begin
  if char_length(v_name) not between 1 and 40 then
    raise exception 'Enter a first name of up to 40 characters.' using errcode = '22023';
  end if;
  if p_adult is not true then
    raise exception 'familr is for people aged 18 and over.' using errcode = '22023';
  end if;
  insert into public.profiles (id, first_name) values (v_member, v_name)
  on conflict (id) do update set first_name = excluded.first_name;
end $$;

-- Publishing and cancelling

create function private.publish_plan(p_plan jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
  v_plan_id bigint;
  v_title text := btrim(coalesce(p_plan ->> 'title', ''));
  v_starts timestamptz;
  v_ends timestamptz;
  v_previous_end timestamptz;
  v_stage record;
begin
  -- One publish at a time for each host, so a double press can’t create two plans
  perform 1 from public.profiles where id = v_member for update;
  if not found then raise exception 'Add your first name to continue.' using errcode = '22023'; end if;
  if jsonb_typeof(p_plan -> 'stages') is distinct from 'array' or jsonb_array_length(p_plan -> 'stages') not between 1 and 3 then
    raise exception 'A plan has one to three parts.' using errcode = '22023';
  end if;
  select min(s.starts_at), max(s.ends_at) into v_starts, v_ends
  from jsonb_to_recordset(p_plan -> 'stages') as s (starts_at timestamptz, ends_at timestamptz);
  if exists (
    select 1 from public.plans join public.stages on stages.plan_id = plans.id
    where plans.host_id = v_member and plans.cancelled_at is null and plans.title = v_title and stages.starts_at = v_starts
  ) then
    raise exception 'You’ve already published this plan.' using errcode = '22023';
  end if;
  if (select count(*) from public.plans where host_id = v_member and cancelled_at is null and ends_at > now()) >= 10 then
    raise exception 'You already have 10 plans coming up. Cancel one before adding another.' using errcode = '22023';
  end if;

  insert into public.plans (host_id, title, interest, locality, format, ends_at)
  values (v_member, v_title, (p_plan ->> 'interest')::public.interest, (p_plan ->> 'locality')::public.locality,
    (p_plan ->> 'format')::public.plan_format, v_ends)
  returning id into v_plan_id;

  for v_stage in
    select s.*, row_number() over () as position
    from jsonb_to_recordset(p_plan -> 'stages') as s (
      title text, starts_at timestamptz, ends_at timestamptz, venue text, cost_kind public.cost_kind, amount_rupees integer, capacity smallint
    )
  loop
    if v_stage.starts_at <= now() then
      raise exception 'Choose a start time that hasn’t passed.' using errcode = '22023';
    end if;
    if v_stage.starts_at > now() + interval '29 days' then
      raise exception 'Choose a date in the next four weeks.' using errcode = '22023';
    end if;
    if v_stage.ends_at > v_stage.starts_at + interval '24 hours' then
      raise exception 'A part can last up to a day.' using errcode = '22023';
    end if;
    if v_stage.starts_at < v_previous_end then
      raise exception 'Start this after the first part ends.' using errcode = '22023';
    end if;
    v_previous_end := v_stage.ends_at;
    insert into public.stages (plan_id, position, title, starts_at, ends_at, venue, cost_kind, amount_rupees, capacity)
    values (v_plan_id, v_stage.position, btrim(v_stage.title), v_stage.starts_at, v_stage.ends_at, btrim(v_stage.venue),
      v_stage.cost_kind, coalesce(v_stage.amount_rupees, 0), v_stage.capacity);
  end loop;
  return v_plan_id;
end $$;

create function private.cancel_plan(p_plan_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
begin
  perform 1 from public.plans where id = p_plan_id and host_id = v_member for update;
  if not found then raise exception 'You can only cancel your own plans.' using errcode = '22023'; end if;
  if exists (select 1 from public.stages where plan_id = p_plan_id and starts_at <= now()) then
    raise exception 'This plan has already started.' using errcode = '22023';
  end if;
  update public.plans set cancelled_at = now() where id = p_plan_id and cancelled_at is null;
end $$;

-- Offers. A free place goes to whoever has waited longest, and moves on if they don’t answer.

create function private.offer_free_places(p_stage public.stages) returns void
language sql security definer set search_path = '' as $$
  update public.places
  set status = 'offered', offer_expires_at = least(now() + interval '12 hours', p_stage.starts_at)
  where stage_id = p_stage.id and member_id in (
    select member_id from public.places
    where stage_id = p_stage.id and status = 'waitlisted'
    order by requested_at limit greatest(0, private.places_left(p_stage))
  );
$$;

create or replace function private.confirm_places(p_stage_ids bigint[]) returns void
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
      raise exception '% is full, so nothing was booked. You can join its waitlist.', v_stage.title using errcode = 'P0001';
    end if;
    insert into public.places (stage_id, member_id, status) values (v_id, v_member, 'confirmed')
    on conflict (stage_id, member_id) do update set status = 'confirmed', offer_expires_at = null;
  end loop;
end $$;

create or replace function private.leave_stage(p_stage_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
  v_stage public.stages := private.lock_open_stage(p_stage_id);
begin
  if exists (select 1 from public.plans where id = v_stage.plan_id and host_id = v_member) then
    raise exception 'You’re hosting this, so cancel the plan instead.' using errcode = '22023';
  end if;
  update public.places set status = 'cancelled', offer_expires_at = null
  where stage_id = p_stage_id and member_id = v_member and status <> 'cancelled';
  if found then perform private.offer_free_places(v_stage); end if;
end $$;

/** Called whenever a member opens the app, so an unanswered offer never holds a place for long. */
create function private.pass_on_expired_offers() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_stage public.stages;
begin
  perform private.member_id();
  for v_stage in
    select stages.* from public.stages
    where starts_at > now()
      and id in (select stage_id from public.places where status = 'offered' and offer_expires_at <= now())
    order by id for update skip locked
  loop
    update public.places set status = 'cancelled', offer_expires_at = null
    where stage_id = v_stage.id and status = 'offered' and offer_expires_at <= now();
    perform private.offer_free_places(v_stage);
  end loop;
end $$;

-- Who can see what

/** Members see the first names of hosts, and of people they share a plan with. */
create or replace function private.can_see_name(p_profile_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.plans where host_id = p_profile_id and cancelled_at is null)
    or exists (
      select 1
      from public.places mine
      join public.stages my_stage on my_stage.id = mine.stage_id
      join public.stages their_stage on their_stage.plan_id = my_stage.plan_id
      join public.places theirs on theirs.stage_id = their_stage.id
      where mine.member_id = (select auth.uid()) and mine.status = 'confirmed'
        and theirs.member_id = p_profile_id and theirs.status = 'confirmed'
    );
$$;

create function private.is_involved(p_plan_id bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.places join public.stages on stages.id = places.stage_id
    where stages.plan_id = p_plan_id and places.member_id = (select auth.uid()) and places.status <> 'cancelled'
  );
$$;

/** The other people in each plan where the caller has a place. */
create function private.my_plan_people() returns table (plan_id bigint, member_id uuid, first_name text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
begin
  return query
    select distinct stages.plan_id, profiles.id, profiles.first_name
    from public.places
    join public.stages on stages.id = places.stage_id
    join public.profiles on profiles.id = places.member_id
    where places.status = 'confirmed' and places.member_id <> v_member
      and stages.plan_id in (
        select my_stage.plan_id from public.places mine join public.stages my_stage on my_stage.id = mine.stage_id
        where mine.member_id = v_member and mine.status = 'confirmed'
      );
end $$;

-- Reconnecting. This replaces my_connections, and still never reveals a one-sided choice.
drop function public.my_connections();
drop function private.my_connections();

create function private.is_mutual(p_plan_id bigint, p_one uuid, p_other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.reconnection_choices where plan_id = p_plan_id and chooser_id = p_one and chosen_id = p_other)
    and exists (select 1 from private.reconnection_choices where plan_id = p_plan_id and chooser_id = p_other and chosen_id = p_one);
$$;

/** One row for each match, or one row without a person when there is none yet. */
create function private.my_reconnections()
returns table (plan_id bigint, skipped boolean, joined_circle boolean, person_id uuid, first_name text, person_joined_circle boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
begin
  return query
    select answers.plan_id,
      not exists (select 1 from private.reconnection_choices c where c.plan_id = answers.plan_id and c.chooser_id = v_member),
      mine.joined, profiles.id, profiles.first_name,
      -- Only people who joined the circle can see who else is in it
      coalesce(mine.joined and theirs.joined, false)
    from private.reconnection_answers answers
    left join private.circle_answers mine on mine.plan_id = answers.plan_id and mine.member_id = v_member
    left join private.reconnection_choices chosen
      on chosen.plan_id = answers.plan_id and chosen.chooser_id = v_member
      and private.is_mutual(answers.plan_id, v_member, chosen.chosen_id)
    left join public.profiles on profiles.id = chosen.chosen_id
    left join private.circle_answers theirs on theirs.plan_id = answers.plan_id and theirs.member_id = chosen.chosen_id
    where answers.member_id = v_member
    order by answers.plan_id, profiles.first_name;
end $$;

create function private.answer_circle(p_plan_id bigint, p_join boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
begin
  if not exists (
    select 1 from private.reconnection_choices c
    where c.plan_id = p_plan_id and c.chooser_id = v_member and private.is_mutual(p_plan_id, v_member, c.chosen_id)
  ) then
    raise exception 'A circle starts with at least one mutual connection.' using errcode = '22023';
  end if;
  insert into private.circle_answers (plan_id, member_id, joined) values (p_plan_id, v_member, coalesce(p_join, false))
  on conflict (plan_id, member_id) do update set joined = excluded.joined;
end $$;

/** Removes the person and everything they added. Places they held go to people who are waiting. */
create function private.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
  v_stage public.stages;
begin
  for v_stage in
    select stages.* from public.stages
    where starts_at > now() and id in (select stage_id from public.places where member_id = v_member and status in ('confirmed', 'offered'))
    order by id for update
  loop
    delete from public.places where stage_id = v_stage.id and member_id = v_member;
    perform private.offer_free_places(v_stage);
  end loop;
  delete from auth.users where id = v_member;
end $$;

-- What the app can call

/** Read by the data API as an extra column on a part: how many places are left, never who has them. */
drop function public.places_left(bigint);
create function public.places_left(public.stages) returns integer
language sql stable security invoker set search_path = '' as $$ select private.stage_places_left($1.id) $$;

create function public.register(first_name text, adult boolean) returns void language sql security invoker set search_path = '' as $$ select private.register(first_name, adult) $$;
create function public.publish_plan(plan jsonb) returns bigint language sql security invoker set search_path = '' as $$ select private.publish_plan(plan) $$;
create function public.cancel_plan(plan_id bigint) returns void language sql security invoker set search_path = '' as $$ select private.cancel_plan(plan_id) $$;
create function public.pass_on_expired_offers() returns void language sql security invoker set search_path = '' as $$ select private.pass_on_expired_offers() $$;
create function public.my_plan_people() returns table (plan_id bigint, member_id uuid, first_name text) language sql stable security invoker set search_path = '' as $$ select * from private.my_plan_people() $$;
create function public.my_reconnections() returns table (plan_id bigint, skipped boolean, joined_circle boolean, person_id uuid, first_name text, person_joined_circle boolean) language sql stable security invoker set search_path = '' as $$ select * from private.my_reconnections() $$;
create function public.answer_circle(plan_id bigint, joining boolean) returns void language sql security invoker set search_path = '' as $$ select private.answer_circle(plan_id, joining) $$;
create function public.delete_account() returns void language sql security invoker set search_path = '' as $$ select private.delete_account() $$;

revoke execute on function
  private.register(text, boolean), private.publish_plan(jsonb), private.cancel_plan(bigint), private.offer_free_places(public.stages),
  private.pass_on_expired_offers(), private.is_involved(bigint), private.my_plan_people(), private.is_mutual(bigint, uuid, uuid),
  private.my_reconnections(), private.answer_circle(bigint, boolean), private.delete_account(),
  public.places_left(public.stages), public.register(text, boolean), public.publish_plan(jsonb), public.cancel_plan(bigint),
  public.pass_on_expired_offers(), public.my_plan_people(), public.my_reconnections(), public.answer_circle(bigint, boolean),
  public.delete_account()
from public, anon, authenticated;
grant execute on function public.places_left(public.stages) to anon, authenticated;
grant execute on function
  private.register(text, boolean), private.publish_plan(jsonb), private.cancel_plan(bigint), private.pass_on_expired_offers(),
  private.is_involved(bigint), private.my_plan_people(), private.my_reconnections(), private.answer_circle(bigint, boolean), private.delete_account(),
  public.register(text, boolean), public.publish_plan(jsonb), public.cancel_plan(bigint), public.pass_on_expired_offers(),
  public.my_plan_people(), public.my_reconnections(), public.answer_circle(bigint, boolean), public.delete_account()
to authenticated;

-- Plans, parts and profiles are now written only through the functions above.
revoke insert, update on public.plans, public.stages, public.profiles from authenticated;
revoke insert (id, first_name), update (first_name) on public.profiles from authenticated;
revoke insert (host_id, title, summary, interest, locality, format), update (title, summary, cancelled_at) on public.plans from authenticated;
revoke insert (plan_id, position, title, starts_at, ends_at, venue, cost_kind, amount_rupees, capacity) on public.stages from authenticated;
drop policy "Members create their own profile" on public.profiles;
drop policy "Members rename themselves" on public.profiles;
drop policy "Members host as themselves" on public.plans;
drop policy "Hosts edit their own plans" on public.plans;
drop policy "Hosts add future parts to their own plans" on public.stages;
drop function private.hosts_plan(bigint);

-- Someone with a place still sees a cancelled plan, so they know not to turn up.
drop policy "Members see open plans and their own" on public.plans;
create policy "Members see open plans and ones they are part of" on public.plans for select to authenticated
  using (cancelled_at is null or private.is_involved(id));

alter table public.outings enable row level security;
alter table public.visits enable row level security;
alter table public.saved_items enable row level security;
alter table private.circle_answers enable row level security;
revoke all on public.outings, public.visits, public.saved_items from anon, authenticated;
grant select on public.outings to anon, authenticated;
grant select, insert (member_id, outing_id) on public.visits to authenticated;
grant select, delete, insert (member_id, item_id) on public.saved_items to authenticated;

create policy "Anyone sees outings" on public.outings for select to anon, authenticated using (true);
create policy "Members see their own visits" on public.visits for select to authenticated using ((select auth.uid()) = member_id);
create policy "Members add their own visits" on public.visits for insert to authenticated with check ((select auth.uid()) = member_id);
create policy "Members see what they saved" on public.saved_items for select to authenticated using ((select auth.uid()) = member_id);
create policy "Members save for themselves" on public.saved_items for insert to authenticated with check ((select auth.uid()) = member_id);
create policy "Members remove what they saved" on public.saved_items for delete to authenticated using ((select auth.uid()) = member_id);
