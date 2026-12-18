// Notification par e-mail à chaque nouvelle demande (table flotte_requests).
// Appelée par un « Database Webhook » Supabase sur INSERT de flotte_requests.
// Envoi via l'API Resend (https://resend.com).
//
// Secrets à définir dans Supabase (Edge Functions → Secrets) :
//   RESEND_API_KEY   clé d'API Resend
//   NOTIFY_TO        adresse(s) de destination, séparées par des virgules
//   NOTIFY_FROM      expéditeur, ex. "Flotte Manager <notifications@votre-domaine.com>"
//   WEBHOOK_SECRET   chaîne secrète, envoyée par le webhook dans l'en-tête x-webhook-secret
//   APP_URL          (facultatif) lien vers l'appli, ajouté en bas du mail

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

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Méthode non autorisée", { status: 405 });

  const secret = Deno.env.get("WEBHOOK_SECRET");
  if (!secret || req.headers.get("x-webhook-secret") !== secret) {
    return new Response("Non autorisé", { status: 401 });
  }

  let payload: { type?: string; table?: string; record?: Record<string, unknown> };
  try { payload = await req.json(); } catch { return new Response("Requête invalide", { status: 400 }); }
  if (payload.type !== "INSERT" || !payload.record) return new Response("Ignoré", { status: 200 });

  const r = payload.record;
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
  const appUrl = Deno.env.get("APP_URL");
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111">
<p>Une nouvelle demande vient d'être enregistrée dans Flotte Manager.</p>
<table>${rows}</table>
${appUrl ? `<p><a href="${esc(appUrl)}">Ouvrir Flotte Manager</a></p>` : ""}
</div>`;

  const to = (Deno.env.get("NOTIFY_TO") || "").split(",").map((s) => s.trim()).filter(Boolean);
  const from = Deno.env.get("NOTIFY_FROM");
  const key = Deno.env.get("RESEND_API_KEY");
  if (!to.length || !from || !key) return new Response("Configuration e-mail incomplète", { status: 500 });

  const subject = `[Flotte Manager] ${libelle}${r.nom ? " — " + r.nom : ""}${r.societe ? " (" + r.societe + ")" : ""}`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, html }),
  });
  if (!res.ok) {
    const txt = await res.text();
    console.error("Resend:", res.status, txt);
    return new Response("Échec de l'envoi", { status: 502 });
  }
  return new Response("OK", { status: 200 });
});
