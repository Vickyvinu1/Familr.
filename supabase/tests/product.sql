-- Everything that goes through act() and social(). Asha and Farah met at plan 1, which Meera hosted.
reset role;
create function test.act(p_type text, p_more jsonb default '{}') returns void language sql as $$ select public.act(jsonb_build_object('type', p_type) || p_more) $$;
create function test.seen(p_path text) returns jsonb language sql as $$ select public.social() #> string_to_array(p_path, '.') $$;
create function test.refuses(p_type text, p_more jsonb, p_pattern text, p_label text) returns void language sql as $$
  select test.fails(format('select test.act(%L, %L)', p_type, p_more), p_pattern, p_label)
$$;
insert into auth.users select test.id(name) from unnest(array['tara','imran','sam']) name;
select test.act_as('tara'); select public.register('Tara', true);
select test.act_as('imran'); select public.register('Imran', true);
select test.act_as('sam'); select public.register('Sam', true);
reset role;
insert into private.staff values (test.id('sam'));

-- Communities
select test.act_as(null);
select test.is(jsonb_array_length(test.seen('communities')), 5, 'guests see the communities');
select test.is(test.seen('messages'), null::jsonb, 'and nothing that belongs to members');
select test.fails($$select public.act('{"type": "join-community", "id": "1"}')$$, 'permission denied', 'guests can’t act');
select test.act_as('tara');
select test.refuses('post', '{"communityId": "1", "kind": "question", "body": "Hi", "anonymous": false}', 'Join the community', 'posting needs membership');
select test.act('join-community', '{"id": "1"}');
select test.refuses('post', '{"communityId": "1", "kind": "appreciation", "body": "Thanks", "anonymous": true}', 'needs your name', 'a thank-you isn’t anonymous');
select test.refuses('post', '{"communityId": "1", "kind": "question", "body": "  ", "anonymous": true}', 'Write something', 'an empty post is refused');
select test.act('post', '{"communityId": "1", "kind": "question", "body": "Which bus goes to HSR?", "anonymous": true}');
select test.act_as('imran');
select test.act('join-community', '{"id": "1"}');
select test.is(test.seen('posts.0.author') #>> '{}', 'A member', 'an anonymous post hides its author');
select test.is(test.seen('posts.0.authorId') #>> '{}', '', 'and their id');
select test.is(position(test.id('tara')::text in public.social()::text), 0, 'in every part of what others receive');
select test.act('reply', '{"postId": "1", "body": "The 500 series."}');
select test.refuses('mark-helpful', '{"replyId": "1"}', 'who asked', 'people can’t thank themselves');
select test.act_as('tara');
select test.act('reply', '{"postId": "1", "body": "Got it."}');
select test.act('mark-helpful', '{"replyId": "1"}');
select test.act_as('imran');
select test.is(test.seen('posts.0.replies.1.author') #>> '{}', 'The person who asked', 'an anonymous author stays hidden when they reply');
select test.is(test.seen('awards.0') ->> 'kind', 'helped', 'a helpful answer is a contribution');
select test.is(jsonb_array_length(test.seen('awards')), 1, 'and counts once however often it is read');
select test.refuses('propose-community', '{"name": "Runners", "about": "Running", "interest": "walks", "locality": null, "agree": true}', 'three contributions', 'new communities come from people who have contributed');
select test.act_as(null);
select test.is(test.seen('posts.0.replies.0.author') #>> '{}', 'A member', 'guests see no names at all');

-- Circles and conversations
select test.act_as('meera');
select test.refuses('answer-circle', '{"planId": "1", "join": true}', 'mutual connection', 'a circle needs a match');
select test.act_as('asha');
select test.act('answer-circle', '{"planId": "1", "join": true}');
select test.is(jsonb_array_length(test.seen('circles.0.members')), 0, 'joining alone shows nobody else');
select test.act_as('farah');
select test.is(jsonb_array_length(test.seen('circles')), 0, 'someone outside the circle can’t see who joined');
select test.refuses('say', '{"key": "circle-1", "body": "Hello"}', 'isn’t open to you', 'or write in it');
select test.act('answer-circle', '{"planId": "1", "join": true}');
select test.is(test.seen('circles.0.members.0') ->> 'name', 'Asha', 'two people who joined see each other');
select test.act('say', '{"key": "circle-1", "body": "Again on Saturday?"}');
select test.act('say', jsonb_build_object('key', 'direct-' || test.id('asha'), 'body', 'Hi Asha'));
select test.act_as('asha');
select test.is(test.seen('unread')::text, jsonb_build_object('circle-1', 1, 'direct-' || test.id('farah'), 1)::text, 'both conversations show as unread');
select test.is((public.social() -> 'messages' -> ('direct-' || test.id('farah')) -> 0) ->> 'body', 'Hi Asha', 'a direct message arrives under the sender');
select test.act('read', '{"key": "circle-1"}');
select test.is(test.seen('unread.circle-1'), null::jsonb, 'reading clears the count');
select test.refuses('say', jsonb_build_object('key', 'direct-' || test.id('meera'), 'body', 'Hi'), 'isn’t open to you', 'nobody writes to someone they aren’t connected with');
select test.refuses('say', '{"key": "direct-nonsense", "body": "Hi"}', 'isn’t open to you', 'and made-up conversations are refused');
select test.refuses('start-circle', jsonb_build_object('name', 'Us', 'personIds', jsonb_build_array(test.id('meera'))), 'connected with', 'only connections can be invited');
select test.act('start-circle', jsonb_build_object('name', 'Sunday people', 'personIds', jsonb_build_array(test.id('farah'))));
select test.refuses('answer-invite', '{"circleId": "99", "join": true}', 'find that circle', 'nobody joins a circle without an invitation');
select test.act_as('tara');
select test.refuses('answer-invite', '{"circleId": "2", "join": true}', 'find that circle', 'or one meant for others');
select test.act_as('farah');
select test.is(test.seen('circles.0') ->> 'status', 'invited', 'an invitation waits for an answer');

-- A plan for one circle
select test.act_as('asha');
select public.publish_plan(test.plan('Circle game') || '{"circle_id": 1, "weeks": 2}') as private_plan \gset
select test.is((select count(*) from public.plans where title = 'Circle game'), 2::bigint, 'a weekly plan is published once for each week');
select min(id) as private_stage from public.stages where plan_id = :private_plan \gset
select test.act_as('farah');
select test.is((select count(*) from public.plans where circle_id = 1), 2::bigint, 'the circle sees its plans');
select public.confirm_places(array[:private_stage]);
select test.act_as('tara');
select test.is((select count(*) from public.plans where circle_id = 1), 0::bigint, 'nobody else does');
select test.fails(format('select public.confirm_places(array[%s])', :private_stage), 'find that plan', 'or can join by guessing');
select test.fails($$select public.publish_plan(test.plan('Sneaky') || '{"circle_id": 1}')$$, 'circle you’re in', 'or publish to it');
select test.fails($$select public.publish_plan(test.plan('Forever') || '{"weeks": 5}')$$, 'four weeks', 'repeats have a limit');

-- City Buddy
select test.refuses('buddy-apply', '{"topics": ["transport"], "localities": ["hsr"], "slots": ["weekday-evening"], "about": "Here for years", "agree": false}', 'promise', 'buddies agree to the promise');
select test.act('buddy-apply', '{"topics": ["transport"], "localities": ["hsr"], "slots": ["weekday-evening"], "about": "Here for years", "agree": true}');
select test.act_as('arjun');
select test.act('buddy-ask', '{"topic": "transport", "locality": "hsr", "slot": "weekday-evening", "details": "Getting to work by bus"}');
select test.act_as('tara');
select test.is(jsonb_array_length(test.seen('openRequests')), 0, 'nobody sees requests before they are approved');
select test.refuses('buddy-offer', '{"id": "1"}', 'already helping', 'or can offer');
select test.refuses('desk-decide', jsonb_build_object('item', 'buddy', 'id', test.id('tara'), 'decision', 'approve'), 'safety team', 'members can’t approve themselves');
select test.act_as('sam');
select test.is(test.seen('desk.0') ->> 'item', 'buddy', 'the team sees applications');
select test.act('desk-decide', jsonb_build_object('item', 'buddy', 'id', test.id('tara'), 'decision', 'approve'));
select test.act_as('tara');
select test.is(position('Arjun' in (public.social() -> 'openRequests')::text) + position(test.id('arjun')::text in public.social()::text), 0, 'a request never says who asked');
select test.act('buddy-offer', '{"id": "1"}');
select test.is(test.seen('requests.0.person'), 'null'::jsonb, 'not even after offering');
select test.refuses('say', '{"key": "buddy-1", "body": "Hi"}', 'isn’t open to you', 'and nobody talks before both agree');
select test.act_as('arjun');
select test.is(test.seen('requests.0.person') ->> 'name', 'Tara', 'the person who asked sees who is offering');
select test.act('buddy-answer', '{"id": "1", "accept": true}');
select test.act('say', '{"key": "buddy-1", "body": "Thanks!"}');
select test.act_as('tara');
select test.is(test.seen('requests.0.person') ->> 'name', 'Arjun', 'after both agree, the buddy sees a name');
select test.act_as('imran');
select test.refuses('buddy-close', '{"id": "1", "outcome": "withdrawn"}', 'already closed', 'outsiders can’t close a request');
select test.act_as('arjun');
select test.act('buddy-close', '{"id": "1", "outcome": "resolved"}');
select test.act_as('tara');
select test.is(test.seen('awards.0') ->> 'kind', 'buddied', 'helping someone settle in is a contribution');

-- Blocking and reporting
select test.act_as('asha');
select test.act('block', jsonb_build_object('personId', test.id('farah')));
select test.act_as('farah');
select test.refuses('say', jsonb_build_object('key', 'direct-' || test.id('asha'), 'body', 'Hello?'), 'isn’t open to you', 'a block ends direct messages');
select test.is((select count(person_id) from public.my_reconnections()), 0::bigint, 'and the connection');
select test.is(position('"blocked": []' in public.social()::text) > 0, true, 'without saying so');
select test.act_as('asha');
select test.act('unblock', jsonb_build_object('personId', test.id('farah')));
select test.refuses('block', jsonb_build_object('personId', test.id('sam')), 'find that person', 'people can’t probe for strangers');
select test.refuses('report', '{"kind": "message", "id": "3", "reason": "other", "details": ""}', 'find what', 'only people in a conversation can report it');
select test.act('report', '{"kind": "post", "id": "1", "reason": "selling", "details": ""}');
select test.act('report', '{"kind": "post", "id": "1", "reason": "selling", "details": ""}');
select test.act_as('arjun'); select test.act('report', '{"kind": "post", "id": "1", "reason": "selling", "details": ""}');
select test.is(jsonb_array_length(test.seen('posts')), 1, 'two people reporting hides nothing');
select test.act_as('farah'); select test.act('report', '{"kind": "post", "id": "1", "reason": "selling", "details": "Spam"}');
select test.is(jsonb_array_length(test.seen('posts')), 0, 'three people reporting hides it for review');
select test.is(position('Farah' in (select (public.social() -> 'desk')::text)), 0, 'members see no reports');
select test.act_as('sam');
select test.is(test.seen('desk.0') ->> 'about', 'Tara', 'the team sees who wrote an anonymous post once it is reported');
select test.is(position('Farah' in (public.social() -> 'desk')::text), 0, 'and not who reported it');
select test.act('desk-decide', '{"item": "report", "id": "1", "decision": "pause"}');
select test.is(jsonb_array_length(test.seen('desk')), 0, 'one decision settles every report about the same thing');
select test.act_as('tara');
select test.refuses('buddy-ask', '{"topic": "food", "locality": "hsr", "slot": "weekday-evening", "details": "Hi"}', 'paused', 'a paused account can’t start anything new');
select test.fails($$select public.publish_plan(test.plan('Paused host'))$$, 'paused', 'or host');
select test.act('appeal', '{"id": "1", "text": "It was a real question."}');
select test.refuses('appeal', '{"id": "1", "text": "Again"}', 'already appealed', 'one decision, one appeal');
select test.act_as('sam');
select test.act('desk-decide', '{"item": "appeal", "id": "1", "decision": "lift"}');
select test.act_as('tara');
select test.act('buddy-ask', '{"topic": "food", "locality": "hsr", "slot": "weekday-evening", "details": "Hi"}');

-- After a plan: thanks, feedback and absence
select test.act_as('asha');
select test.act('thank', jsonb_build_object('planId', '1', 'personId', test.id('meera'), 'body', 'Lovely morning'));
select test.act('feedback', '{"planId": "1", "body": "Start a little later?"}');
select test.act_as('meera');
select test.is((select string_agg(note ->> 'from', '|' order by note ->> 'kind') from jsonb_array_elements(test.seen('notes')) note), 'Asha|', 'thanks come with a name and feedback without');
select test.is((select count(*) from jsonb_array_elements(test.seen('awards')) award where award ->> 'kind' = 'hosted'), 1::bigint, 'hosting people is one contribution');
select test.act('mark-absent', jsonb_build_object('planId', '1', 'personId', test.id('farah')));
select test.act_as('farah');
select test.is(test.seen('absences.0') #>> '{}', '1', 'someone marked absent is told');
select test.refuses('thank', jsonb_build_object('planId', '1', 'personId', test.id('meera'), 'body', 'Hi'), 'took part', 'and no longer counts as taking part');
select test.act('dispute-absence', '{"planId": "1"}');
select test.act('thank', jsonb_build_object('planId', '1', 'personId', test.id('meera'), 'body', 'Hi'));
select test.act_as('sam');
select test.is(position('they were there' in (public.social() -> 'desk')::text) > 0, true, 'a dispute goes to the team');

-- Credits
reset role;
insert into private.benefits (partner, title, detail, credits, stock, ends_on) values ('Demo café', 'Coffee', 'One', 15, 5, current_date + 30);
select test.act_as('meera');
select test.refuses('redeem', '{"benefitId": "1", "fromPool": false}', 'enough credits', 'nobody spends credits they don’t have');
select test.refuses('donate', '{"credits": -5}', 'how many', 'nobody gives a negative amount');
reset role;
select private.give(test.id('meera'), 'helped', 'demo-' || n, 20, 10) from generate_series(1, 3) n;
update private.awards set expires_on = current_date + 5 where member_id = test.id('meera') and ref = 'demo-2';
update private.awards set expires_on = current_date - 5 where member_id = test.id('meera') and ref = 'demo-3';
select test.act_as('meera');
select test.act('donate', '{"credits": 15}');
reset role;
select test.is((select credits_left from private.awards where member_id = test.id('meera') and ref = 'demo-2'), 0, 'credits that expire first are spent first');
select test.is((select credits_left from private.awards where member_id = test.id('meera') and ref = 'demo-3'), 10, 'and expired ones aren’t spent');
select test.act_as('arjun');
select test.act('redeem', '{"benefitId": "1", "fromPool": true}');
select test.is(test.seen('pool')::integer, 0, 'a gift covers a new member’s benefit');
select test.refuses('redeem', '{"benefitId": "1", "fromPool": true}', 'once a month', 'once a month');
select test.is((public.social() -> 'redemptions' -> 0 ->> 'code') ~ '^[0-9A-F]{8}$', true, 'and gives a code');

-- Paid experiences
reset role;
create function test.paid(p_free integer default 1) returns jsonb language sql as $$
  select jsonb_set(jsonb_set(test.plan('Pottery'), '{stages}', jsonb_build_array(test.plan() #> '{stages,0}' || '{"cost_kind": "price", "amount_rupees": 900, "capacity": 4}')), '{format}', '"paid"') || jsonb_build_object('free_places', p_free)
$$;
select test.paid() as paid \gset
select test.act_as('imran');
select test.fails(format('select public.publish_plan(%L)', :'paid'), 'verified creator', 'paid experiences need a verified creator');
select test.fails($$select public.publish_plan(jsonb_set(test.plan('Markup'), '{stages,0,cost_kind}', '"price"'))$$, 'actual costs', 'members can’t charge a price');
select test.act('creator-apply', '{"skill": "Pottery", "about": "Ten years", "agree": true}');
select test.act_as('sam');
select test.act('desk-decide', jsonb_build_object('item', 'creator', 'id', test.id('imran'), 'decision', 'approve'));
select test.act_as('imran');
select test.fails(format('select public.publish_plan(%L)', :'paid'), 'aren’t open yet', 'and stay closed until the switch is on');
reset role;
update private.switches set is_on = true;
select test.act_as('imran');
select public.publish_plan(:'paid') as paid_plan \gset
select min(id) as paid_stage from public.stages where plan_id = :paid_plan \gset
select test.act_as('arjun');
select public.confirm_places(array[:paid_stage], true);
select test.is(test.seen('freeStages.0') #>> '{}', (:paid_stage)::text, 'a free place can be taken');
select test.act_as('tara');
select test.fails(format('select public.confirm_places(array[%s], true)', :paid_stage), 'free places are taken', 'and only as many as were offered');
select test.fails(format('select public.confirm_places(array[%s], true)', :private_stage), 'find that plan', 'and only where they exist');
reset role;
update private.switches set is_on = false;

-- What one member chooses for themselves
select test.act_as('tara');
select test.act('save-settings', '{"about": "New from Pune", "suggestions": false, "motivation": "impact"}');
select test.act('take-challenge', '{"challenge": "regular"}');
select test.is(test.seen('settings.suggestions'), 'false'::jsonb, 'suggestions can be turned off');
select test.act('plan-outing', jsonb_build_object('outingId', 'demo-lap', 'date', current_date + 2));
select test.is(jsonb_array_length(test.seen('intentions')), 1, 'an outing can be planned');
select test.refuses('plan-outing', jsonb_build_object('outingId', 'demo-lap', 'date', current_date + 60), 'four weeks', 'not too far ahead');
select test.refuses('nonsense', '{}', 'don’t know', 'unknown commands are refused');
select test.fails('select * from private.messages', 'permission denied', 'nothing private can be read directly');

select public.use_companion() from generate_series(1, 20);
select test.fails('select public.use_companion()', 'one day', 'the companion has a daily limit');

-- Leaving
select test.act_as('farah'); select public.delete_account();
reset role;
select test.is((select count(*) from private.messages where thread like 'direct-%'), 0::bigint, 'leaving removes direct conversations on both sides');
select test.is((select count(*) from private.reports where reporter_id is null) > 0, true, 'and keeps reports without the name');
