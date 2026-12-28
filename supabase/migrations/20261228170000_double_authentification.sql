-- Double authentification : un compte qui a enregistré un téléphone n'a aucun droit
-- tant que le code n'a pas été validé (session aal2). Sans téléphone enregistré, rien ne change.
create or replace function public.flotte_mfa_ok() returns boolean
language sql stable security definer set search_path to '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
      or not exists (select 1 from auth.mfa_factors where user_id = (select auth.uid()) and status = 'verified')
$$;
revoke execute on function public.flotte_mfa_ok() from public, anon;
grant execute on function public.flotte_mfa_ok() to authenticated;

create or replace function public.flotte_role() returns text
language sql stable security definer set search_path to '' as $$
  select role from public.flotte_profiles where user_id = (select auth.uid()) and public.flotte_mfa_ok()
$$;
create or replace function public.flotte_company() returns text
language sql stable security definer set search_path to '' as $$
  select company from public.flotte_profiles where user_id = (select auth.uid()) and public.flotte_mfa_ok()
$$;
create or replace function public.flotte_companies() returns text[]
language sql stable security definer set search_path to '' as $$
  select array_prepend(company, coalesce(extra_companies,'{}')) from public.flotte_profiles where user_id = (select auth.uid()) and public.flotte_mfa_ok()
$$;
create or replace function public.flotte_droit(d text) returns boolean
language sql stable security definer set search_path to '' as $$
  select coalesce((select role = 'admin' or d = any(droits) from public.flotte_profiles where user_id = (select auth.uid()) and public.flotte_mfa_ok()), false)
$$;
create or replace function public.flotte_voir(d text[]) returns boolean
language sql stable security definer set search_path to '' as $$
  select coalesce((select role = 'consult' and droits && d from public.flotte_profiles where user_id = (select auth.uid()) and public.flotte_mfa_ok()), false)
$$;
