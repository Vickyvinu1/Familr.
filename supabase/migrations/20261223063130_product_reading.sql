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
