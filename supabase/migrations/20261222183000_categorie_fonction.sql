-- Catégorie choisie à la main dans « Modifier la fiche ». Vide : elle est déduite de la fonction.
alter table public.flotte_records add column if not exists categorie text;
alter table public.orange_flotte_records add column if not exists categorie text;
notify pgrst, 'reload schema';
