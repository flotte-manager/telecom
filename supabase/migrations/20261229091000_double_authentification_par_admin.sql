-- L'administrateur décide qui doit utiliser la double authentification.
-- Compte marqué : aucun droit tant qu'un téléphone n'est pas enregistré et le code validé.
alter table public.flotte_profiles add column if not exists mfa_requis boolean not null default false;

create or replace function public.flotte_mfa_ok() returns boolean
language sql stable security definer set search_path to '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
      or (not exists (select 1 from auth.mfa_factors where user_id = (select auth.uid()) and status = 'verified')
          and not exists (select 1 from public.flotte_profiles where user_id = (select auth.uid()) and mfa_requis))
$$;

-- Comptes ayant un téléphone enregistré (administrateur seulement)
create or replace function public.flotte_mfa_etat() returns setof uuid
language sql stable security definer set search_path to '' as $$
  select distinct user_id from auth.mfa_factors where status = 'verified' and (select public.flotte_role()) = 'admin'
$$;
revoke execute on function public.flotte_mfa_etat() from public, anon;
grant execute on function public.flotte_mfa_etat() to authenticated;
