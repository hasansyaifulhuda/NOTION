-- CLOUDNOTE (shanz.my.id) - Supabase PostgreSQL Schema & Strict Admin RLS
-- Run once in Supabase SQL Editor. Disable public Sign Ups in Authentication > Providers > Email.

create extension if not exists pgcrypto;

-- Explicit admin allowlist so authenticated status alone never grants write access.
create table if not exists public.admin_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admin_profiles enable row level security;
revoke all on public.admin_profiles from anon, authenticated;
grant select on public.admin_profiles to authenticated;

drop policy if exists "Admin dapat membaca profil admin sendiri" on public.admin_profiles;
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
  visibility text not null default 'private' check (visibility in ('public', 'private', 'pin')),
  pin_hash text,
  pin_unlock_secret text,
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
set search_path = public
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

-- Enforce least-privilege table grants alongside RLS.
revoke all on public.pages from anon, authenticated;
grant select (id, parent_id, slug, title, icon, cover_url, content_md, blocks, position, is_published, visibility, deleted_at, created_at, updated_at) on public.pages to anon;
grant select, insert, update, delete on public.pages to authenticated;

-- Guest (anon) and non-admin readers can only read public, non-deleted pages. PIN-protected rows are served via server API after PIN verification.
drop policy if exists "Publik hanya dapat membaca halaman yang diterbitkan" on public.pages;
create policy "Publik hanya dapat membaca halaman yang diterbitkan"
  on public.pages
  for select
  to anon, authenticated
  using ((is_published = true and visibility = 'public' and deleted_at is null) or public.is_admin());

drop policy if exists "Hanya Admin yang dapat membuat halaman" on public.pages;
create policy "Hanya Admin yang dapat membuat halaman"
  on public.pages
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Hanya Admin yang dapat mengubah halaman" on public.pages;
create policy "Hanya Admin yang dapat mengubah halaman"
  on public.pages
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Hanya Admin yang dapat menghapus halaman" on public.pages;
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
revoke all on public._system_ping from anon, authenticated;

-- No anon/authenticated policies on _system_ping; only service_role bypasses RLS.
insert into public._system_ping (id, source)
values (1, 'initial-setup')
on conflict (id) do nothing;

-- Server/RPC helpers for PIN-protected pages (works with or without SUPABASE_SERVICE_ROLE_KEY).
create or replace function public.admin_set_page_visibility(
  target_ids uuid[],
  next_visibility text,
  raw_pin text default null,
  keep_existing_pin boolean default false
)
returns table (
  id uuid,
  is_published boolean,
  blocks jsonb,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_pin_hash text := null;
  v_secret text := null;
  v_clean_pin text := nullif(btrim(coalesce(raw_pin, '')), '');
  v_is_published boolean := (next_visibility = 'public');
  v_has_pin boolean := (next_visibility = 'pin');
begin
  if not public.is_admin() then
    raise exception 'Unauthorized';
  end if;
  if next_visibility not in ('public', 'private', 'pin') then
    raise exception 'Invalid visibility mode';
  end if;
  if array_length(target_ids, 1) is null then
    return;
  end if;

  if v_has_pin then
    if v_clean_pin is not null then
      if v_clean_pin !~ '^\d{4,12}$' then
        raise exception 'PIN must be 4-12 digits';
      end if;
      v_pin_hash := crypt(v_clean_pin, gen_salt('bf', 10));
      v_secret := encode(gen_random_bytes(16), 'hex');
    elsif keep_existing_pin then
      select p.pin_hash, coalesce(p.pin_unlock_secret, encode(gen_random_bytes(16), 'hex'))
      into v_pin_hash, v_secret
      from public.pages p
      where p.id = target_ids[1];
      if v_pin_hash is null then
        raise exception 'PIN must be provided';
      end if;
    else
      raise exception 'PIN must be provided';
    end if;
  end if;

  return query
  update public.pages p
  set
    is_published = v_is_published,
    visibility = next_visibility,
    pin_hash = v_pin_hash,
    pin_unlock_secret = v_secret,
    blocks = case
      when jsonb_typeof(p.blocks) = 'object' then
        jsonb_set(
          p.blocks,
          '{meta}',
          coalesce(p.blocks->'meta', '{}'::jsonb) ||
          jsonb_build_object('visibility', next_visibility, 'has_pin', v_has_pin),
          true
        )
      else
        jsonb_build_object(
          'type', 'doc',
          'content', '[]'::jsonb,
          'blocks', coalesce(p.blocks, '[]'::jsonb),
          'meta', jsonb_build_object('visibility', next_visibility, 'has_pin', v_has_pin)
        )
    end
  where p.id = any(target_ids)
  returning p.id, p.is_published, p.blocks, p.updated_at;
end;
$$;

revoke all on function public.admin_set_page_visibility(uuid[], text, text, boolean) from public;
grant execute on function public.admin_set_page_visibility(uuid[], text, text, boolean) to authenticated;

create or replace function public.lookup_pin_page_meta(
  target_slug text default null,
  target_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_target public.pages%rowtype;
  v_pin_root public.pages%rowtype;
  v_has_private boolean := false;
begin
  select p.* into v_target
  from public.pages p
  where p.deleted_at is null
    and ((target_id is not null and p.id = target_id) or (target_id is null and p.slug = target_slug))
  limit 1;

  if not found then
    return jsonb_build_object('exists', false);
  end if;

  with recursive chain as (
    select p.*, 0 as depth
    from public.pages p
    where p.id = v_target.id
    union all
    select parent.*, c.depth + 1
    from public.pages parent
    join chain c on c.parent_id = parent.id
    where c.depth < 32
  )
  select
    exists(select 1 from chain where deleted_at is not null or visibility = 'private')
  into v_has_private;

  if v_has_private then
    return jsonb_build_object('exists', false);
  end if;

  with recursive chain as (
    select p.*, 0 as depth
    from public.pages p
    where p.id = v_target.id
    union all
    select parent.*, c.depth + 1
    from public.pages parent
    join chain c on c.parent_id = parent.id
    where c.depth < 32
  )
  select * into v_pin_root
  from chain
  where visibility = 'pin' and pin_hash is not null
  order by depth desc
  limit 1;

  if not found then
    return jsonb_build_object('exists', false);
  end if;

  return jsonb_build_object(
    'exists', true,
    'target_id', v_target.id,
    'root_id', v_pin_root.id,
    'root_slug', v_pin_root.slug,
    'root_title', v_pin_root.title,
    'root_icon', v_pin_root.icon,
    'root_is_folder', (
      v_pin_root.parent_id is null or
      (jsonb_typeof(v_pin_root.blocks) = 'object' and coalesce((v_pin_root.blocks->'meta'->>'is_folder')::boolean, false))
    )
  );
end;
$$;

revoke all on function public.lookup_pin_page_meta(text, uuid) from public;
grant execute on function public.lookup_pin_page_meta(text, uuid) to anon, authenticated;

create or replace function public.verify_pin_and_fetch_pages(
  target_slug text default null,
  target_id uuid default null,
  candidate_pin text default null,
  candidate_secret text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_target public.pages%rowtype;
  v_pin_root public.pages%rowtype;
  v_has_private boolean := false;
  v_pin_ok boolean := false;
  v_secret_ok boolean := false;
  v_pages jsonb := '[]'::jsonb;
begin
  select p.* into v_target
  from public.pages p
  where p.deleted_at is null
    and ((target_id is not null and p.id = target_id) or (target_id is null and p.slug = target_slug))
  limit 1;

  if not found then
    return jsonb_build_object('exists', false, 'unlocked', false);
  end if;

  with recursive chain as (
    select p.*, 0 as depth
    from public.pages p
    where p.id = v_target.id
    union all
    select parent.*, c.depth + 1
    from public.pages parent
    join chain c on c.parent_id = parent.id
    where c.depth < 32
  )
  select
    exists(select 1 from chain where deleted_at is not null or visibility = 'private')
  into v_has_private;

  if v_has_private then
    return jsonb_build_object('exists', false, 'unlocked', false);
  end if;

  with recursive chain as (
    select p.*, 0 as depth
    from public.pages p
    where p.id = v_target.id
    union all
    select parent.*, c.depth + 1
    from public.pages parent
    join chain c on c.parent_id = parent.id
    where c.depth < 32
  )
  select * into v_pin_root
  from chain
  where visibility = 'pin' and pin_hash is not null
  order by depth desc
  limit 1;

  if not found then
    return jsonb_build_object('exists', false, 'unlocked', false);
  end if;

  v_secret_ok :=
    nullif(btrim(coalesce(candidate_secret, '')), '') is not null and
    v_pin_root.pin_unlock_secret is not null and
    btrim(candidate_secret) = v_pin_root.pin_unlock_secret;

  v_pin_ok :=
    nullif(btrim(coalesce(candidate_pin, '')), '') is not null and
    v_pin_root.pin_hash is not null and
    crypt(btrim(candidate_pin), v_pin_root.pin_hash) = v_pin_root.pin_hash;

  if not (v_secret_ok or v_pin_ok) then
    return jsonb_build_object('exists', true, 'unlocked', false);
  end if;

  with recursive subtree as (
    select p.*, 0 as depth
    from public.pages p
    where p.id = v_pin_root.id and p.deleted_at is null and p.visibility <> 'private'
    union all
    select child.*, s.depth + 1
    from public.pages child
    join subtree s on child.parent_id = s.id
    where child.deleted_at is null and child.visibility <> 'private' and s.depth < 32
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'parent_id', s.parent_id,
        'slug', s.slug,
        'title', s.title,
        'icon', s.icon,
        'cover_url', s.cover_url,
        'content_md', s.content_md,
        'blocks', s.blocks,
        'position', s.position,
        'is_published', s.is_published,
        'deleted_at', s.deleted_at,
        'created_at', s.created_at,
        'updated_at', s.updated_at,
        'content_loaded', true
      )
      order by s.position asc, s.created_at asc
    ),
    '[]'::jsonb
  )
  into v_pages
  from subtree s;

  return jsonb_build_object(
    'exists', true,
    'unlocked', true,
    'target_id', v_target.id,
    'root_id', v_pin_root.id,
    'unlock_secret', v_pin_root.pin_unlock_secret,
    'pages', v_pages
  );
end;
$$;

revoke all on function public.verify_pin_and_fetch_pages(text, uuid, text, text) from public;
grant execute on function public.verify_pin_and_fetch_pages(text, uuid, text, text) to anon, authenticated;

-- Media access verification for /api/media/[fileId] (public or verified PIN unlock cookie).
create or replace function public.check_media_file_access(
  target_file_id text,
  candidate_secrets jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_clean_id text := btrim(coalesce(target_file_id, ''));
  v_row public.pages%rowtype;
  v_has_private boolean := false;
  v_has_pin boolean := false;
  v_pin_root public.pages%rowtype;
  v_secret_match boolean := false;
begin
  if v_clean_id !~ '^[a-zA-Z0-9_-]{8,128}$' then
    return jsonb_build_object('allowed', false, 'scope', 'denied');
  end if;

  for v_row in
    select p.*
    from public.pages p
    where p.deleted_at is null
      and (
        p.cover_url ilike '%' || v_clean_id || '%'
        or p.icon ilike '%' || v_clean_id || '%'
        or p.blocks::text ilike '%' || v_clean_id || '%'
      )
    limit 20
  loop
    with recursive chain as (
      select a.*, 0 as depth
      from public.pages a
      where a.id = v_row.id
      union all
      select parent.*, c.depth + 1
      from public.pages parent
      join chain c on c.parent_id = parent.id
      where c.depth < 32
    )
    select
      exists(select 1 from chain where deleted_at is not null or visibility = 'private'),
      exists(select 1 from chain where visibility = 'pin')
    into v_has_private, v_has_pin;

    if not v_has_private and not v_has_pin and v_row.is_published then
      return jsonb_build_object('allowed', true, 'scope', 'public');
    end if;

    if not v_has_private and v_has_pin then
      with recursive chain as (
        select a.*, 0 as depth
        from public.pages a
        where a.id = v_row.id
        union all
        select parent.*, c.depth + 1
        from public.pages parent
        join chain c on c.parent_id = parent.id
        where c.depth < 32
      )
      select * into v_pin_root
      from chain
      where visibility = 'pin' and pin_unlock_secret is not null
      order by depth desc
      limit 1;

      if found and jsonb_typeof(candidate_secrets) = 'object' then
        v_secret_match := coalesce(candidate_secrets ->> v_pin_root.id::text, '') = v_pin_root.pin_unlock_secret;
        if v_secret_match then
          return jsonb_build_object('allowed', true, 'scope', 'pin');
        end if;
      end if;
    end if;
  end loop;

  return jsonb_build_object('allowed', false, 'scope', 'denied');
end;
$$;

revoke all on function public.check_media_file_access(text, jsonb) from public;
grant execute on function public.check_media_file_access(text, jsonb) to anon, authenticated;

-- Persistent cross-isolate auth & PIN rate limiting (never directly readable/writable by anon).
create table if not exists public._auth_rate_limits (
  rl_key text primary key,
  failures integer not null default 0,
  locked_until timestamptz,
  last_seen timestamptz not null default now()
);

alter table public._auth_rate_limits enable row level security;
revoke all on public._auth_rate_limits from anon, authenticated;

create or replace function public.check_rate_limit(target_key text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_locked timestamptz;
  v_rem integer := 0;
begin
  select locked_until into v_locked
  from public._auth_rate_limits
  where rl_key = target_key
    and last_seen >= now() - interval '15 minutes';

  if v_locked is not null and v_locked > now() then
    v_rem := ceil(extract(epoch from (v_locked - now())))::integer;
    return greatest(1, v_rem);
  end if;
  return 0;
end;
$$;

create or replace function public.record_rate_limit_failure(target_key text)
returns table (
  failures integer,
  cooldown_sec integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_failures integer := 1;
  v_cooldown integer := 0;
  v_locked timestamptz := null;
begin
  delete from public._auth_rate_limits where last_seen < now() - interval '1 hour';

  insert into public._auth_rate_limits as r (rl_key, failures, locked_until, last_seen)
  values (target_key, 1, null, now())
  on conflict (rl_key) do update
  set
    failures = case
      when r.last_seen < now() - interval '15 minutes' then 1
      else r.failures + 1
    end,
    last_seen = now()
  returning r.failures into v_failures;

  if v_failures >= 5 then
    -- Progressive lockout: 60s on 5th failure, doubling up to 900s (15 min).
    v_cooldown := 60 * least(15, power(2, v_failures - 5)::integer);
  elsif v_failures = 4 then
    v_cooldown := 15;
  elsif v_failures = 3 then
    v_cooldown := 5;
  end if;

  if v_cooldown > 0 then
    v_locked := now() + make_interval(secs => v_cooldown);
    update public._auth_rate_limits set locked_until = v_locked where rl_key = target_key;
  end if;

  return query select v_failures, v_cooldown;
end;
$$;

create or replace function public.clear_rate_limit(target_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public._auth_rate_limits where rl_key = target_key;
end;
$$;

revoke all on function public.check_rate_limit(text) from public;
grant execute on function public.check_rate_limit(text) to anon, authenticated;
revoke all on function public.record_rate_limit_failure(text) from public;
grant execute on function public.record_rate_limit_failure(text) to anon, authenticated;
revoke all on function public.clear_rate_limit(text) from public;
grant execute on function public.clear_rate_limit(text) to anon, authenticated;

-- Migration for existing deployments (idempotent, preserves all data).
-- Run this block in Supabase SQL Editor (and re-run the 3 PIN functions above if migrating an older DB):
--   alter table public.pages add column if not exists visibility text not null default 'private';
--   alter table public.pages drop constraint if exists pages_visibility_check;
--   alter table public.pages add constraint pages_visibility_check check (visibility in ('public', 'private', 'pin'));
--   alter table public.pages add column if not exists pin_hash text;
--   alter table public.pages add column if not exists pin_unlock_secret text;
--   update public.pages set visibility = case when is_published then 'public' else 'private' end where visibility is null or (is_published = true and visibility = 'private');
--   alter table public.pages enable row level security;
--   alter table public.admin_profiles enable row level security;
--   alter table public._system_ping enable row level security;
--   revoke all on public.pages from anon, authenticated;
--   grant select (id, parent_id, slug, title, icon, cover_url, content_md, blocks, position, is_published, visibility, deleted_at, created_at, updated_at) on public.pages to anon;
--   grant select, insert, update, delete on public.pages to authenticated;
--   drop policy if exists "Publik hanya dapat membaca halaman yang diterbitkan" on public.pages;
--   create policy "Publik hanya dapat membaca halaman yang diterbitkan" on public.pages for select to anon, authenticated using ((is_published = true and visibility = 'public' and deleted_at is null) or public.is_admin());
--   revoke all on public.admin_profiles from anon, authenticated;
--   grant select on public.admin_profiles to authenticated;
--   revoke all on public._system_ping from anon, authenticated;

-- Manual Admin registration step (run after creating the Admin account in Supabase Auth):
-- insert into public.admin_profiles (user_id) values ('<ADMIN_AUTH_USER_UUID>');
