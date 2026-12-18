-- Notification e-mail à chaque nouvelle demande (voir functions/notify-demande).
create extension if not exists pg_net;

create table if not exists public.flotte_notifications (
  uid        text primary key,
  created_at timestamptz not null default now(),
  sent_at    timestamptz,
  error      text
);
alter table public.flotte_notifications enable row level security;
-- Aucune policy : seule la fonction (clé service) et le trigger y accèdent.

-- Les demandes déjà présentes sont considérées comme notifiées.
insert into public.flotte_notifications(uid, sent_at)
select uid, now() from public.flotte_requests where uid is not null
on conflict (uid) do nothing;

create or replace function public.flotte_notify_demande()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  -- Une seule notification par demande, même si la synchro réinsère la ligne.
  insert into public.flotte_notifications(uid) values (new.uid)
  on conflict (uid) do nothing;
  if found then
    perform net.http_post(
      url     := 'https://jhqfjnstbaijmvdjwykn.supabase.co/functions/v1/notify-demande',
      body    := jsonb_build_object('uid', new.uid),
      headers := '{"Content-Type":"application/json"}'::jsonb
    );
  end if;
  return new;
exception when others then
  -- Ne jamais bloquer l'enregistrement d'une demande à cause de la notification.
  raise warning 'flotte_notify_demande: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists flotte_requests_notify on public.flotte_requests;
create trigger flotte_requests_notify
after insert on public.flotte_requests
for each row execute function public.flotte_notify_demande();
