-- Fictional people and activity, so a test version has something to try. Never run this where real newcomers have joined.
-- The first member also gets a history, at the end. Nothing on screen marks the made-up people, so keep this version private. Each uses an address that can’t receive email, and can’t sign in.
-- Dates count from today, so run remove.sql and then this again when the plans have passed.
/** Sample people are numbered from 1. Number 0 is the first real member. */
create or replace function pg_temp.person(n integer) returns uuid language sql stable as $$
  select case when n = 0 then nullif(current_setting('samples.me', true), '')::uuid else ('5a3b1e00-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid end;
$$;
create or replace function pg_temp.act_as(n integer) returns void language sql as $$
  select set_config('request.jwt.claim.sub', pg_temp.person(n)::text, true), set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true);
$$;
/** A day counted from today in Bengaluru, at a time there */
create or replace function pg_temp.at(p_days integer, p_time time) returns timestamptz language sql stable as $$ select ((now() at time zone 'Asia/Kolkata')::date + p_days + p_time) at time zone 'Asia/Kolkata' $$;
/** Days until the next one of a weekday, where Sunday is 0. Never today. */
create or replace function pg_temp.next(p_day integer) returns integer language sql stable as $$
  select 1 + (p_day - extract(dow from (now() at time zone 'Asia/Kolkata')::date)::integer + 13) % 7;
$$;
create or replace function pg_temp.part(p_title text, p_days integer, p_from time, p_to time, p_venue text, p_kind text, p_rupees integer, p_capacity integer) returns jsonb language sql stable as $$
  select jsonb_build_object('title', p_title, 'starts_at', pg_temp.at(p_days, p_from), 'ends_at', pg_temp.at(p_days, p_to), 'venue', p_venue, 'cost_kind', p_kind, 'amount_rupees', p_rupees, 'capacity', p_capacity);
$$;
/** Published through the app’s own rules. Guests take the first part, and every part when p_all. */
create or replace function pg_temp.plan(p_host integer, p_title text, p_interest text, p_locality text, p_format text, p_parts jsonb, p_guests integer[], p_weeks integer default 1, p_all boolean default true) returns bigint language plpgsql as $$
declare
  v_plan bigint;
  v_guest integer;
begin
  perform pg_temp.act_as(p_host);
  v_plan := public.publish_plan(jsonb_build_object('title', p_title, 'interest', p_interest, 'locality', p_locality, 'format', p_format, 'weeks', p_weeks, 'stages', p_parts));
  foreach v_guest in array p_guests loop
    perform pg_temp.act_as(v_guest);
    perform public.confirm_places(array(select id from public.stages where plan_id = v_plan and (p_all or position = 1)));
  end loop;
  return v_plan;
end $$;
/** Already over, so it can’t go through the app */
create or replace function pg_temp.past_plan(p_host integer, p_title text, p_interest text, p_locality text, p_part jsonb, p_guests integer[]) returns bigint language plpgsql as $$
declare
  v_plan bigint;
  v_stage bigint;
begin
  insert into public.plans (host_id, title, interest, locality, format, ends_at, created_at)
  values (pg_temp.person(p_host), p_title, p_interest::public.interest, p_locality::public.locality, 'open-plan', (p_part ->> 'ends_at')::timestamptz, (p_part ->> 'starts_at')::timestamptz - interval '6 days')
  returning id into v_plan;
  insert into public.stages (plan_id, position, title, starts_at, ends_at, venue, cost_kind, amount_rupees, capacity)
  values (v_plan, 1, p_part ->> 'title', (p_part ->> 'starts_at')::timestamptz, (p_part ->> 'ends_at')::timestamptz, p_part ->> 'venue', (p_part ->> 'cost_kind')::public.cost_kind, (p_part ->> 'amount_rupees')::integer, (p_part ->> 'capacity')::smallint)
  returning id into v_stage;
  insert into public.places (stage_id, member_id, status) select v_stage, pg_temp.person(n), 'confirmed' from unnest(p_guests) n;
  return v_plan;
end $$;
create or replace function pg_temp.say(p_thread text, p_author integer, p_ago interval, p_body text) returns void language sql as $$
  insert into private.messages (thread, author_id, body, created_at) values (p_thread, pg_temp.person(p_author), p_body, now() - p_ago);
$$;
create or replace function pg_temp.post(p_community text, p_author integer, p_kind text, p_ago interval, p_body text, p_anonymous boolean default false) returns bigint language sql as $$
  insert into private.posts (community_id, author_id, kind, body, anonymous, created_at)
  select id, pg_temp.person(p_author), p_kind, p_body, p_anonymous, now() - p_ago from private.communities where name = p_community returning id;
$$;
create or replace function pg_temp.reply(p_post bigint, p_author integer, p_ago interval, p_body text, p_helpful boolean default false) returns void language sql as $$
  insert into private.replies (post_id, author_id, body, created_at, helpful_at)
  values (p_post, pg_temp.person(p_author), p_body, now() - p_ago, case when p_helpful then now() - p_ago / 2 end);
$$;

do $$
declare
  sat integer := pg_temp.next(6);
  sun integer := pg_temp.next(0);
  thu integer := pg_temp.next(4);
  fri integer := pg_temp.next(5);
  tue integer := pg_temp.next(2);
  v_badminton bigint;
  v_games bigint;
  v_walk bigint;
  v_plan bigint;
  v_circle bigint;
  v_post bigint;
  v_id bigint;
  v_member uuid;
begin
  if exists (select 1 from auth.users where raw_app_meta_data ->> 'sample' = 'true') then
    raise exception 'The samples are already here. Run remove.sql first.';
  end if;
  -- Nothing on screen says which records are made up. The people carry a mark in auth.users, and this lists the rest for remove.sql.
  create schema samples;
  create table samples.added (kind text not null, id text not null, primary key (kind, id));
  alter table samples.added enable row level security;
  -- Their plans can’t be joined otherwise. remove.sql turns this off again.
  update private.switches set is_on = true where name = 'demo_plans_open';

  -- People
  create temp table sample_people on commit drop as select * from (values
    (1, 'Meera', 'Moved from Pune this year. Badminton twice a week.', 95),
    (2, 'Arjun', 'New job, new city. Happy to be a beginner at things.', 95),
    (3, 'Farah', 'From Lucknow. Looking for good company and better kebabs.', 95),
    (4, 'Kabir', 'Brings the board games. Teaches the rules once, slowly.', 95),
    (5, 'Nisha', 'First time living away from home.', 95),
    (6, 'Tenzin', 'Early walker. Quiet company is fine.', 95),
    (7, 'Lakshmi', 'Grew up here. Glad to help you find your feet.', 120),
    (8, 'Rohan', 'Moved here four years ago and asked a lot of questions.', 110),
    (9, 'Ananya', 'Studying in Jayanagar. Weekends are free.', 95),
    (10, 'Joseph', 'From Kochi, with a partner and a small child.', 95),
    (11, 'Zoya', 'Makes pottery. Curious about most food.', 95),
    (12, 'Dev', 'Works late, so weekday evenings are best.', 95),
    (13, 'Ishaan', '', 95),
    (14, 'Priya', 'Learning Kannada, one phrase at a time.', 95),
    (15, 'Sana', 'Will travel across the city for biryani.', 95),
    (16, 'Vikram', 'Takes photos on walks. Talks about light too much.', 100),
    (17, 'Leela', 'Likes games where everyone wins or nobody does.', 95),
    (18, 'Imran', 'Cooks when homesick, so quite often.', 95)
  ) as p (n, name, about, days);
  -- Banned accounts can’t sign in, and .example addresses never receive email
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, banned_until,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  select '00000000-0000-0000-0000-000000000000', pg_temp.person(n), 'authenticated', 'authenticated', lower(name) || '@sample.example', '{"sample": true}', '{}',
    now() - days * interval '1 day', now(), '2099-01-01', '', '', '', '' from sample_people;
  insert into public.profiles (id, first_name, confirmed_adult_at, created_at)
  select pg_temp.person(n), name, now() - days * interval '1 day', now() - days * interval '1 day' from sample_people;
  insert into private.settings (member_id, about) select pg_temp.person(n), about from sample_people;

  -- Plans coming up. The venues are made up too.
  v_plan := pg_temp.plan(1, 'Easy badminton, then chai', 'badminton', 'hsr', 'open-plan', jsonb_build_array(
    pg_temp.part('Badminton', sat, '08:00', '09:30', 'Court, HSR Layout', 'share', 150, 6),
    pg_temp.part('Chai', sat, '09:45', '10:30', 'Café, HSR Layout', 'venue', 80, 8)), array[2, 5, 12]);
  perform pg_temp.say('plan-' || v_plan, 1, '5 hours', 'I have two spare rackets. Tell me if you need one.');
  perform pg_temp.say('plan-' || v_plan, 5, '4 hours', 'Yes please! I haven’t played since school.');
  perform pg_temp.say('plan-' || v_plan, 1, '3 hours', 'Perfect, most of us haven’t either.');
  perform pg_temp.plan(6, 'Slow walk before breakfast', 'walks', 'jayanagar', 'open-plan', jsonb_build_array(
    pg_temp.part('Walk', sun, '06:45', '08:00', 'Park gate, Jayanagar', 'free', 0, 10)), array[9, 14, 7], 3);
  v_plan := pg_temp.plan(4, 'Board games for first-timers', 'games', 'indiranagar', 'community', jsonb_build_array(
    pg_temp.part('Games', fri, '19:00', '21:30', 'Games Room, Indiranagar', 'venue', 200, 8)), array[3, 11, 9, 2]);
  perform pg_temp.say('plan-' || v_plan, 4, '1 day', 'Nobody needs to know any rules. We’ll start with something short.');
  perform pg_temp.plan(3, 'Bring a dish from home', 'food', 'koramangala', 'open-plan', jsonb_build_array(
    pg_temp.part('Lunch', sun, '12:30', '14:30', 'Community Kitchen, Koramangala', 'share', 120, 10)), array[10, 14, 11, 5]);
  perform pg_temp.plan(12, 'Thursday evening lake loop', 'walks', 'hsr', 'open-plan', jsonb_build_array(
    pg_temp.part('Walk', thu, '18:30', '19:30', 'Lake gate, HSR Layout', 'free', 0, 8)), array[13]);
  perform pg_temp.plan(8, 'Weekday badminton after work', 'badminton', 'indiranagar', 'community', jsonb_build_array(
    pg_temp.part('Badminton', tue, '19:30', '21:00', 'Sports Hall, Indiranagar', 'share', 180, 8)), array[4, 11], 3);
  perform pg_temp.plan(9, 'Filter coffee and a bookshop', 'food', 'jayanagar', 'open-plan', jsonb_build_array(
    pg_temp.part('Coffee', sat, '10:30', '11:30', 'Coffee Bar, Jayanagar', 'venue', 100, 6),
    pg_temp.part('Bookshop', sat, '11:45', '12:45', 'Bookshop, Jayanagar', 'free', 0, 6)), array[14, 6], 1, false);
  perform pg_temp.plan(10, 'Family morning in the park', 'walks', 'whitefield', 'open-plan', jsonb_build_array(
    pg_temp.part('Park', sun, '09:00', '10:30', 'Park, Whitefield', 'free', 0, 12)), array[7, 3]);
  perform pg_temp.plan(11, 'Two-hour strategy game', 'games', 'koramangala', 'open-plan', jsonb_build_array(
    pg_temp.part('Game', sat + 7, '16:00', '18:30', 'Games Room, Koramangala', 'venue', 250, 5)), array[4, 13, 12]);
  -- Full, so it has a waitlist
  v_plan := pg_temp.plan(2, 'Doubles for four', 'badminton', 'whitefield', 'open-plan', jsonb_build_array(
    pg_temp.part('Doubles', sat, '17:00', '18:30', 'Court, Whitefield', 'share', 200, 4)), array[1, 8, 13]);
  perform pg_temp.act_as(12);
  perform public.join_waitlist((select id from public.stages where plan_id = v_plan));

  -- Plans that are over
  v_badminton := pg_temp.past_plan(1, 'After-work badminton', 'badminton', 'hsr', pg_temp.part('Badminton', -1, '18:30', '20:00', 'Court, HSR Layout', 'share', 150, 10), array[2, 3]);
  v_games := pg_temp.past_plan(4, 'Rainy day board games', 'games', 'indiranagar', pg_temp.part('Games', sat - 14, '15:00', '18:00', 'Games Room, Indiranagar', 'venue', 200, 8), array[5, 11, 12]);
  v_walk := pg_temp.past_plan(6, 'First walk of the month', 'walks', 'jayanagar', pg_temp.part('Walk', sun - 14, '06:45', '08:00', 'Park gate, Jayanagar', 'free', 0, 10), array[7, 10]);

  -- Existing members were at the badminton, so they can try what comes after a plan
  insert into public.places (stage_id, member_id, status)
  select stages.id, member.id, 'confirmed' from public.stages, (select id from public.profiles where id not in (select pg_temp.person(n) from sample_people) order by created_at limit 5) member
  where stages.plan_id = v_badminton;

  -- Everyone would like to meet again. Members see that only if they say so too.
  insert into private.reconnection_answers (plan_id, member_id) select plan, pg_temp.person(n) from (values (v_badminton, 1), (v_badminton, 2), (v_badminton, 3), (v_games, 4), (v_games, 5), (v_games, 11)) a (plan, n);
  insert into private.reconnection_choices (plan_id, chooser_id, chosen_id)
  select a.plan_id, a.member_id, p.member_id from private.reconnection_answers a join public.stages s on s.plan_id = a.plan_id join public.places p on p.stage_id = s.id
  where a.plan_id in (v_badminton, v_games) and p.member_id <> a.member_id;
  insert into private.circles (name, plan_id, started_by) values ('After-work badminton', v_badminton, pg_temp.person(1)) returning id into v_circle;
  insert into private.circle_members select v_circle, pg_temp.person(n), 'joined' from unnest(array[1, 2, 3]) n;
  perform pg_temp.say('circle-' || v_circle, 1, '10 hours', 'Same time next week? I can book the court.');
  perform pg_temp.say('circle-' || v_circle, 3, '9 hours', 'I’m in. My arms may have recovered by then.');
  perform pg_temp.act_as(1);
  perform public.publish_plan(jsonb_build_object('title', 'Badminton again, just us', 'interest', 'badminton', 'locality', 'hsr', 'format', 'open-plan', 'circle_id', v_circle,
    'stages', jsonb_build_array(pg_temp.part('Badminton', tue, '18:30', '20:00', 'Court, HSR Layout', 'share', 150, 8))));
  insert into private.circles (name, plan_id, started_by) values ('Rainy day board games', v_games, pg_temp.person(4)) returning id into v_circle;
  insert into private.circle_members select v_circle, pg_temp.person(n), 'joined' from unnest(array[4, 5, 11]) n;
  perform pg_temp.say('plan-' || v_badminton, 1, '12 hours', 'Thanks for coming, everyone. Someone left a blue water bottle.');
  perform pg_temp.say('plan-' || v_badminton, 2, '11 hours', 'That’s mine! Can I pick it up next time?');
  insert into private.notes (plan_id, kind, from_id, to_id, body) values
    (v_badminton, 'appreciation', pg_temp.person(3), pg_temp.person(1), 'You made it easy to turn up alone.'),
    (v_games, 'appreciation', pg_temp.person(5), pg_temp.person(4), 'Thanks for explaining the rules twice.'),
    (v_walk, 'feedback', pg_temp.person(10), pg_temp.person(6), 'A pin for the exact gate would help.');

  -- City Buddies: three checked, one waiting to be checked
  insert into private.buddies (member_id, status, topics, localities, slots, about, applied_at) values
    (pg_temp.person(7), 'approved', '{everyday,transport,local,first-activity}', '{jayanagar,hsr,koramangala}', '{saturday-morning,sunday-morning}', 'I grew up in Jayanagar. Ask me about markets, buses and which queue to stand in.', now() - interval '60 days'),
    (pg_temp.person(8), 'approved', '{transport,first-activity,food}', '{indiranagar,hsr,whitefield}', '{weekday-evening,saturday-morning}', 'I moved here not knowing anyone. I can come along to your first activity.', now() - interval '50 days'),
    (pg_temp.person(10), 'approved', '{family,everyday}', '{whitefield,indiranagar}', '{sunday-morning}', 'We settled in with a toddler, so I know the parks and the paperwork.', now() - interval '20 days'),
    (pg_temp.person(9), 'pending', '{food,local}', '{jayanagar}', '{sunday-morning}', 'I know the student-friendly places in Jayanagar.', now() - interval '1 day');
  insert into private.buddy_requests (asker_id, buddy_id, topic, locality, slot, details, status, created_at, changed_at) values
    (pg_temp.person(4), pg_temp.person(7), 'everyday', 'jayanagar', 'saturday-morning', 'Where do people buy vegetables near 4th Block?', 'resolved', now() - interval '9 days', now() - interval '5 days'),
    (pg_temp.person(12), null, 'transport', 'hsr', 'saturday-morning', 'What’s the simplest way to get from HSR to the metro?', 'open', now() - interval '1 day', now() - interval '1 day'),
    (pg_temp.person(14), null, 'food', 'indiranagar', 'weekday-evening', 'I’m looking for a small place that cooks Gujarati food.', 'open', now() - interval '6 hours', now() - interval '6 hours');
  insert into private.buddy_requests (asker_id, buddy_id, topic, locality, slot, details, status, created_at)
  values (pg_temp.person(5), pg_temp.person(8), 'first-activity', 'indiranagar', 'weekday-evening', 'I’d like someone to walk in with me the first time.', 'matched', now() - interval '3 days') returning id into v_id;
  perform pg_temp.say('buddy-' || v_id, 8, '2 days', 'Hi! Which activity are you thinking of?');
  perform pg_temp.say('buddy-' || v_id, 5, '1 day', 'The board games on Friday, if you’re free.');
  -- An offer waiting for each existing member, so they can meet a buddy straight away
  for v_member in select id from public.profiles where id not in (select pg_temp.person(n) from sample_people) order by created_at limit 5 loop
    insert into private.buddy_requests (asker_id, buddy_id, topic, locality, slot, details, status)
    values (v_member, pg_temp.person(7), 'transport', 'hsr', 'saturday-morning', 'How do I get around without a car?', 'offered') returning id into v_id;
    insert into samples.added values ('request', v_id::text);
    perform pg_temp.say('buddy-' || v_id, 7, '1 minute', 'Hello, I’m Lakshmi, your City Buddy. Where do you travel most often?');
    insert into private.notes (plan_id, kind, from_id, to_id, body) values (v_badminton, 'appreciation', pg_temp.person(2), v_member, 'Good to have you there. See you at the next one.');
  end loop;

  -- Communities
  insert into private.community_members (community_id, member_id)
  select c.id, pg_temp.person(m.n) from (values
    ('New to Bengaluru', array[1, 2, 3, 5, 7, 8, 9, 10, 12, 13, 14]), ('Badminton, any level', array[1, 2, 4, 5, 8, 13]), ('Food from home', array[3, 7, 10, 11, 14]),
    ('Walks and parks', array[6, 7, 9, 10, 12, 14]), ('Board games', array[2, 4, 5, 9, 11, 12])) v (name, people)
  join private.communities c on c.name = v.name cross join lateral unnest(v.people) m (n);
  v_post := pg_temp.post('New to Bengaluru', 12, 'question', '2 days', 'What did you do in your first month that made the biggest difference?');
  perform pg_temp.reply(v_post, 8, '40 hours', 'Picking one thing to do every week, even when I didn’t feel like it.', true);
  perform pg_temp.reply(v_post, 1, '30 hours', 'Going to the same café until someone recognised me.');
  v_post := pg_temp.post('New to Bengaluru', 5, 'question', '20 hours', 'Is it normal to feel this lonely in the second week?', true);
  perform pg_temp.reply(v_post, 7, '18 hours', 'Very. It eased for most people I’ve helped once they had one regular thing.', true);
  perform pg_temp.reply(v_post, 3, '15 hours', 'Yes, and week five was much better for me.');
  v_post := pg_temp.post('New to Bengaluru', 10, 'recommendation', '4 days', 'Keep photos of your rental agreement and ID on your phone. I’ve been asked for them more often than I expected.');
  perform pg_temp.post('New to Bengaluru', 13, 'recommendation', '7 hours', 'Best flat deals in the city! Pay me a small deposit and I’ll find you one today.');
  v_post := pg_temp.post('Badminton, any level', 2, 'question', '3 days', 'Which racket would you suggest for someone starting again after ten years?');
  perform pg_temp.reply(v_post, 1, '60 hours', 'Borrow one for the first few games. You’ll know what you like after that.', true);
  perform pg_temp.post('Badminton, any level', 8, 'request', '10 hours', 'Looking for one more person on Tuesday evenings in Indiranagar.');
  v_post := pg_temp.post('Food from home', 14, 'question', '2 days', 'Where do you buy good dhokla here?');
  perform pg_temp.reply(v_post, 11, '36 hours', 'I make it at home now. Happy to bring some on Sunday.', true);
  perform pg_temp.post('Food from home', 3, 'appreciation', '6 days', 'Thank you, Joseph, for the appam batter. It tasted like someone’s home.');
  v_post := pg_temp.post('Walks and parks', 9, 'question', '1 day', 'Is anyone else up for walks that start after 8? I’m not a morning person.');
  perform pg_temp.reply(v_post, 6, '20 hours', 'I start at 6:45, but I’d happily do a second lap.');
  perform pg_temp.post('Board games', 4, 'recommendation', '5 days', 'If you’re nervous about rules, start with a game where everyone plays on the same side.');
  v_post := pg_temp.post('Board games', 12, 'request', '12 hours', 'Does anyone have a two-player game I could borrow for a week?');
  perform pg_temp.reply(v_post, 11, '8 hours', 'I do. I’ll bring it on Friday.');

  -- What people would join, for hosts. Totals show from three people up.
  insert into public.demand (interest, locality, slot, member_id)
  select interest::public.interest, locality::public.locality, slot::public.slot, pg_temp.person(n) from (values
    ('badminton', 'hsr', 'weekday-evening', array[2, 3, 5, 12, 13]), ('walks', 'jayanagar', 'sunday-morning', array[7, 9, 10, 14]),
    ('food', 'koramangala', 'sunday-morning', array[3, 5, 11]), ('games', 'indiranagar', 'weekday-evening', array[2, 4, 9, 11, 12, 13]), ('walks', 'whitefield', 'saturday-morning', array[10, 8])
  ) d (interest, locality, slot, people) cross join lateral unnest(d.people) n;

  -- Rewards. None of these partners exist, so the codes only work here.
  insert into private.benefits (partner, title, detail, credits, stock, ends_on) values
    ('Coffee Bar', 'A filter coffee', 'A made-up reward for testing. The code can’t be used anywhere.', 10, 25, private.today() + 60),
    ('Bookshop', '₹100 off a book', 'A made-up reward for testing. The code can’t be used anywhere.', 20, 15, private.today() + 60),
    ('Court', 'An hour of court time', 'A made-up reward for testing. The code can’t be used anywhere.', 40, 5, private.today() + 60);
  insert into samples.added select 'benefit', id::text from private.benefits where partner in ('Coffee Bar', 'Bookshop', 'Court') and detail like 'A made-up reward for testing.%';
  insert into private.pool (credits, member_id) values (30, pg_temp.person(7)), (20, pg_temp.person(1));

  -- Waiting for the safety team
  insert into private.creators (member_id, status, skill, about, applied_at) values
    (pg_temp.person(11), 'approved', 'Pottery', 'Small beginners’ classes at a shared studio.', now() - interval '15 days'),
    (pg_temp.person(14), 'pending', 'Everyday Kannada', 'One-hour sessions for the phrases you need in shops and autos.', now() - interval '2 days');
  insert into private.communities (name, about, interest, locality, proposed_by) values ('Early walkers of Jayanagar', 'A regular walk before 7, and breakfast for anyone who stays.', 'walks', 'jayanagar', pg_temp.person(6));
  insert into private.reports (kind, target, reporter_id, about_id, reason, details, snapshot)
  select 'post', id::text, pg_temp.person(12), author_id, 'selling', 'They’re asking newcomers for a deposit.', body from private.posts where author_id = pg_temp.person(13);
  insert into private.standings (member_id, level, reason, appeal, appeal_text, created_at)
  values (pg_temp.person(2), 'warning', 'Three hosts said you had a place and didn’t come. Giving up a place early lets someone else go.', 'open', 'I was ill for one of these and told the host in the chat.', now() - interval '2 days');
end $$;

-- A history for the first member, who runs the test version: where they’ve been, who they’ve met and what they’ve done.
-- What belongs to that member is listed in samples.added, so remove.sql can take these records and leave their own.
select set_config('samples.me', coalesce((
  select profiles.id::text from public.profiles join auth.users on users.id = profiles.id
  where users.raw_app_meta_data ->> 'sample' is distinct from 'true' order by profiles.created_at limit 1), ''), false);

do $$
declare
  me uuid := pg_temp.person(0);
  sat integer := pg_temp.next(6);
  sun integer := pg_temp.next(0);
  tue integer := pg_temp.next(2);
  fri integer := pg_temp.next(5);
  v_walk bigint;
  v_supper bigint;
  v_met bigint[];
  v_mine bigint[];
  v_plan bigint;
  v_circle bigint;
  v_post bigint;
  v_id bigint;
begin
  if me is null then return; end if;
  insert into samples.added values ('member', me::text);

  -- Where they’ve been, with others
  v_met := array[pg_temp.past_plan(1, 'First Saturday badminton', 'badminton', 'hsr', pg_temp.part('Badminton', sat - 77, '08:00', '09:30', 'Court, HSR Layout', 'share', 150, 8), array[0, 2, 15])];
  v_walk := pg_temp.past_plan(6, 'Sunday walk and breakfast', 'walks', 'jayanagar', pg_temp.part('Walk', sun - 70, '06:45', '08:30', 'Park gate, Jayanagar', 'free', 0, 10), array[0, 9, 16]);
  v_met := v_met || array[v_walk,
    pg_temp.past_plan(4, 'Board games and biscuits', 'games', 'indiranagar', pg_temp.part('Games', fri - 56, '19:00', '21:30', 'Games Room, Indiranagar', 'venue', 200, 8), array[0, 11, 17]),
    pg_temp.past_plan(6, 'Lake loop at sunrise', 'walks', 'hsr', pg_temp.part('Walk', sun - 42, '06:30', '07:45', 'Lake gate, HSR Layout', 'free', 0, 10), array[0, 16, 18]),
    pg_temp.past_plan(3, 'A lunch from three states', 'food', 'koramangala', pg_temp.part('Lunch', sat - 35, '12:30', '14:30', 'Community Kitchen, Koramangala', 'share', 200, 8), array[0, 10, 17, 11]),
    pg_temp.past_plan(8, 'Weeknight doubles', 'badminton', 'indiranagar', pg_temp.part('Badminton', tue - 35, '19:30', '21:00', 'Sports Hall, Indiranagar', 'share', 180, 8), array[0, 1, 15]),
    pg_temp.past_plan(11, 'Puzzle night', 'games', 'indiranagar', pg_temp.part('Puzzles', fri - 21, '19:00', '21:00', 'Games Room, Indiranagar', 'venue', 150, 8), array[0, 4, 17]),
    pg_temp.past_plan(7, 'Old streets on foot', 'walks', 'jayanagar', pg_temp.part('Walk', sun - 21, '07:00', '09:00', 'Market corner, Jayanagar', 'free', 0, 10), array[0, 14, 9]),
    pg_temp.past_plan(15, 'Weekend rally', 'badminton', 'whitefield', pg_temp.part('Badminton', -3, '17:00', '18:30', 'Court, Whitefield', 'share', 180, 6), array[0, 1, 18])];
  -- What they’ve hosted
  v_supper := pg_temp.past_plan(0, 'Potluck for people far from home', 'food', 'indiranagar', pg_temp.part('Dinner', sat - 14, '19:00', '21:30', 'Terrace, Indiranagar', 'share', 100, 8), array[3, 15, 18, 10]);
  v_mine := array[
    pg_temp.past_plan(0, 'Coffee for new arrivals', 'food', 'koramangala', pg_temp.part('Coffee', sat - 49, '10:00', '11:30', 'Coffee Bar, Koramangala', 'venue', 120, 6), array[5, 12, 14]),
    pg_temp.past_plan(0, 'Beginners’ badminton, no pressure', 'badminton', 'hsr', pg_temp.part('Badminton', sat - 28, '08:00', '09:30', 'Court, HSR Layout', 'share', 150, 6), array[2, 5, 13]),
    v_supper];
  insert into samples.added select 'plan', id::text from unnest(v_mine) id;

  -- Everyone at these would like to meet again
  insert into private.reconnection_answers (plan_id, member_id)
  select distinct s.plan_id, p.member_id from public.stages s join public.places p on p.stage_id = s.id where s.plan_id = any (v_met || v_mine);
  insert into private.reconnection_choices (plan_id, chooser_id, chosen_id)
  select a.plan_id, a.member_id, p.member_id from private.reconnection_answers a join public.stages s on s.plan_id = a.plan_id join public.places p on p.stage_id = s.id
  where a.plan_id = any (v_met || v_mine) and p.member_id <> a.member_id;
  insert into private.notes (plan_id, kind, from_id, to_id, body, created_at) values
    (v_met[1], 'appreciation', pg_temp.person(15), me, 'Thanks for swapping sides so I could play one easy game.', now() - interval '72 days'),
    (v_walk, 'appreciation', pg_temp.person(16), me, 'Good company at an unreasonable hour.', now() - interval '64 days'),
    (v_mine[1], 'appreciation', pg_temp.person(5), me, 'I nearly didn’t come. I’m so glad I did.', now() - interval '45 days'),
    (v_mine[1], 'feedback', pg_temp.person(12), me, 'A bigger table next time. We couldn’t all hear each other.', now() - interval '45 days'),
    (v_mine[2], 'appreciation', pg_temp.person(13), me, 'You made it fine to be bad at this.', now() - interval '24 days'),
    (v_supper, 'appreciation', pg_temp.person(3), me, 'Best evening I’ve had since I moved.', now() - interval '10 days'),
    (v_supper, 'appreciation', pg_temp.person(18), me, 'Thank you for writing down what was in each dish.', now() - interval '10 days'),
    (v_supper, 'feedback', pg_temp.person(10), me, 'An earlier start would help those of us with children.', now() - interval '10 days');

  -- What’s coming up
  perform pg_temp.act_as(0);
  perform public.confirm_places(array(select stages.id from public.stages join public.plans on plans.id = plan_id where plans.title = 'Board games for first-timers' and host_id = pg_temp.person(4)));
  perform public.confirm_places(array(select stages.id from public.stages join public.plans on plans.id = plan_id where plans.title = 'Slow walk before breakfast' and host_id = pg_temp.person(6) order by starts_at limit 1));
  v_plan := pg_temp.plan(16, 'Sunrise photo walk', 'walks', 'jayanagar', 'community', jsonb_build_array(pg_temp.part('Walk', sun + 7, '06:30', '08:30', 'Garden gate, Jayanagar', 'free', 0, 8)), array[9, 17, 0]);
  perform pg_temp.say('plan-' || v_plan, 16, '7 hours', 'A phone camera is fine. The light does most of the work.');
  perform pg_temp.plan(17, 'Everyone on the same side', 'games', 'indiranagar', 'open-plan', jsonb_build_array(pg_temp.part('Games', fri + 7, '19:00', '21:30', 'Games Room, Indiranagar', 'venue', 200, 6)), array[4, 11, 0]);
  v_plan := pg_temp.plan(15, 'Biryani, compared', 'food', 'indiranagar', 'open-plan', jsonb_build_array(pg_temp.part('Lunch', sat + 7, '12:30', '14:30', 'Dining Room, Indiranagar', 'venue', 400, 8)), array[3, 10]);
  with saved as (insert into public.saved_items (member_id, item_id) select me, id from unnest(array[v_plan::text, 'moplahs', 'halasuru-lake']) id on conflict do nothing returning item_id)
  insert into samples.added select 'saved', item_id from saved;
  v_plan := pg_temp.plan(0, 'Sunday coffee for new arrivals', 'food', 'koramangala', 'open-plan', jsonb_build_array(pg_temp.part('Coffee', sun, '10:00', '11:30', 'Coffee Bar, Koramangala', 'venue', 120, 6)), array[5, 12, 18]);
  insert into samples.added values ('plan', v_plan::text);
  perform pg_temp.say('plan-' || v_plan, 0, '9 hours', 'I’ve asked for the big table this time.');
  perform pg_temp.say('plan-' || v_plan, 12, '6 hours', 'You listened! See you Sunday.');
  v_plan := pg_temp.plan(0, 'Saturday badminton for beginners', 'badminton', 'hsr', 'open-plan', jsonb_build_array(pg_temp.part('Badminton', sat + 7, '09:00', '10:30', 'Court, HSR Layout', 'share', 150, 4)), array[2, 13, 15]);
  insert into samples.added values ('plan', v_plan::text);
  perform pg_temp.act_as(5);
  perform public.join_waitlist((select id from public.stages where plan_id = v_plan));

  -- Circles, and one invitation to answer
  insert into private.circles (name, plan_id, started_by, created_at) values ('Sunday walkers', v_walk, pg_temp.person(6), now() - interval '63 days') returning id into v_circle;
  insert into private.circle_members select v_circle, pg_temp.person(n), 'joined' from unnest(array[0, 6, 9, 16]) n;
  perform pg_temp.say('circle-' || v_circle, 6, '4 days', 'Mist on the lake this morning. You’d have liked it.');
  perform pg_temp.say('circle-' || v_circle, 0, '4 days', 'I’ll be there this Sunday.');
  insert into private.circles (name, started_by, created_at) values ('Board game regulars', me, now() - interval '15 days') returning id into v_circle;
  insert into samples.added values ('circle', v_circle::text);
  insert into private.circle_members select v_circle, pg_temp.person(n), 'joined' from unnest(array[0, 4, 11, 17]) n;
  perform pg_temp.say('circle-' || v_circle, 0, '3 days', 'Who’s teaching on Friday?');
  perform pg_temp.say('circle-' || v_circle, 4, '2 days', 'Me. I’ve promised to do it once, slowly.');
  perform pg_temp.say('circle-' || v_circle, 11, '2 hours', 'I’m bringing the good biscuits.');
  insert into private.circles (name, plan_id, started_by, created_at) values ('Far from home supper club', v_supper, me, now() - interval '10 days') returning id into v_circle;
  insert into private.circle_members select v_circle, pg_temp.person(n), 'joined' from unnest(array[0, 3, 15, 18]) n;
  perform pg_temp.say('circle-' || v_circle, 3, '5 days', 'Round two is up. Bring something you miss.');
  perform pg_temp.say('circle-' || v_circle, 18, '5 days', 'My mother is already dictating the recipe.');
  perform pg_temp.act_as(3);
  perform public.publish_plan(jsonb_build_object('title', 'Supper club, round two', 'interest', 'food', 'locality', 'indiranagar', 'format', 'open-plan', 'circle_id', v_circle,
    'stages', jsonb_build_array(pg_temp.part('Dinner', sat + 7, '19:00', '21:30', 'Terrace, Indiranagar', 'share', 100, 8))));
  insert into private.circles (name, started_by) values ('Kannada over coffee', pg_temp.person(14)) returning id into v_circle;
  insert into private.circle_members values (v_circle, pg_temp.person(14), 'joined'), (v_circle, pg_temp.person(5), 'joined'), (v_circle, me, 'invited');

  -- One-to-one conversations
  perform pg_temp.say(private.thread_of(me, 'direct-' || pg_temp.person(1)), 1, '3 days', 'You’ve got much better since October.');
  perform pg_temp.say(private.thread_of(me, 'direct-' || pg_temp.person(1)), 0, '3 days', 'High praise. Same court next week?');
  perform pg_temp.say(private.thread_of(me, 'direct-' || pg_temp.person(16)), 0, '2 days', 'Which lens should I borrow for the photo walk?');
  perform pg_temp.say(private.thread_of(me, 'direct-' || pg_temp.person(16)), 16, '2 days', 'None! Just your phone.');
  perform pg_temp.say(private.thread_of(me, 'direct-' || pg_temp.person(15)), 15, '3 hours', 'Are you coming to the biryani lunch? I need a neutral judge.');
  -- Older conversations have been read. The latest few haven’t.
  insert into private.reads (member_id, thread, read_at) select me, thread, now() - interval '4 hours' from private.my_threads(me)
  where thread not in (select 'plan-' || stages.plan_id from public.stages join public.plans on plans.id = plan_id where plans.title = 'After-work badminton') on conflict do nothing;

  -- Communities
  insert into private.communities (name, about, interest, status, proposed_by, created_at) values
    ('Weekend photographers', 'Slow walks with a camera, or a phone. Share what you noticed.', 'walks', 'approved', pg_temp.person(16), now() - interval '50 days'),
    ('Learning Kannada', 'Phrases that help in shops, autos and lifts. Every level is welcome.', null, 'approved', pg_temp.person(14), now() - interval '40 days');
  insert into private.community_members select c.id, pg_temp.person(m.n) from (values
    ('Weekend photographers', array[16, 9, 17, 18, 6]), ('Learning Kannada', array[14, 5, 12, 15, 18, 2]), ('New to Bengaluru', array[15, 16, 17, 18]), ('Food from home', array[15, 18]), ('Board games', array[17])) v (name, people)
  join private.communities c on c.name = v.name cross join lateral unnest(v.people) m (n) on conflict do nothing;
  with joined as (
    insert into private.community_members select id, me from private.communities where name in ('New to Bengaluru', 'Badminton, any level', 'Food from home', 'Walks and parks', 'Board games', 'Weekend photographers', 'Learning Kannada')
    on conflict do nothing returning community_id)
  insert into samples.added select 'community', community_id::text from joined;
  v_post := pg_temp.post('New to Bengaluru', 0, 'question', '68 days', 'What’s a good first thing to join when you don’t know anyone?');
  insert into samples.added values ('post', v_post::text);
  perform pg_temp.reply(v_post, 6, '67 days', 'A walk. You can talk or not talk, and it ends when you want it to.', true);
  v_post := pg_temp.post('Food from home', 0, 'appreciation', '9 days', 'Thank you to everyone who cooked at the potluck. I’ve now eaten in four new states.');
  insert into samples.added values ('post', v_post::text);
  perform pg_temp.reply(v_post, 15, '8 days', 'And you still have my container.');
  v_post := pg_temp.post('Weekend photographers', 0, 'recommendation', '6 days', 'Go back to the same spot three times. I only started seeing it on the third.');
  insert into samples.added values ('post', v_post::text);
  perform pg_temp.reply(v_post, 16, '6 days', 'This is the best advice in here.');
  v_post := pg_temp.post('New to Bengaluru', 17, 'question', '46 days', 'I keep cancelling at the last minute because I’m nervous. How do you get past that?');
  perform pg_temp.reply(v_post, 0, '45 days', 'I tell one person I’m coming. Then it’s easier to go than to explain.', true);
  v_post := pg_temp.post('Badminton, any level', 5, 'question', '30 days', 'Do I need proper court shoes for my first game?');
  perform pg_temp.reply(v_post, 0, '29 days', 'Clean trainers with a flat sole were fine for me. Ask the host about the court.', true);
  v_post := pg_temp.post('Learning Kannada', 18, 'question', '12 days', 'Which phrase has helped you most so far?');
  perform pg_temp.reply(v_post, 0, '11 days', '“Swalpa adjust maadi.” It works in more places than you’d think.', true);
  v_post := pg_temp.post('Learning Kannada', 14, 'recommendation', '3 days', 'Label five things in your kitchen in Kannada. You’ll know them by Friday.');
  perform pg_temp.post('Weekend photographers', 9, 'request', '1 day', 'Could someone show me how to take photos in low light?');

  -- Going alone, and what’s next
  with been as (
    insert into public.visits (member_id, outing_id, visited_on)
    select me, outing, private.today() + days from (values ('agara-lake', tue - 70), ('agara-lake', tue - 49), ('agara-lake', tue - 21), ('agara-lake', -5), ('mtr-hsr', sat - 63), ('mtr-hsr', sat - 21),
      ('lalbagh-walk', sun - 56), ('lalbagh-walk', sun - 28), ('meeple-syrup', sat - 42), ('sheelavanthakere', sun - 35)) v (outing, days)
    on conflict do nothing returning outing_id, visited_on)
  insert into samples.added select 'visit', outing_id || '/' || visited_on from been;
  with next_up as (insert into private.intentions values (me, 'agara-lake', private.today() + tue), (me, 'lalbagh-walk', private.today() + sun + 14) on conflict do nothing returning outing_id, on_date)
  insert into samples.added select 'intention', outing_id || '/' || on_date from next_up;

  -- Help they’ve had
  insert into private.buddy_requests (asker_id, buddy_id, topic, locality, slot, details, status, created_at, changed_at) values
    (me, pg_temp.person(8), 'first-activity', 'indiranagar', 'weekday-evening', 'I’d like company walking in to my first board game night.', 'resolved', now() - interval '62 days', now() - interval '54 days'),
    (me, pg_temp.person(7), 'everyday', 'jayanagar', 'saturday-morning', 'Where can I get a key cut and a cooker repaired?', 'resolved', now() - interval '38 days', now() - interval '33 days');

  -- Points and credits, dated when they were earned. The names match private.settle, so nothing counts twice.
  with earned as (
    insert into private.awards (member_id, kind, ref, xp, credits, credits_left, awarded_on, expires_on)
    select me, kind, ref, xp, credits, credits, day, case when credits > 0 then day + 180 end from (
      select 'solo' as kind, outing_id || '/' || visited_on as ref, 5 as xp, 0 as credits, visited_on as day from public.visits where member_id = me
      union all select 'took-part', id::text, 10, 0, (ends_at at time zone 'Asia/Kolkata')::date from public.plans where id = any (v_met)
      union all select 'hosted', id::text, 20, 10, (ends_at at time zone 'Asia/Kolkata')::date from public.plans where id = any (v_mine)
      union all select 'milestone', '1', 0, 10, private.today() + sat - 77
      union all select 'milestone', '5', 0, 10, private.today() + sat - 35
      union all select 'helped', posts.author_id || to_char(min(replies.helpful_at), '/YYYY-MM'), 20, 10, (min(replies.helpful_at) at time zone 'Asia/Kolkata')::date
        from private.replies join private.posts on posts.id = replies.post_id where replies.author_id = me and replies.helpful_at is not null group by posts.author_id, date_trunc('month', replies.helpful_at)
    ) a on conflict (member_id, kind, ref) do nothing returning id)
  insert into samples.added select 'award', id::text from earned;
  -- One reward used and some credits given away
  insert into private.redemptions (member_id, benefit_id, from_pool, redeemed_at) select me, id, false, now() - interval '20 days' from private.benefits where partner = 'Coffee Bar';
  update private.benefits set stock = stock - 1 where partner = 'Coffee Bar';
  insert into private.pool (credits, member_id, created_at) values (20, me, now() - interval '9 days') returning id into v_id;
  insert into samples.added values ('pool', v_id::text);
  update private.awards set credits_left = 0 where id in (
    select awards.id from private.awards join samples.added on added.kind = 'award' and added.id = awards.id::text where credits > 0 and awarded_on < private.today() - 20 order by awarded_on limit 3);
end $$;

-- Plans in the member’s own name that never happened
update public.plans set origin = 'demo' where id::text in (select id from samples.added where kind = 'plan');

select (select count(*) from auth.users where raw_app_meta_data ->> 'sample' = 'true') as people, (select count(*) from public.plans join auth.users on users.id = host_id where raw_app_meta_data ->> 'sample' = 'true') as plans,
  (select count(*) from private.posts) as posts, (select count(*) from private.buddies) as buddies;
