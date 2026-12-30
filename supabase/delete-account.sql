-- "Delete my account" in Settings. Run once in the Supabase SQL editor, after schema.sql.
-- It takes no id, so a person can only delete themselves. Their workspace goes with them: every lens_ table
-- cascades from auth.users. In a workspace they joined, only their own membership and team row are removed.
create or replace function public.lens_delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  mail text;
begin
  if me is null then raise exception 'not signed in'; end if;
  select lower(u.email) into mail from auth.users u where u.id = me;
  delete from public.lens_docs d using public.lens_memberships m
    where lower(m.email) = mail and d.ws = m.owner and d.coll = 'members' and lower(d.data ->> 'email') = mail;
  delete from public.lens_memberships m where lower(m.email) = mail;
  delete from auth.users u where u.id = me;
end $$;

revoke all on function public.lens_delete_account() from public, anon;
grant execute on function public.lens_delete_account() to authenticated;
