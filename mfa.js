// ═══════════════════════════════════════════════════════════════════
//  DOUBLE AUTHENTIFICATION (code à 6 chiffres d'une application comme
//  Microsoft Authenticator ou Google Authenticator)
//  • À la connexion : le code est demandé à tout compte qui l'a activée
//  • Paramètres : l'administrateur l'active pour lui et ajoute un téléphone de secours
//  • Utilisateurs RH : l'administrateur l'active ou la désactive pour chacun, ou l'active pour tous.
//    La personne scanne alors le QR code à sa connexion suivante.
//  La base l'exige aussi (fonction flotte_mfa_ok) : l'écran seul ne suffit pas.
// ═══════════════════════════════════════════════════════════════════
function mfaErreur(e) {
  var m = (e && e.message) || String(e);
  if (/invalid.*(totp|code)|code.*invalid/i.test(m)) return "Code incorrect. Attendez le code suivant et réessayez.";
  if (/expired/i.test(m)) return "Code expiré. Entrez le nouveau code affiché.";
  if (/rate|too many/i.test(m)) return "Trop d'essais. Patientez une minute.";
  return m;
}

// Téléphones enregistrés, lus sur le serveur (une session gardée en mémoire peut être périmée)
async function mfaAppareils() {
  var r = await SB.auth.mfa.listFactors();
  if (r.error) throw r.error;
  return { actifs: r.data.totp || [], tous: r.data.all || [] };
}

async function mfaVerifier(factorId, code) {
  var r = await SB.auth.mfa.challengeAndVerify({ factorId: factorId, code: code });
  if (r.error) throw r.error;
  SB_TOKEN = r.data.access_token;
}

// Fenêtre commune. envoyer(code, choix) lève une erreur si le code est refusé. Renvoie true ou false (Quitter).
function mfaFenetre(o) {
  var m = document.createElement("div");
  m.className = "modal-bg open"; m.id = "mfa-modal";
  m.innerHTML = '<form class="modal" style="max-width:420px">' +
    '<div class="modal-title" style="margin-bottom:8px"></div><div id="mfa-corps"></div>' +
    '<div class="field" id="mfa-choix" style="display:none"><label class="lbl" for="mfa-tel">Téléphone</label><select id="mfa-tel"></select></div>' +
    '<div class="field"><label class="lbl" for="mfa-code">Code à 6 chiffres</label>' +
    '<input id="mfa-code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" style="font-size:22px;letter-spacing:6px;text-align:center"></div>' +
    '<div id="mfa-err" class="alert-box alert-red" role="alert" style="display:none"></div>' +
    '<div style="display:flex;gap:8px"><button type="submit" id="mfa-ok" class="btn btn-yellow" style="flex:1;padding:12px">Valider</button>' +
    '<button type="button" id="mfa-non" class="btn btn-dark" style="padding:12px 18px">Quitter</button></div></form>';
  var g = function (s) { return m.querySelector(s); };
  g(".modal-title").textContent = o.titre;
  g("#mfa-corps").appendChild(o.corps);
  (o.choix || []).forEach(function (f) { g("#mfa-tel").add(new Option(f.friendly_name || "Téléphone", f.id)); });
  if ((o.choix || []).length > 1) g("#mfa-choix").style.display = "";
  document.body.appendChild(m);
  g("#mfa-code").focus();
  return new Promise(function (fini) {
    g("#mfa-non").onclick = function () { m.remove(); fini(false); };
    g("form").onsubmit = async function (ev) {
      ev.preventDefault();
      var code = g("#mfa-code").value.replace(/\D/g, ""), ok = g("#mfa-ok"), err = g("#mfa-err");
      err.style.display = "none";
      if (code.length !== 6) { err.textContent = "Entrez les 6 chiffres du code"; err.style.display = "block"; return; }
      ok.disabled = true;
      try { await o.envoyer(code, g("#mfa-tel").value); m.remove(); fini(true); }
      catch (e) {
        ok.disabled = false; err.textContent = mfaErreur(e); err.style.display = "block";
        g("#mfa-code").value = ""; g("#mfa-code").focus();
      }
    };
  });
}
function mfaTexte(t) {
  var d = document.createElement("div");
  d.style.cssText = "font-size:14px;color:var(--dim);margin-bottom:16px"; d.textContent = t;
  return d;
}

// Appelée par enterApp : true si l'on peut entrer
// requis : l'administrateur a activé la double authentification pour ce compte
async function mfaConnexion(requis) {
  var a = await mfaAppareils();
  if (!a.actifs.length) return !requis || mfaEnregistrer("Protégez votre compte",
    "La double authentification est activée pour votre compte. " + MFA_AIDE, a);
  var n = await SB.auth.mfa.getAuthenticatorAssuranceLevel();
  if (n.error) throw n.error;
  if (n.data.currentLevel === "aal2") return true;
  return mfaFenetre({
    titre: "Vérification en deux étapes",
    corps: mfaTexte("Ouvrez l'application d'authentification sur votre téléphone et entrez le code affiché pour Flotte Manager."),
    choix: a.actifs,
    envoyer: function (code, id) { return mfaVerifier(id || a.actifs[0].id, code); },
  });
}

// QR code à scanner puis code à confirmer. Renvoie true si le téléphone est enregistré.
async function mfaEnregistrer(titre, texte, a) {
  // Une activation abandonnée laisse un téléphone non confirmé : on l'enlève
  for (var f of a.tous) if (f.status !== "verified") await SB.auth.mfa.unenroll({ factorId: f.id });
  var noms = a.actifs.map(function (x) { return x.friendly_name; }), i = 1;
  while (noms.indexOf("Téléphone " + i) >= 0) i++;
  var r = await SB.auth.mfa.enroll({ factorType: "totp", issuer: "Flotte Manager", friendlyName: "Téléphone " + i });
  if (r.error) throw r.error;
  var corps = mfaTexte(texte);
  var img = document.createElement("img");
  img.alt = "QR code à scanner";
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(r.data.totp.qr_code.replace(/^data:image\/svg\+xml;[^,]*,/, ""));
  img.style.cssText = "display:block;width:200px;height:200px;margin:14px auto;background:#fff;padding:8px;border-radius:8px";
  var cle = document.createElement("div");
  cle.style.cssText = "font-size:12px;overflow-wrap:anywhere;text-align:center";
  cle.textContent = "Si vous ne pouvez pas scanner, saisissez cette clé dans l'application : " + r.data.totp.secret;
  corps.appendChild(img); corps.appendChild(cle);
  var ok = await mfaFenetre({ titre: titre, corps: corps,
    envoyer: function (code) { return mfaVerifier(r.data.id, code); } });
  if (!ok) await SB.auth.mfa.unenroll({ factorId: r.data.id });
  return ok;
}
var MFA_AIDE = "Sur votre téléphone, ouvrez Microsoft Authenticator ou Google Authenticator, ajoutez un compte et scannez ce QR code. Entrez ensuite le code affiché.";

async function mfaActiver() {
  try {
    if (await mfaEnregistrer("Enregistrer un téléphone", MFA_AIDE, await mfaAppareils()))
      showToast("✅ Téléphone enregistré : le code sera demandé à la connexion");
  } catch (e) { showToast("❌ " + mfaErreur(e), "warn"); }
  mfaCarte();
}

async function mfaRetirer(id, nom, dernier) {
  if (!confirm("Retirer « " + nom + " » ?" + (dernier ? "\n\nC'est le dernier : la double authentification sera désactivée." : ""))) return;
  var r = await SB.auth.mfa.unenroll({ factorId: id });
  if (r.error) showToast("❌ " + mfaErreur(r.error), "warn");
  else { await SB.auth.refreshSession(); showToast("Téléphone retiré"); }
  mfaCarte();
}

// Carte dans Paramètres (administrateur)
async function mfaCarte() {
  var stats = document.getElementById("settings-stats");
  if (!stats || !STATE.auth || STATE.auth.role !== "admin") return;
  var c = document.getElementById("mfa-carte");
  if (!c) {
    c = document.createElement("div"); c.id = "mfa-carte";
    c.style.cssText = "border-top:1px solid var(--brd);padding-top:18px;margin-bottom:18px";
    stats.parentNode.parentNode.insertBefore(c, stats.parentNode);
  }
  var a;
  try { a = (await mfaAppareils()).actifs; } catch (e) { c.textContent = "Double authentification : " + mfaErreur(e); return; }
  c.innerHTML = '<div style="font-weight:700;color:var(--dim);font-size:11px;text-transform:uppercase;letter-spacing:1px;margin-bottom:10px">📱 Double authentification</div>';
  c.appendChild(mfaTexte(!a.length ? "Désactivée. Une fois activée, un code de votre téléphone sera demandé à chaque connexion."
    : a.length === 1 ? "Activée. Ajoutez un deuxième téléphone : si vous perdez le premier, vous pourrez encore entrer."
    : "Activée sur " + a.length + " téléphones."));
  a.forEach(function (f) {
    var l = document.createElement("div"), b = document.createElement("button"), nom = f.friendly_name || "Téléphone";
    l.style.cssText = "display:flex;justify-content:space-between;align-items:center;margin-bottom:8px";
    l.textContent = nom + " · " + new Date(f.created_at).toLocaleDateString("fr-FR");
    b.className = "btn btn-dark btn-sm"; b.textContent = "Retirer";
    b.onclick = function () { mfaRetirer(f.id, nom, a.length === 1); };
    l.appendChild(b); c.appendChild(l);
  });
  var plus = document.createElement("button");
  plus.className = "btn btn-yellow btn-block"; plus.style.padding = "10px";
  plus.textContent = a.length ? "Ajouter un téléphone" : "Activer";
  plus.onclick = async function () { plus.disabled = true; await mfaActiver(); };
  c.appendChild(plus);
}

// ─── Utilisateurs RH : l'administrateur décide pour chacun ─────────
function mfaBoutons(u) {
  var b = function (cls, titre, action, texte) {
    return '<button class="btn btn-sm ' + cls + '" style="flex-shrink:0" title="' + titre + '" onclick="' + action + "('" + u._uid + "')\">" + texte + "</button>";
  };
  return b(u.mfa ? "btn-green" : "btn-dark", "Activer ou désactiver la double authentification", "mfaBasculer",
      "Double auth. : " + (!u.mfa ? "non" : u.tel ? "oui" : "oui, téléphone à enregistrer")) +
    (u.tel ? b("btn-dark", "Téléphone perdu ou changé : en enregistrer un autre", "mfaNouveauTel", "📱 Nouveau téléphone") : "");
}
async function mfaEnvoyer(payload, message) {
  try { await callRHUsers(payload); showToast(message); }
  catch (e) { showToast("❌ " + e.message, "warn"); }
  await loadRHUsers(); renderUsers();
}
function mfaTrouver(id) { return STATE.rhUsers.find(function (x) { return x._uid === id; }); }
async function mfaBasculer(id) {
  var u = mfaTrouver(id); if (!u) return;
  if (!confirm(u.mfa ? "Désactiver la double authentification de " + u.name + " ?\n\nSon mot de passe suffira pour entrer."
    : "Activer la double authentification pour " + u.name + " ?\n\nÀ sa prochaine connexion, cette personne devra scanner un QR code avec son téléphone.")) return;
  await mfaEnvoyer({ action: "mfa", user_ids: [id], actif: !u.mfa }, "Double authentification " + (u.mfa ? "désactivée" : "activée") + " pour " + u.name);
}
async function mfaNouveauTel(id) {
  var u = mfaTrouver(id);
  if (!u || !confirm("Oublier le téléphone de " + u.name + " ?\n\nUn nouveau QR code lui sera présenté à sa prochaine connexion.")) return;
  await mfaEnvoyer({ action: "mfa_reset", user_ids: [id] }, u.name + " pourra enregistrer un nouveau téléphone");
}
async function mfaPourTous() {
  var l = STATE.rhUsers.filter(function (u) { return !u.mfa; });
  if (!l.length) { showToast("Elle est déjà activée pour tous les comptes"); return; }
  if (!confirm("Activer la double authentification pour " + l.length + " compte(s) ?\n\n" + l.map(function (u) { return "• " + u.name; }).join("\n") +
    "\n\nChacun devra scanner un QR code avec son téléphone à sa prochaine connexion.")) return;
  await mfaEnvoyer({ action: "mfa", user_ids: l.map(function (u) { return u._uid; }), actif: true }, "Double authentification activée pour " + l.length + " compte(s)");
}
