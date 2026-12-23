-- The rest of the product note: communities, conversations, circles, City Buddy, rewards, creators and safety.
-- Every table here is private. The app reads through social() and writes through act(), and nothing else.
-- Numbers marked “assumption” are defaults to be confirmed. The demo’s copy is RULES in lib/domain/social-types.ts.

create type public.review_status as enum ('pending', 'approved', 'declined');

-- The team

/** Added by hand in the database. Nobody can become staff through the app. */
create table private.staff (member_id uuid primary key references public.profiles (id) on delete cascade);

create table private.switches (name text primary key, is_on boolean not null);
-- Stays off until payments, refunds and commission are decided
insert into private.switches values ('paid_experiences', false);

create table private.decisions (
  id bigint generated always as identity primary key,
  item text not null, item_id text not null, decision text not null,
  -- Kept without the names if either person leaves
  decided_by uuid references public.profiles (id) on delete set null,
  about_id uuid references public.profiles (id) on delete set null,
  decided_at timestamptz not null default now()
);
create index decisions_about_id_idx on private.decisions (about_id);
create index decisions_decided_by_idx on private.decisions (decided_by);

-- Communities

create table private.communities (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 3 and 60),
  about text not null check (char_length(about) between 1 and 200),
  interest public.interest,
  locality public.locality,
  status public.review_status not null default 'pending',
  proposed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index communities_proposed_by_idx on private.communities (proposed_by);
create unique index communities_name_idx on private.communities (lower(name)) where status <> 'declined';
insert into private.communities (name, about, interest, status) values
  ('New to Bengaluru', 'Practical questions from people who moved recently, and answers from people who did it before.', null, 'approved'),
  ('Badminton, any level', 'Courts, partners and games across the city.', 'badminton', 'approved'),
  ('Food from home', 'Where to find the food you grew up with, and local things worth trying.', 'food', 'approved'),
  ('Walks and parks', 'Green routes, early starts and quiet corners.', 'walks', 'approved'),
  ('Board games', 'Regular tables, new games and people to play with.', 'games', 'approved');

create table private.community_members (
  community_id bigint not null references private.communities (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  primary key (community_id, member_id)
);
create index community_members_member_id_idx on private.community_members (member_id);

create table private.posts (
  id bigint generated always as identity primary key,
  community_id bigint not null references private.communities (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('question', 'recommendation', 'request', 'appreciation')),
  body text not null check (char_length(body) between 1 and 1000),
  anonymous boolean not null,
  created_at timestamptz not null default now(),
  hidden_at timestamptz
);
create index posts_community_id_idx on private.posts (community_id, created_at desc);
create index posts_author_id_idx on private.posts (author_id, created_at);

create table private.replies (
  id bigint generated always as identity primary key,
  post_id bigint not null references private.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  helpful_at timestamptz,
  hidden_at timestamptz
);
create index replies_post_id_idx on private.replies (post_id, created_at);
create index replies_author_id_idx on private.replies (author_id, created_at);

-- Circles. These replace circle_answers, which only knew one circle for each plan.

drop function public.answer_circle(bigint, boolean);
drop function private.answer_circle(bigint, boolean);
drop function public.my_reconnections();
drop function private.my_reconnections();
drop table private.circle_answers;

create table private.circles (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 60),
  -- The plan these people met at, if it began there
  plan_id bigint unique references public.plans (id) on delete set null,
  started_by uuid references public.profiles (id) on delete set null,
  challenge_on date,
  created_at timestamptz not null default now()
);
create index circles_started_by_idx on private.circles (started_by);

create table private.circle_members (
  circle_id bigint not null references private.circles (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  status text not null check (status in ('invited', 'joined', 'declined')),
  primary key (circle_id, member_id)
);
create index circle_members_member_id_idx on private.circle_members (member_id);

-- A plan can be for one circle only. If the circle goes, so do its private plans.
alter table public.plans add column circle_id bigint references private.circles (id) on delete cascade;
create index plans_circle_id_idx on public.plans (circle_id);
alter table public.plans add column free_places smallint not null default 0 check (free_places between 0 and 5);
alter table public.places
  add column is_free_place boolean not null default false,
  add column absent_at timestamptz,
  add column disputed_at timestamptz;

alter table public.stages drop constraint stages_check1;
alter table public.stages add constraint stages_cost check (
  (cost_kind = 'free' and amount_rupees = 0)
  or (cost_kind in ('share', 'venue') and amount_rupees between 1 and 2000)
  or (cost_kind = 'price' and amount_rupees between 1 and 5000)
);

-- Conversations. `thread` is plan-7, circle-3, buddy-4, or direct-<lower id>-<higher id>.

create table private.messages (
  id bigint generated always as identity primary key,
  thread text not null check (thread ~ '^(plan|circle|buddy)-\d+$|^direct-'),
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  hidden_at timestamptz
);
create index messages_thread_idx on private.messages (thread, created_at desc);
create index messages_author_id_idx on private.messages (author_id, created_at);

create table private.reads (
  member_id uuid not null references public.profiles (id) on delete cascade,
  thread text not null,
  read_at timestamptz not null default now(),
  primary key (member_id, thread)
);

create table private.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_id_idx on private.blocks (blocked_id);

-- Safety

create table private.reports (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('post', 'reply', 'message', 'plan', 'person', 'absence')),
  target text not null,
  reporter_id uuid references public.profiles (id) on delete set null,
  about_id uuid references public.profiles (id) on delete set null,
  reason text not null check (reason in ('unsafe', 'harassment', 'selling', 'false', 'other')),
  details text not null default '' check (char_length(details) <= 1000),
  -- What it said at the time, in case it is removed
  snapshot text not null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (reporter_id, kind, target)
);
create index reports_about_id_idx on private.reports (about_id);
create index reports_open_idx on private.reports (created_at) where decided_at is null;

create table private.standings (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.profiles (id) on delete cascade,
  level text not null check (level in ('warning', 'pause')),
  reason text not null,
  until timestamptz,
  created_at timestamptz not null default now(),
  appeal text not null default 'none' check (appeal in ('none', 'open', 'upheld', 'lifted')),
  appeal_text text check (char_length(appeal_text) <= 1000)
);
create index standings_member_id_idx on private.standings (member_id);

-- City Buddy

create table private.buddies (
  member_id uuid primary key references public.profiles (id) on delete cascade,
  status public.review_status not null default 'pending',
  paused boolean not null default false,
  topics text[] not null check (cardinality(topics) between 1 and 6),
  localities public.locality[] not null check (cardinality(localities) between 1 and 5),
  slots public.slot[] not null check (cardinality(slots) between 1 and 3),
  about text not null check (char_length(about) between 1 and 300),
  applied_at timestamptz not null default now()
);

create table private.buddy_requests (
  id bigint generated always as identity primary key,
  asker_id uuid not null references public.profiles (id) on delete cascade,
  buddy_id uuid references public.profiles (id) on delete set null,
  topic text not null check (topic in ('everyday', 'transport', 'food', 'first-activity', 'family', 'local')),
  locality public.locality not null,
  slot public.slot not null,
  details text not null check (char_length(details) between 1 and 500),
  status text not null default 'open' check (status in ('open', 'offered', 'matched', 'resolved', 'ended', 'expired', 'withdrawn')),
  created_at timestamptz not null default now(),
  changed_at timestamptz not null default now()
);
create index buddy_requests_asker_id_idx on private.buddy_requests (asker_id);
create index buddy_requests_buddy_id_idx on private.buddy_requests (buddy_id);
create index buddy_requests_open_idx on private.buddy_requests (created_at) where status = 'open';

/** Buddies who already offered and weren’t chosen, or were tried once */
create table private.buddy_tried (
  request_id bigint not null references private.buddy_requests (id) on delete cascade,
  buddy_id uuid not null references public.profiles (id) on delete cascade,
  primary key (request_id, buddy_id)
);
create index buddy_tried_buddy_id_idx on private.buddy_tried (buddy_id);

-- After a plan

create table private.notes (
  id bigint generated always as identity primary key,
  plan_id bigint not null references public.plans (id) on delete cascade,
  kind text not null check (kind in ('appreciation', 'feedback')),
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 400),
  created_at timestamptz not null default now(),
  unique (plan_id, kind, from_id, to_id)
);
create index notes_from_id_idx on private.notes (from_id);
create index notes_to_id_idx on private.notes (to_id);

-- What a member chooses for themselves

create table private.settings (
  member_id uuid primary key references public.profiles (id) on delete cascade,
  about text not null default '' check (char_length(about) <= 80),
  suggestions boolean not null default true,
  motivation text not null default 'experiences' check (motivation in ('experiences', 'recognition', 'impact')),
  challenge text check (challenge in ('regular', 'together', 'helpful')),
  challenge_on date
);

create table private.intentions (
  member_id uuid not null references public.profiles (id) on delete cascade,
  outing_id text not null references public.outings (id) on delete cascade,
  on_date date not null,
  primary key (member_id, outing_id, on_date)
);
create index intentions_outing_id_idx on private.intentions (outing_id);

-- Rewards. XP stays for good. Credits are spent oldest first and expire.

create table private.awards (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('took-part', 'solo', 'milestone', 'hosted', 'helped', 'buddied', 'sponsored')),
  -- What it was for, so nothing counts twice
  ref text not null,
  xp integer not null check (xp >= 0),
  credits integer not null check (credits >= 0),
  credits_left integer not null check (credits_left between 0 and credits),
  awarded_on date not null default (now() at time zone 'Asia/Kolkata')::date,
  expires_on date,
  unique (member_id, kind, ref)
);

create table private.benefits (
  id bigint generated always as identity primary key,
  partner text not null, title text not null, detail text not null,
  credits integer not null check (credits > 0),
  stock integer not null check (stock >= 0),
  ends_on date not null
);

create table private.redemptions (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.profiles (id) on delete cascade,
  benefit_id bigint not null references private.benefits (id),
  code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  from_pool boolean not null,
  redeemed_at timestamptz not null default now()
);
create index redemptions_member_id_idx on private.redemptions (member_id);
create index redemptions_benefit_id_idx on private.redemptions (benefit_id);

/** Pay It Forward: gifts are positive, benefits given to new members are negative */
create table private.pool (
  id bigint generated always as identity primary key,
  credits integer not null check (credits <> 0),
  member_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index pool_member_id_idx on private.pool (member_id);

create table private.creators (
  member_id uuid primary key references public.profiles (id) on delete cascade,
  status public.review_status not null default 'pending',
  skill text not null check (char_length(skill) between 1 and 60),
  about text not null check (char_length(about) between 1 and 500),
  applied_at timestamptz not null default now()
);

/** How often each member has asked the AI companion today. What they wrote isn’t kept. */
create table private.companion_uses (
  member_id uuid not null references public.profiles (id) on delete cascade,
  used_on date not null,
  times integer not null,
  primary key (member_id, used_on)
);

-- Helpers

create function private.today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Kolkata')::date $$;
create function private.is_staff(p_member uuid) returns boolean language sql stable set search_path = '' as $$ select exists (select 1 from private.staff where member_id = p_member) $$;
create function private.is_blocked(p_one uuid, p_other uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from private.blocks where (blocker_id, blocked_id) in ((p_one, p_other), (p_other, p_one)));
$$;
create function private.in_circle(p_circle_id bigint, p_member uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.circle_members where circle_id = p_circle_id and member_id = p_member and status = 'joined');
$$;
/** For row security: only ever about the caller */
create function private.am_in_circle(p_circle_id bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select private.in_circle(p_circle_id, (select auth.uid()));
$$;
create function private.name_of(p_member uuid) returns text language sql stable set search_path = '' as $$ select first_name from public.profiles where id = p_member $$;

create function private.text_field(p jsonb, p_key text, p_max integer, p_required boolean default true) returns text
language plpgsql immutable set search_path = '' as $$
declare
  v text := btrim(coalesce(p ->> p_key, ''));
begin
  if p_required and v = '' then raise exception 'Write something first.' using errcode = '22023'; end if;
  if char_length(v) > p_max then raise exception 'Keep it under % characters.', p_max using errcode = '22023'; end if;
  return v;
end $$;

create function private.check_standing(p_member uuid) returns void language plpgsql stable set search_path = '' as $$
begin
  if exists (select 1 from private.standings where member_id = p_member and level = 'pause' and until > now() and appeal <> 'lifted') then
    raise exception 'Your account is paused, so this isn’t available. You can appeal from My Journey.' using errcode = '22023';
  end if;
end $$;

create function private.slow_down(p_member uuid) returns void language plpgsql stable set search_path = '' as $$
begin
  if (select count(*) from private.messages where author_id = p_member and created_at > now() - interval '1 minute')
    + (select count(*) from private.posts where author_id = p_member and created_at > now() - interval '1 minute')
    + (select count(*) from private.replies where author_id = p_member and created_at > now() - interval '1 minute') >= 15 then
    raise exception 'That’s a lot at once. Wait a minute, then try again.' using errcode = '22023';
  end if;
end $$;

-- Someone marked absent didn’t take part, unless they say they did.
create or replace function private.attended(p_plan_id bigint, p_member_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.places
    join public.stages on stages.id = places.stage_id
    join public.plans on plans.id = stages.plan_id
    where stages.plan_id = p_plan_id and places.member_id = p_member_id
      and places.status = 'confirmed' and stages.ends_at <= now() and plans.cancelled_at is null
      and (places.absent_at is null or places.disputed_at is not null)
  );
$$;

/** Everyone who chose this member back, at any plan, and hasn’t been blocked since */
create function private.mutuals(p_member uuid) returns setof uuid language sql stable set search_path = '' as $$
  select distinct mine.chosen_id
  from private.reconnection_choices mine
  join private.reconnection_choices theirs
    on theirs.plan_id = mine.plan_id and theirs.chooser_id = mine.chosen_id and theirs.chosen_id = mine.chooser_id
  where mine.chooser_id = p_member and not private.is_blocked(p_member, mine.chosen_id);
$$;

create function private.contributions(p_member uuid) returns integer language sql stable set search_path = '' as $$
  select count(*)::integer from private.awards where member_id = p_member and kind in ('hosted', 'helped', 'buddied', 'sponsored');
$$;

-- Joining plans: circle plans are for the circle, and a block works both ways

create function private.check_welcome(p_plan_id bigint, p_member uuid) returns void language plpgsql stable set search_path = '' as $$
declare
  v_plan public.plans;
begin
  select * into v_plan from public.plans where id = p_plan_id;
  if v_plan.circle_id is not null and not private.in_circle(v_plan.circle_id, p_member) then
    raise exception 'We couldn’t find that plan.' using errcode = 'P0002';
  end if;
  if private.is_blocked(v_plan.host_id, p_member) then
    raise exception 'This plan isn’t open to you.' using errcode = '22023';
  end if;
end $$;

drop function public.confirm_places(bigint[]);
drop function private.confirm_places(bigint[]);
create function private.confirm_places(p_stage_ids bigint[], p_free boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
  v_id bigint;
  v_stage public.stages;
  v_free integer;
begin
  if coalesce(cardinality(p_stage_ids), 0) = 0 then
    raise exception 'Choose at least one part to join.' using errcode = '22023';
  end if;
  -- Always lock in the same order, so two people joining both parts can’t block each other.
  for v_id in select distinct unnest(p_stage_ids) order by 1 loop
    v_stage := private.lock_open_stage(v_id);
    perform private.check_welcome(v_stage.plan_id, v_member);
    continue when exists (
      select 1 from public.places where stage_id = v_id and member_id = v_member and status = 'confirmed'
    );
    if private.places_left(v_stage, v_member) <= 0 then
      raise exception '% is full, so nothing was booked. You can join its waitlist.', v_stage.title using errcode = 'P0001';
    end if;
    if p_free then
      select free_places into v_free from public.plans where id = v_stage.plan_id;
      if v_free <= (select count(*) from public.places where stage_id = v_id and status = 'confirmed' and is_free_place) then
        raise exception 'The free places are taken.' using errcode = 'P0001';
      end if;
    end if;
    insert into public.places (stage_id, member_id, status, is_free_place) values (v_id, v_member, 'confirmed', p_free)
    on conflict (stage_id, member_id) do update set status = 'confirmed', offer_expires_at = null, is_free_place = excluded.is_free_place;
  end loop;
end $$;
create function public.confirm_places(stage_ids bigint[], free boolean default false) returns void
language sql security invoker set search_path = '' as $$ select private.confirm_places(stage_ids, free) $$;

create or replace function private.join_waitlist(p_stage_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
  v_stage public.stages := private.lock_open_stage(p_stage_id);
  v_status public.place_status;
begin
  perform private.check_welcome(v_stage.plan_id, v_member);
  select status into v_status from public.places where stage_id = p_stage_id and member_id = v_member;
  if v_status in ('waitlisted', 'offered', 'confirmed') then return; end if;
  if private.places_left(v_stage) > 0 then
    raise exception 'There are still places left, so you can join now.' using errcode = '22023';
  end if;
  insert into public.places (stage_id, member_id, status) values (p_stage_id, v_member, 'waitlisted')
  on conflict (stage_id, member_id) do update set status = 'waitlisted', requested_at = clock_timestamp();
end $$;

/** Null for a circle’s plan when the caller isn’t in the circle */
create or replace function private.stage_places_left(p_stage_id bigint) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0, private.places_left(stages)) from public.stages join public.plans on plans.id = stages.plan_id
  where stages.id = p_stage_id and (plans.circle_id is null or private.in_circle(plans.circle_id, (select auth.uid())));
$$;
create function private.free_places_left(p_plan_id bigint) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0, plans.free_places - (
    select count(distinct places.member_id)::integer from public.places join public.stages on stages.id = places.stage_id
    where stages.plan_id = plans.id and places.status = 'confirmed' and places.is_free_place
  )) from public.plans where plans.id = p_plan_id;
$$;
create function public.free_places_left(public.plans) returns integer
language sql stable security invoker set search_path = '' as $$ select private.free_places_left($1.id) $$;

drop policy "Anyone sees open plans" on public.plans;
create policy "Anyone sees open plans" on public.plans for select to anon using (cancelled_at is null and circle_id is null);
drop policy "Members see open plans and ones they are part of" on public.plans;
create policy "Members see open plans, circle plans and their own" on public.plans for select to authenticated
  using ((cancelled_at is null and (circle_id is null or private.am_in_circle(circle_id))) or private.is_involved(id));

-- Publishing, now with paid experiences, circle plans and weekly repeats

create function private.check_plan(p_plan jsonb, p_member uuid) returns void language plpgsql stable set search_path = '' as $$
declare
  v_paid boolean := p_plan ->> 'format' = 'paid';
begin
  perform private.check_standing(p_member);
  if p_plan ->> 'circle_id' is not null and not private.in_circle((p_plan ->> 'circle_id')::bigint, p_member) then
    raise exception 'Choose a circle you’re in.' using errcode = '22023';
  end if;
  if v_paid <> coalesce((select bool_and(stage ->> 'cost_kind' = 'price') from jsonb_array_elements(p_plan -> 'stages') stage), false)
    or (not v_paid and exists (select 1 from jsonb_array_elements(p_plan -> 'stages') stage where stage ->> 'cost_kind' = 'price')) then
    raise exception 'Only a paid experience has a price. Members can share actual costs.' using errcode = '22023';
  end if;
  if not v_paid then
    if coalesce((p_plan ->> 'free_places')::integer, 0) > 0 then raise exception 'Only a paid experience has free places to give.' using errcode = '22023'; end if;
    return;
  end if;
  if not exists (select 1 from private.creators where member_id = p_member and status = 'approved') then
    raise exception 'Paid experiences need a verified creator.' using errcode = '22023';
  end if;
  if not (select is_on from private.switches where name = 'paid_experiences') then
    raise exception 'Paid experiences aren’t open yet. We’ll let creators know.' using errcode = '22023';
  end if;
end $$;

create function private.publish_series(p_plan jsonb) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
  v_weeks integer := coalesce((p_plan ->> 'weeks')::integer, 1);
  v_id bigint;
  v_first bigint;
begin
  if v_weeks not between 1 and 4 then raise exception 'Repeat for up to four weeks.' using errcode = '22023'; end if;
  if jsonb_typeof(p_plan -> 'stages') = 'array' then perform private.check_plan(p_plan, v_member); end if;
  for v_week in 0 .. v_weeks - 1 loop
    v_id := private.publish_plan(case when v_week = 0 then p_plan else jsonb_set(p_plan, '{stages}', (
      select jsonb_agg(stage || jsonb_build_object(
        'starts_at', (stage ->> 'starts_at')::timestamptz + v_week * interval '7 days',
        'ends_at', (stage ->> 'ends_at')::timestamptz + v_week * interval '7 days') order by position)
      from jsonb_array_elements(p_plan -> 'stages') with ordinality as s (stage, position)
    )) end);
    update public.plans set circle_id = (p_plan ->> 'circle_id')::bigint, free_places = coalesce((p_plan ->> 'free_places')::smallint, 0) where id = v_id;
    v_first := coalesce(v_first, v_id);
  end loop;
  return v_first;
end $$;
create or replace function public.publish_plan(plan jsonb) returns bigint language sql security invoker set search_path = '' as $$ select private.publish_series(plan) $$;

/** One row for each match, or one row without a person when there is none yet. */
create function private.my_reconnections() returns table (plan_id bigint, skipped boolean, person_id uuid, first_name text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
begin
  return query
    select answers.plan_id,
      not exists (select 1 from private.reconnection_choices c where c.plan_id = answers.plan_id and c.chooser_id = v_member),
      profiles.id, profiles.first_name
    from private.reconnection_answers answers
    left join private.reconnection_choices chosen
      on chosen.plan_id = answers.plan_id and chosen.chooser_id = v_member
      and private.is_mutual(answers.plan_id, v_member, chosen.chosen_id) and not private.is_blocked(v_member, chosen.chosen_id)
    left join public.profiles on profiles.id = chosen.chosen_id
    where answers.member_id = v_member
    order by answers.plan_id, profiles.first_name;
end $$;
create function public.my_reconnections() returns table (plan_id bigint, skipped boolean, person_id uuid, first_name text)
language sql stable security invoker set search_path = '' as $$ select * from private.my_reconnections() $$;

-- Conversations

/** The app names a direct conversation after the other person. The database keeps one name for both. */
create function private.thread_of(p_member uuid, p_key text) returns text language plpgsql immutable set search_path = '' as $$
declare
  v_other uuid;
begin
  if p_key !~ '^direct-' then return p_key; end if;
  v_other := substr(p_key, 8)::uuid;
  return 'direct-' || least(p_member, v_other) || '-' || greatest(p_member, v_other);
exception when invalid_text_representation then
  return null;
end $$;

/** Every conversation this member is part of. Nothing else in the app decides who can talk to whom. */
create function private.my_threads(p_member uuid) returns table (key text, thread text) language sql stable set search_path = '' as $$
  select 'plan-' || plans.id, 'plan-' || plans.id from public.plans
    where plans.cancelled_at is null and plans.ends_at > now() - interval '7 days' and private.has_place(plans.id, p_member)
  union all
  select 'circle-' || circle_id, 'circle-' || circle_id from private.circle_members where member_id = p_member and status = 'joined'
  union all
  select 'buddy-' || id, 'buddy-' || id from private.buddy_requests
    where status = 'matched' and p_member in (asker_id, buddy_id) and not private.is_blocked(asker_id, buddy_id)
  union all
  select 'direct-' || other, private.thread_of(p_member, 'direct-' || other) from private.mutuals(p_member) other;
$$;

-- Rewards

create function private.give(p_member uuid, p_kind text, p_ref text, p_xp integer, p_credits integer) returns void
language sql set search_path = '' as $$
  insert into private.awards (member_id, kind, ref, xp, credits, credits_left, expires_on)
  -- Assumption: credits last 180 days
  values (p_member, p_kind, p_ref, p_xp, p_credits, p_credits, case when p_credits > 0 then private.today() + 180 end)
  on conflict (member_id, kind, ref) do nothing;
$$;

/** Turns what has happened into XP and credits, once each. */
create function private.settle(p_member uuid) returns void language plpgsql set search_path = '' as $$
declare
  v_row record;
  v_goal integer;
  v_done integer;
begin
  -- One at a time for each person, so the weekly limit holds
  perform 1 from public.profiles where id = p_member for update;

  insert into private.awards (member_id, kind, ref, xp, credits, credits_left)
  select p_member, 'solo', outing_id || '/' || visited_on, 5, 0, 0 from public.visits where member_id = p_member
  union all
  select distinct p_member, 'took-part', stages.plan_id::text, 10, 0, 0
  from public.places join public.stages on stages.id = places.stage_id join public.plans on plans.id = stages.plan_id
  where places.member_id = p_member and places.status = 'confirmed' and stages.ends_at <= now()
    and plans.host_id <> p_member and private.attended(plans.id, p_member)
  on conflict (member_id, kind, ref) do nothing;

  select count(*) into v_done from private.awards where member_id = p_member and kind = 'took-part';
  -- Assumption: taking part earns credits at these milestones only
  foreach v_goal in array array[1, 5, 10, 25, 50] loop
    if v_done >= v_goal then perform private.give(p_member, 'milestone', v_goal::text, 0, 10); end if;
  end loop;

  -- One contribution is one verified outcome for someone else. Each kind earns the same.
  for v_row in
    select 'hosted' as kind, plans.id::text as ref, plans.ends_at as at from public.plans
      where plans.host_id = p_member and plans.format <> 'paid' and plans.ends_at <= now()
        and exists (select 1 from public.places join public.stages on stages.id = places.stage_id
          where stages.plan_id = plans.id and places.member_id <> p_member and places.status = 'confirmed' and places.absent_at is null)
    union all
    -- A paid plan counts only when someone used a free place
    select 'sponsored', plans.id::text, plans.ends_at from public.plans
      where plans.host_id = p_member and plans.format = 'paid' and plans.ends_at <= now()
        and exists (select 1 from public.places join public.stages on stages.id = places.stage_id
          where stages.plan_id = plans.id and places.is_free_place and places.status = 'confirmed' and places.absent_at is null)
    union all
    -- The same person’s thanks count once a month, so two people can’t farm credits
    select 'helped', posts.author_id || to_char(min(replies.helpful_at), '/YYYY-MM'), min(replies.helpful_at)
      from private.replies join private.posts on posts.id = replies.post_id
      where replies.author_id = p_member and replies.helpful_at is not null
      group by posts.author_id, date_trunc('month', replies.helpful_at)
    union all
    select 'buddied', asker_id || to_char(min(changed_at), '/YYYY-MM'), min(changed_at)
      from private.buddy_requests where buddy_id = p_member and status = 'resolved'
      group by asker_id, date_trunc('month', changed_at)
    order by at
  loop
    continue when exists (select 1 from private.awards a where a.member_id = p_member and a.kind = v_row.kind and a.ref = v_row.ref);
    -- Assumption: three contributions a week earn credits, and later ones still earn XP
    perform private.give(p_member, v_row.kind, v_row.ref, 20, case when (
      select count(*) from private.awards a where a.member_id = p_member and a.credits > 0
        and a.kind <> 'milestone' and a.awarded_on >= date_trunc('week', private.today())::date
    ) < 3 then 10 else 0 end);
  end loop;
end $$;

create function private.spend(p_member uuid, p_credits integer) returns void language plpgsql set search_path = '' as $$
declare
  v_need integer := p_credits;
  v_row record;
begin
  perform 1 from public.profiles where id = p_member for update;
  for v_row in
    select id, credits_left from private.awards
    where member_id = p_member and credits_left > 0 and expires_on >= private.today() order by expires_on, id
  loop
    exit when v_need = 0;
    update private.awards set credits_left = credits_left - least(v_need, v_row.credits_left) where id = v_row.id;
    v_need := v_need - least(v_need, v_row.credits_left);
  end loop;
  if v_need > 0 then raise exception 'You don’t have enough credits for that yet.' using errcode = '22023'; end if;
end $$;

create function private.can_use_pool(p_member uuid) returns boolean language sql stable set search_path = '' as $$
  -- Assumption: gifts help people in their first 90 days, once every 30 days
  select exists (select 1 from public.profiles where id = p_member and created_at > now() - interval '90 days')
    and not exists (select 1 from private.redemptions where member_id = p_member and from_pool and redeemed_at > now() - interval '30 days');
$$;

-- Writing

create function private.act_community(me uuid, c jsonb) returns void language plpgsql set search_path = '' as $$
declare
  v_id bigint := (coalesce(c ->> 'communityId', c ->> 'postId', c ->> 'replyId', c ->> 'id'))::bigint;
  v_interest public.interest;
begin
  case c ->> 'type'
    when 'join-community' then
      insert into private.community_members select id, me from private.communities where id = v_id and status = 'approved' on conflict do nothing;
    when 'leave-community' then
      delete from private.community_members where community_id = v_id and member_id = me;
    when 'post' then
      if not exists (select 1 from private.community_members where community_id = v_id and member_id = me) then
        raise exception 'Join the community before you post.' using errcode = '22023';
      end if;
      if c ->> 'kind' = 'appreciation' and (c ->> 'anonymous')::boolean then
        raise exception 'A thank-you needs your name on it.' using errcode = '22023';
      end if;
      insert into private.posts (community_id, author_id, kind, body, anonymous)
      values (v_id, me, c ->> 'kind', private.text_field(c, 'body', 1000), (c ->> 'anonymous')::boolean);
    when 'reply' then
      if not exists (
        select 1 from private.posts join private.community_members using (community_id)
        where posts.id = v_id and posts.hidden_at is null and community_members.member_id = me and not private.is_blocked(me, posts.author_id)
      ) then raise exception 'Join the community before you reply.' using errcode = '22023'; end if;
      insert into private.replies (post_id, author_id, body) values (v_id, me, private.text_field(c, 'body', 1000));
    when 'remove' then
      if c ->> 'kind' = 'post' then delete from private.posts where id = v_id and author_id = me;
      else delete from private.replies where id = v_id and author_id = me;
      end if;
    when 'mark-helpful' then
      update private.replies set helpful_at = now() from private.posts
      where replies.id = v_id and posts.id = replies.post_id and posts.author_id = me and replies.author_id <> me and replies.helpful_at is null;
      if not found then raise exception 'Only the person who asked can mark an answer.' using errcode = '22023'; end if;
    when 'propose-community' then
      if (c ->> 'agree')::boolean is not true then
        raise exception 'Agree to look after the community first.' using errcode = '22023';
      end if;
      v_interest := (c ->> 'interest')::public.interest;
      -- Assumption: three contributions, or five people already asking for this
      if private.contributions(me) < 3 and (
        select count(distinct member_id) from public.demand where interest = v_interest and (c ->> 'locality' is null or locality = (c ->> 'locality')::public.locality)
      ) < 5 then
        raise exception 'You can suggest a community after three contributions, or when five people have asked for it.' using errcode = '22023';
      end if;
      if exists (select 1 from private.communities where proposed_by = me and status = 'pending') then
        raise exception 'We’re still looking at your last suggestion.' using errcode = '22023';
      end if;
      begin
        insert into private.communities (name, about, interest, locality, proposed_by)
        values (private.text_field(c, 'name', 60), private.text_field(c, 'about', 200), v_interest, (c ->> 'locality')::public.locality, me);
      exception
        when unique_violation then raise exception 'There’s already a community with that name.' using errcode = '22023';
        when check_violation then raise exception 'Give it a name of at least three characters.' using errcode = '22023';
      end;
  end case;
end $$;

create function private.act_circle(me uuid, c jsonb) returns void language plpgsql set search_path = '' as $$
declare
  v_plan bigint := (c ->> 'planId')::bigint;
  v_circle bigint := (c ->> 'circleId')::bigint;
  v_people uuid[];
  v_thread text;
begin
  case c ->> 'type'
    when 'say' then
      select thread into v_thread from private.my_threads(me) where key = c ->> 'key';
      if not found then raise exception 'This conversation isn’t open to you.' using errcode = '22023'; end if;
      insert into private.messages (thread, author_id, body) values (v_thread, me, private.text_field(c, 'body', 1000));
      insert into private.reads values (me, v_thread) on conflict (member_id, thread) do update set read_at = now();
    when 'read' then
      insert into private.reads select me, thread from private.my_threads(me) where key = c ->> 'key'
      on conflict (member_id, thread) do update set read_at = now();
    when 'answer-circle' then
      if not exists (
        select 1 from private.reconnection_choices r where r.plan_id = v_plan and r.chooser_id = me and private.is_mutual(v_plan, me, r.chosen_id)
      ) then raise exception 'A circle starts with at least one mutual connection.' using errcode = '22023'; end if;
      insert into private.circles (name, plan_id, started_by) select left(title, 60), id, me from public.plans where id = v_plan on conflict (plan_id) do nothing;
      insert into private.circle_members select id, me, case when (c ->> 'join')::boolean then 'joined' else 'declined' end from private.circles where plan_id = v_plan
      on conflict (circle_id, member_id) do update set status = excluded.status;
    when 'start-circle' then
      select array_agg(distinct id::uuid) into v_people from jsonb_array_elements_text(c -> 'personIds') id;
      if v_people is null then raise exception 'Choose at least one person.' using errcode = '22023'; end if;
      if cardinality(v_people) > 11 or exists (select unnest(v_people) except select private.mutuals(me)) then
        raise exception 'A circle is for up to 11 people you’re connected with.' using errcode = '22023';
      end if;
      insert into private.circles (name, started_by) values (private.text_field(c, 'name', 60), me) returning id into v_circle;
      insert into private.circle_members select v_circle, me, 'joined' union all select v_circle, unnest(v_people), 'invited';
    when 'answer-invite' then
      update private.circle_members set status = case when (c ->> 'join')::boolean then 'joined' else 'declined' end
      where circle_id = v_circle and member_id = me and (status in ('invited', 'joined') or not (c ->> 'join')::boolean);
      if not found then raise exception 'We couldn’t find that circle.' using errcode = '22023'; end if;
    when 'circle-challenge' then
      if not private.in_circle(v_circle, me) then raise exception 'We couldn’t find that circle.' using errcode = '22023'; end if;
      update private.circles set challenge_on = private.today() where id = v_circle and (challenge_on is null or challenge_on < private.today() - 30);
  end case;
end $$;

create function private.act_safety(me uuid, c jsonb) returns void language plpgsql set search_path = '' as $$
declare
  v_id text := c ->> 'id';
  v_person uuid := (c ->> 'personId')::uuid;
  v_about uuid;
  v_text text;
begin
  case c ->> 'type'
    when 'block' then
      if v_person = me or not (private.can_see_name(v_person) or v_person in (select private.mutuals(me)) or exists (
        select 1 from private.replies where author_id = v_person union select 1 from private.posts where author_id = v_person and not anonymous
        union select 1 from private.buddy_requests where (asker_id, buddy_id) in ((me, v_person), (v_person, me))
        union select 1 from private.circle_members a join private.circle_members b using (circle_id) where a.member_id = me and b.member_id = v_person
      )) then raise exception 'We couldn’t find that person.' using errcode = '22023'; end if;
      insert into private.blocks values (me, v_person) on conflict do nothing;
      update private.buddy_requests set status = 'ended', changed_at = now() where status in ('offered', 'matched') and (asker_id, buddy_id) in ((me, v_person), (v_person, me));
    when 'unblock' then
      delete from private.blocks where blocker_id = me and blocked_id = v_person;
    when 'report' then
      case c ->> 'kind'
        when 'post' then select author_id, body into v_about, v_text from private.posts where id = v_id::bigint and hidden_at is null;
        when 'reply' then select author_id, body into v_about, v_text from private.replies where id = v_id::bigint and hidden_at is null;
        when 'message' then
          select author_id, body into v_about, v_text from private.messages m where m.id = v_id::bigint and m.thread in (select thread from private.my_threads(me));
        when 'plan' then
          select host_id, title into v_about, v_text from public.plans where id = v_id::bigint
            and (circle_id is null or private.in_circle(circle_id, me) or private.is_involved(id));
        when 'person' then
          select id, 'Report about a person' into v_about, v_text from public.profiles where id = v_id::uuid
            and (private.can_see_name(id) or id in (select private.mutuals(me)) or exists (select 1 from private.blocks where blocker_id = me and blocked_id = profiles.id)
              or exists (select 1 from private.buddy_requests where (asker_id, buddy_id) in ((me, profiles.id), (profiles.id, me)))
              or exists (select 1 from private.circle_members a join private.circle_members b using (circle_id) where a.member_id = me and b.member_id = profiles.id));
      end case;
      if v_about is null or v_about = me then raise exception 'We couldn’t find what you’re reporting.' using errcode = '22023'; end if;
      insert into private.reports (kind, target, reporter_id, about_id, reason, details, snapshot)
      values (c ->> 'kind', v_id, me, v_about, c ->> 'reason', private.text_field(c, 'details', 1000, false), v_text)
      on conflict (reporter_id, kind, target) do nothing;
      -- Assumption: three different people hide something until the team has looked
      if (select count(*) from private.reports where kind = c ->> 'kind' and target = v_id and decided_at is null) >= 3 then
        perform private.set_hidden(c ->> 'kind', v_id, true);
      end if;
    when 'appeal' then
      update private.standings set appeal = 'open', appeal_text = private.text_field(c, 'text', 1000) where id = v_id::bigint and member_id = me and appeal = 'none';
      if not found then raise exception 'You’ve already appealed this.' using errcode = '22023'; end if;
  end case;
end $$;

create function private.set_hidden(p_kind text, p_id text, p_hidden boolean) returns void language plpgsql set search_path = '' as $$
declare
  v_at timestamptz := case when p_hidden then now() end;
begin
  case p_kind
    when 'post' then update private.posts set hidden_at = v_at where id = p_id::bigint;
    when 'reply' then update private.replies set hidden_at = v_at where id = p_id::bigint;
    when 'message' then update private.messages set hidden_at = v_at where id = p_id::bigint;
    else null;
  end case;
end $$;

create function private.act_buddy(me uuid, c jsonb) returns void language plpgsql set search_path = '' as $$
declare
  v_row private.buddy_requests;
begin
  case c ->> 'type'
    when 'buddy-apply' then
      if (c ->> 'agree')::boolean is not true then raise exception 'Agree to the buddy promise first.' using errcode = '22023'; end if;
      begin
        insert into private.buddies (member_id, topics, localities, slots, about)
        values (me, array(select jsonb_array_elements_text(c -> 'topics')), array(select jsonb_array_elements_text(c -> 'localities')::public.locality),
          array(select jsonb_array_elements_text(c -> 'slots')::public.slot), private.text_field(c, 'about', 300))
        -- What someone offers can change without a new check. Being declined can’t be undone here.
        on conflict (member_id) do update set topics = excluded.topics, localities = excluded.localities, slots = excluded.slots, about = excluded.about;
      exception when check_violation then
        raise exception 'Choose at least one topic, area and time.' using errcode = '22023';
      end;
    when 'buddy-pause' then
      update private.buddies set paused = (c ->> 'paused')::boolean where member_id = me;
    when 'buddy-ask' then
      -- Assumption: two requests at a time
      if (select count(*) from private.buddy_requests where asker_id = me and status in ('open', 'offered', 'matched')) >= 2 then
        raise exception 'You have two requests open. Close one before you ask again.' using errcode = '22023';
      end if;
      insert into private.buddy_requests (asker_id, topic, locality, slot, details)
      values (me, c ->> 'topic', (c ->> 'locality')::public.locality, (c ->> 'slot')::public.slot, private.text_field(c, 'details', 500));
    else
      select * into v_row from private.buddy_requests where id = (c ->> 'id')::bigint for update;
      if not found then raise exception 'We couldn’t find that request.' using errcode = '22023'; end if;
      case c ->> 'type'
        when 'buddy-offer' then
          if not exists (select 1 from private.open_requests(me) where id = v_row.id) then
            raise exception 'Someone else is already helping with this one.' using errcode = '22023';
          end if;
          if (select count(*) from private.buddy_requests where buddy_id = me and status in ('offered', 'matched')) >= 2 then
            raise exception 'You’re already helping two people. Finish with one first.' using errcode = '22023';
          end if;
          update private.buddy_requests set status = 'offered', buddy_id = me, changed_at = now() where id = v_row.id;
        when 'buddy-answer' then
          if v_row.asker_id <> me or v_row.status <> 'offered' then raise exception 'This offer has gone.' using errcode = '22023'; end if;
          if (c ->> 'accept')::boolean then
            update private.buddy_requests set status = 'matched', changed_at = now() where id = v_row.id;
          else
            insert into private.buddy_tried values (v_row.id, v_row.buddy_id) on conflict do nothing;
            update private.buddy_requests set status = 'open', buddy_id = null, changed_at = now() where id = v_row.id;
          end if;
        when 'buddy-close' then
          if me not in (v_row.asker_id, coalesce(v_row.buddy_id, v_row.asker_id)) or v_row.status not in ('open', 'offered', 'matched') then
            raise exception 'This request is already closed.' using errcode = '22023';
          end if;
          if me = v_row.asker_id and c ->> 'outcome' = 'resolved' and v_row.status = 'matched' then
            update private.buddy_requests set status = 'resolved', changed_at = now() where id = v_row.id;
          elsif me = v_row.asker_id and c ->> 'outcome' = 'withdrawn' then
            update private.buddy_requests set status = 'withdrawn', changed_at = now() where id = v_row.id;
          elsif v_row.buddy_id is not null and c ->> 'outcome' in ('rematch', 'ended') then
            -- Either person can stop. The request goes back so another buddy can take it.
            insert into private.buddy_tried values (v_row.id, v_row.buddy_id) on conflict do nothing;
            delete from private.messages where thread = 'buddy-' || v_row.id;
            update private.buddy_requests set status = 'open', buddy_id = null, created_at = now(), changed_at = now() where id = v_row.id;
          else
            raise exception 'That can’t be done for this request.' using errcode = '22023';
          end if;
      end case;
  end case;
end $$;

/** Requests this approved buddy could take. They never include a name. */
create function private.open_requests(me uuid) returns setof private.buddy_requests language sql stable set search_path = '' as $$
  select r.* from private.buddy_requests r join private.buddies b on b.member_id = me
  where b.status = 'approved' and not b.paused and r.status = 'open' and r.asker_id <> me
    and r.topic = any (b.topics) and r.locality = any (b.localities) and r.slot = any (b.slots)
    and not private.is_blocked(me, r.asker_id)
    and not exists (select 1 from private.buddy_tried t where t.request_id = r.id and t.buddy_id = me);
$$;

create function private.act_plan(me uuid, c jsonb) returns void language plpgsql set search_path = '' as $$
declare
  v_plan bigint := (c ->> 'planId')::bigint;
  v_person uuid := (c ->> 'personId')::uuid;
  v_host uuid;
  v_ended timestamptz;
begin
  select host_id, ends_at into v_host, v_ended from public.plans where id = v_plan;
  if c ->> 'type' not in ('plan-outing', 'unplan-outing', 'dispute-absence') and not private.attended(v_plan, me) then
    raise exception 'Only people who took part can do this.' using errcode = '22023';
  end if;
  case c ->> 'type'
    when 'thank' then
      if v_person = me or not private.attended(v_plan, v_person) then raise exception 'Choose someone who took part.' using errcode = '22023'; end if;
      insert into private.notes (plan_id, kind, from_id, to_id, body) values (v_plan, 'appreciation', me, v_person, private.text_field(c, 'body', 400)) on conflict do nothing;
    when 'feedback' then
      if v_host = me then raise exception 'This is for people you didn’t host.' using errcode = '22023'; end if;
      insert into private.notes (plan_id, kind, from_id, to_id, body) values (v_plan, 'feedback', me, v_host, private.text_field(c, 'body', 400)) on conflict do nothing;
    when 'mark-absent' then
      if v_host <> me or v_person = me or v_ended < now() - interval '7 days' then
        raise exception 'Hosts can do this for a week after the plan.' using errcode = '22023';
      end if;
      update public.places set absent_at = now() from public.stages
      where stages.id = places.stage_id and stages.plan_id = v_plan and places.member_id = v_person and places.status = 'confirmed' and places.absent_at is null;
      -- Assumption: three in 90 days is a pattern, and leads to a warning, not a pause
      if (select count(distinct stages.plan_id) from public.places join public.stages on stages.id = places.stage_id
          where places.member_id = v_person and places.absent_at > now() - interval '90 days' and places.disputed_at is null) >= 3
        and not exists (select 1 from private.standings where member_id = v_person and level = 'warning' and created_at > now() - interval '90 days') then
        insert into private.standings (member_id, level, reason) values (v_person, 'warning', 'Three hosts said you had a place and didn’t come. Giving up a place early lets someone else go.');
      end if;
    when 'dispute-absence' then
      update public.places set disputed_at = now() from public.stages
      where stages.id = places.stage_id and stages.plan_id = v_plan and places.member_id = me and places.absent_at is not null and places.disputed_at is null;
      if found then
        insert into private.reports (kind, target, reporter_id, about_id, reason, details, snapshot)
        select 'absence', v_plan::text, me, v_host, 'false', 'A member says they were there.', title from public.plans where id = v_plan on conflict do nothing;
      end if;
    when 'plan-outing' then
      if (c ->> 'date')::date not between private.today() and private.today() + 28 then
        raise exception 'Choose a date in the next four weeks.' using errcode = '22023';
      end if;
      insert into private.intentions values (me, c ->> 'outingId', (c ->> 'date')::date) on conflict do nothing;
    when 'unplan-outing' then
      delete from private.intentions where member_id = me and outing_id = c ->> 'outingId' and on_date = (c ->> 'date')::date;
  end case;
end $$;

create function private.act_rewards(me uuid, c jsonb) returns void language plpgsql set search_path = '' as $$
declare
  v_benefit private.benefits;
  v_amount integer;
begin
  case c ->> 'type'
    when 'save-settings' then
      insert into private.settings (member_id, about, suggestions, motivation)
      values (me, private.text_field(c, 'about', 80, false), (c ->> 'suggestions')::boolean, c ->> 'motivation')
      on conflict (member_id) do update set about = excluded.about, suggestions = excluded.suggestions, motivation = excluded.motivation;
    when 'take-challenge' then
      insert into private.settings (member_id, challenge, challenge_on) values (me, c ->> 'challenge', case when c ->> 'challenge' is not null then private.today() end)
      on conflict (member_id) do update set challenge = excluded.challenge, challenge_on = excluded.challenge_on;
    when 'redeem' then
      select * into v_benefit from private.benefits where id = (c ->> 'benefitId')::bigint and ends_on >= private.today() for update;
      if not found or v_benefit.stock < 1 then raise exception 'This one has run out.' using errcode = '22023'; end if;
      if (c ->> 'fromPool')::boolean then
        -- One at a time, so the pool can’t be spent twice
        perform pg_advisory_xact_lock(hashtext('familr-pool'));
        if not private.can_use_pool(me) then raise exception 'Pay It Forward is for new members, once a month.' using errcode = '22023'; end if;
        if (select coalesce(sum(credits), 0) from private.pool) < v_benefit.credits then
          raise exception 'There isn’t enough in Pay It Forward for this one yet.' using errcode = '22023';
        end if;
        insert into private.pool (credits, member_id) values (-v_benefit.credits, me);
      else
        perform private.spend(me, v_benefit.credits);
      end if;
      update private.benefits set stock = stock - 1 where id = v_benefit.id;
      insert into private.redemptions (member_id, benefit_id, from_pool) values (me, v_benefit.id, (c ->> 'fromPool')::boolean);
    when 'donate' then
      v_amount := (c ->> 'credits')::integer;
      if v_amount is null or v_amount < 1 then raise exception 'Enter how many credits to give.' using errcode = '22023'; end if;
      perform private.spend(me, v_amount);
      insert into private.pool (credits, member_id) values (v_amount, me);
    when 'creator-apply' then
      if (c ->> 'agree')::boolean is not true then raise exception 'Agree to the creator terms first.' using errcode = '22023'; end if;
      insert into private.creators (member_id, skill, about) values (me, private.text_field(c, 'skill', 60), private.text_field(c, 'about', 500))
      on conflict (member_id) do nothing;
  end case;
end $$;

create function private.act_desk(me uuid, c jsonb) returns void language plpgsql set search_path = '' as $$
declare
  v_id text := c ->> 'id';
  v_decision text := c ->> 'decision';
  v_about uuid;
  v_report private.reports;
begin
  if not private.is_staff(me) then raise exception 'This is for the safety team.' using errcode = '22023'; end if;
  case c ->> 'item'
    when 'report' then
      select * into v_report from private.reports where id = v_id::bigint and decided_at is null for update;
      v_about := v_report.about_id;
      if v_report.id is null then raise exception 'Someone has already decided this one.' using errcode = '22023'; end if;
      if me in (v_about, v_report.reporter_id) then raise exception 'You’re part of this one, so someone else has to decide it.' using errcode = '22023'; end if;
      if v_decision not in ('dismiss', 'remove', 'warn', 'pause') then raise exception 'Choose a decision.' using errcode = '22023'; end if;
      perform private.set_hidden(v_report.kind, v_report.target, v_decision <> 'dismiss');
      if v_report.kind = 'plan' and v_decision <> 'dismiss' then
        update public.plans set cancelled_at = now() where id = v_report.target::bigint and cancelled_at is null;
      end if;
      if v_decision in ('warn', 'pause') and v_about is not null then
        insert into private.standings (member_id, level, reason, until) values (v_about, case v_decision when 'warn' then 'warning' else 'pause' end,
          'Something you did or wrote on familr was reported, and the safety team agreed.', case v_decision when 'pause' then now() + interval '30 days' end);
      end if;
      update private.reports set decided_at = now() where kind = v_report.kind and target = v_report.target and decided_at is null;
    when 'appeal' then
      if v_decision not in ('uphold', 'lift') then raise exception 'Choose a decision.' using errcode = '22023'; end if;
      select member_id into v_about from private.standings where id = v_id::bigint;
      if v_about = me then raise exception 'You’re part of this one, so someone else has to decide it.' using errcode = '22023'; end if;
      update private.standings set appeal = case v_decision when 'lift' then 'lifted' else 'upheld' end where id = v_id::bigint and appeal = 'open';
    else
      if v_decision not in ('approve', 'decline') then raise exception 'Choose a decision.' using errcode = '22023'; end if;
      if c ->> 'item' = 'community' then
        select proposed_by into v_about from private.communities where id = v_id::bigint;
        update private.communities set status = (v_decision || 'd')::public.review_status where id = v_id::bigint and status = 'pending';
        if v_decision = 'approve' and v_about is not null then insert into private.community_members values (v_id::bigint, v_about) on conflict do nothing; end if;
      else
        v_about := v_id::uuid;
        if v_about = me then raise exception 'Someone else on the team has to check you.' using errcode = '22023'; end if;
        if c ->> 'item' = 'buddy' then update private.buddies set status = (v_decision || 'd')::public.review_status where member_id = v_about;
        else update private.creators set status = (v_decision || 'd')::public.review_status where member_id = v_about;
        end if;
      end if;
  end case;
  insert into private.decisions (item, item_id, decision, decided_by, about_id) values (c ->> 'item', v_id, v_decision, me, v_about);
end $$;

/** The one way to change anything above. Takes the same commands as the demo. */
create function private.act(c jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.member_id();
  v_type text := c ->> 'type';
begin
  if not exists (select 1 from public.profiles where id = me) then raise exception 'Add your first name to continue.' using errcode = '22023'; end if;
  if v_type in ('post', 'reply', 'say', 'propose-community', 'start-circle', 'buddy-apply', 'buddy-ask', 'buddy-offer', 'thank', 'feedback', 'creator-apply') then
    perform private.check_standing(me);
    perform private.slow_down(me);
  end if;
  if v_type in ('join-community', 'leave-community', 'post', 'reply', 'remove', 'mark-helpful', 'propose-community') then perform private.act_community(me, c);
  elsif v_type in ('say', 'read', 'answer-circle', 'start-circle', 'answer-invite', 'circle-challenge') then perform private.act_circle(me, c);
  elsif v_type in ('block', 'unblock', 'report', 'appeal') then perform private.act_safety(me, c);
  elsif v_type in ('buddy-apply', 'buddy-pause', 'buddy-ask', 'buddy-offer', 'buddy-answer', 'buddy-close') then perform private.act_buddy(me, c);
  elsif v_type in ('thank', 'feedback', 'mark-absent', 'dispute-absence', 'plan-outing', 'unplan-outing') then perform private.act_plan(me, c);
  elsif v_type in ('save-settings', 'take-challenge', 'redeem', 'donate', 'creator-apply') then perform private.act_rewards(me, c);
  elsif v_type = 'desk-decide' then perform private.act_desk(me, c);
  else raise exception 'We don’t know how to do that.' using errcode = '22023';
  end if;
end $$;

-- Reading

create function private.communities_for(me uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id::text, 'name', c.name, 'about', c.about, 'interest', c.interest, 'locality', c.locality,
    'members', (select case when count(*) >= 3 then count(*) end from private.community_members m where m.community_id = c.id),
    'joined', exists (select 1 from private.community_members m where m.community_id = c.id and m.member_id = me),
    'thanks', (select case when count(*) >= 3 then count(*) end from private.replies r join private.posts p on p.id = r.post_id
      where p.community_id = c.id and r.helpful_at >= date_trunc('month', now()))
  ) order by c.id), '[]') from private.communities c where c.status = 'approved';
$$;

/** The latest 50 posts in each community. Guests, and readers of anonymous posts, get no names. */
create function private.posts_for(me uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id::text, 'communityId', p.community_id::text, 'kind', p.kind, 'body', p.body, 'anonymous', p.anonymous,
    'mine', p.author_id is not distinct from me, 'at', p.created_at,
    'authorId', case when p.anonymous or me is null then '' when p.author_id = me then 'you' else p.author_id::text end,
    'author', case when p.anonymous or me is null then 'A member' else private.name_of(p.author_id) end,
    'replies', (
      select coalesce(jsonb_agg(jsonb_build_object('id', r.id::text, 'body', r.body, 'at', r.created_at, 'helpful', r.helpful_at is not null,
        'authorId', case when r.author_id = me then 'you' when me is null or (p.anonymous and r.author_id = p.author_id) then '' else r.author_id::text end,
        'author', case when p.anonymous and r.author_id = p.author_id then 'The person who asked' when me is null then 'A member' else private.name_of(r.author_id) end
      ) order by r.created_at), '[]')
      from private.replies r where r.post_id = p.id and r.hidden_at is null and (me is null or not private.is_blocked(me, r.author_id))
    )
  ) order by p.created_at desc), '[]')
  from private.communities c
  cross join lateral (
    select * from private.posts where community_id = c.id and hidden_at is null and (me is null or not private.is_blocked(me, author_id))
    order by created_at desc limit 50
  ) p
  where c.status = 'approved';
$$;

create function private.messages_for(me uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_object_agg(t.key, t.messages), '{}') from (
    select threads.key, jsonb_agg(jsonb_build_object('id', m.id::text, 'body', m.body, 'at', m.created_at,
      'authorId', case when m.author_id = me then 'you' else m.author_id::text end, 'author', private.name_of(m.author_id)) order by m.id) as messages
    from private.my_threads(me) threads
    cross join lateral (
      select * from private.messages where thread = threads.thread and hidden_at is null and not private.is_blocked(me, author_id) order by created_at desc limit 50
    ) m
    group by threads.key
  ) t;
$$;

create function private.unread_for(me uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, n), '{}') from (
    select threads.key, count(*) as n
    from private.my_threads(me) threads
    join private.messages m on m.thread = threads.thread and m.hidden_at is null and m.author_id <> me and not private.is_blocked(me, m.author_id)
    left join private.reads on reads.member_id = me and reads.thread = threads.thread
    where m.created_at > coalesce(reads.read_at, '-infinity') group by threads.key
  ) t;
$$;

create function private.desk() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(d) || jsonb_build_object(
    'about', coalesce(private.name_of(d.about_id), 'Someone who has left'),
    'history', (select count(*) from private.decisions x where x.about_id = d.about_id and x.item = 'report' and x.decision <> 'dismiss')
  ) - 'about_id' order by d.at), '[]') from (
    select 'report' as item, id::text, 'Reported ' || kind || ', ' || reason as title, snapshot as text, details, about_id, created_at as at from private.reports where decided_at is null
    union all select 'appeal', id::text, 'Appeal against a ' || level, appeal_text, reason, member_id, created_at from private.standings where appeal = 'open'
    union all select 'buddy', member_id::text, 'City Buddy application', about, 'Topics: ' || array_to_string(topics, ', '), member_id, applied_at from private.buddies where status = 'pending'
    union all select 'creator', member_id::text, 'Creator application', about, skill, member_id, applied_at from private.creators where status = 'pending'
    union all select 'community', id::text, 'New community: ' || name, about, coalesce(interest::text, ''), proposed_by, created_at from private.communities where status = 'pending'
  ) d;
$$;

/** Everything one person may see beyond plans and places, in the shape the screens use. */
create function private.social() returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  v_settings private.settings;
begin
  if me is null or not exists (select 1 from public.profiles where id = me) then
    return jsonb_build_object('communities', private.communities_for(null), 'posts', private.posts_for(null));
  end if;
  -- Assumption: a request nobody takes ends after 14 days, and help ends after 30
  update private.buddy_requests set status = case status when 'matched' then 'ended' else 'expired' end, changed_at = now()
  where (asker_id = me or buddy_id = me) and ((status in ('open', 'offered') and created_at < now() - interval '14 days') or (status = 'matched' and changed_at < now() - interval '30 days'));
  perform private.settle(me);
  select * into v_settings from private.settings where member_id = me;

  return jsonb_build_object(
    'communities', private.communities_for(me),
    'posts', private.posts_for(me),
    'proposals', (select coalesce(jsonb_agg(jsonb_build_object('id', id::text, 'name', name, 'status', status) order by id), '[]') from private.communities where proposed_by = me),
    'circles', (
      select coalesce(jsonb_agg(jsonb_build_object('id', circles.id::text, 'name', circles.name, 'planId', circles.plan_id::text, 'status', mine.status, 'challengeOn', circles.challenge_on,
        'members', (select coalesce(jsonb_agg(jsonb_build_object('id', o.member_id, 'name', private.name_of(o.member_id), 'status', o.status) order by private.name_of(o.member_id)), '[]')
          from private.circle_members o where o.circle_id = circles.id and o.member_id <> me and o.status <> 'declined' and not private.is_blocked(me, o.member_id))
      ) order by circles.id desc), '[]')
      from private.circles join private.circle_members mine on mine.circle_id = circles.id and mine.member_id = me and mine.status <> 'declined'),
    'circlesDeclined', (select coalesce(jsonb_agg(circles.plan_id::text), '[]') from private.circles join private.circle_members m on m.circle_id = circles.id
      where m.member_id = me and m.status = 'declined' and circles.plan_id is not null),
    'messages', private.messages_for(me),
    'unread', private.unread_for(me),
    'blocked', (select coalesce(jsonb_agg(jsonb_build_object('id', blocked_id, 'name', private.name_of(blocked_id))), '[]') from private.blocks where blocker_id = me),
    'buddy', (select jsonb_build_object('status', status, 'paused', paused, 'topics', topics, 'localities', localities, 'slots', slots, 'about', about) from private.buddies where member_id = me),
    'requests', (
      select coalesce(jsonb_agg(jsonb_build_object('id', r.id::text, 'topic', r.topic, 'locality', r.locality, 'slot', r.slot, 'details', r.details, 'at', r.created_at, 'status', r.status,
        'role', case when r.asker_id = me then 'asker' else 'buddy' end,
        -- The buddy learns who asked only after both have agreed
        'person', case
          when r.asker_id = me and r.buddy_id is not null then (select jsonb_build_object('id', b.member_id, 'name', private.name_of(b.member_id), 'about', b.about) from private.buddies b where b.member_id = r.buddy_id)
          when r.buddy_id = me and r.status in ('matched', 'resolved', 'ended') then jsonb_build_object('id', r.asker_id, 'name', private.name_of(r.asker_id), 'about', '') end
      ) order by r.id desc), '[]') from private.buddy_requests r where me in (r.asker_id, r.buddy_id)),
    'openRequests', (select coalesce(jsonb_agg(jsonb_build_object('id', id::text, 'topic', topic, 'locality', locality, 'slot', slot, 'details', details, 'at', created_at) order by created_at), '[]') from private.open_requests(me)),
    'awards', (select coalesce(jsonb_agg(jsonb_build_object('id', id::text, 'kind', kind, 'xp', xp, 'credits', credits, 'left', credits_left, 'on', awarded_on, 'expiresOn', expires_on) order by id), '[]') from private.awards where member_id = me),
    'benefits', (select coalesce(jsonb_agg(jsonb_build_object('id', id::text, 'partner', partner, 'title', title, 'detail', detail, 'credits', credits, 'left', stock) order by credits, id), '[]') from private.benefits where stock > 0 and ends_on >= private.today()),
    'redemptions', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id::text, 'title', b.title, 'partner', b.partner, 'code', r.code, 'on', (r.redeemed_at at time zone 'Asia/Kolkata')::date) order by r.id desc), '[]')
      from private.redemptions r join private.benefits b on b.id = r.benefit_id where r.member_id = me),
    'pool', (select coalesce(sum(credits), 0) from private.pool),
    'poolOpen', private.can_use_pool(me),
    'intentions', (select coalesce(jsonb_agg(jsonb_build_object('outingId', outing_id, 'date', on_date) order by on_date), '[]') from private.intentions where member_id = me and on_date >= private.today()),
    'settings', jsonb_build_object('about', coalesce(v_settings.about, ''), 'suggestions', coalesce(v_settings.suggestions, true), 'motivation', coalesce(v_settings.motivation, 'experiences'), 'challenge', v_settings.challenge, 'challengeOn', v_settings.challenge_on),
    'creator', (select jsonb_build_object('status', status, 'skill', skill, 'about', about) from private.creators where member_id = me),
    'paidOpen', (select is_on from private.switches where name = 'paid_experiences'),
    -- Feedback arrives without a name
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id::text, 'kind', n.kind, 'from', case n.kind when 'appreciation' then private.name_of(n.from_id) else '' end, 'body', n.body, 'planTitle', p.title, 'at', n.created_at) order by n.id desc), '[]')
      from private.notes n join public.plans p on p.id = n.plan_id where n.to_id = me and not private.is_blocked(me, n.from_id)),
    'thanked', (select coalesce(jsonb_agg(plan_id || '/' || to_id), '[]') from private.notes where from_id = me and kind = 'appreciation'),
    'feedbackGiven', (select coalesce(jsonb_agg(plan_id::text), '[]') from private.notes where from_id = me and kind = 'feedback'),
    'absences', (select coalesce(jsonb_agg(distinct s.plan_id::text), '[]') from public.places p join public.stages s on s.id = p.stage_id where p.member_id = me and p.absent_at is not null and p.disputed_at is null),
    'markedAbsent', (select coalesce(jsonb_agg(distinct s.plan_id || '/' || p.member_id), '[]') from public.places p join public.stages s on s.id = p.stage_id join public.plans on plans.id = s.plan_id where plans.host_id = me and p.absent_at is not null),
    'freeStages', (select coalesce(jsonb_agg(stage_id::text), '[]') from public.places where member_id = me and is_free_place and status = 'confirmed'),
    'standings', (select coalesce(jsonb_agg(jsonb_build_object('id', id::text, 'level', level, 'reason', reason, 'until', (until at time zone 'Asia/Kolkata')::date, 'at', created_at, 'appeal', appeal) order by id desc), '[]')
      from private.standings where member_id = me and created_at > now() - interval '90 days'),
    'staff', private.is_staff(me),
    'desk', case when private.is_staff(me) then private.desk() else '[]' end
  );
end $$;

-- People who share a plan see what someone chose to say about themselves
drop function public.my_plan_people();
drop function private.my_plan_people();
create function private.my_plan_people() returns table (plan_id bigint, member_id uuid, first_name text, about text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
begin
  return query
    select distinct stages.plan_id, profiles.id, profiles.first_name, coalesce(settings.about, '')
    from public.places
    join public.stages on stages.id = places.stage_id
    join public.profiles on profiles.id = places.member_id
    left join private.settings on settings.member_id = profiles.id
    where places.status = 'confirmed' and places.member_id <> v_member and (places.absent_at is null or places.disputed_at is not null or exists (
        select 1 from public.plans where plans.id = stages.plan_id and plans.host_id = v_member))
      and stages.plan_id in (
        select my_stage.plan_id from public.places mine join public.stages my_stage on my_stage.id = mine.stage_id
        where mine.member_id = v_member and mine.status = 'confirmed'
      );
end $$;
create function public.my_plan_people() returns table (plan_id bigint, member_id uuid, first_name text, about text)
language sql stable security invoker set search_path = '' as $$ select * from private.my_plan_people() $$;

-- Leaving also clears conversations nobody can open any more
create or replace function private.delete_account() returns void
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
  -- Someone being helped goes back to the queue
  update private.buddy_requests set status = 'open', buddy_id = null, created_at = now(), changed_at = now() where buddy_id = v_member and status in ('offered', 'matched');
  delete from auth.users where id = v_member;
  delete from private.messages m where (m.thread like 'direct-%' and position(v_member::text in m.thread) > 0)
    or (m.thread like 'plan-%' and not exists (select 1 from public.plans where 'plan-' || id = m.thread))
    or (m.thread like 'buddy-%' and not exists (select 1 from private.buddy_requests where 'buddy-' || id = m.thread and status = 'matched'));
end $$;

create function private.use_companion() returns void language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
  v_times integer;
begin
  insert into private.companion_uses values (v_member, private.today(), 1)
  on conflict (member_id, used_on) do update set times = companion_uses.times + 1 returning times into v_times;
  -- Assumption: 20 a day, so one account can’t run up the bill
  if v_times > 20 then raise exception 'That’s a lot of questions for one day. Try again tomorrow.' using errcode = '22023'; end if;
end $$;
create function public.use_companion() returns void language sql security invoker set search_path = '' as $$ select private.use_companion() $$;

create function public.act(command jsonb) returns void language sql security invoker set search_path = '' as $$ select private.act(command) $$;
create function public.social() returns jsonb language sql security invoker set search_path = '' as $$ select private.social() $$;

-- Who can call what. New functions start closed.
do $$
declare
  f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace::regnamespace::text in ('public', 'private') and proname in (
    'today', 'is_staff', 'is_blocked', 'in_circle', 'am_in_circle', 'name_of', 'text_field', 'check_standing', 'slow_down', 'mutuals', 'contributions',
    'check_welcome', 'confirm_places', 'free_places_left', 'check_plan', 'publish_series', 'my_reconnections', 'thread_of', 'my_threads', 'give', 'settle',
    'spend', 'can_use_pool', 'act_community', 'act_circle', 'act_safety', 'set_hidden', 'act_buddy', 'open_requests', 'act_plan', 'act_rewards', 'act_desk',
    'act', 'communities_for', 'posts_for', 'messages_for', 'unread_for', 'desk', 'social', 'my_plan_people', 'use_companion')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;
revoke execute on function private.publish_plan(jsonb) from authenticated;
grant execute on function private.free_places_left(bigint), public.free_places_left(public.plans), private.social(), public.social() to anon, authenticated;
grant execute on function
  private.am_in_circle(bigint), private.confirm_places(bigint[], boolean), public.confirm_places(bigint[], boolean), private.publish_series(jsonb),
  private.my_reconnections(), public.my_reconnections(), private.my_plan_people(), public.my_plan_people(), private.act(jsonb), public.act(jsonb),
  private.use_companion(), public.use_companion()
to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['staff', 'switches', 'decisions', 'communities', 'community_members', 'posts', 'replies', 'circles', 'circle_members', 'messages', 'reads', 'blocks',
    'reports', 'standings', 'buddies', 'buddy_requests', 'buddy_tried', 'notes', 'settings', 'intentions', 'awards', 'benefits', 'redemptions', 'pool', 'creators', 'companion_uses']
  loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on private.%I from anon, authenticated', t);
  end loop;
end $$;
