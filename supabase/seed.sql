-- Demo places for local work and previews. They are made up, so delete them before anyone goes looking for one.
-- While they are loaded, set NEXT_PUBLIC_SAMPLE_PLACES=1 so the app says so.
insert into public.outings (id, title, summary, interest, locality, scene, best_from, best_to, minutes, cost_kind, amount_rupees, good_for, tip, position) values
  ('lake-lap', 'One lap of the lake', 'A flat path with benches every few minutes. Easy to repeat on a weekday.', 'walks', 'hsr', null, '06:30', '08:30', 45, 'free', 0, 'Clearing your head before work', 'Go at the same time twice and you will start to recognise people.', 1),
  ('standing-coffee', 'Filter coffee at the counter', 'You stand, you sip, you leave. Nobody minds that you came alone.', 'food', 'jayanagar', 'coffee', '07:00', '10:00', 20, 'venue', 40, 'A first regular place', 'Order the same thing on your second visit.', 2),
  ('home-thali', 'A thali close to home cooking', 'Refills are normal and single tables turn quickly.', 'food', 'koramangala', 'thali', '12:30', '14:30', 40, 'venue', 180, 'A proper meal on a slow Sunday', 'Ask for less rice at the start. You can always get more.', 3),
  ('wall-practice', 'Half an hour of wall practice', 'A racket, a wall and no partner needed.', 'badminton', 'indiranagar', 'wall', '17:00', '19:00', 30, 'venue', 60, 'Warming up before you join a game', 'The first slot after 5 pm is usually the calmest.', 4),
  ('tree-walk', 'The shaded avenue walk', 'Two quiet streets under old rain trees, with a bakery at the far end.', 'walks', 'whitefield', null, '16:30', '18:00', 35, 'free', 0, 'Getting to know your own neighbourhood', 'Take the second street back so it feels like a loop.', 5),
  ('puzzle-table', 'The shared puzzle table', 'Add ten pieces and go. The puzzle stays out all week.', 'games', 'indiranagar', 'puzzle', '15:00', '18:00', 30, 'venue', 90, 'Being around people without having to talk', 'Come back midweek to see how far it has got.', 6)
on conflict (id) do nothing;
