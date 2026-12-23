-- Droit « signaler une coupure », donné compte par compte par l'administrateur.
-- Personne ne l'a au départ : rien ne change pour les comptes existants.
-- Un compte autorisé voit les lignes Internet (sans les montants, sans les lignes du PDG),
-- les destinataires de l'alerte et le suivi des coupures. Rien d'autre.
alter table public.flotte_profiles add column if not exists droits text[] not null default '{}';

create or replace function public.flotte_droit(d text) returns boolean
language sql stable security definer set search_path to ''
as $$ select coalesce((select role = 'admin' or d = any(droits) from public.flotte_profiles where user_id = (select auth.uid())), false) $$;
revoke all on function public.flotte_droit(text) from public, anon;
grant execute on function public.flotte_droit(text) to authenticated;

create or replace function public.coupure_lignes()
returns table (uid text, k text, numero text, titulaire text, formule text, site text, compte text)
language sql stable security definer set search_path to ''
as $$
  select o.uid::text, case when o.compte = '32155201' then 'orange_fixe' else 'orange_internet' end, o.numero, o.titulaire, o.formule, o.site, o.compte
    from public.orange_internet o where public.flotte_droit('coupure') and coalesce(o.site, '') not ilike '%PDG%'
  union all
  select m.uid::text, 'mtn_internet', m.numero, m.titulaire, m.formule, m.site, m.compte
    from public.mtn_internet m where public.flotte_droit('coupure') and coalesce(m.site, '') not ilike '%PDG%'
$$;
revoke all on function public.coupure_lignes() from public, anon;
grant execute on function public.coupure_lignes() to authenticated;

create policy config_coupure_read on public.flotte_config for select to authenticated
  using (key = 'coupure_mail' and (select public.flotte_droit('coupure')));
create policy telecom_journal_coupure_read on public.telecom_journal for select to authenticated
  using (espace = 'coupure' and (select public.flotte_droit('coupure')) and titulaire not ilike '%PDG%' and motif not ilike '%PDG%');
create policy telecom_journal_coupure_insert on public.telecom_journal for insert to authenticated
  with check (espace = 'coupure' and (select public.flotte_droit('coupure')) and titulaire not ilike '%PDG%' and motif not ilike '%PDG%');
create policy telecom_journal_coupure_update on public.telecom_journal for update to authenticated
  using (espace = 'coupure' and (select public.flotte_droit('coupure')) and titulaire not ilike '%PDG%' and motif not ilike '%PDG%')
  with check (espace = 'coupure' and (select public.flotte_droit('coupure')) and titulaire not ilike '%PDG%' and motif not ilike '%PDG%');
notify pgrst, 'reload schema';
