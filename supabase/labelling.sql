-- T2.7 labelling: everyone joins from one shared link and gets a code of their own. They label the same posts,
-- and the project owner sees every answer live.
-- Run after schema.sql, in the Supabase SQL editor. Safe to run again.
-- The shared link code and the text key are NOT in this file: this repository is public.

create table if not exists public.lens_label_admins (
  uid uuid primary key references auth.users(id) on delete cascade
);
create table if not exists public.lens_label_people (
  code text primary key,
  slot int not null unique check (slot > 0),
  uid uuid unique references auth.users(id) on delete set null,
  email text,
  joined_at timestamptz
);
alter table public.lens_label_people drop constraint if exists lens_label_people_slot_check;
alter table public.lens_label_people add constraint lens_label_people_slot_check check (slot > 0);
create table if not exists public.lens_label_config (k text primary key, v text not null);
create table if not exists public.lens_label_answers (
  uid uuid not null references auth.users(id) on delete cascade,
  post_id text not null check (post_id ~ '^(L[0-9]{4}|N[0-9a-f]{10})$'),
  mention_type text not null check (mention_type in ('praise','complaint','inquiry','report','neutral')),
  sentiment text not null check (sentiment in ('positive','neutral','negative')),
  note text not null default '' check (length(note) <= 500),
  updated_at timestamptz not null default now(),
  primary key (uid, post_id)
);
create index if not exists lens_label_answers_time on public.lens_label_answers (updated_at);

create or replace function public.lens_label_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lens_label_admins a where a.uid = auth.uid())
$$;
create or replace function public.lens_label_joined() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lens_label_people p where p.uid = auth.uid())
$$;

-- who am I here: admin or not, my code, my order, the key that opens the posts (only for people who joined and the admin),
-- and the shared link code (admin only)
create or replace function public.lens_label_me() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'admin', public.lens_label_is_admin(),
    'code', (select p.code from public.lens_label_people p where p.uid = auth.uid()),
    'slot', (select p.slot from public.lens_label_people p where p.uid = auth.uid()),
    'key', case when public.lens_label_is_admin() or public.lens_label_joined()
      then (select c.v from public.lens_label_config c where c.k = 'posts_key') end,
    'invite', case when public.lens_label_is_admin() then (select c.v from public.lens_label_config c where c.k = 'invite') end)
$$;

-- joining with the shared link: each account gets one new code, however many times it opens the link
create or replace function public.lens_label_claim(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare mine text;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from public.lens_label_config c where c.k = 'invite' and c.v = lower(trim(coalesce(p_code, ''))))
    and not public.lens_label_joined() then raise exception 'bad_code'; end if;
  perform pg_advisory_xact_lock(270027);
  if not public.lens_label_joined() then
    loop
      mine := substr(md5(gen_random_uuid()::text), 1, 6);
      exit when not exists (select 1 from public.lens_label_people p where p.code = mine);
    end loop;
    insert into public.lens_label_people(code, slot, uid, email, joined_at)
      select mine, coalesce((select max(p.slot) from public.lens_label_people p), 0) + 1, u.id, u.email, now() from auth.users u where u.id = auth.uid();
  end if;
  return public.lens_label_me();
end $$;

-- the admin removes a person and their answers
create or replace function public.lens_label_release(p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  if not public.lens_label_is_admin() then raise exception 'not_allowed'; end if;
  select p.uid into who from public.lens_label_people p where p.code = p_code;
  if who is not null then delete from public.lens_label_answers a where a.uid = who; end if;
  delete from public.lens_label_people where code = p_code;
end $$;

create or replace function public.lens_label_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists lens_label_touch on public.lens_label_answers;
create trigger lens_label_touch before insert or update on public.lens_label_answers for each row execute function public.lens_label_touch();

alter table public.lens_label_admins enable row level security;
alter table public.lens_label_people enable row level security;
alter table public.lens_label_config enable row level security;
alter table public.lens_label_answers enable row level security;

drop policy if exists label_people_read on public.lens_label_people;
create policy label_people_read on public.lens_label_people for select to authenticated using (public.lens_label_is_admin());
drop policy if exists label_answers_read on public.lens_label_answers;
create policy label_answers_read on public.lens_label_answers for select to authenticated using (uid = auth.uid() or public.lens_label_is_admin());
drop policy if exists label_answers_add on public.lens_label_answers;
create policy label_answers_add on public.lens_label_answers for insert to authenticated with check (uid = auth.uid() and public.lens_label_joined());
drop policy if exists label_answers_edit on public.lens_label_answers;
create policy label_answers_edit on public.lens_label_answers for update to authenticated
  using (uid = auth.uid() and public.lens_label_joined()) with check (uid = auth.uid() and public.lens_label_joined());

revoke all on public.lens_label_admins, public.lens_label_people, public.lens_label_config, public.lens_label_answers from anon, authenticated;
grant select on public.lens_label_people to authenticated;
grant select, insert, update on public.lens_label_answers to authenticated;
revoke execute on function public.lens_label_is_admin(), public.lens_label_joined(), public.lens_label_me(), public.lens_label_claim(text), public.lens_label_release(text) from public, anon;
grant execute on function public.lens_label_is_admin(), public.lens_label_joined(), public.lens_label_me(), public.lens_label_claim(text), public.lens_label_release(text) to authenticated;

do $$ begin alter publication supabase_realtime add table public.lens_label_answers; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.lens_label_people; exception when duplicate_object then null; end $$;
