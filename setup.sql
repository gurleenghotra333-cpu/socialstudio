-- Run once in the owner's Supabase SQL Editor in a NEW SocialStudio project.
-- This table stores a bounded private workspace snapshot per authenticated user.
-- No service-role key is required in the browser. Run with the project owner role.
begin;
create table if not exists public.socialstudio_workspaces (
    owner_id uuid primary key references auth.users(id) on delete cascade,
    payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 4194304),
    revision integer not null default 1 check (revision > 0),
    updated_at timestamptz not null default now()
);
alter table public.socialstudio_workspaces enable row level security;
-- Do not allow anonymous access or unnecessary DELETE operations.
revoke all on table public.socialstudio_workspaces from public, anon, authenticated;
grant select, insert, update on table public.socialstudio_workspaces to authenticated;
drop policy if exists socialstudio_select_own on public.socialstudio_workspaces;
create policy socialstudio_select_own
on public.socialstudio_workspaces for select to authenticated
using ((select auth.uid()) = owner_id);
drop policy if exists socialstudio_insert_own on public.socialstudio_workspaces;
create policy socialstudio_insert_own
on public.socialstudio_workspaces for insert to authenticated
with check ((select auth.uid()) = owner_id and revision = 1);
drop policy if exists socialstudio_update_own on public.socialstudio_workspaces;
create policy socialstudio_update_own
on public.socialstudio_workspaces for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);
-- Enforce sequential revision and server timestamp on each update.
create or replace function public.socialstudio_revision_guard()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.owner_id is distinct from old.owner_id then raise exception 'Workspace owner cannot change'; end if;
  if new.revision <> old.revision + 1 then raise exception 'Revision must advance by one'; end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists socialstudio_revision_guard on public.socialstudio_workspaces;
create trigger socialstudio_revision_guard before update on public.socialstudio_workspaces
for each row execute function public.socialstudio_revision_guard();
commit;
