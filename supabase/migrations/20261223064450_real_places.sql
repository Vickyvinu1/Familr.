-- Places that exist, each with where the facts came from and when someone last checked them.
-- Checked online on 23 December 2026. Nobody has visited for familr yet.

alter table public.outings
  add column address text not null default '' check (char_length(address) <= 200),
  add column hours text not null default '' check (char_length(hours) <= 200),
  -- 0 is Sunday
  add column closed_on smallint check (closed_on between 0 and 6),
  add column source_name text not null default '',
  add column source_url text not null default '' check (source_url = '' or source_url ~ '^https://'),
  add column checked_on date;

-- The made-up places from the first preview
delete from public.outings where id in ('lake-lap', 'standing-coffee', 'home-thali', 'wall-practice', 'tree-walk', 'puzzle-table');

insert into public.outings (id, title, summary, interest, locality, scene, best_from, best_to, minutes, cost_kind, amount_rupees, good_for, tip, position, address, hours, closed_on, source_name, source_url, checked_on) values
  ('agara-lake', 'A lap of Agara Lake', 'One lap of the walking trail is about 2.4 km. Cyclists have their own track beside it.', 'walks', 'hsr', null, '06:30', '08:30', 40, 'free', 0, 'A walk before work', 'It’s listed as closed in the middle of the day.', 1,
    'Agara, beside HSR Layout', '6–10 am and 4–7 pm every day', null, 'HSR Stay', 'https://hsrstay.com/hsr-layout/gyms-and-parks', '2026-12-23'),
  ('mtr-hsr', 'Breakfast at MTR in HSR', 'A branch of the Bengaluru tiffin room that started in 1924. Masala dosa and filter coffee are the usual order.', 'food', 'hsr', 'coffee', '07:00', '10:00', 40, 'venue', 200, 'A slow breakfast on your own', 'Between 12:30 and 3:30 pm it also serves full meals.', 2,
    '169, 19th Main, Sector 4, HSR Layout', '7 am–9:30 pm, closed on Mondays', 1, 'MTR', 'https://mavallitiffinrooms.com/locations/hsr-layout', '2026-12-23'),
  ('halasuru-lake', 'A morning at Halasuru Lake', 'Paved paths around a lake in the east of the city, near Indiranagar. Also written Ulsoor.', 'walks', 'indiranagar', null, '06:30', '08:30', 45, 'free', 0, 'Water and trees without leaving the centre', 'Boats run from 9 am to 5:30 pm and cost extra.', 3,
    'Halasuru, 560008', '6 am–8 pm', null, 'Explore Bangalore', 'https://www.explorebangalore.com/gardens-parks/ulsoor-lake', '2026-12-23'),
  ('meeple-syrup', 'A table at Meeple Syrup', 'A café with shelves of board games. It also runs evenings where you book one seat and join a table.', 'games', 'indiranagar', 'puzzle', '15:00', '18:00', 90, 'venue', 300, 'Playing something without organising a group', 'Call first to ask about coming alone. Its evenings were ₹235 to ₹295 a seat in September.', 4,
    '473, 1st floor, 10th Main Road, HAL 3rd Stage, Jeevan Bhima Nagar', '12–11 pm', null, 'District', 'https://www.district.in/dining/bangalore/meeple-syrup-cafe-jeevan-bhima-nagar-bangalore', '2026-12-23'),
  ('lalbagh-walk', 'Lalbagh before nine', 'The city’s old botanical garden. Walkers get in free from 6 to 9 am, and it’s ₹30 after that.', 'walks', 'jayanagar', null, '06:30', '09:00', 60, 'free', 0, 'A long green walk you can repeat', 'There’s a gate next to Lalbagh metro station. Hours change during flower shows.', 5,
    'Lalbagh Botanical Garden, near Lalbagh metro station', '6 am–7 pm every day', null, 'Karnataka Tourism', 'https://karnatakatourism.org/en/attractions/lalbagh-botanical-garden/', '2026-12-23'),
  ('mtr-lalbagh-road', 'Tiffin at the first MTR', 'The Lalbagh Road tiffin room. It goes well with a walk in the garden.', 'food', 'jayanagar', 'thali', '12:30', '15:30', 60, 'venue', 350, 'Trying a full local meal once', 'The kitchen stops between 11 am and 12:30 pm.', 6,
    '14, Lalbagh Road, 560027', '6:30–11 am, then 12:30–8:30 pm (9:30 pm at weekends), closed on Mondays', 1, 'MTR', 'https://mavallitiffinrooms.com/locations/lalbagh-road', '2026-12-23'),
  ('moplahs', 'Kerala lunch at Moplah’s', 'A Kerala restaurant in 5th Block, for when you miss food from the coast.', 'food', 'koramangala', 'thali', '12:00', '15:30', 60, 'venue', 850, 'Food that tastes like home, if home is Kerala', 'The guide we used is from August 2025, so call to check before you go.', 7,
    '6, 1st Cross Road, KHB Colony, 5th Block, Koramangala', '12–3:30 pm and 6:30–10:30 pm', null, 'Kots', 'https://www.kots.world/blog/best-kerala-restaurants-in-bangalore', '2026-12-23'),
  ('sheelavanthakere', 'Round Sheelavanthakere', 'A neighbourhood lake in Whitefield. The trail is about 1,650 steps, so two rounds make a good walk.', 'walks', 'whitefield', null, '06:30', '08:30', 30, 'free', 0, 'Getting to know your own neighbourhood', 'It closes in the middle of the day, and the evening closing time varies.', 8,
    'Whitefield, near Palm Meadows, 560066', '5:30–10 am and 4:30–7 pm', null, 'HSR Layout Journal', 'https://hsrlayout.entertainmention.com/2023/06/sheelavanthakere-lake-bengaluru.html', '2026-12-23')
on conflict (id) do nothing;
