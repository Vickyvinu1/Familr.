-- The sample data can be added, used by a real member, and removed without a trace.
\cd :here
reset role;
create function test.everything() returns table (name text, rows text) language plpgsql as $$
declare
  t regclass;
begin
  for t in select oid::regclass from pg_class where relkind = 'r' and relnamespace::regnamespace::text in ('public', 'private', 'auth') order by 1 loop
    name := t::text;
    execute format('select md5(coalesce(string_agg(x::text, ''|'' order by x::text), '''')) from %s x', t) into rows;
    return next;
  end loop;
end $$;
insert into auth.users (id) values (test.id('newcomer'));
select test.act_as('newcomer'); select public.register('Vin', true); select public.social();
reset role;
-- The first five members get the welcome, so this one has to be among them
update public.profiles set created_at = now() - interval '30 days' where id = test.id('newcomer');
-- What this member did alone, including things the samples also touch
insert into private.community_members select id, test.id('newcomer') from private.communities where name = 'Walks and parks';
insert into public.visits (member_id, outing_id) values (test.id('newcomer'), 'agara-lake');
insert into public.saved_items (member_id, item_id) values (test.id('newcomer'), 'moplahs');
select test.act_as('newcomer'); select public.social(); reset role;
create table test.before as select * from test.everything();

\i ../samples/add.sql
create function test.saying(word text) returns text language plpgsql as $$
declare
  t regclass;
  found boolean;
  result text := '';
begin
  for t in select oid::regclass from pg_class where relkind = 'r' and relnamespace::regnamespace::text in ('public', 'private') order by 1 loop
    execute format('select exists (select 1 from %s x where x::text ilike ''%%'' || $1 || ''%%'')', t) into found using word;
    if found then result := result || t || ' '; end if;
  end loop;
  return result;
end $$;
select test.is(test.saying('sample'), '', 'nothing a member can read says sample');
select test.is((select count(*)::integer from samples.added where kind in ('request', 'benefit')), 3 + (select count(*)::integer from private.buddy_requests where details = 'How do I get around without a car?'), 'offers and rewards are listed for removal');
select test.is((select count(*)::integer from auth.users where raw_app_meta_data ->> 'sample' = 'true' and (email not like '%.example' or banned_until < now() + interval '10 years')), 0, 'none of them can get email or sign in');

create temp table met as select stages.plan_id, stages.id as stage_id from public.stages join public.plans on plans.id = plan_id where plans.title = 'After-work badminton';
create temp table next_up as select stages.id as stage_id, plan_id from public.stages join public.plans on plans.id = plan_id where plans.title = 'Bring a dish from home';
create temp table offer as select id from private.buddy_requests where asker_id = test.id('newcomer') and status = 'offered';
create function test.sample_ids() returns setof uuid language sql security definer as $$ select id from auth.users where raw_app_meta_data ->> 'sample' = 'true' $$;
grant select on met, next_up, offer to authenticated;
select test.act_as('newcomer');
select test.is(jsonb_array_length(test.seen('circles')), 4, 'nobody’s choice shows before the member answers');
select public.answer_reconnection((select plan_id from met), array(select member_id from public.my_plan_people() where plan_id = (select plan_id from met) and member_id in (select test.sample_ids())));
select test.act('answer-circle', jsonb_build_object('planId', (select plan_id from met), 'join', true));
select test.is((select jsonb_array_length(c -> 'members') from jsonb_array_elements(test.seen('circles')) c where c ->> 'planId' = (select plan_id::text from met)), 3, 'three sample people are in the circle');
select test.act('say', jsonb_build_object('key', 'circle-' || (select c ->> 'id' from jsonb_array_elements(test.seen('circles')) c where c ->> 'planId' = (select plan_id::text from met)), 'body', 'Count me in'));
select test.act('start-circle', jsonb_build_object('name', 'Mine', 'personIds', (select jsonb_agg(person_id) from public.my_reconnections() where plan_id = (select plan_id from met) and person_id is not null)));
select public.confirm_places(array(select stage_id from next_up));
select test.act('say', jsonb_build_object('key', 'plan-' || (select plan_id from next_up), 'body', 'What should I bring?'));
insert into public.saved_items (member_id, item_id) select test.id('newcomer'), plan_id::text from next_up;
select test.act('buddy-answer', jsonb_build_object('id', (select id from offer), 'accept', true));
select test.is(jsonb_array_length((public.social() -> 'messages') -> ('buddy-' || (select id from offer))), 1, 'the buddy has already said hello');
select test.act('buddy-close', jsonb_build_object('id', (select id from offer), 'outcome', 'resolved'));
select test.act('redeem', jsonb_build_object('benefitId', test.seen('benefits.0.id') #>> '{}', 'fromPool', false));
select test.act('redeem', jsonb_build_object('benefitId', test.seen('benefits.0.id') #>> '{}', 'fromPool', true));
select test.is(jsonb_array_length(test.seen('redemptions')), 3, 'credits and gifts both work');
-- And something of their own, in a community the samples added them to
insert into public.visits (member_id, outing_id) values (test.id('newcomer'), 'halasuru-lake');
select test.act('post', jsonb_build_object('communityId', c ->> 'id', 'kind', 'question', 'body', 'My own question', 'anonymous', false)) from jsonb_array_elements(test.seen('communities')) c where c ->> 'name' = 'Badminton, any level';
reset role;

select test.is((select count(*)::integer from private.awards where member_id = test.id('newcomer') and kind = 'took-part'), 10, 'ten shared activities, each counted once');
\i ../samples/remove.sql
select test.is(to_regnamespace('samples'), null, 'the list of samples goes too');
-- What the member did alone stays
select test.is((select count(*)::integer from private.posts join private.community_members m on m.community_id = posts.community_id and m.member_id = author_id where body = 'My own question'), 1, 'their own post and place in that community stay');
select test.is((select count(*)::integer from public.visits where member_id = test.id('newcomer') and outing_id = 'halasuru-lake'), 1, 'so does a visit of their own');
select test.is((select count(*)::integer from private.circles where name = 'Mine'), 1, 'and a circle of their own');
delete from private.community_members where member_id = test.id('newcomer') and community_id = (select community_id from private.posts where body = 'My own question');
delete from private.posts where body = 'My own question';
delete from public.visits where member_id = test.id('newcomer') and outing_id = 'halasuru-lake';
delete from private.awards where member_id = test.id('newcomer') and ref like 'halasuru-lake/%';
delete from private.circles where name = 'Mine';
select test.is((select string_agg(name, ', ') from (select * from test.everything() except select * from test.before) x where name <> 'test.before'), null, 'removing the samples leaves everything else as it was');
\i ../samples/remove.sql
