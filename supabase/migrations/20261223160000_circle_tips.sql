-- Places that members recommend to a circle. Only people in that circle can see them, and only while they’re in it.
-- What someone saves for themselves stays private: recommending is a separate step.

create table private.place_tips (
  circle_id bigint not null,
  member_id uuid not null,
  -- From our copy of OpenStreetMap, which holds the name, the position and what kind of place it is
  place_id text not null check (place_id ~ '^osm-[nwr][0-9]{5,20}$'),
  note text not null default '' check (char_length(note) <= 200),
  added_at timestamptz not null default now(),
  primary key (circle_id, member_id, place_id),
  foreign key (circle_id, member_id) references private.circle_members (circle_id, member_id) on delete cascade
);
create index place_tips_member_id_idx on private.place_tips (member_id);
alter table private.place_tips enable row level security;
revoke all on private.place_tips from anon, authenticated;

/** Someone who leaves a circle takes their recommendations with them */
create function private.drop_tips() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.place_tips where circle_id = new.circle_id and member_id = new.member_id;
  return null;
end $$;
create trigger drop_tips after update of status on private.circle_members
  for each row when (old.status = 'joined' and new.status <> 'joined') execute function private.drop_tips();

/** Recommends a place to one of the member’s circles, or takes that back. Takes the same commands as the demo. */
create function private.act_tip(c jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.member_id();
  v_circle bigint := (c ->> 'circleId')::bigint;
  v_place text := c ->> 'id';
begin
  case c ->> 'type'
    when 'recommend-place' then
      perform private.check_standing(me);
      if not private.in_circle(v_circle, me) then raise exception 'Choose a circle you’re in.' using errcode = '22023'; end if;
      -- One at a time for each member, so the limit holds
      perform 1 from public.profiles where id = me for update;
      if (select count(*) from private.place_tips where member_id = me and (circle_id, place_id) <> (v_circle, v_place)) >= 200 then
        raise exception 'You’ve recommended 200 places. Take one back to add another.' using errcode = '22023';
      end if;
      insert into private.place_tips (circle_id, member_id, place_id, note) values (v_circle, me, v_place, private.text_field(c, 'note', 200, false))
      on conflict (circle_id, member_id, place_id) do update set note = excluded.note;
    when 'unrecommend-place' then
      delete from private.place_tips where circle_id = v_circle and member_id = me and place_id = v_place;
    else raise exception 'We don’t know how to do that.' using errcode = '22023';
  end case;
exception when check_violation or not_null_violation then
  raise exception 'We couldn’t recommend that place.' using errcode = '22023';
end $$;

/** Every recommendation in the circles the member is in now, newest first. `by` is empty for their own. */
create function private.my_tips() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('circleId', t.circle_id::text, 'id', t.place_id, 'note', t.note,
    'by', case when t.member_id <> mine.member_id then jsonb_build_object('id', t.member_id, 'name', private.name_of(t.member_id)) end) order by t.added_at desc, t.place_id), '[]')
  from private.circle_members mine
  join private.place_tips t using (circle_id)
  join private.circle_members theirs on theirs.circle_id = t.circle_id and theirs.member_id = t.member_id and theirs.status = 'joined'
  where mine.member_id = (select auth.uid()) and mine.status = 'joined' and not private.is_blocked(mine.member_id, t.member_id);
$$;

create function public.act_tip(command jsonb) returns void language sql security invoker set search_path = '' as $$ select private.act_tip(command) $$;
create function public.my_tips() returns jsonb language sql stable security invoker set search_path = '' as $$ select private.my_tips() $$;
revoke execute on function private.drop_tips(), private.act_tip(jsonb), public.act_tip(jsonb), private.my_tips(), public.my_tips() from public, anon, authenticated;
grant execute on function private.act_tip(jsonb), public.act_tip(jsonb), private.my_tips(), public.my_tips() to authenticated;
