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
