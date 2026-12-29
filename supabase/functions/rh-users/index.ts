// Gestion des comptes (RH, cellule de contrôle, consultation) — réservé à l'administrateur.
// Actions : list | create | delete | set_password | mfa | mfa_reset
// mfa : activer ou désactiver la double authentification ; mfa_reset : enregistrer un nouveau téléphone.
// mdp_provisoire : l'appli impose un nouveau mot de passe à la prochaine connexion.
// Un compte administrateur ne se crée pas, ne se supprime pas et ne change pas de mot de passe d'ici.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  // Vérifier l'appelant
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: who, error: whoErr } = await admin.auth.getUser(token);
  if (whoErr || !who?.user) return json({ error: "Session invalide" }, 401);
  const { data: me } = await admin
    .from("flotte_profiles").select("role").eq("user_id", who.user.id).single();
  if (!me || me.role !== "admin") return json({ error: "Réservé à l'administrateur" }, 403);

  // Double authentification : si un téléphone est enregistré, le code doit avoir été validé.
  // Le jeton est déjà vérifié par getUser, on peut lire son contenu.
  if ((who.user.factors || []).some((f) => f.status === "verified")) {
    let aal = "";
    try { aal = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* refusé ci-dessous */ }
    if (aal !== "aal2") return json({ error: "Code de double authentification requis" }, 403);
  }

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }
  const action = String(body.action || "");

  // Le compte visé est-il celui d'un administrateur ?
  const estAdmin = async (id: string) => {
    const { data } = await admin.from("flotte_profiles").select("role").eq("user_id", id).maybeSingle();
    return data?.role === "admin";
  };

  if (action === "list") {
    const { data, error } = await admin
      .from("flotte_profiles").select("*").order("company").order("name");
    if (error) return json({ error: error.message }, 500);
    return json({ users: data });
  }

  if (action === "create") {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const name = String(body.name || "").trim();
    const company = String(body.company || "").trim();
    if (body.role === "admin") return json({ error: "Un seul administrateur : ce type de compte ne se crée pas ici" }, 400);
    const role = body.role === "gps" ? "gps" : body.role === "consult" ? "consult" : "rh";
    if (!email || !name || (role === "rh" && !company)) return json({ error: "Nom, email et société obligatoires" }, 400);
    if (password.length < 10) return json({ error: "Mot de passe trop court (10 caractères minimum)" }, 400);
    const { data: created, error } = await admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { name, company, mdp_provisoire: true },
    });
    if (error) {
      const msg = /already/i.test(error.message) ? "Cet email a déjà un compte" : error.message;
      return json({ error: msg }, 400);
    }
    const { error: pErr } = await admin.from("flotte_profiles").insert({
      user_id: created.user.id, email, name, company, role,
      ...(role === "consult" ? { droits: ["voir:bilan"] } : {}),
    });
    if (pErr) {
      await admin.auth.admin.deleteUser(created.user.id);
      return json({ error: pErr.message }, 500);
    }
    return json({ ok: true, user_id: created.user.id });
  }

  if (action === "delete") {
    const id = String(body.user_id || "");
    if (!id) return json({ error: "user_id manquant" }, 400);
    if (id === who.user.id) return json({ error: "Vous ne pouvez pas supprimer votre propre compte" }, 400);
    if (await estAdmin(id)) return json({ error: "Le compte administrateur ne peut pas être supprimé" }, 400);
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true });
  }

  if (action === "set_password") {
    const id = String(body.user_id || "");
    const password = String(body.password || "");
    if (!id || password.length < 10) return json({ error: "Mot de passe trop court (10 caractères minimum)" }, 400);
    if (id !== who.user.id && await estAdmin(id)) return json({ error: "Le mot de passe de l'administrateur ne se change pas ici" }, 400);
    const { error } = await admin.auth.admin.updateUserById(id, { password, user_metadata: { mdp_provisoire: true } });
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true });
  }

  if (action === "mfa" || action === "mfa_reset") {
    const ids = Array.isArray(body.user_ids) ? body.user_ids.map(String) : [];
    if (!ids.length || (action === "mfa" && typeof body.actif !== "boolean")) return json({ error: "Requête invalide" }, 400);
    for (const id of ids) {
      if (await estAdmin(id)) return json({ error: "La double authentification de l'administrateur se règle dans Paramètres" }, 400);
    }
    // Désactiver ou changer de téléphone : on oublie les téléphones enregistrés
    if (action === "mfa_reset" || body.actif === false) {
      for (const id of ids) {
        const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: id });
        if (error) return json({ error: error.message }, 500);
        for (const f of data.factors) {
          const { error: dErr } = await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId: id });
          if (dErr) return json({ error: dErr.message }, 500);
        }
      }
    }
    if (action === "mfa") {
      const { error } = await admin.from("flotte_profiles").update({ mfa_requis: body.actif }).in("user_id", ids);
      if (error) return json({ error: error.message }, 500);
    }
    return json({ ok: true });
  }

  return json({ error: "Action inconnue" }, 400);
});
