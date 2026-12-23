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
