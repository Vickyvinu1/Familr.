-- F03 and F10. When places are open, as data every screen and rule can use, and what their food is known to be.

alter table public.outings
  -- {"week": seven lists of [open, close] from Sunday, or null when nobody has published them, "exceptions": [{"date", "hours", "note"}]}
  add column opening jsonb check (opening is null or (opening ? 'week' and (jsonb_typeof(opening -> 'week') = 'null' or jsonb_array_length(opening -> 'week') = 7))),
  -- {"cuisines": {"list": [], "evidence"}, "diets": {"vegetarian": "checked" | "self-reported" | "no"}}. Whatever is missing is unknown.
  add column food jsonb;

/** The same hours every day, or every day but the closed one */
create function pg_temp.week(p_hours jsonb, p_closed integer default null) returns jsonb language sql as $$
  select jsonb_agg(case when day = p_closed then '[]' else p_hours end order by day) from generate_series(0, 6) day;
$$;
-- From the hours and sources already recorded for each place, checked on 23 December 2026
update public.outings set opening = jsonb_build_object('week', w.week) from (values
  ('agara-lake', pg_temp.week('[["06:00","10:00"],["16:00","19:00"]]')),
  ('mtr-hsr', pg_temp.week('[["07:00","21:30"]]', 1)),
  ('halasuru-lake', pg_temp.week('[["06:00","20:00"]]')),
  ('meeple-syrup', pg_temp.week('[["12:00","23:00"]]')),
  ('lalbagh-walk', pg_temp.week('[["06:00","19:00"]]')),
  ('mtr-lalbagh-road', jsonb_set(jsonb_set(pg_temp.week('[["06:30","11:00"],["12:30","20:30"]]', 1), '{0}', '[["06:30","11:00"],["12:30","21:30"]]'), '{6}', '[["06:30","11:00"],["12:30","21:30"]]')),
  ('moplahs', pg_temp.week('[["12:00","15:30"],["18:30","22:30"]]')),
  ('sheelavanthakere', pg_temp.week('[["05:30","10:00"],["16:30","19:00"]]'))
) w (id, week) where outings.id = w.id;
drop function pg_temp.week(jsonb, integer);

-- Only what those sources say. None of them states a diet, so every diet stays unknown.
update public.outings set food = '{"cuisines": {"list": ["karnataka"], "evidence": "checked"}}' where id in ('mtr-hsr', 'mtr-lalbagh-road');
update public.outings set food = '{"cuisines": {"list": ["kerala"], "evidence": "checked"}}' where id = 'moplahs';

/** Listed as closed on that day. A one-off change wins over the usual week, and unknown is not closed. */
create function private.is_closed(p_outing_id text, p_date date) returns boolean language sql stable set search_path = '' as $$
  select coalesce(
    (select jsonb_array_length(change -> 'hours') = 0 from jsonb_array_elements(coalesce(opening -> 'exceptions', '[]')) change where change ->> 'date' = p_date::text limit 1),
    jsonb_array_length(nullif(opening -> 'week', 'null') -> extract(dow from p_date)::integer) = 0,
    closed_on = extract(dow from p_date)::integer,
    false)
  from public.outings where id = p_outing_id;
$$;
revoke execute on function private.is_closed(text, date) from public, anon, authenticated;

create function private.check_open_day() returns trigger language plpgsql set search_path = '' as $$
begin
  if private.is_closed(new.outing_id, new.on_date) then
    raise exception 'It’s listed as closed that day. Choose another day.' using errcode = '22023';
  end if;
  return new;
end $$;
revoke execute on function private.check_open_day() from public, anon, authenticated;
create trigger check_open_day before insert on private.intentions for each row execute function private.check_open_day();
