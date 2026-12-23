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
create table test.before as select * from test.everything();

\i ../samples/add.sql
select test.is((select count(*)::integer from public.profiles where first_name not like '% (sample)' and id in (select id from auth.users where raw_app_meta_data ->> 'sample' = 'true')), 0, 'every sample person is labelled');
select test.is((select count(*)::integer from auth.users where raw_app_meta_data ->> 'sample' = 'true' and (email not like '%.example' or banned_until < now() + interval '10 years')), 0, 'none of them can get email or sign in');

create temp table met as select stages.plan_id, stages.id as stage_id from public.stages join public.plans on plans.id = plan_id where plans.title = 'After-work badminton';
create temp table next_up as select stages.id as stage_id, plan_id from public.stages join public.plans on plans.id = plan_id where plans.title = 'Bring a dish from home';
create temp table offer as select id from private.buddy_requests where asker_id = test.id('newcomer');
grant select on met, next_up, offer to authenticated;
select test.act_as('newcomer');
select test.is(jsonb_array_length(test.seen('circles')), 0, 'nobody’s choice shows before the member answers');
select public.answer_reconnection((select plan_id from met), array(select member_id from public.my_plan_people() where plan_id = (select plan_id from met) and first_name like '%(sample)'));
select test.act('answer-circle', jsonb_build_object('planId', (select plan_id from met), 'join', true));
select test.is(jsonb_array_length(test.seen('circles.0.members')), 3, 'three sample people are in the circle');
select test.act('say', jsonb_build_object('key', 'circle-' || (test.seen('circles.0.id') #>> '{}'), 'body', 'Count me in'));
select test.act('start-circle', jsonb_build_object('name', 'Mine', 'personIds', (select jsonb_agg(person_id) from public.my_reconnections() where person_id is not null)));
select public.confirm_places(array(select stage_id from next_up));
select test.act('say', jsonb_build_object('key', 'plan-' || (select plan_id from next_up), 'body', 'What should I bring?'));
insert into public.saved_items (member_id, item_id) select test.id('newcomer'), plan_id::text from next_up;
select test.act('buddy-answer', jsonb_build_object('id', (select id from offer), 'accept', true));
select test.is(jsonb_array_length((public.social() -> 'messages') -> ('buddy-' || (select id from offer))), 1, 'the buddy has already said hello');
select test.act('buddy-close', jsonb_build_object('id', (select id from offer), 'outcome', 'resolved'));
select test.act('redeem', jsonb_build_object('benefitId', test.seen('benefits.0.id') #>> '{}', 'fromPool', false));
select test.act('redeem', jsonb_build_object('benefitId', test.seen('benefits.0.id') #>> '{}', 'fromPool', true));
select test.is(jsonb_array_length(test.seen('redemptions')), 2, 'credits and gifts both work');
reset role;

\i ../samples/remove.sql
-- What the member did alone stays: here, only a circle of their own
delete from private.circles where name = 'Mine';
select test.is((select string_agg(name, ', ') from (select * from test.everything() except select * from test.before) x where name <> 'test.before'), null, 'removing the samples leaves everything else as it was');
\i ../samples/remove.sql
