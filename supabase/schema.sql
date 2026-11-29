-- Shanz Workspace (shanz.my.id) - Supabase PostgreSQL Schema & Strict Admin RLS
-- Run once in Supabase SQL Editor. Disable public Sign Ups in Authentication > Providers > Email.

create extension if not exists pgcrypto;

-- Explicit admin allowlist so authenticated status alone never grants write access.
create table if not exists public.admin_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admin_profiles enable row level security;

create policy "Admin dapat membaca profil admin sendiri"
  on public.admin_profiles
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Security definer check keeps RLS evaluation fast and prevents recursion.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_profiles
    where user_id = auth.uid()
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- Core workspace pages (structure + Markdown/block content synced for Admin, read-only for Guest when published).
create table if not exists public.pages (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.pages(id) on delete cascade,
  slug text not null unique,
  title text not null,
  icon text,
  cover_url text,
  content_md text not null default '',
  blocks jsonb not null default '[]'::jsonb,
  position integer not null default 0,
  is_published boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pages_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
);

create index if not exists idx_pages_parent_position
  on public.pages (parent_id, position);

create index if not exists idx_pages_published
  on public.pages (is_published)
  where is_published = true and deleted_at is null;

create index if not exists idx_pages_deleted_at
  on public.pages (deleted_at)
  where deleted_at is not null;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_pages_updated_at on public.pages;
create trigger trg_pages_updated_at
  before update on public.pages
  for each row
  execute function public.touch_updated_at();

alter table public.pages enable row level security;

-- Guest (anon) and non-admin readers can only read published, non-deleted pages.
create policy "Publik hanya dapat membaca halaman yang diterbitkan"
  on public.pages
  for select
  to anon, authenticated
  using ((is_published = true and deleted_at is null) or public.is_admin());

create policy "Hanya Admin yang dapat membuat halaman"
  on public.pages
  for insert
  to authenticated
  with check (public.is_admin());

create policy "Hanya Admin yang dapat mengubah halaman"
  on public.pages
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Hanya Admin yang dapat menghapus halaman"
  on public.pages
  for delete
  to authenticated
  using (public.is_admin());

-- Single-row table pinged every 4 days by GitHub Actions using service_role (<1 KB).
create table if not exists public._system_ping (
  id smallint primary key default 1 check (id = 1),
  source text not null default 'github-actions',
  last_ping_at timestamptz not null default now()
);

alter table public._system_ping enable row level security;

-- No anon/authenticated policies on _system_ping; only service_role bypasses RLS.
insert into public._system_ping (id, source)
values (1, 'initial-setup')
on conflict (id) do nothing;

-- Manual Admin registration step (run after creating the Admin account in Supabase Auth):
-- insert into public.admin_profiles (user_id) values ('<ADMIN_AUTH_USER_UUID>');
