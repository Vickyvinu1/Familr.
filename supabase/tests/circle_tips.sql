-- Places recommended to a circle
reset role;
insert into auth.users (id) select test.id(n) from unnest(array['ct-one', 'ct-two', 'ct-three', 'ct-out']) n;
insert into public.profiles (id, first_name) values (test.id('ct-one'), 'One'), (test.id('ct-two'), 'Two'), (test.id('ct-three'), 'Three'), (test.id('ct-out'), 'Out');
insert into private.circles (name, started_by) values ('Tips', test.id('ct-one')) returning id as circle \gset
insert into private.circle_members values (:circle, test.id('ct-one'), 'joined'), (:circle, test.id('ct-two'), 'joined'), (:circle, test.id('ct-three'), 'invited');
create function test.tip(p_type text, p_circle bigint, p_place text, p_note text default '') returns text language sql as $$
  select format('select public.act_tip(%L)', jsonb_build_object('type', p_type, 'circleId', p_circle::text, 'id', p_place, 'note', p_note)) $$;

select test.act_as('ct-one');
select test.tip('recommend-place', :circle, 'osm-n1234567', ' Ask for the corner table ') \gexec
select test.tip('recommend-place', :circle, 'osm-n1234567', 'Go early') \gexec
select test.is(jsonb_array_length(public.my_tips()), 1, 'recommending twice keeps one');
select test.is(public.my_tips() -> 0 ->> 'note', 'Go early', 'with the latest note');
select test.is(public.my_tips() -> 0 ->> 'by', null, 'and it’s marked as the member’s own');
select test.fails(test.tip('recommend-place', :circle, '<script>'), 'couldn’t recommend', 'an ID has to look like one');
select test.fails(test.tip('recommend-place', :circle, 'osm-n1234568', repeat('a', 201)), 'under 200', 'a note is short');
select test.fails('select * from private.place_tips', 'permission denied', 'the table itself is closed');

select test.act_as('ct-two');
select test.is(public.my_tips() -> 0 -> 'by' ->> 'name', 'One', 'the circle sees who recommended it');
select test.tip('unrecommend-place', :circle, 'osm-n1234567') \gexec
select test.is(jsonb_array_length(public.my_tips()), 1, 'nobody takes back someone else’s');
select test.act_as('ct-three');
select test.is(jsonb_array_length(public.my_tips()), 0, 'someone invited sees nothing before joining');
select test.fails(test.tip('recommend-place', :circle, 'osm-n1234567'), 'circle you’re in', 'or recommends');
select test.act_as('ct-out');
select test.is(jsonb_array_length(public.my_tips()), 0, 'nor does anyone outside');
select test.fails(test.tip('recommend-place', :circle, 'osm-n1234567'), 'circle you’re in', 'or recommends');
reset role;
insert into private.blocks values (test.id('ct-two'), test.id('ct-one'));
select test.act_as('ct-two');
select test.is(jsonb_array_length(public.my_tips()), 0, 'a block hides them');
reset role;
delete from private.blocks where blocker_id = test.id('ct-two');
insert into private.standings (member_id, level, reason, until) values (test.id('ct-two'), 'pause', 'Test', now() + interval '1 day');
select test.act_as('ct-two');
select test.fails(test.tip('recommend-place', :circle, 'osm-n1234567'), 'paused', 'a paused account can’t recommend');
reset role;
update private.circle_members set status = 'declined' where circle_id = :circle and member_id = test.id('ct-one');
select test.is((select count(*)::integer from private.place_tips), 0, 'leaving the circle takes them away');
update private.circle_members set status = 'joined' where circle_id = :circle and member_id = test.id('ct-one');
insert into private.place_tips (circle_id, member_id, place_id) select :circle, test.id('ct-one'), 'osm-n' || (1000000 + n) from generate_series(1, 200) n;
select test.act_as('ct-one');
select test.fails(test.tip('recommend-place', :circle, 'osm-n1234567'), '200 places', 'there’s a limit');
select test.tip('recommend-place', :circle, 'osm-n1000001', 'Changed') \gexec
select public.delete_account();
reset role;
select test.is((select count(*)::integer from private.place_tips), 0, 'deleting an account deletes its recommendations');
set role anon;
select test.fails('select public.my_tips()', 'permission denied', 'a visitor sees none');
reset role;
delete from private.circles where id = :circle;
delete from auth.users where id in (test.id('ct-two'), test.id('ct-three'), test.id('ct-out'));
