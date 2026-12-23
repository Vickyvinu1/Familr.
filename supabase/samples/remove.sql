-- Removes everything add.sql created, and whatever members did with it, such as places in a sample plan.
-- Members’ own accounts, plans and posts stay. Safe to run at any time, and more than once.
do $$
declare
  v_people uuid[] := array(select id from auth.users where raw_app_meta_data ->> 'sample' = 'true');
  v_plans bigint[] := array(select id from public.plans where host_id = any (v_people));
  v_circles bigint[] := array(select id from private.circles where plan_id = any (v_plans) or started_by = any (v_people));
  v_requests bigint[] := array(select id from private.buddy_requests where buddy_id = any (v_people) or asker_id = any (v_people) or details like '(Sample) %');
  v_benefits bigint[] := array(select id from private.benefits where partner like 'Sample %');
begin
  -- Nothing links these to a person or plan strongly enough to go with them
  delete from private.messages where thread = any (
    array(select 'plan-' || id from unnest(v_plans) id) || array(select 'circle-' || id from unnest(v_circles) id) || array(select 'buddy-' || id from unnest(v_requests) id)
  ) or exists (select 1 from unnest(v_people) id where position(id::text in thread) > 0);
  delete from private.reads where thread = any (
    array(select 'plan-' || id from unnest(v_plans) id) || array(select 'circle-' || id from unnest(v_circles) id) || array(select 'buddy-' || id from unnest(v_requests) id)
  ) or exists (select 1 from unnest(v_people) id where position(id::text in thread) > 0);
  delete from private.circles where id = any (v_circles);
  delete from private.buddy_requests where id = any (v_requests);
  delete from private.communities where proposed_by = any (v_people);
  delete from private.reports where reporter_id = any (v_people) or about_id = any (v_people);
  delete from private.decisions where decided_by = any (v_people) or about_id = any (v_people);
  delete from public.saved_items where item_id = any (array(select id::text from unnest(v_plans) id));

  -- Points and credits that came from samples, then what was spent on sample benefits
  delete from private.awards where (kind = 'took-part' and ref = any (array(select id::text from unnest(v_plans) id)))
    or (kind in ('helped', 'buddied') and split_part(ref, '/', 1) = any (array(select id::text from unnest(v_people) id)));
  delete from private.awards a where kind = 'milestone'
    and ref::integer > (select count(*) from private.awards b where b.member_id = a.member_id and b.kind = 'took-part');
  delete from private.pool where member_id = any (v_people) or (credits < 0 and exists (
    select 1 from private.redemptions r where r.benefit_id = any (v_benefits) and r.from_pool and r.member_id = pool.member_id and r.redeemed_at = pool.created_at));
  delete from private.redemptions where benefit_id = any (v_benefits);
  delete from private.benefits where id = any (v_benefits);

  -- Everything else belongs to the sample people and goes with them
  delete from auth.users where id = any (v_people);
end $$;
