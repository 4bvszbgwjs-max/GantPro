begin;
create table public.gant_workspaces (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  version uuid not null default gen_random_uuid(),
  workspace jsonb not null check (jsonb_typeof(workspace->'projects') = 'array' and workspace ? 'projects')
);
alter table public.gant_workspaces enable row level security;
revoke all on public.gant_workspaces from public, anon, authenticated;
grant select, insert on public.gant_workspaces to authenticated;
grant update(workspace, version) on public.gant_workspaces to authenticated;
create policy read_own on public.gant_workspaces for select to authenticated using ((select auth.uid()) = owner_id);
create policy insert_own on public.gant_workspaces for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy update_own on public.gant_workspaces for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
commit;
