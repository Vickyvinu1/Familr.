-- Places found on Google Maps that a member keeps for themselves: saved, to do, and been.
-- Google lets us keep a place’s ID and nothing else about it, so its name, address and position are never stored.
-- The note is the member’s own words.

create table private.my_places (
  member_id uuid not null references public.profiles (id) on delete cascade,
  place_id text not null check (place_id ~ '^[A-Za-z0-9_-]{10,255}$'),
  kind text not null check (kind in ('eat', 'fun', 'sport', 'hobby', 'outdoors', 'other')),
  stage text not null check (stage in ('saved', 'todo', 'been')),
  -- Only something to do has a day, and it doesn’t need one
  on_date date,
  note text not null default '' check (char_length(note) <= 200),
  visits date[] not null default '{}' check (cardinality(visits) <= 200),
  added_at timestamptz not null default now(),
  primary key (member_id, place_id),
  check (on_date is null or stage = 'todo'),
  check (stage <> 'been' or cardinality(visits) > 0)
);
alter table private.my_places enable row level security;
revoke all on private.my_places from anon, authenticated;

/** Changes one of the member’s own places. Takes the same commands as the demo. */
create function private.act_place(c jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.member_id();
  v_place text := c ->> 'id';
  v_date date := (c ->> 'on')::date;
begin
  if not exists (select 1 from public.profiles where id = me) then raise exception 'Add your first name to continue.' using errcode = '22023'; end if;
  case c ->> 'type'
    when 'keep-place' then
      if c ->> 'stage' not in ('saved', 'todo') then raise exception 'Save it or put it on your to-do list.' using errcode = '22023'; end if;
      if v_date is not null and v_date not between private.today() and private.today() + 28 then
        raise exception 'Choose a date in the next four weeks.' using errcode = '22023';
      end if;
      -- One at a time for each member, so the limit holds
      perform 1 from public.profiles where id = me for update;
      if (select count(*) from private.my_places where member_id = me and place_id <> v_place) >= 200 then
        raise exception 'You’ve kept 200 places. Remove one to add another.' using errcode = '22023';
      end if;
      insert into private.my_places (member_id, place_id, kind, stage, on_date)
      values (me, v_place, c ->> 'kind', c ->> 'stage', case when c ->> 'stage' = 'todo' then v_date end)
      on conflict (member_id, place_id) do update set stage = excluded.stage, on_date = excluded.on_date;
    when 'drop-place' then
      delete from private.my_places where member_id = me and place_id = v_place;
    when 'note-place' then
      update private.my_places set note = private.text_field(c, 'note', 200, false) where member_id = me and place_id = v_place;
      if not found then raise exception 'Save this place first.' using errcode = '22023'; end if;
    when 'went-place' then
      update private.my_places set stage = 'been', on_date = null,
        visits = case when private.today() = any (visits) then visits else visits || private.today() end
      where member_id = me and place_id = v_place;
      if not found then raise exception 'Save this place first.' using errcode = '22023'; end if;
    else raise exception 'We don’t know how to do that.' using errcode = '22023';
  end case;
exception when check_violation or not_null_violation then
  raise exception 'We couldn’t save that place.' using errcode = '22023';
end $$;

/** The member’s own places, in the shape the screens use. Nobody else can see them. */
create function private.my_places() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', place_id, 'kind', kind, 'stage', stage, 'on', on_date, 'note', note, 'visits', to_jsonb(visits)) order by added_at, place_id), '[]')
  from private.my_places where member_id = (select auth.uid());
$$;

create function public.act_place(command jsonb) returns void language sql security invoker set search_path = '' as $$ select private.act_place(command) $$;
create function public.my_places() returns jsonb language sql stable security invoker set search_path = '' as $$ select private.my_places() $$;
revoke execute on function private.act_place(jsonb), public.act_place(jsonb), private.my_places(), public.my_places() from public, anon, authenticated;
grant execute on function private.act_place(jsonb), public.act_place(jsonb), private.my_places(), public.my_places() to authenticated;
