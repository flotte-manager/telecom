// ════════════════════════════════════════════════════════════════
//  Demandes d'accès → création du compte
//  • Le bouton de l'e-mail (?acces=<uid>) ouvre « Utilisateurs RH »
//    avec nom, e-mail et société déjà remplis.
//  • Même chose depuis « Demandes », bouton « Créer le compte ».
//  • Des mots de passe faciles à retenir sont proposés (genPassword).
//  • Une fois le compte créé, la demande est retirée de la liste.
// ════════════════════════════════════════════════════════════════
(function () {
  var EN_COURS = null; // demande dont le formulaire est rempli
  function $(id) { return document.getElementById(id); }
  function adm() { return STATE.auth && STATE.auth.role === "admin"; }
  function bas(s) { return String(s || "").trim().toLowerCase(); }
  // Les demandes d'accès sont toujours dans les tables MTN, quel que soit l'onglet ouvert
  function table(t) { return Object.getPrototypeOf(SB).from.call(SB, "flotte_" + t); }
  function lien() { return new URLSearchParams(location.search).get("acces"); }
  function oublierLien() {
    if (!lien()) return;
    var u = new URL(location.href); u.searchParams.delete("acces");
    history.replaceState(null, "", u.pathname + u.search + u.hash);
  }

  // ── Mots de passe proposés ──
  function proposer() {
    var z = $("mdp-choix"); if (!z) return;
    z.innerHTML = "";
    [genPassword(), genPassword(), genPasswordMots()].forEach(function (m) { z.appendChild(bouton(m)); });
    var autres = document.createElement("button");
    autres.type = "button"; autres.className = "btn btn-dark btn-sm"; autres.textContent = "Autres";
    autres.onclick = proposer; z.appendChild(autres);
  }
  function bouton(mdp) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "btn btn-dark btn-sm mdp"; b.textContent = mdp;
    b.onclick = function () { $("new-user-password").value = mdp; };
    return b;
  }

  // ── Formulaire rempli à partir de la demande ──
  function bandeau(r, note) {
    var z = $("acces-demande"); if (!z) return;
    z.style.display = r ? "block" : "none"; z.innerHTML = "";
    if (!r) return;
    var t = document.createElement("div");
    t.textContent = "Demande de " + r.nom + (r.fonction ? ", " + r.fonction : "") + (r.date ? " (" + r.date + ")" : "") +
      ". Vérifiez, choisissez un mot de passe, puis cliquez sur « Créer le compte »." + (note ? " " + note : "");
    var b = document.createElement("button");
    b.type = "button"; b.className = "btn btn-dark btn-sm"; b.style.marginTop = "8px"; b.textContent = "Vider le formulaire";
    b.onclick = vider;
    z.appendChild(t); z.appendChild(b);
  }
  function choixVide(sel) {
    var o = sel.querySelector('option[value=""]');
    if (!o) { o = document.createElement("option"); o.value = ""; o.textContent = "-- Choisir --"; sel.insertBefore(o, sel.firstChild); }
    sel.value = "";
  }
  function vider() {
    EN_COURS = null; bandeau(null);
    ["new-user-name", "new-user-login", "new-user-password"].forEach(function (id) { $(id).value = ""; });
  }
  function remplir(r) {
    EN_COURS = r;
    showView("users");
    $("user-msg").style.display = "none";
    $("new-user-name").value = r.nom || "";
    $("new-user-login").value = bas(r.zone);          // l'e-mail est enregistré dans « zone »
    var sel = $("new-user-company"), soc = String(r.societe || "").trim().toUpperCase(), notes = [];
    var o = Array.prototype.find.call(sel.options, function (x) { return x.value && x.value.toUpperCase() === soc; });
    if (o) sel.value = o.value;
    else { choixVide(sel); notes.push("Société indiquée : « " + (r.societe || "aucune") + " », à choisir dans la liste."); }
    if ((STATE.rhUsers || []).some(function (u) { return bas(u.login) === bas(r.zone); }))
      notes.push("Attention : cette adresse a déjà un compte.");
    proposer();
    var premier = document.querySelector("#mdp-choix .mdp");
    $("new-user-password").value = premier ? premier.textContent : genPassword();
    bandeau(r, notes.join(" "));
    $("acces-demande").scrollIntoView({ block: "center" });
  }

  async function ouvrirLien(id) {
    try {
      var res = await table("requests").select("*").eq("uid", id).eq("action", "ACCES").maybeSingle();
      if (res.error) throw new Error(res.error.message);
      oublierLien();
      if (!res.data) { showView("users"); showToast("Cette demande d'accès a déjà été traitée", "warn"); return; }
      remplir(res.data);
    } catch (e) { showToast("Demande non chargée : " + e.message, "warn"); }
  }

  // ── Après création : la demande est terminée ──
  async function traitee(nom, email) {
    var r = EN_COURS, ids = [];
    EN_COURS = null; bandeau(null); proposer();
    try {
      var res = await table("requests").select("*").eq("action", "ACCES");
      if (res.error) throw new Error(res.error.message);
      var faites = (res.data || []).filter(function (x) {
        return bas(x.zone) === bas(email) || (r && String(x.uid) === String(r._cloudUid || r.uid) && bas(x.nom) === bas(nom));
      });
      ids = faites.map(function (x) { return x.uid; });
      if (!ids.length) return;
      var d = await table("requests").delete().in("uid", ids);
      if (d.error) throw new Error(d.error.message);
      var j = await table("journal").insert({ uid: String(uid()), date: fmtNow(), type: "ACCES", msisdn: "", nom: nom, fonction: faites[0].fonction || "",
        dotation: "", societe: faites[0].societe || "", zone: email, motif: "Compte créé", admin: STATE.auth.name });
      if (j.error) console.warn("journal", j.error);
      if (OPERATEUR === "MTN") await refreshTables(["flotte_requests"], false);
      if (window.DemandesToutes) await DemandesToutes.recharger();
    } catch (e) { showToast("Compte créé, mais la demande est restée dans la liste : " + e.message, "warn"); }
  }

  window.AccesRH = { ouvrir: remplir, traitee: traitee };

  var _sv = showView; showView = function (v) { _sv.apply(this, arguments); if (v === "users" && !document.querySelector("#mdp-choix .mdp")) proposer(); };
  var _sa = startApp; startApp = function () {
    var id = adm() && lien();
    // Le formulaire est dans la flotte mobile : ne pas rouvrir le dernier espace utilisé
    if (id) try { localStorage.setItem("flotte_space", "mtn_mobile"); } catch (e) {}
    _sa.apply(this, arguments);
    if (id) ouvrirLien(id);
  };
  var _lo = logout; logout = function () { vider(); return _lo.apply(this, arguments); };
})();
