-- Private founder bookmarks, separate from the shared public directory and email-discovery metadata.
create table if not exists public.saved_directory_founders (
  user_id uuid not null references auth.users(id) on delete cascade,
  founder_id uuid not null references public.directory_founders(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, founder_id)
);

alter table public.saved_directory_founders enable row level security;

drop policy if exists "rf_saved_founders_read_own" on public.saved_directory_founders;
create policy "rf_saved_founders_read_own" on public.saved_directory_founders
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "rf_saved_founders_insert_own" on public.saved_directory_founders;
create policy "rf_saved_founders_insert_own" on public.saved_directory_founders
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "rf_saved_founders_delete_own" on public.saved_directory_founders;
create policy "rf_saved_founders_delete_own" on public.saved_directory_founders
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on table public.saved_directory_founders from public, anon;
grant select, insert, delete on table public.saved_directory_founders to authenticated;
