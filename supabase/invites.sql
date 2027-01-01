-- An invitation gives no access until the invited person accepts it. Run once in the Supabase SQL editor,
-- after schema.sql and delete-account.sql. Safe to run again.

-- rows that existed before this file keep working; every new one starts as not accepted
alter table public.lens_memberships add column if not exists accepted boolean not null default true;
alter table public.lens_memberships alter column accepted set default false;

-- one invitation per (email, workspace), so nobody can reserve another person's address
update public.lens_memberships set email = lower(email) where email <> lower(email);
alter table public.lens_memberships drop constraint if exists lens_memberships_pkey;
alter table public.lens_memberships add primary key (email, owner);
create unique index if not exists lens_memberships_one_accepted on public.lens_memberships (lower(email)) where accepted;

-- only lens_accept_invite() can set accepted; a direct write from the app never can
create or replace function public.lens_membership_guard() returns trigger language plpgsql as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then new.accepted := false;
    elsif lower(new.email) = lower(old.email) and new.owner = old.owner then new.accepted := old.accepted;
    else new.accepted := false;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists lens_membership_guard on public.lens_memberships;
create trigger lens_membership_guard before insert or update on public.lens_memberships
  for each row execute function public.lens_membership_guard();

create or replace function public.lens_role(w uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when w = auth.uid() then 'owner'
    else (select m.role from public.lens_memberships m
          where m.owner = w and m.accepted and lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', '')) limit 1) end
$$;

-- invitations waiting for me, with the address of whoever sent each one
create or replace function public.lens_pending_invites() returns table (owner uuid, owner_email text, role text)
language sql stable security definer set search_path = '' as $$
  select m.owner, u.email::text, m.role
  from public.lens_memberships m join auth.users u on u.id = m.owner
  where not m.accepted and m.owner <> auth.uid()
    and lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
$$;

create or replace function public.lens_answer_invite(p_owner uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare mail text;
begin
  select lower(u.email) into mail from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  if mail is null then raise exception 'not_allowed'; end if;
  if not p_accept then
    delete from public.lens_memberships m where m.owner = p_owner and lower(m.email) = mail and not m.accepted;
    return;
  end if;
  -- one workspace at a time: joining this one leaves the previous one
  if exists (select 1 from public.lens_memberships m where m.owner = p_owner and lower(m.email) = mail) then
    update public.lens_memberships m set accepted = false where lower(m.email) = mail and m.owner <> p_owner;
    update public.lens_memberships m set accepted = true where lower(m.email) = mail and m.owner = p_owner;
  end if;
end $$;

revoke all on function public.lens_pending_invites(), public.lens_answer_invite(uuid, boolean) from public, anon;
grant execute on function public.lens_pending_invites(), public.lens_answer_invite(uuid, boolean) to authenticated;
