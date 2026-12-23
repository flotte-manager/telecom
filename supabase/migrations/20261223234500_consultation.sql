-- Compte « consultation » : lecture seule, partie par partie, au choix de l'administrateur
-- (droits « voir:… » dans flotte_profiles.droits). Aucune règle d'écriture : la base refuse toute modification.
alter table public.flotte_profiles drop constraint if exists flotte_profiles_role_check;
alter table public.flotte_profiles add constraint flotte_profiles_role_check check (role in ('admin','rh','gps','consult'));

create or replace function public.flotte_voir(d text[]) returns boolean
language sql stable security definer set search_path to ''
as $$ select coalesce((select role = 'consult' and droits && d from public.flotte_profiles where user_id = (select auth.uid())), false) $$;
revoke all on function public.flotte_voir(text[]) from public, anon;
grant execute on function public.flotte_voir(text[]) to authenticated;

do $$ declare t record; begin
  for t in select * from (values
    ('flotte_records',         array['voir:bilan','voir:mtn_mobile']),
    ('orange_flotte_records',  array['voir:bilan','voir:orange_mobile']),
    ('flotte_requests',        array['voir:bilan']),
    ('orange_flotte_requests', array['voir:bilan']),
    ('flotte_journal',         array['voir:bilan']),
    ('orange_flotte_journal',  array['voir:bilan']),
    ('flotte_archives',        array['voir:bilan']),
    ('orange_flotte_archives', array['voir:bilan']),
    ('mtn_internet',           array['voir:bilan','voir:mtn_internet']),
    ('orange_internet',        array['voir:bilan','voir:orange_internet']),
    ('orange_gps',             array['voir:bilan','voir:orange_gps']),
    ('licences_factures',      array['voir:licences'])) v(tab, d)
  loop
    execute format('drop policy if exists consult_read on public.%I', t.tab);
    execute format('create policy consult_read on public.%I for select to authenticated using ((select public.flotte_voir(%L::text[])))', t.tab, t.d);
  end loop;
end $$;
