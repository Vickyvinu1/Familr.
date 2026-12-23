-- F08. A yes is to a time and a cost. If either has changed since someone saw it, nothing is booked and they are asked again.

-- Unknown for places confirmed before this
alter table public.places add column confirmed_at timestamptz;
create function private.note_confirmed() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'confirmed' and (tg_op = 'INSERT' or old.status <> 'confirmed') then new.confirmed_at := now(); end if;
  return new;
end $$;
revoke execute on function private.note_confirmed() from public, anon, authenticated;
create trigger note_confirmed before insert or update of status on public.places for each row execute function private.note_confirmed();

drop function public.confirm_places(bigint[], boolean);
drop function private.confirm_places(bigint[], boolean);
create function private.confirm_places(p_stage_ids bigint[], p_free boolean, p_seen jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
  v_id bigint;
  v_stage public.stages;
  v_free integer;
begin
  if coalesce(cardinality(p_stage_ids), 0) = 0 then
    raise exception 'Choose at least one part to join.' using errcode = '22023';
  end if;
  -- Always lock in the same order, so two people joining both parts can’t block each other.
  for v_id in select distinct unnest(p_stage_ids) order by 1 loop
    v_stage := private.lock_open_stage(v_id);
    continue when exists (
      select 1 from public.places where stage_id = v_id and member_id = v_member and status = 'confirmed'
    );
    perform private.check_welcome(v_stage.plan_id, v_member);
    -- Older versions of the app don’t say what was seen
    if jsonb_typeof(p_seen) = 'array' and exists (
      select 1 from jsonb_to_recordset(p_seen) as s (stage_id bigint, starts_at timestamptz, cost_kind text, amount_rupees integer)
      where s.stage_id = v_id and (s.starts_at, s.cost_kind, s.amount_rupees) is distinct from (v_stage.starts_at, v_stage.cost_kind::text, v_stage.amount_rupees)
    ) then
      raise exception 'The time or cost of % has changed, so nothing was booked. Check it, then join again.', lower(v_stage.title) using errcode = 'P0001';
    end if;
    if private.places_left(v_stage, v_member) <= 0 then
      raise exception '% is full, so nothing was booked. You can join its waitlist.', v_stage.title using errcode = 'P0001';
    end if;
    if p_free then
      select free_places into v_free from public.plans where id = v_stage.plan_id;
      if v_free <= (select count(*) from public.places where stage_id = v_id and status = 'confirmed' and is_free_place) then
        raise exception 'The free places are taken.' using errcode = 'P0001';
      end if;
    end if;
    insert into public.places (stage_id, member_id, status, is_free_place) values (v_id, v_member, 'confirmed', p_free)
    on conflict (stage_id, member_id) do update set status = 'confirmed', offer_expires_at = null, is_free_place = excluded.is_free_place;
  end loop;
end $$;
create function public.confirm_places(stage_ids bigint[], free boolean default false, seen jsonb default null) returns void
language sql security invoker set search_path = '' as $$ select private.confirm_places(stage_ids, free, seen) $$;
revoke execute on function private.confirm_places(bigint[], boolean, jsonb), public.confirm_places(bigint[], boolean, jsonb) from public, anon, authenticated;
grant execute on function private.confirm_places(bigint[], boolean, jsonb), public.confirm_places(bigint[], boolean, jsonb) to authenticated;
