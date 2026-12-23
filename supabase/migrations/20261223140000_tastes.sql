-- What a member agreed the assistant may remember about their taste. Short notes, never the conversation.

create table private.tastes (
  member_id uuid not null references public.profiles (id) on delete cascade,
  note text not null check (note = btrim(note) and char_length(note) between 1 and 120),
  added_at timestamptz not null default now(),
  primary key (member_id, note)
);
alter table private.tastes enable row level security;
revoke all on private.tastes from anon, authenticated;

/** Keeps or removes one note. Takes the same commands as the demo. */
create function private.act_taste(c jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.member_id();
  v_note text := btrim(c ->> 'note');
begin
  if not exists (select 1 from public.profiles where id = me) then raise exception 'Add your first name to continue.' using errcode = '22023'; end if;
  case c ->> 'type'
    when 'keep-taste' then
      -- One at a time for each member, so the limit holds
      perform 1 from public.profiles where id = me for update;
      if (select count(*) from private.tastes where member_id = me and note <> v_note) >= 12 then
        raise exception 'That’s 12 notes. Remove one to add another.' using errcode = '22023';
      end if;
      insert into private.tastes (member_id, note) values (me, v_note) on conflict do nothing;
    when 'drop-taste' then
      delete from private.tastes where member_id = me and note = v_note;
    else raise exception 'We don’t know how to do that.' using errcode = '22023';
  end case;
exception when check_violation or not_null_violation then
  raise exception 'We couldn’t keep that note.' using errcode = '22023';
end $$;

create function private.my_tastes() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(note order by added_at, note), '[]') from private.tastes where member_id = (select auth.uid());
$$;

create function public.act_taste(command jsonb) returns void language sql security invoker set search_path = '' as $$ select private.act_taste(command) $$;
create function public.my_tastes() returns jsonb language sql stable security invoker set search_path = '' as $$ select private.my_tastes() $$;
revoke execute on function private.act_taste(jsonb), public.act_taste(jsonb), private.my_tastes(), public.my_tastes() from public, anon, authenticated;
grant execute on function private.act_taste(jsonb), public.act_taste(jsonb), private.my_tastes(), public.my_tastes() to authenticated;
