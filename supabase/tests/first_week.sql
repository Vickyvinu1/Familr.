-- F01, F03, F07, F08 and F09, with fictional people. Runs after rules.sql and product.sql, on the same throwaway database.
reset role;
insert into auth.users (id, raw_app_meta_data) select test.id(name), case when name = 'fw-made-up' then '{"sample": true}'::jsonb else '{}' end
from unnest(array['fw-host', 'fw-guest', 'fw-friend', 'fw-made-up', 'fw-late', 'fw-old']) name;
insert into public.profiles (id, first_name) select test.id(name), 'Demo' from unnest(array['fw-host', 'fw-guest', 'fw-friend', 'fw-made-up', 'fw-late', 'fw-old']) name;

create function test.fw_plan(p_host text, p_title text, p_more jsonb default '{}', p_venue text default 'Demo hall, front desk') returns bigint language plpgsql as $$
begin
  perform test.act_as(p_host);
  return public.publish_plan(jsonb_build_object('title', p_title, 'interest', 'badminton', 'locality', 'hsr', 'format', 'open-plan', 'stages', jsonb_build_array(
    jsonb_build_object('title', 'Badminton', 'starts_at', date_trunc('hour', now()) + interval '2 days', 'ends_at', date_trunc('hour', now()) + interval '2 days 1 hour', 'venue', p_venue, 'cost_kind', 'share', 'amount_rupees', 150, 'capacity', 6, 'venue_status', 'booked'),
    jsonb_build_object('title', 'Chai', 'starts_at', date_trunc('hour', now()) + interval '2 days 1 hour', 'ends_at', date_trunc('hour', now()) + interval '2 days 2 hours', 'venue', 'Demo stall', 'cost_kind', 'venue', 'amount_rupees', 80, 'capacity', 6))) || p_more);
end $$;
create temp table fw (name text primary key, id bigint);
grant all on fw to anon, authenticated;

-- F01. Made-up plans
insert into fw values ('demo', test.fw_plan('fw-made-up', 'Made-up game')), ('real', test.fw_plan('fw-host', 'Real game', '{"details": {"bring": " Shoes ", "landmark": "The notice board", "level": "new", "firstTimers": true, "phone": "none of yours"}}'));
reset role;
select test.is((select origin from public.plans where id = (select id from fw where name = 'demo')), 'demo', 'a made-up host’s plan is marked by where it came from');
select test.is((select origin from public.plans where id = (select id from fw where name = 'real')), 'member', 'a member’s plan is a member’s plan');
select test.is((select is_on from private.switches where name = 'demo_plans_open'), false, 'made-up plans start closed where there are none');
set role anon;
select test.is((select count(*)::integer from public.plans where id = (select id from fw where name = 'demo')), 0, 'a visitor can’t find a made-up plan');
select test.is((select count(*)::integer from public.stages where plan_id = (select id from fw where name = 'demo')), 0, 'or its times and place');
select test.is((select count(*)::integer from public.plans where id = (select id from fw where name = 'real')), 1, 'and does find a member’s plan');
reset role;
create temp table fw_stage as select stages.id, stages.position, fw.name from public.stages join fw on fw.id = plan_id;
grant select on fw_stage to anon, authenticated;
select test.act_as('fw-guest');
select test.fails(format('select public.confirm_places(array[%s])', (select id from fw_stage where name = 'demo' and position = 1)), 'We couldn’t find that plan.', 'a made-up plan can’t be joined with its number either');
select test.fails(format('select public.join_waitlist(%s)', (select id from fw_stage where name = 'demo' and position = 1)), 'We couldn’t find that plan.', 'nor waited for');
select public.confirm_places(array[(select id from fw_stage where name = 'real' and position = 1)]);
reset role;
select test.is((select count(*)::integer from public.places where member_id = test.id('fw-guest') and status = 'confirmed'), 1, 'a member’s plan still works');

update private.switches set is_on = true where name = 'demo_plans_open';
select test.act_as('fw-guest');
select test.is((select count(*)::integer from public.plans where id = (select id from fw where name = 'demo')), 1, 'with the switch on, a test version still has its made-up plans');
select public.confirm_places(array[(select id from fw_stage where name = 'demo' and position = 1)]);
reset role;
update private.switches set is_on = false where name = 'demo_plans_open';
select test.act_as('fw-guest');
select test.is((select count(*)::integer from public.plans where id = (select id from fw where name = 'demo')), 1, 'someone who already had a place still sees it after the switch goes off');
select test.act_as('fw-friend');
select test.is((select count(*)::integer from public.plans where id = (select id from fw where name = 'demo')), 0, 'and nobody new does');
reset role;

-- Requests by made-up people
insert into public.demand (interest, locality, slot, member_id) select 'games', 'jayanagar', 'weekday-evening', id from (values (test.id('fw-host')), (test.id('fw-friend')), (test.id('fw-made-up'))) x (id);
select test.act_as('fw-guest');
select test.is((select people from public.demand_totals() where interest = 'games' and locality = 'jayanagar' and slot = 'weekday-evening'), null, 'a made-up person’s request isn’t counted');
reset role;

-- Set aside and put back
create temp table fw_aside as select * from private.set_aside(array[(select id from fw where name = 'real')]);
select test.is((select real_bookings from fw_aside), 1::bigint, 'setting a plan aside says how many real people have a place');
select test.is((select count(*)::integer from public.places join fw_stage on fw_stage.id = stage_id where name = 'real' and status = 'confirmed'), 3, 'and keeps every booking');
select test.act_as('fw-friend');
select test.is((select count(*)::integer from public.plans where id = (select id from fw where name = 'real')), 0, 'nobody new finds it meanwhile');
reset role;
select private.put_back(array[(select id from fw where name = 'real')]);
select test.act_as('fw-friend');
select test.is((select count(*)::integer from public.plans where id = (select id from fw where name = 'real')), 1, 'and it can be put back');
select test.fails('select private.set_aside(array[1])', 'permission denied', 'members can’t set plans aside');

-- F07. Details
reset role;
select test.is((select details from public.plans where id = (select id from fw where name = 'real')), '{"bring": "Shoes", "level": "new", "landmark": "The notice board", "firstTimers": true}'::jsonb, 'details are kept, tidied, and nothing else gets in');
select test.is((select string_agg(coalesce(venue_status, 'not said'), ', ' order by position) from public.stages where plan_id = (select id from fw where name = 'real')), 'booked, not said', 'each part says whether its place is booked');
select test.fails($$ select test.fw_plan('fw-host', 'At home', '{}', 'Flat 402, Demo Towers') $$, 'Choose a public place', 'a home address can’t be a venue');
select test.fails($$ select test.fw_plan('fw-host', 'At home', '{"details": {"landmark": "my house, blue gate"}}') $$, 'Choose a public landmark', 'or a landmark');
reset role;

-- F08. A yes to a time and a cost
select test.act_as('fw-friend');
create temp table fw_seen as select jsonb_agg(jsonb_build_object('stage_id', id, 'starts_at', starts_at, 'cost_kind', cost_kind, 'amount_rupees', amount_rupees)) as seen from public.stages where plan_id = (select id from fw where name = 'real');
grant select on fw_seen to authenticated;
reset role;
update public.stages set amount_rupees = 180 where id = (select id from fw_stage where name = 'real' and position = 1);
select test.act_as('fw-friend');
select test.fails(format('select public.confirm_places(array[%s], false, %L)', (select string_agg(id::text, ', ') from fw_stage where name = 'real'), (select seen from fw_seen)), 'The time or cost of badminton has changed', 'a changed price has to be agreed again');
select test.is((select count(*)::integer from public.places where member_id = test.id('fw-friend')), 0, 'and neither part was booked');
reset role;
update public.stages set amount_rupees = 150 where id = (select id from fw_stage where name = 'real' and position = 1);
select test.act_as('fw-friend');
select public.confirm_places(array[(select id from fw_stage where name = 'real' and position = 1)], false, (select seen from fw_seen));
select public.confirm_places(array[(select id from fw_stage where name = 'real' and position = 1)], false, (select seen from fw_seen));
select test.is((select count(*)::integer from public.places where member_id = test.id('fw-friend') and confirmed_at is not null), 1, 'the same yes twice is one place');
reset role;

-- F03. Closed days
update public.outings set opening = opening || '{"exceptions": [{"date": "2027-03-02", "hours": []}, {"date": "2027-03-08", "hours": [["08:00", "10:00"]]}]}' where id = 'mtr-hsr';
select test.is(private.is_closed('mtr-hsr', '2027-03-01'), true, 'closed on Mondays');
select test.is(private.is_closed('mtr-hsr', '2027-03-03'), false, 'open on Wednesdays');
select test.is(private.is_closed('mtr-hsr', '2027-03-02'), true, 'a one-off closure wins over the usual week');
select test.is(private.is_closed('mtr-hsr', '2027-03-08'), false, 'and so does a one-off opening');
update public.outings set opening = opening - 'exceptions' where id = 'mtr-hsr';
select test.is((select count(*)::integer from public.outings where opening is null and checked_on is not null), 0, 'every real place has structured hours');
select test.is((select count(*)::integer from public.outings where closed_on is not null and not private.is_closed(id, date '2027-03-07' + closed_on)), 0, 'which agree with the closed day already recorded');
select test.is((select count(*)::integer from public.outings where food -> 'diets' is not null), 0, 'and no diet is claimed that no source states');
select test.act_as('fw-guest');
select test.fails(format($$ select public.act('{"type": "plan-outing", "outingId": "mtr-hsr", "date": "%s"}') $$, (select min(d)::date from generate_series(private_today.d + 1, private_today.d + 8, interval '1 day') d where extract(dow from d) = 1)), 'closed that day', 'a closed day can’t be planned')
from (select (now() at time zone 'Asia/Kolkata')::date as d) private_today;
reset role;

-- F09. Off, then on
select test.act_as('fw-guest');
select public.note_event('{"id": "00000000-0000-4000-8000-000000000001-1", "name": "search_completed"}');
reset role;
select test.is((select count(*)::integer from private.events), 0, 'nothing is kept while measurement is off');

update private.switches set is_on = true where name = 'measurement';
-- A made-up month, so the totals are known in advance. Everything is in January 2026, when nothing else happened.
create function test.day(n integer, h integer default 10) returns timestamptz language sql as $$ select (date '2026-01-01' + n - 1 + make_time(h, 0, 0)) at time zone 'Asia/Kolkata' $$;
insert into auth.users (id) select test.id('m' || n) from generate_series(1, 6) n;
insert into public.profiles (id, first_name, created_at) select test.id('m' || n), 'Demo', test.day(1) from generate_series(1, 6) n;
insert into auth.users (id, raw_app_meta_data) values (test.id('m-made-up'), '{"sample": true}');
insert into public.profiles (id, first_name, created_at) values (test.id('m-made-up'), 'Demo', test.day(1));
create temp table meets (name text, host text, day integer, guests text[]);
insert into meets values
  ('one', 'm1', 5, array['m2', 'm3']), ('two', 'm2', 12, array['m1']),       -- m1 and m2 meet twice, a week apart
  ('three', 'm3', 20, array['m4']), ('same day', 'm3', 20, array['m4']),     -- twice on one day isn’t meeting again
  ('made up', 'm-made-up', 6, array['m5']), ('made up again', 'm-made-up', 13, array['m5']); -- never counted
insert into public.plans (host_id, title, interest, locality, format, ends_at) select test.id(host), 'M ' || name, 'walks', 'hsr', 'open-plan', test.day(day, 11) from meets;
insert into public.stages (plan_id, position, title, starts_at, ends_at, venue, cost_kind, capacity) select plans.id, 1, 'Walk', test.day(day), test.day(day, 11), 'Demo', 'free', 8 from meets join public.plans on plans.title = 'M ' || name;
insert into public.places (stage_id, member_id, status) select stages.id, test.id(guest), 'confirmed' from meets join public.plans on plans.title = 'M ' || name join public.stages on stages.plan_id = plans.id, unnest(guests) guest;
-- m1 starts joining two plans and is confirmed in one. m2 is confirmed in the one they started. A cancelled place was still confirmed.
insert into private.events (id, name, member_id, plan_id, at) select '00000000-0000-4000-8000-00000000000' || v || '-' || n, 'join_started', test.id(who), (select id from public.plans where title = 'M ' || plan), test.day(day) from (values
  (1, 1, 'm1', 'two', 10), (1, 2, 'm1', 'two', 10), (1, 3, 'm1', 'three', 10), (2, 1, 'm2', 'one', 4)) x (v, n, who, plan, day);
insert into private.events (id, name, at) select '00000000-0000-4000-8000-000000000003-' || n, case when n > 3 then 'no_exact_match' else 'search_completed' end, test.day(8) from generate_series(1, 4) n;
insert into private.events (id, name, member_id, at) values ('00000000-0000-4000-8000-000000000001-9', 'search_completed', test.id('m1'), test.day(9));
update public.places set confirmed_at = test.day(11) from public.stages join public.plans on plans.id = plan_id where stages.id = stage_id and plans.title in ('M one', 'M two');
insert into public.visits (member_id, outing_id, visited_on) values (test.id('m5'), 'agara-lake', '2026-01-03'), (test.id('m5'), 'agara-lake', '2026-01-10'), (test.id('m6'), 'agara-lake', '2026-01-03'), (test.id('m6'), 'lalbagh-walk', '2026-01-04'),
  (test.id('m-made-up'), 'agara-lake', '2026-01-03'), (test.id('m-made-up'), 'agara-lake', '2026-01-04');
create temp table totals as select * from private.measures('2026-01-01', '2026-01-31');
select test.is((select part || ' of ' || whole from totals where measure like 'Searches%'), '1 of 4', 'search quality');
select test.is((select part || ' of ' || whole from totals where measure like 'Joins%'), '2 of 3', 'join conversion counts each member and plan once');
select test.is((select part || ' of ' || whole from totals where measure like 'New members%'), '3 of 6', 'activation leaves out made-up plans and people, and anything after two weeks');
select test.is((select part || ' of ' || whole from totals where measure like '%met someone again%'), '2 of 4', 'repeat connection needs two days and the same person');
select test.is((select part || ' of ' || whole from totals where measure like '%alone within%'), '1 of 2', 'solo routine is counted apart');
select test.is((select part || ' and ' || whole from totals where measure like 'Visits without%'), '1 and 2', 'visits without an account and members are never added up');

-- What gets in
select test.act_as('fw-guest');
select public.note_event('{"id": "00000000-0000-4000-8000-0000000000aa-1", "name": "search_completed", "surface": "explore", "category": "food", "results": "1-3", "text": "secret", "email": "x"}');
select public.note_event('{"id": "00000000-0000-4000-8000-0000000000aa-1", "name": "search_completed", "surface": "explore"}');
select public.note_event('{"id": "00000000-0000-4000-8000-0000000000aa-2", "name": "anything else"}');
select public.note_event('{"id": "00000000-0000-4000-8000-0000000000aa-3", "name": "search_completed", "surface": "somewhere private"}');
select public.note_event(jsonb_build_object('id', '00000000-0000-4000-8000-0000000000aa-4', 'name', 'join_started', 'plan_id', (select id from fw where name = 'demo')));
select test.fails('select * from private.events', 'permission denied', 'members can’t read events');
select test.fails('select * from private.measures(''2026-01-01'', ''2026-01-31'')', 'permission denied', 'or the measures');
reset role;
select test.is((select count(*)::integer from private.events where left(id, 36) = '00000000-0000-4000-8000-0000000000aa'), 1, 'sent twice counts once, and unknown events, values and made-up plans don’t count');
select test.is((select e::text like '%secret%' from private.events e where id = '00000000-0000-4000-8000-0000000000aa-1'), false, 'nothing anyone wrote is kept');
select test.act_as('fw-guest'); select public.delete_account(); reset role;
select test.is((select count(*)::integer from private.events where left(id, 36) = '00000000-0000-4000-8000-0000000000aa'), 0, 'deleting an account deletes its events');

-- Leave the database as the next file expects it
update private.switches set is_on = false where name = 'measurement';
delete from private.events;
delete from auth.users where id in (select test.id(name) from unnest(array['fw-host', 'fw-friend', 'fw-made-up', 'fw-late', 'fw-old', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm-made-up']) name);
