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
create function test.id(p_name text) returns uuid language sql immutable as $$ select md5(p_name)::uuid $$;

insert into auth.users select test.id(name) from unnest(array['meera','asha','arjun','farah','dev']) name;

select test.act_as('meera');
insert into public.profiles (id, first_name) values (test.id('meera'), 'Meera');
insert into public.plans (host_id, title, interest, locality, format) values (test.id('meera'), 'Saturday badminton', 'badminton', 'hsr', 'community');
insert into public.stages (plan_id, position, title, starts_at, ends_at, venue, cost_kind, amount_rupees, capacity) values
  (1, 1, 'Badminton', now() + interval '1 day', now() + interval '25 hours', 'Demo hall', 'share', 200, 2),
  (1, 2, 'Breakfast', now() + interval '26 hours', now() + interval '27 hours', 'Demo café', 'venue', 150, 4);
select test.is((select count(*) from public.places), 2::bigint, 'the host has a place in every part');
select test.fails($$insert into public.plans (host_id, title, interest, locality, format) values (test.id('asha'), 'Fake', 'food', 'hsr', 'open-plan')$$, 'row-level security', 'nobody can host as someone else');
select test.fails($$insert into public.places values (1, test.id('meera'), 'confirmed')$$, 'permission denied', 'places can’t be written directly');

select test.act_as('asha'); insert into public.profiles (id, first_name) values (test.id('asha'), 'Asha');
select test.act_as('arjun'); insert into public.profiles (id, first_name) values (test.id('arjun'), 'Arjun');
select test.act_as('farah'); insert into public.profiles (id, first_name) values (test.id('farah'), 'Farah');
select test.act_as('dev'); insert into public.profiles (id, first_name) values (test.id('dev'), 'Dev');

select test.act_as(null);
select test.is((select count(*) from public.stages), 2::bigint, 'guests can read plans');
select test.is(public.places_left(1), 1, 'guests see how many places are left');
select test.fails('select * from public.places', 'permission denied', 'guests can’t see who has places');
select test.fails('select * from public.profiles', 'permission denied', 'guests can’t see names');
select test.fails('select public.confirm_places(array[1])', 'permission denied', 'guests can’t join');
select test.fails('select * from public.demand_totals()', 'permission denied', 'guests can’t see demand');

select test.act_as('asha');
select test.is((select count(*) from public.profiles), 1::bigint, 'names are hidden before joining');
select test.fails('select public.join_waitlist(1)', 'places left', 'the waitlist is only for full parts');
select public.confirm_places(array[1]);
select public.confirm_places(array[1]);
select test.is((select count(*) from public.places), 1::bigint, 'joining one part twice books it once, and not the other part');
select test.is((select count(*) from public.profiles), 2::bigint, 'people with a place see each other’s names');
select test.fails($$insert into public.stages (plan_id, position, title, starts_at, ends_at, venue, cost_kind, capacity) values (1, 3, 'X', now() + interval '1 day', now() + interval '2 days', 'X', 'free', 5)$$, 'row-level security', 'only the host adds parts');
with changed as (update public.plans set title = 'Mine now' returning 1) select test.is((select count(*) from changed), 0::bigint, 'only the host edits a plan');

select test.act_as('arjun');
select test.fails('select public.confirm_places(array[2, 1])', 'full, so nothing was booked', 'a full part stops the whole request');
select test.is((select count(*) from public.places), 0::bigint, 'and nothing is half booked');
select public.join_waitlist(1);
select test.is((select status::text from public.places), 'waitlisted', 'a waitlist entry isn’t a booking');
select test.is((select count(*) from public.profiles), 1::bigint, 'waiting doesn’t reveal names');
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
select test.is((select count(*) from public.my_connections()), 0::bigint, 'a one-sided choice reveals nothing');
select test.fails($$select public.answer_reconnection(1, '{}')$$, 'already answered', 'each person answers once');
select test.act_as('farah');
select test.is((select count(*) from public.my_connections()), 0::bigint, 'being chosen isn’t revealed either');
select test.fails('select * from private.reconnection_choices', 'permission denied', 'choices can’t be read');
select public.answer_reconnection(1, array[test.id('asha')]);
select test.is((select string_agg(first_name, ',') from public.my_connections()), 'Asha', 'a mutual choice connects both people');
select test.act_as('meera');
select public.answer_reconnection(1, '{}');
select test.is((select count(*) from public.my_connections()), 0::bigint, 'skipping reveals nothing');
select test.act_as('asha');
select test.is((select string_agg(first_name, ',') from public.my_connections()), 'Farah', 'and the other side sees only the match');

select test.act_as('asha'); insert into public.demand (interest, locality, slot, member_id) values ('food', 'hsr', 'sunday-morning', test.id('asha'));
select test.act_as('dev'); insert into public.demand (interest, locality, slot, member_id) values ('food', 'hsr', 'sunday-morning', test.id('dev'));
select test.is((select people from public.demand_totals()), null::integer, 'small demand totals are hidden');
select test.is((select count(*) from public.demand), 1::bigint, 'members see only their own requests');
select test.act_as('arjun'); insert into public.demand (interest, locality, slot, member_id) values ('food', 'hsr', 'sunday-morning', test.id('arjun'));
select test.act_as('meera');
select test.is((select people from public.demand_totals()), 3, 'hosts see totals from three people');
select test.fails($$insert into public.demand (interest, locality, slot, member_id) values ('food', 'hsr', 'sunday-morning', test.id('farah'))$$, 'row-level security', 'nobody asks as someone else');

reset role;
select test.is((select count(*) from pg_tables where schemaname in ('public', 'private') and not rowsecurity), 0::bigint, 'every table has row security');
select test.is((
  select count(*) from pg_constraint c
  where c.contype = 'f' and c.connamespace::regnamespace::text in ('public', 'private')
    and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])
), 0::bigint, 'every foreign key has an index');
