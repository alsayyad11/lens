-- LENS on Supabase. Run once in the Supabase SQL editor, then run delete-account.sql and invites.sql.
create table if not exists public.lens_profiles (
  ws uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb
);
create table if not exists public.lens_private (
  ws uuid not null references auth.users(id) on delete cascade,
  name text not null,
  data jsonb not null default '{}'::jsonb,
  primary key (ws, name)
);
create table if not exists public.lens_docs (
  id uuid primary key default gen_random_uuid(),
  ws uuid not null references auth.users(id) on delete cascade,
  coll text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists lens_docs_ws_coll on public.lens_docs (ws, coll, created_at);
create table if not exists public.lens_memberships (
  email text primary key,
  owner uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','analyst','viewer')),
  name text
);

-- role of the signed-in user inside workspace w: owner, a member role, or null
create or replace function public.lens_role(w uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when w = auth.uid() then 'owner'
    else (select m.role from public.lens_memberships m
          where m.owner = w and lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', '')) limit 1) end
$$;

alter table public.lens_profiles enable row level security;
alter table public.lens_private enable row level security;
alter table public.lens_docs enable row level security;
alter table public.lens_memberships enable row level security;

create policy profiles_read on public.lens_profiles for select to authenticated using (public.lens_role(ws) is not null);
create policy profiles_write on public.lens_profiles for all to authenticated
  using (public.lens_role(ws) in ('owner','admin')) with check (public.lens_role(ws) in ('owner','admin'));

create policy private_rw on public.lens_private for all to authenticated
  using (public.lens_role(ws) in ('owner','admin')) with check (public.lens_role(ws) in ('owner','admin'));

create policy docs_read on public.lens_docs for select to authenticated using (public.lens_role(ws) is not null);
create policy docs_write on public.lens_docs for all to authenticated
  using (public.lens_role(ws) in ('owner','admin','analyst')) with check (public.lens_role(ws) in ('owner','admin','analyst'));

create policy mem_read on public.lens_memberships for select to authenticated
  using (owner = auth.uid() or lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy mem_write on public.lens_memberships for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());

alter publication supabase_realtime add table public.lens_docs, public.lens_private, public.lens_profiles;

-- projects created with "Grant API access to new tables automatically" off need explicit grants
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.lens_profiles, public.lens_private, public.lens_docs, public.lens_memberships to authenticated;
grant execute on function public.lens_role(uuid) to authenticated;
