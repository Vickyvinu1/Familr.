\set ON_ERROR_STOP on
\set QUIET on
create schema test;
grant usage on schema test to anon, authenticated;

create function test.act_as(p_name text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', case when p_name is null then '' else md5(p_name)::uuid::text end, false);
  execute format('set role %I', case when p_name is null then 'anon' else 'authenticated' end);
end $$;
create function test.is(p_actual anyelement, p_expected anyelement, p_label text) returns void language plpgsql as $$
begin
  if p_actual is distinct from p_expected then raise exception 'FAILED: % (got %, expected %)', p_label, p_actual, p_expected; end if;
  raise notice 'ok: %', p_label;
end $$;
create function test.fails(p_sql text, p_pattern text, p_label text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm !~* p_pattern then raise exception 'FAILED: % (wrong error: %)', p_label, sqlerrm; end if;
    raise notice 'ok: %', p_label;
    return;
  end;
  raise exception 'FAILED: % (no error)', p_label;
end $$;
create function test.plan(p_title text default 'Saturday badminton') returns jsonb language sql as $$
  select jsonb_build_object('title', p_title, 'interest', 'badminton', 'locality', 'hsr', 'format', 'community', 'stages', jsonb_build_array(
    jsonb_build_object('title', 'Badminton', 'starts_at', date_trunc('hour', now()) + interval '1 day', 'ends_at', date_trunc('hour', now()) + interval '25 hours', 'venue', 'Demo hall', 'cost_kind', 'share', 'amount_rupees', 200, 'capacity', 2),
    jsonb_build_object('title', 'Breakfast', 'starts_at', date_trunc('hour', now()) + interval '26 hours', 'ends_at', date_trunc('hour', now()) + interval '27 hours', 'venue', 'Demo café', 'cost_kind', 'venue', 'amount_rupees', 150, 'capacity', 4)))
$$;
create function test.id(p_name text) returns uuid language sql immutable as $$ select md5(p_name)::uuid $$;

insert into auth.users select test.id(name) from unnest(array['meera','asha','arjun','farah','dev']) name;

select test.act_as('meera');
select test.fails($$select public.register('Meera', false)$$, '18 and over', 'only adults can register');
select test.fails($$select public.register('  ', true)$$, 'first name', 'a name is needed');
select test.fails($$select public.publish_plan(test.plan())$$, 'first name', 'nobody publishes before registering');
select public.register(' Meera ', true);
select test.is(public.publish_plan(test.plan()), 1::bigint, 'a host publishes a plan with two parts');
select test.fails($$select public.publish_plan(test.plan())$$, 'already published', 'the same plan isn’t published twice');
select test.fails($$select public.publish_plan(test.plan() || '{"title": "Later", "stages": []}')$$, 'one to three', 'a plan needs a part');
select test.fails($$select public.publish_plan(jsonb_set(test.plan('Past'), '{stages,0,starts_at}', to_jsonb(now() - interval '1 hour')))$$, 'hasn’t passed', 'plans start in the future');
select test.fails($$select public.publish_plan(jsonb_set(test.plan('Overlap'), '{stages,1,starts_at}', to_jsonb(date_trunc('hour', now()) + interval '24 hours 10 minutes')))$$, 'after the first', 'parts don’t overlap');
select test.fails($$select public.publish_plan(jsonb_set(test.plan('Endless'), '{stages,1,ends_at}', to_jsonb(now() + interval '9 days')))$$, 'up to a day', 'parts have an end');
select test.fails($$select public.publish_plan(jsonb_set(test.plan('Huge'), '{stages,0,capacity}', '500'))$$, 'check constraint', 'the group size has a limit');
select test.is((select count(*) from public.plans), 1::bigint, 'a refused plan leaves nothing behind');
select test.is((select count(*) from public.places), 2::bigint, 'the host has a place in every part');
select test.fails($$insert into public.plans (host_id, title, interest, locality, format, ends_at) values (test.id('asha'), 'Fake', 'food', 'hsr', 'open-plan', now())$$, 'permission denied', 'nobody can host as someone else');
select test.fails($$insert into public.places values (1, test.id('meera'), 'confirmed')$$, 'permission denied', 'places can’t be written directly');

select test.act_as('asha'); select public.register('Asha', true);
select test.act_as('arjun'); select public.register('Arjun', true);
select test.act_as('farah'); select public.register('Farah', true);
select test.act_as('dev'); select public.register('Dev', true);

select test.act_as(null);
select test.is((select count(*) from public.stages), 2::bigint, 'guests can read plans');
select test.is((select places_left from (select stages.id, public.places_left(stages) from public.stages) s where id = 1), 1, 'guests see how many places are left');
select test.fails('select * from public.places', 'permission denied', 'guests can’t see who has places');
select test.fails('select * from public.profiles', 'permission denied', 'guests can’t see names');
select test.fails('select public.confirm_places(array[1])', 'permission denied', 'guests can’t join');
select test.fails('select * from public.demand_totals()', 'permission denied', 'guests can’t see demand');

select test.act_as('asha');
select test.is((select string_agg(first_name, ',' order by first_name) from public.profiles), 'Asha,Meera', 'before joining, members see only the host’s name');
select test.fails('select public.join_waitlist(1)', 'places left', 'the waitlist is only for full parts');
select public.confirm_places(array[1]);
select public.confirm_places(array[1]);
select test.is((select count(*) from public.places), 1::bigint, 'joining one part twice books it once, and not the other part');
select test.is((select count(*) from public.my_plan_people()), 1::bigint, 'someone with a place sees who else is going');
select test.fails($$delete from public.stages$$, 'permission denied', 'parts can’t be written directly');
select test.fails($$update public.plans set title = 'Mine now'$$, 'permission denied', 'plans can’t be edited directly');
select test.fails('select public.cancel_plan(1)', 'your own', 'only the host cancels a plan');

select test.act_as('arjun');
select test.fails('select public.confirm_places(array[2, 1])', 'full, so nothing was booked', 'a full part stops the whole request');
select test.is((select count(*) from public.places), 0::bigint, 'and nothing is half booked');
select public.join_waitlist(1);
select test.is((select status::text from public.places), 'waitlisted', 'a waitlist entry isn’t a booking');
select test.is((select count(*) from public.my_plan_people()), 0::bigint, 'waiting doesn’t reveal who is going');
select test.act_as('farah');
select public.join_waitlist(1);

select test.act_as('asha');
select public.leave_stage(1);
select test.act_as('arjun');
select test.is((select status::text from public.places), 'offered', 'a freed place is offered to whoever waited longest');
select test.act_as('dev');
select test.fails('select public.confirm_places(array[1])', 'full', 'an offered place is held');
select test.act_as('arjun');
select public.leave_stage(1);
select test.act_as('farah');
select test.is((select status::text from public.places), 'offered', 'a declined offer moves on');
select public.confirm_places(array[1]);
select test.is((select status::text from public.places), 'confirmed', 'and can be confirmed');

select test.act_as('asha'); select public.confirm_places(array[2]);
select test.fails($$select public.answer_reconnection(1, array[test.id('farah')])$$, 'took part', 'nobody answers before taking part');

-- The day passes.
reset role;
update public.stages set starts_at = starts_at - interval '3 days', ends_at = ends_at - interval '3 days';

select test.act_as('dev');
select test.fails('select public.confirm_places(array[2])', 'already started', 'past parts can’t be joined');
select test.fails($$select public.answer_reconnection(1, array[test.id('farah')])$$, 'took part', 'only people who took part answer');
select test.act_as('asha');
select test.fails($$select public.answer_reconnection(1, array[test.id('dev')])$$, 'took part', 'only people who took part can be chosen');
select public.answer_reconnection(1, array[test.id('farah'), test.id('meera')]);
select test.is((select count(person_id) from public.my_reconnections()), 0::bigint, 'a one-sided choice reveals nothing');
select test.fails($$select public.answer_reconnection(1, '{}')$$, 'already answered', 'each person answers once');
select test.act_as('farah');
select test.is((select count(person_id) from public.my_reconnections()), 0::bigint, 'being chosen isn’t revealed either');
select test.fails('select * from private.reconnection_choices', 'permission denied', 'choices can’t be read');
select public.answer_reconnection(1, array[test.id('asha')]);
select test.is((select string_agg(first_name, ',') from public.my_reconnections()), 'Asha', 'a mutual choice connects both people');
select test.act_as('meera');
select public.answer_reconnection(1, '{}');
select test.is((select count(person_id) from public.my_reconnections()), 0::bigint, 'skipping reveals nothing');
select test.act_as('asha');
select test.is((select string_agg(first_name, ',') from public.my_reconnections()), 'Farah', 'and the other side sees only the match');

select test.act_as('asha'); insert into public.demand (interest, locality, slot, member_id) values ('food', 'hsr', 'sunday-morning', test.id('asha'));
select test.act_as('dev'); insert into public.demand (interest, locality, slot, member_id) values ('food', 'hsr', 'sunday-morning', test.id('dev'));
select test.is((select people from public.demand_totals()), null::integer, 'small demand totals are hidden');
select test.is((select count(*) from public.demand), 1::bigint, 'members see only their own requests');
select test.act_as('arjun'); insert into public.demand (interest, locality, slot, member_id) values ('food', 'hsr', 'sunday-morning', test.id('arjun'));
select test.act_as('meera');
select test.is((select people from public.demand_totals()), 3, 'hosts see totals from three people');
select test.fails($$insert into public.demand (interest, locality, slot, member_id) values ('food', 'hsr', 'sunday-morning', test.id('farah'))$$, 'row-level security', 'nobody asks as someone else');

-- Circles
select test.act_as('meera');
select test.fails('select public.answer_circle(1, true)', 'mutual connection', 'a circle needs a match');
select test.act_as('asha');
select public.answer_circle(1, true);
select test.is((select person_joined_circle from public.my_reconnections()), false, 'joining alone shows nobody else');
select test.act_as('farah');
select test.is((select person_joined_circle from public.my_reconnections()), false, 'someone outside the circle can’t see who joined');
select public.answer_circle(1, true);
select test.is((select person_joined_circle from public.my_reconnections()), true, 'two people who joined see each other');

-- Offers that nobody answers, and cancelled plans
select test.act_as('meera');
select public.publish_plan(test.plan('Second game')) as plan \gset
select test.fails(format('select public.leave_stage(%s)', (select min(id) from public.stages where plan_id = :plan)), 'cancel the plan', 'hosts don’t slip out of their own plan');
select min(id) as game from public.stages where plan_id = :plan \gset
select test.act_as('asha'); select public.confirm_places(array[:game]);
select test.act_as('arjun'); select public.join_waitlist(:game);
select test.act_as('dev'); select public.join_waitlist(:game);
select test.act_as('asha'); select public.leave_stage(:game);
reset role;
select test.is((select offer_expires_at <= now() + interval '12 hours' from public.places where stage_id = :game and status = 'offered'), true, 'an offer has an end');
update public.places set offer_expires_at = now() - interval '1 minute' where stage_id = :game and status = 'offered';
select test.act_as('farah'); select public.pass_on_expired_offers();
select test.act_as('dev');
select test.is((select status::text from public.places where stage_id = :game), 'offered', 'an unanswered offer passes to the next person');
select test.act_as('arjun');
select test.is((select status::text from public.places where stage_id = :game), 'cancelled', 'and the first person no longer holds it');
select public.join_waitlist(:game);
select test.act_as('dev'); select public.delete_account();
reset role;
select test.is((select count(*) from auth.users where id = test.id('dev')) + (select count(*) from public.demand where member_id = test.id('dev')), 0::bigint, 'deleting an account removes the person and what they added');
select test.act_as('arjun');
select test.is((select status::text from public.places where stage_id = :game), 'offered', 'and their place goes to whoever is waiting');
select test.act_as('meera'); select public.cancel_plan(:plan);
select test.act_as('arjun');
select test.is((select cancelled_at is not null from public.plans where id = :plan), true, 'people with a place see that a plan was cancelled');
select test.act_as('farah');
select test.is((select count(*) from public.plans where id = :plan), 0::bigint, 'nobody else sees it');
select test.fails(format('select public.confirm_places(array[%s])', :game), 'find that plan', 'and nobody can join it');

-- Outings, visits and saved items
reset role;
insert into public.outings (id, title, summary, interest, locality, best_from, best_to, minutes, cost_kind, good_for, tip)
values ('demo-lap', 'Demo lap', 'Flat', 'walks', 'hsr', '06:30', '08:30', 45, 'free', 'Anyone', 'Go twice');
select test.act_as(null);
select test.is((select count(*) from public.outings), 1::bigint, 'guests see outings');
select test.act_as('asha');
select test.fails($$delete from public.outings$$, 'permission denied', 'only the team changes outings');
insert into public.visits (member_id, outing_id) values (test.id('asha'), 'demo-lap');
insert into public.saved_items (member_id, item_id) values (test.id('asha'), 'demo-lap');
select test.fails($$insert into public.saved_items (member_id, item_id) values (test.id('farah'), 'demo-lap')$$, 'row-level security', 'nobody saves for someone else');
select test.act_as('farah');
select test.is((select count(*) from public.visits) + (select count(*) from public.saved_items), 0::bigint, 'visits and saved items are private');

reset role;
select test.is((
  select count(*) from pg_proc where pronamespace::regnamespace::text in ('public', 'private') and has_function_privilege('anon', oid, 'execute')
), 2::bigint, 'guests can call nothing but the count of places left');
select test.is((select count(*) from pg_tables where schemaname in ('public', 'private') and not rowsecurity), 0::bigint, 'every table has row security');
select test.is((
  select count(*) from pg_constraint c
  where c.contype = 'f' and c.connamespace::regnamespace::text in ('public', 'private')
    and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])
), 0::bigint, 'every foreign key has an index');
