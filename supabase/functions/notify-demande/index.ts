// Notification par e-mail à chaque nouvelle demande (table flotte_requests).
//
// Fonctionnement :
//  - un trigger SQL (voir supabase/migrations/*_notify_demande.sql) enregistre
//    l'uid de chaque nouvelle demande dans flotte_notifications, puis appelle
//    cette fonction avec { uid } via pg_net ;
//  - la fonction ne fait confiance qu'à la base : elle « réserve » la
//    notification (une seule fois, et seulement si elle date de moins de
//    15 minutes), relit la demande, puis envoie l'e-mail via Resend.
//    Un appel extérieur ne peut donc ni inventer une demande ni renvoyer
//    un e-mail déjà envoyé.
//
// Secret à définir dans Supabase (Edge Functions → Secrets) :
//   RESEND_API_KEY   clé d'API Resend (obligatoire)
// Facultatifs :
//   NOTIFY_TO        destinataire(s), séparés par des virgules
//   NOTIFY_FROM      expéditeur (sans domaine vérifié : onboarding@resend.dev)
//   APP_URL          lien vers l'appli, ajouté en bas du mail
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const DEFAULT_TO = "serge.adon@porteo-group.com";
const DEFAULT_FROM = "Flotte Manager <onboarding@resend.dev>";
const DEFAULT_APP_URL = "https://flotte-manager.github.io/telecom/";

const ACTIONS: Record<string, string> = {
  AJOUT: "Ajout de ligne",
  RETRAIT: "Retrait de ligne",
  DOTATION: "Modification de dotation",
  ACCES: "Demande d'accès",
};

function esc(v: unknown): string {
  return String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!)
  );
}

function text(body: string, status = 200) {
  return new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

// deno-lint-ignore no-explicit-any
async function accuse(db: any, key: string, from: string, r: any, libelle: string, rows: string, url: string) {
  try {
    const nom = String(r.rh_name || "").trim();
    if (!nom) return;
    const { data } = await db.from("flotte_profiles").select("email,name,company,extra_companies").eq("role", "rh").eq("name", nom);
    // deno-lint-ignore no-explicit-any
    const qui = (data || []).filter((p: any) => p.company === r.rh_company || (p.extra_companies || []).includes(r.rh_company));
    if (qui.length !== 1 || !qui[0].email) return; // demande créée par l'admin, ou RH non reconnu sans doute possible
    const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111">
<p>Bonjour ${esc(nom)},</p>
<p>Votre demande est bien enregistrée dans Flotte Manager. Elle sera étudiée par le responsable télécom.</p>
<table>${rows}</table>
<p><a href="${esc(url)}">Suivre ma demande</a></p></div>`;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [qui[0].email], reply_to: DEFAULT_TO, subject: `Demande reçue : ${libelle}${r.nom ? " – " + r.nom : ""}`, html }),
    });
    if (!res.ok) console.error("Accusé RH", res.status, (await res.text()).slice(0, 300));
  } catch (e) { console.error("Accusé RH", e); }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return text("Méthode non autorisée", 405);

  let uid = "";
  try { uid = String((await req.json()).uid || ""); } catch { /* ignoré */ }
  if (!uid) return text("uid manquant", 400);

  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return text("RESEND_API_KEY non configurée", 503);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // Réserver la notification : une seule fois, et seulement si elle est récente.
  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { data: claimed, error: claimErr } = await db
    .from("flotte_notifications")
    .update({ sent_at: new Date().toISOString(), error: null })
    .eq("uid", uid).is("sent_at", null).gte("created_at", since)
    .select("uid");
  if (claimErr) return text("Erreur base : " + claimErr.message, 500);
  if (!claimed || !claimed.length) return text("Rien à notifier", 200);

  const { data: r, error: reqErr } = await db.from("flotte_requests").select("*").eq("uid", uid).maybeSingle();
  if (reqErr || !r) {
    await db.from("flotte_notifications").update({ sent_at: null, error: "demande introuvable" }).eq("uid", uid);
    return text("Demande introuvable", 404);
  }

  const action = String(r.action || "");
  const libelle = ACTIONS[action] || action || "Demande";
  const isAcces = action === "ACCES";
  const lignes: [string, unknown][] = [
    ["Type", libelle],
    ["Date", r.date],
    ["Demandeur", r.rh_name],
    ["Société", r.societe || r.rh_company],
    ["Nom", r.nom],
    ["Fonction", r.fonction],
    ["Numéro", r.msisdn],
    ["Dotation", r.dotation ? `${r.dotation} FCFA` : ""],
    [isAcces ? "E-mail" : "Zone / chantier", r.zone],
    ["Motif", r.motif],
  ];
  const rows = lignes
    .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "")
    .map(([k, v]) =>
      `<tr><td style="padding:4px 12px 4px 0;color:#6b7280">${esc(k)}</td><td style="padding:4px 0"><b>${esc(v)}</b></td></tr>`
    ).join("");
  const appUrl = Deno.env.get("APP_URL") || DEFAULT_APP_URL;
  // Demande d'accès : le bouton ouvre le formulaire de création de compte déjà rempli.
  const lien = new URL(appUrl);
  if (isAcces) lien.searchParams.set("acces", uid);
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111">
<p>Une nouvelle demande vient d'être enregistrée dans Flotte Manager.</p>
<table>${rows}</table>
<p><a href="${esc(lien.href)}" style="display:inline-block;background:#15803d;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold">${isAcces ? "Créer son compte" : "Ouvrir Flotte Manager"}</a></p>
</div>`;

  const to = (Deno.env.get("NOTIFY_TO") || DEFAULT_TO).split(",").map((s) => s.trim()).filter(Boolean);
  const from = Deno.env.get("NOTIFY_FROM") || DEFAULT_FROM;
  const subject = `[Flotte Manager] ${libelle}${r.nom ? " — " + r.nom : ""}${r.societe ? " (" + r.societe + ")" : ""}`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, html }),
  });
  if (!res.ok) {
    const err = `Resend ${res.status}: ${(await res.text()).slice(0, 500)}`;
    console.error(err);
    // Libérer la réservation pour pouvoir renvoyer plus tard.
    await db.from("flotte_notifications").update({ sent_at: null, error: err }).eq("uid", uid);
    return text("Échec de l'envoi", 502);
  }
  // Accusé de réception au RH qui a fait la demande. Resend n'écrit aux autres
  // adresses que si le domaine de NOTIFY_FROM est vérifié : sinon, rien ne part.
  if (!isAcces && !/@resend\.dev>?$/.test(from.trim())) await accuse(db, key, from, r, libelle, rows, lien.href);
  return text("OK", 200);
});
