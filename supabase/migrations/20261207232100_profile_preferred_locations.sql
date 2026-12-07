-- Add user-owned location preferences for the deterministic founder matcher.
alter table public.profiles
  add column if not exists preferred_locations text[] not null default '{}';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_preferred_locations_ok'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles add constraint profiles_preferred_locations_ok
      check (public.rf_text_array_ok(preferred_locations, 8, 80));
  end if;
end
$$;

comment on column public.profiles.preferred_locations is
  'Optional city/state preferences used by the explainable founder matcher; values are user-entered and never inferred.';
