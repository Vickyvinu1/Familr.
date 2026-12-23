-- Writing

create function private.act_community(me uuid, c jsonb) returns void language plpgsql set search_path = '' as $$
declare
  v_id bigint := (coalesce(c ->> 'communityId', c ->> 'postId', c ->> 'replyId', c ->> 'id'))::bigint;
  v_interest public.interest;
begin
  case c ->> 'type'
    when 'join-community' then
      insert into private.community_members select id, me from private.communities where id = v_id and status = 'approved' on conflict do nothing;
    when 'leave-community' then
      delete from private.community_members where community_id = v_id and member_id = me;
    when 'post' then
      if not exists (select 1 from private.community_members where community_id = v_id and member_id = me) then
        raise exception 'Join the community before you post.' using errcode = '22023';
      end if;
      if c ->> 'kind' = 'appreciation' and (c ->> 'anonymous')::boolean then
        raise exception 'A thank-you needs your name on it.' using errcode = '22023';
      end if;
      insert into private.posts (community_id, author_id, kind, body, anonymous)
      values (v_id, me, c ->> 'kind', private.text_field(c, 'body', 1000), (c ->> 'anonymous')::boolean);
    when 'reply' then
      if not exists (
        select 1 from private.posts join private.community_members using (community_id)
        where posts.id = v_id and posts.hidden_at is null and community_members.member_id = me and not private.is_blocked(me, posts.author_id)
      ) then raise exception 'Join the community before you reply.' using errcode = '22023'; end if;
      insert into private.replies (post_id, author_id, body) values (v_id, me, private.text_field(c, 'body', 1000));
    when 'remove' then
      if c ->> 'kind' = 'post' then delete from private.posts where id = v_id and author_id = me;
      else delete from private.replies where id = v_id and author_id = me;
      end if;
    when 'mark-helpful' then
      update private.replies set helpful_at = now() from private.posts
      where replies.id = v_id and posts.id = replies.post_id and posts.author_id = me and replies.author_id <> me and replies.helpful_at is null;
      if not found then raise exception 'Only the person who asked can mark an answer.' using errcode = '22023'; end if;
    when 'propose-community' then
      if (c ->> 'agree')::boolean is not true then
        raise exception 'Agree to look after the community first.' using errcode = '22023';
      end if;
      v_interest := (c ->> 'interest')::public.interest;
      -- Assumption: three contributions, or five people already asking for this
      if private.contributions(me) < 3 and (
        select count(distinct member_id) from public.demand where interest = v_interest and (c ->> 'locality' is null or locality = (c ->> 'locality')::public.locality)
      ) < 5 then
        raise exception 'You can suggest a community after three contributions, or when five people have asked for it.' using errcode = '22023';
      end if;
      if exists (select 1 from private.communities where proposed_by = me and status = 'pending') then
        raise exception 'We’re still looking at your last suggestion.' using errcode = '22023';
      end if;
      begin
        insert into private.communities (name, about, interest, locality, proposed_by)
        values (private.text_field(c, 'name', 60), private.text_field(c, 'about', 200), v_interest, (c ->> 'locality')::public.locality, me);
      exception
        when unique_violation then raise exception 'There’s already a community with that name.' using errcode = '22023';
        when check_violation then raise exception 'Give it a name of at least three characters.' using errcode = '22023';
      end;
  end case;
end $$;

create function private.act_circle(me uuid, c jsonb) returns void language plpgsql set search_path = '' as $$
declare
  v_plan bigint := (c ->> 'planId')::bigint;
  v_circle bigint := (c ->> 'circleId')::bigint;
  v_people uuid[];
  v_thread text;
begin
  case c ->> 'type'
    when 'say' then
      select thread into v_thread from private.my_threads(me) where key = c ->> 'key';
      if not found then raise exception 'This conversation isn’t open to you.' using errcode = '22023'; end if;
      insert into private.messages (thread, author_id, body) values (v_thread, me, private.text_field(c, 'body', 1000));
      insert into private.reads values (me, v_thread) on conflict (member_id, thread) do update set read_at = now();
    when 'read' then
      insert into private.reads select me, thread from private.my_threads(me) where key = c ->> 'key'
      on conflict (member_id, thread) do update set read_at = now();
    when 'answer-circle' then
      if not exists (
        select 1 from private.reconnection_choices r where r.plan_id = v_plan and r.chooser_id = me and private.is_mutual(v_plan, me, r.chosen_id)
      ) then raise exception 'A circle starts with at least one mutual connection.' using errcode = '22023'; end if;
      insert into private.circles (name, plan_id, started_by) select left(title, 60), id, me from public.plans where id = v_plan on conflict (plan_id) do nothing;
      insert into private.circle_members select id, me, case when (c ->> 'join')::boolean then 'joined' else 'declined' end from private.circles where plan_id = v_plan
      on conflict (circle_id, member_id) do update set status = excluded.status;
    when 'start-circle' then
      select array_agg(distinct id::uuid) into v_people from jsonb_array_elements_text(c -> 'personIds') id;
      if v_people is null then raise exception 'Choose at least one person.' using errcode = '22023'; end if;
      if cardinality(v_people) > 11 or exists (select unnest(v_people) except select private.mutuals(me)) then
        raise exception 'A circle is for up to 11 people you’re connected with.' using errcode = '22023';
      end if;
      insert into private.circles (name, started_by) values (private.text_field(c, 'name', 60), me) returning id into v_circle;
      insert into private.circle_members select v_circle, me, 'joined' union all select v_circle, unnest(v_people), 'invited';
    when 'answer-invite' then
      update private.circle_members set status = case when (c ->> 'join')::boolean then 'joined' else 'declined' end
      where circle_id = v_circle and member_id = me and (status in ('invited', 'joined') or not (c ->> 'join')::boolean);
      if not found then raise exception 'We couldn’t find that circle.' using errcode = '22023'; end if;
    when 'circle-challenge' then
      if not private.in_circle(v_circle, me) then raise exception 'We couldn’t find that circle.' using errcode = '22023'; end if;
      update private.circles set challenge_on = private.today() where id = v_circle and (challenge_on is null or challenge_on < private.today() - 30);
  end case;
end $$;

create function private.act_safety(me uuid, c jsonb) returns void language plpgsql set search_path = '' as $$
declare
  v_id text := c ->> 'id';
  v_person uuid := (c ->> 'personId')::uuid;
  v_about uuid;
  v_text text;
begin
  case c ->> 'type'
    when 'block' then
      if v_person = me or not (private.can_see_name(v_person) or v_person in (select private.mutuals(me)) or exists (
        select 1 from private.replies where author_id = v_person union select 1 from private.posts where author_id = v_person and not anonymous
        union select 1 from private.buddy_requests where (asker_id, buddy_id) in ((me, v_person), (v_person, me))
        union select 1 from private.circle_members a join private.circle_members b using (circle_id) where a.member_id = me and b.member_id = v_person
      )) then raise exception 'We couldn’t find that person.' using errcode = '22023'; end if;
      insert into private.blocks values (me, v_person) on conflict do nothing;
      update private.buddy_requests set status = 'ended', changed_at = now() where status in ('offered', 'matched') and (asker_id, buddy_id) in ((me, v_person), (v_person, me));
    when 'unblock' then
      delete from private.blocks where blocker_id = me and blocked_id = v_person;
    when 'report' then
      case c ->> 'kind'
        when 'post' then select author_id, body into v_about, v_text from private.posts where id = v_id::bigint and hidden_at is null;
        when 'reply' then select author_id, body into v_about, v_text from private.replies where id = v_id::bigint and hidden_at is null;
        when 'message' then
          select author_id, body into v_about, v_text from private.messages m where m.id = v_id::bigint and m.thread in (select thread from private.my_threads(me));
        when 'plan' then
          select host_id, title into v_about, v_text from public.plans where id = v_id::bigint
            and (circle_id is null or private.in_circle(circle_id, me) or private.is_involved(id));
        when 'person' then
          select id, 'Report about a person' into v_about, v_text from public.profiles where id = v_id::uuid
            and (private.can_see_name(id) or id in (select private.mutuals(me)) or exists (select 1 from private.blocks where blocker_id = me and blocked_id = profiles.id)
              or exists (select 1 from private.buddy_requests where (asker_id, buddy_id) in ((me, profiles.id), (profiles.id, me)))
              or exists (select 1 from private.circle_members a join private.circle_members b using (circle_id) where a.member_id = me and b.member_id = profiles.id));
      end case;
      if v_about is null or v_about = me then raise exception 'We couldn’t find what you’re reporting.' using errcode = '22023'; end if;
      insert into private.reports (kind, target, reporter_id, about_id, reason, details, snapshot)
      values (c ->> 'kind', v_id, me, v_about, c ->> 'reason', private.text_field(c, 'details', 1000, false), v_text)
      on conflict (reporter_id, kind, target) do nothing;
      -- Assumption: three different people hide something until the team has looked
      if (select count(*) from private.reports where kind = c ->> 'kind' and target = v_id and decided_at is null) >= 3 then
        perform private.set_hidden(c ->> 'kind', v_id, true);
      end if;
    when 'appeal' then
      update private.standings set appeal = 'open', appeal_text = private.text_field(c, 'text', 1000) where id = v_id::bigint and member_id = me and appeal = 'none';
      if not found then raise exception 'You’ve already appealed this.' using errcode = '22023'; end if;
  end case;
end $$;

create function private.set_hidden(p_kind text, p_id text, p_hidden boolean) returns void language plpgsql set search_path = '' as $$
declare
  v_at timestamptz := case when p_hidden then now() end;
begin
  case p_kind
    when 'post' then update private.posts set hidden_at = v_at where id = p_id::bigint;
    when 'reply' then update private.replies set hidden_at = v_at where id = p_id::bigint;
    when 'message' then update private.messages set hidden_at = v_at where id = p_id::bigint;
    else null;
  end case;
end $$;

create function private.act_buddy(me uuid, c jsonb) returns void language plpgsql set search_path = '' as $$
declare
  v_row private.buddy_requests;
begin
  case c ->> 'type'
    when 'buddy-apply' then
      if (c ->> 'agree')::boolean is not true then raise exception 'Agree to the buddy promise first.' using errcode = '22023'; end if;
      begin
        insert into private.buddies (member_id, topics, localities, slots, about)
        values (me, array(select jsonb_array_elements_text(c -> 'topics')), array(select jsonb_array_elements_text(c -> 'localities')::public.locality),
          array(select jsonb_array_elements_text(c -> 'slots')::public.slot), private.text_field(c, 'about', 300))
        -- What someone offers can change without a new check. Being declined can’t be undone here.
        on conflict (member_id) do update set topics = excluded.topics, localities = excluded.localities, slots = excluded.slots, about = excluded.about;
      exception when check_violation then
        raise exception 'Choose at least one topic, area and time.' using errcode = '22023';
      end;
    when 'buddy-pause' then
      update private.buddies set paused = (c ->> 'paused')::boolean where member_id = me;
    when 'buddy-ask' then
      -- Assumption: two requests at a time
      if (select count(*) from private.buddy_requests where asker_id = me and status in ('open', 'offered', 'matched')) >= 2 then
        raise exception 'You have two requests open. Close one before you ask again.' using errcode = '22023';
      end if;
      insert into private.buddy_requests (asker_id, topic, locality, slot, details)
      values (me, c ->> 'topic', (c ->> 'locality')::public.locality, (c ->> 'slot')::public.slot, private.text_field(c, 'details', 500));
    else
      select * into v_row from private.buddy_requests where id = (c ->> 'id')::bigint for update;
      if not found then raise exception 'We couldn’t find that request.' using errcode = '22023'; end if;
      case c ->> 'type'
        when 'buddy-offer' then
          if not exists (select 1 from private.open_requests(me) where id = v_row.id) then
            raise exception 'Someone else is already helping with this one.' using errcode = '22023';
          end if;
          if (select count(*) from private.buddy_requests where buddy_id = me and status in ('offered', 'matched')) >= 2 then
            raise exception 'You’re already helping two people. Finish with one first.' using errcode = '22023';
          end if;
          update private.buddy_requests set status = 'offered', buddy_id = me, changed_at = now() where id = v_row.id;
        when 'buddy-answer' then
          if v_row.asker_id <> me or v_row.status <> 'offered' then raise exception 'This offer has gone.' using errcode = '22023'; end if;
          if (c ->> 'accept')::boolean then
            update private.buddy_requests set status = 'matched', changed_at = now() where id = v_row.id;
          else
            insert into private.buddy_tried values (v_row.id, v_row.buddy_id) on conflict do nothing;
            update private.buddy_requests set status = 'open', buddy_id = null, changed_at = now() where id = v_row.id;
          end if;
        when 'buddy-close' then
          if me not in (v_row.asker_id, coalesce(v_row.buddy_id, v_row.asker_id)) or v_row.status not in ('open', 'offered', 'matched') then
            raise exception 'This request is already closed.' using errcode = '22023';
          end if;
          if me = v_row.asker_id and c ->> 'outcome' = 'resolved' and v_row.status = 'matched' then
            update private.buddy_requests set status = 'resolved', changed_at = now() where id = v_row.id;
          elsif me = v_row.asker_id and c ->> 'outcome' = 'withdrawn' then
            update private.buddy_requests set status = 'withdrawn', changed_at = now() where id = v_row.id;
          elsif v_row.buddy_id is not null and c ->> 'outcome' in ('rematch', 'ended') then
            -- Either person can stop. The request goes back so another buddy can take it.
            insert into private.buddy_tried values (v_row.id, v_row.buddy_id) on conflict do nothing;
            delete from private.messages where thread = 'buddy-' || v_row.id;
            update private.buddy_requests set status = 'open', buddy_id = null, created_at = now(), changed_at = now() where id = v_row.id;
          else
            raise exception 'That can’t be done for this request.' using errcode = '22023';
          end if;
      end case;
  end case;
end $$;

/** Requests this approved buddy could take. They never include a name. */
create function private.open_requests(me uuid) returns setof private.buddy_requests language sql stable set search_path = '' as $$
  select r.* from private.buddy_requests r join private.buddies b on b.member_id = me
  where b.status = 'approved' and not b.paused and r.status = 'open' and r.asker_id <> me
    and r.topic = any (b.topics) and r.locality = any (b.localities) and r.slot = any (b.slots)
    and not private.is_blocked(me, r.asker_id)
    and not exists (select 1 from private.buddy_tried t where t.request_id = r.id and t.buddy_id = me);
$$;

create function private.act_plan(me uuid, c jsonb) returns void language plpgsql set search_path = '' as $$
declare
  v_plan bigint := (c ->> 'planId')::bigint;
  v_person uuid := (c ->> 'personId')::uuid;
  v_host uuid;
  v_ended timestamptz;
begin
  select host_id, ends_at into v_host, v_ended from public.plans where id = v_plan;
  if c ->> 'type' not in ('plan-outing', 'unplan-outing', 'dispute-absence') and not private.attended(v_plan, me) then
    raise exception 'Only people who took part can do this.' using errcode = '22023';
  end if;
  case c ->> 'type'
    when 'thank' then
      if v_person = me or not private.attended(v_plan, v_person) then raise exception 'Choose someone who took part.' using errcode = '22023'; end if;
      insert into private.notes (plan_id, kind, from_id, to_id, body) values (v_plan, 'appreciation', me, v_person, private.text_field(c, 'body', 400)) on conflict do nothing;
    when 'feedback' then
      if v_host = me then raise exception 'This is for people you didn’t host.' using errcode = '22023'; end if;
      insert into private.notes (plan_id, kind, from_id, to_id, body) values (v_plan, 'feedback', me, v_host, private.text_field(c, 'body', 400)) on conflict do nothing;
    when 'mark-absent' then
      if v_host <> me or v_person = me or v_ended < now() - interval '7 days' then
        raise exception 'Hosts can do this for a week after the plan.' using errcode = '22023';
      end if;
      update public.places set absent_at = now() from public.stages
      where stages.id = places.stage_id and stages.plan_id = v_plan and places.member_id = v_person and places.status = 'confirmed' and places.absent_at is null;
      -- Assumption: three in 90 days is a pattern, and leads to a warning, not a pause
      if (select count(distinct stages.plan_id) from public.places join public.stages on stages.id = places.stage_id
          where places.member_id = v_person and places.absent_at > now() - interval '90 days' and places.disputed_at is null) >= 3
        and not exists (select 1 from private.standings where member_id = v_person and level = 'warning' and created_at > now() - interval '90 days') then
        insert into private.standings (member_id, level, reason) values (v_person, 'warning', 'Three hosts said you had a place and didn’t come. Giving up a place early lets someone else go.');
      end if;
    when 'dispute-absence' then
      update public.places set disputed_at = now() from public.stages
      where stages.id = places.stage_id and stages.plan_id = v_plan and places.member_id = me and places.absent_at is not null and places.disputed_at is null;
      if found then
        insert into private.reports (kind, target, reporter_id, about_id, reason, details, snapshot)
        select 'absence', v_plan::text, me, v_host, 'false', 'A member says they were there.', title from public.plans where id = v_plan on conflict do nothing;
      end if;
    when 'plan-outing' then
      if (c ->> 'date')::date not between private.today() and private.today() + 28 then
        raise exception 'Choose a date in the next four weeks.' using errcode = '22023';
      end if;
      insert into private.intentions values (me, c ->> 'outingId', (c ->> 'date')::date) on conflict do nothing;
    when 'unplan-outing' then
      delete from private.intentions where member_id = me and outing_id = c ->> 'outingId' and on_date = (c ->> 'date')::date;
  end case;
end $$;

create function private.act_rewards(me uuid, c jsonb) returns void language plpgsql set search_path = '' as $$
declare
  v_benefit private.benefits;
  v_amount integer;
begin
  case c ->> 'type'
    when 'save-settings' then
      insert into private.settings (member_id, about, suggestions, motivation)
      values (me, private.text_field(c, 'about', 80, false), (c ->> 'suggestions')::boolean, c ->> 'motivation')
      on conflict (member_id) do update set about = excluded.about, suggestions = excluded.suggestions, motivation = excluded.motivation;
    when 'take-challenge' then
      insert into private.settings (member_id, challenge, challenge_on) values (me, c ->> 'challenge', case when c ->> 'challenge' is not null then private.today() end)
      on conflict (member_id) do update set challenge = excluded.challenge, challenge_on = excluded.challenge_on;
    when 'redeem' then
      select * into v_benefit from private.benefits where id = (c ->> 'benefitId')::bigint and ends_on >= private.today() for update;
      if not found or v_benefit.stock < 1 then raise exception 'This one has run out.' using errcode = '22023'; end if;
      if (c ->> 'fromPool')::boolean then
        -- One at a time, so the pool can’t be spent twice
        perform pg_advisory_xact_lock(hashtext('familr-pool'));
        if not private.can_use_pool(me) then raise exception 'Pay It Forward is for new members, once a month.' using errcode = '22023'; end if;
        if (select coalesce(sum(credits), 0) from private.pool) < v_benefit.credits then
          raise exception 'There isn’t enough in Pay It Forward for this one yet.' using errcode = '22023';
        end if;
        insert into private.pool (credits, member_id) values (-v_benefit.credits, me);
      else
        perform private.spend(me, v_benefit.credits);
      end if;
      update private.benefits set stock = stock - 1 where id = v_benefit.id;
      insert into private.redemptions (member_id, benefit_id, from_pool) values (me, v_benefit.id, (c ->> 'fromPool')::boolean);
    when 'donate' then
      v_amount := (c ->> 'credits')::integer;
      if v_amount is null or v_amount < 1 then raise exception 'Enter how many credits to give.' using errcode = '22023'; end if;
      perform private.spend(me, v_amount);
      insert into private.pool (credits, member_id) values (v_amount, me);
    when 'creator-apply' then
      if (c ->> 'agree')::boolean is not true then raise exception 'Agree to the creator terms first.' using errcode = '22023'; end if;
      insert into private.creators (member_id, skill, about) values (me, private.text_field(c, 'skill', 60), private.text_field(c, 'about', 500))
      on conflict (member_id) do nothing;
  end case;
end $$;

create function private.act_desk(me uuid, c jsonb) returns void language plpgsql set search_path = '' as $$
declare
  v_id text := c ->> 'id';
  v_decision text := c ->> 'decision';
  v_about uuid;
  v_report private.reports;
begin
  if not private.is_staff(me) then raise exception 'This is for the safety team.' using errcode = '22023'; end if;
  case c ->> 'item'
    when 'report' then
      select * into v_report from private.reports where id = v_id::bigint and decided_at is null for update;
      v_about := v_report.about_id;
      if v_report.id is null then raise exception 'Someone has already decided this one.' using errcode = '22023'; end if;
      if me in (v_about, v_report.reporter_id) then raise exception 'You’re part of this one, so someone else has to decide it.' using errcode = '22023'; end if;
      if v_decision not in ('dismiss', 'remove', 'warn', 'pause') then raise exception 'Choose a decision.' using errcode = '22023'; end if;
      perform private.set_hidden(v_report.kind, v_report.target, v_decision <> 'dismiss');
      if v_report.kind = 'plan' and v_decision <> 'dismiss' then
        update public.plans set cancelled_at = now() where id = v_report.target::bigint and cancelled_at is null;
      end if;
      if v_decision in ('warn', 'pause') and v_about is not null then
        insert into private.standings (member_id, level, reason, until) values (v_about, case v_decision when 'warn' then 'warning' else 'pause' end,
          'Something you did or wrote on familr was reported, and the safety team agreed.', case v_decision when 'pause' then now() + interval '30 days' end);
      end if;
      update private.reports set decided_at = now() where kind = v_report.kind and target = v_report.target and decided_at is null;
    when 'appeal' then
      if v_decision not in ('uphold', 'lift') then raise exception 'Choose a decision.' using errcode = '22023'; end if;
      select member_id into v_about from private.standings where id = v_id::bigint;
      if v_about = me then raise exception 'You’re part of this one, so someone else has to decide it.' using errcode = '22023'; end if;
      update private.standings set appeal = case v_decision when 'lift' then 'lifted' else 'upheld' end where id = v_id::bigint and appeal = 'open';
    else
      if v_decision not in ('approve', 'decline') then raise exception 'Choose a decision.' using errcode = '22023'; end if;
      if c ->> 'item' = 'community' then
        select proposed_by into v_about from private.communities where id = v_id::bigint;
        update private.communities set status = (v_decision || 'd')::public.review_status where id = v_id::bigint and status = 'pending';
        if v_decision = 'approve' and v_about is not null then insert into private.community_members values (v_id::bigint, v_about) on conflict do nothing; end if;
      else
        v_about := v_id::uuid;
        if v_about = me then raise exception 'Someone else on the team has to check you.' using errcode = '22023'; end if;
        if c ->> 'item' = 'buddy' then update private.buddies set status = (v_decision || 'd')::public.review_status where member_id = v_about;
        else update private.creators set status = (v_decision || 'd')::public.review_status where member_id = v_about;
        end if;
      end if;
  end case;
  insert into private.decisions (item, item_id, decision, decided_by, about_id) values (c ->> 'item', v_id, v_decision, me, v_about);
end $$;

/** The one way to change anything above. Takes the same commands as the demo. */
create function private.act(c jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.member_id();
  v_type text := c ->> 'type';
begin
  if not exists (select 1 from public.profiles where id = me) then raise exception 'Add your first name to continue.' using errcode = '22023'; end if;
  if v_type in ('post', 'reply', 'say', 'propose-community', 'start-circle', 'buddy-apply', 'buddy-ask', 'buddy-offer', 'thank', 'feedback', 'creator-apply') then
    perform private.check_standing(me);
    perform private.slow_down(me);
  end if;
  if v_type in ('join-community', 'leave-community', 'post', 'reply', 'remove', 'mark-helpful', 'propose-community') then perform private.act_community(me, c);
  elsif v_type in ('say', 'read', 'answer-circle', 'start-circle', 'answer-invite', 'circle-challenge') then perform private.act_circle(me, c);
  elsif v_type in ('block', 'unblock', 'report', 'appeal') then perform private.act_safety(me, c);
  elsif v_type in ('buddy-apply', 'buddy-pause', 'buddy-ask', 'buddy-offer', 'buddy-answer', 'buddy-close') then perform private.act_buddy(me, c);
  elsif v_type in ('thank', 'feedback', 'mark-absent', 'dispute-absence', 'plan-outing', 'unplan-outing') then perform private.act_plan(me, c);
  elsif v_type in ('save-settings', 'take-challenge', 'redeem', 'donate', 'creator-apply') then perform private.act_rewards(me, c);
  elsif v_type = 'desk-decide' then perform private.act_desk(me, c);
  else raise exception 'We don’t know how to do that.' using errcode = '22023';
  end if;
end $$;
