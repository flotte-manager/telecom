// ═══════════════════════════════════════════════════════════════════
//  DOUBLE AUTHENTIFICATION (code à 6 chiffres d'une application comme
//  Microsoft Authenticator ou Google Authenticator)
//  • À la connexion : le code est demandé à tout compte qui l'a activée
//  • Paramètres : l'administrateur l'active et ajoute un téléphone de secours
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
async function mfaConnexion() {
  var a = await mfaAppareils();
  if (!a.actifs.length) return true;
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

async function mfaActiver() {
  try {
    var a = await mfaAppareils();
    // Une activation abandonnée laisse un téléphone non confirmé : on l'enlève
    for (var f of a.tous) if (f.status !== "verified") await SB.auth.mfa.unenroll({ factorId: f.id });
    var noms = a.actifs.map(function (x) { return x.friendly_name; }), i = 1;
    while (noms.indexOf("Téléphone " + i) >= 0) i++;
    var r = await SB.auth.mfa.enroll({ factorType: "totp", issuer: "Flotte Manager", friendlyName: "Téléphone " + i });
    if (r.error) throw r.error;
    var corps = mfaTexte("Dans Microsoft Authenticator ou Google Authenticator, ajoutez un compte, scannez ce QR code, puis entrez le code affiché.");
    var img = document.createElement("img");
    img.alt = "QR code à scanner";
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(r.data.totp.qr_code.replace(/^data:image\/svg\+xml;[^,]*,/, ""));
    img.style.cssText = "display:block;width:200px;height:200px;margin:14px auto;background:#fff;padding:8px;border-radius:8px";
    var cle = document.createElement("div");
    cle.style.cssText = "font-size:12px;word-break:break-all;text-align:center";
    cle.textContent = "Sans appareil photo, saisissez cette clé : " + r.data.totp.secret;
    corps.appendChild(img); corps.appendChild(cle);
    var ok = await mfaFenetre({ titre: "Enregistrer un téléphone", corps: corps,
      envoyer: function (code) { return mfaVerifier(r.data.id, code); } });
    if (ok) showToast("✅ Téléphone enregistré : le code sera demandé à la connexion");
    else await SB.auth.mfa.unenroll({ factorId: r.data.id });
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
