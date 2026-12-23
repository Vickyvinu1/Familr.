-- F07. What a first-timer needs to decide, in the host’s words. Everything can stay empty, and older plans do.

alter table public.plans
  add column details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  -- The plan this one repeats, for hosts who took part in it
  add column repeats_id bigint references public.plans (id) on delete set null;
create index plans_repeats_id_idx on public.plans (repeats_id);
alter table public.stages add column venue_status text check (venue_status in ('booked', 'open', 'unconfirmed'));

/** Catches the usual ways of writing a home address */
create function private.looks_private(p_text text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_text, '') ~* '\y(flat|apartment|apt|house|door|room)\s*(no\y|number|#|\d)|\ymy (home|place|house|flat|apartment)\y';
$$;

/** Keeps only what the form can ask for */
create function private.tidy_details(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  v jsonb := '{}';
  v_key text;
begin
  if jsonb_typeof(p) is distinct from 'object' then return v; end if;
  foreach v_key in array array['bring', 'landmark', 'access'] loop
    if btrim(coalesce(p ->> v_key, '')) <> '' then
      if char_length(btrim(p ->> v_key)) > 120 then raise exception 'Keep it under 120 characters.' using errcode = '22023'; end if;
      v := v || jsonb_build_object(v_key, btrim(p ->> v_key));
    end if;
  end loop;
  if p ->> 'level' in ('new', 'mixed', 'regular', 'gentle', 'steady', 'brisk', 'taught', 'some') then v := v || jsonb_build_object('level', p ->> 'level'); end if;
  if p ->> 'cuisine' in ('karnataka', 'andhra', 'bengali', 'goan', 'gujarati', 'kerala', 'maharashtrian', 'northeast', 'punjabi', 'rajasthani', 'tamil') then v := v || jsonb_build_object('cuisine', p ->> 'cuisine'); end if;
  if jsonb_typeof(p -> 'firstTimers') = 'boolean' then v := v || jsonb_build_object('firstTimers', p -> 'firstTimers'); end if;
  if private.looks_private(v ->> 'landmark') then
    raise exception 'Choose a public landmark. Everyone can read this, so never a home address.' using errcode = '22023';
  end if;
  return v;
end $$;

create or replace function private.publish_series(p_plan jsonb) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.member_id();
  v_weeks integer := coalesce((p_plan ->> 'weeks')::integer, 1);
  v_details jsonb := private.tidy_details(p_plan -> 'details');
  v_repeats bigint := (p_plan ->> 'repeats')::bigint;
  v_id bigint;
  v_first bigint;
begin
  if v_weeks not between 1 and 4 then raise exception 'Repeat for up to four weeks.' using errcode = '22023'; end if;
  if jsonb_typeof(p_plan -> 'stages') = 'array' then
    perform private.check_plan(p_plan, v_member);
    if exists (select 1 from jsonb_array_elements(p_plan -> 'stages') stage where private.looks_private(stage ->> 'venue')) then
      raise exception 'Choose a public place. Everyone can read this, so never a home address.' using errcode = '22023';
    end if;
  end if;
  if not private.attended(v_repeats, v_member) then v_repeats := null; end if;
  for v_week in 0 .. v_weeks - 1 loop
    v_id := private.publish_plan(case when v_week = 0 then p_plan else jsonb_set(p_plan, '{stages}', (
      select jsonb_agg(stage || jsonb_build_object(
        'starts_at', (stage ->> 'starts_at')::timestamptz + v_week * interval '7 days',
        'ends_at', (stage ->> 'ends_at')::timestamptz + v_week * interval '7 days') order by position)
      from jsonb_array_elements(p_plan -> 'stages') with ordinality as s (stage, position)
    )) end);
    update public.plans set circle_id = (p_plan ->> 'circle_id')::bigint, free_places = coalesce((p_plan ->> 'free_places')::smallint, 0), details = v_details, repeats_id = v_repeats where id = v_id;
    update public.stages set venue_status = nullif(p_plan -> 'stages' -> (position - 1) ->> 'venue_status', '') where plan_id = v_id;
    v_first := coalesce(v_first, v_id);
  end loop;
  return v_first;
end $$;
revoke execute on function private.looks_private(text), private.tidy_details(jsonb) from public, anon, authenticated;
