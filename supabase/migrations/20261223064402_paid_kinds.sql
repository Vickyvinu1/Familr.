-- New values can’t be used in the migration that adds them, so they come first.
alter type public.plan_format add value 'paid';
alter type public.cost_kind add value 'price';
