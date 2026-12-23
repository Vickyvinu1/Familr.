-- Read only. What is made up, what is real and what needs someone to look, before opening familr to the public.
-- Run it in the SQL editor. It changes nothing.
begin transaction read only;

-- 1. Plans by where they came from
select origin, count(*) as plans, count(*) filter (where cancelled_at is null and ends_at > now()) as still_to_come from public.plans group by origin order by origin;

-- 2. Can made-up plans be found and joined now?
select name, is_on from private.switches where name in ('demo_plans_open', 'measurement');

-- 3. Real people with a place in a plan that is made up or set aside. Tell them before turning anything off.
select plans.id, plans.title, plans.origin, plans.ends_at, count(distinct places.member_id) as real_people
from public.plans join public.stages on stages.plan_id = plans.id join public.places on places.stage_id = stages.id
where plans.origin <> 'member' and plans.ends_at > now() and places.status in ('confirmed', 'offered', 'waitlisted') and not private.is_made_up(places.member_id)
group by plans.id order by plans.ends_at;

-- 4. Plans by real accounts that a person should read, because of a word in them. A word proves nothing, so this only lists them.
--    If one isn’t real:  select * from private.set_aside(array[<its id>]);
--    To undo that:       select private.put_back(array[<its id>]);
select plans.id, plans.title, string_agg(stages.venue, ' / ' order by stages.position) as venues, plans.created_at
from public.plans join public.stages on stages.plan_id = plans.id
where plans.origin = 'member' and plans.cancelled_at is null and concat_ws(' ', plans.title, plans.summary, stages.title, stages.venue) ~* '\y(sample|demo|test|dummy|example)\y'
group by plans.id order by plans.id;

-- 5. Everything else made-up people left where members can see it. Turning the switch off hides only their plans and requests.
--    supabase/samples/remove.sql removes all of it.
select (select count(*) from public.profiles where private.is_made_up(id)) as people, (select count(*) from private.posts where private.is_made_up(author_id)) as posts,
  (select count(*) from private.replies where private.is_made_up(author_id)) as replies, (select count(*) from private.buddies where private.is_made_up(member_id)) as buddies,
  (select count(*) from private.buddy_requests where private.is_made_up(asker_id)) as buddy_requests;
commit;
