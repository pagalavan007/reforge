-- Set 5C: fields needed to review and save user-approved resume suggestions.
-- Additive and safe to apply after the Set 5B onboarding migration.
alter table public.profiles
  add column if not exists contact_email text,
  add column if not exists phone_number text,
  add column if not exists projects text[] not null default '{}',
  add column if not exists work_experience text[] not null default '{}';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_contact_email_ok' and conrelid = 'public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_contact_email_ok
      check (contact_email is null or (char_length(contact_email) <= 254 and contact_email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_phone_number_len' and conrelid = 'public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_phone_number_len
      check (phone_number is null or char_length(phone_number) <= 40);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_projects_ok' and conrelid = 'public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_projects_ok
      check (public.rf_text_array_ok(projects, 10, 240));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_work_experience_ok' and conrelid = 'public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_work_experience_ok
      check (public.rf_text_array_ok(work_experience, 10, 240));
  end if;
end
$$;

grant insert (contact_email, phone_number, projects, work_experience) on table public.profiles to authenticated;
grant update (contact_email, phone_number, projects, work_experience) on table public.profiles to authenticated;
