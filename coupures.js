// ════════════════════════════════════════════════════════════════
//  Coupures Internet Orange, MTN et GVA (Canal Box) : choisir la ou les lignes coupées,
//  le mail au support se remplit tout seul (référence, compte, site,
//  symptôme, contact). On garde le n° de dossier donné par l'opérateur,
//  on relance, on note le rétablissement.
//  Rien ne part sans un clic sur Envoyer dans Outlook.
//  Destinataires, copies et contact : flotte_config.
//  L'administrateur a l'onglet dans chaque service ; les autres comptes
//  ont une page « Coupures » s'il leur en donne le droit (droits, dans
//  flotte_profiles, contrôlé par la base).
// ════════════════════════════════════════════════════════════════
(function () {
  var CLE = "coupure_mail", A = { Orange: "assistancetechniqueb2b.oci@contact.orange.ci", MTN: "", GVA: "" };
  var SYMPT = ["Voyant LOS rouge qui clignote", "Voyant Internet éteint", "Voyants normaux, mais pas d'Internet", "Micro-coupures répétées", "Connexion très lente", "Ligne fixe muette"];
  var SYMPT_MTN = ["Plus d'Internet du tout", "Voyant fibre rouge ou éteint", "Voyants normaux, mais pas d'Internet", "Micro-coupures répétées", "Connexion très lente"];
  var SERV = [["orange_internet", "Internet Orange"], ["orange_fixe", "Fixes Orange"], ["mtn_internet", "Internet MTN"], ["gva_internet", "Canal Box (GVA)"]];
  var CONF = null, H = null, C = null, K = "", box = null, err = "", q = "", passe = 0, qh = "", tous = false, max = 30, LIB = null, ouvert = false;
  function op(k) { k = k || K; return /^mtn/.test(k) ? "MTN" : /^gva/.test(k) ? "GVA" : "Orange"; }
  function sympt() { return op() === "Orange" ? SYMPT : SYMPT_MTN; }
  function adm() { return !!STATE.auth && STATE.auth.role === "admin"; }
  function peut() { return !!STATE.auth && (adm() || (STATE.auth.droits || []).indexOf("coupure") >= 0); }
  function dest() { return (op() === "Orange" ? CONF : CONF[op().toLowerCase()]) || {}; }
  // Un compte autorisé écrit en son nom, et le responsable télécom reste en copie
  function copies() { return [dest().cc].concat(adm() ? [] : [CONF.suivi]).filter(Boolean).join(";"); }
  function $(i) { return document.getElementById(i); }
  function h(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function deux(n) { return ("0" + n).slice(-2); }
  function local(d) { return d.getFullYear() + "-" + deux(d.getMonth() + 1) + "-" + deux(d.getDate()) + "T" + deux(d.getHours()) + ":" + deux(d.getMinutes()); }
  function fr(s) { var d = new Date(s); return isNaN(d) ? "" : deux(d.getDate()) + "/" + deux(d.getMonth() + 1) + "/" + d.getFullYear() + " à " + deux(d.getHours()) + "h" + deux(d.getMinutes()); }
  function duree(a, b) { var m = Math.max(0, Math.round((new Date(b || Date.now()) - new Date(a)) / 60000)); return m < 60 ? m + " min" : m < 2880 ? Math.floor(m / 60) + " h " + deux(m % 60) : Math.floor(m / 1440) + " jours"; }
  // La ligne GVA n'est dans aucune table : elle est décrite dans la configuration
  function lignes() { if (op() === "GVA") return dest().lignes || []; if (LIB) return LIB.filter(function (r) { return r.k === K; }); var d = FlotteSpaces.DATA[K]; return d ? d.rows : []; }
  function site(r) { return r.site || (CONF && CONF.sites && CONF.sites[r.numero]) || ""; }
  // L'opérateur suit une ligne par son numéro à 10 chiffres (ou SYTHD… pour une LSI), pas par le login
  function ref(r) { var x = CONF && CONF.refs && CONF.refs[r.numero]; return x || (/^\d{10}$/.test(r.numero) ? r.numero : /^\d{10}$/.test(r.titulaire) ? r.titulaire : r.numero); }
  function neuf() { var c = ""; try { c = localStorage.getItem("flotte_coupure_contact") || ""; } catch (e) {} return { n: [], l: op() === "GVA" && CONF && lignes().length === 1 ? [lignes()[0].uid] : [], s: sympt()[K === "orange_fixe" ? 5 : 0], d: local(new Date()), c: c || (adm() && CONF && CONF.contact) || "", p: "" }; }
  function lire(r) { try { return JSON.parse(r.motif); } catch (e) { return { l: [], d: "", s: "" }; } }

  async function charger() {
    var moi = ++passe; err = "";
    try {
      var r = await Promise.all([SB.from("flotte_config").select("*").eq("key", CLE), SB.from("telecom_journal").select("*").eq("espace", "coupure").order("created_at", { ascending: false }).range(0, 999), adm() || LIB ? { data: null } : SB.rpc("coupure_lignes")]);
      r.forEach(function (x) { if (x.error) throw new Error(x.error.message); });
      if (moi !== passe) return;
      CONF = r[0].data && r[0].data[0] ? JSON.parse(r[0].data[0].value) : {}; H = r[1].data || []; if (r[2].data) LIB = r[2].data;
    } catch (e) { err = e.message || String(e); H = H || []; CONF = CONF || {}; }
    if (!C) C = neuf();
    var act = document.activeElement; if (act && $("cp-l") && box && box.contains(act) && /^(INPUT|SELECT)$/.test(act.tagName)) historique(); else dessiner();
  }

  function detail(l) { return l.map(function (x, i) { return (l.length > 1 ? (i + 1) + ". " : "") + (x.t || "Ligne") + (x.site ? " – " + x.site : "") + "\n    " + (x.x ? x.x.split("|").join("\n    ") : "N° de la ligne : " + x.ref + (x.compte ? "\n    N° compte client : " + x.compte : "")); }).join("\n\n"); }
  function signature() { if (!adm()) return "Cordialement,\n\n" + (STATE.auth.name || "") + "\n" + (STATE.auth.company || "") + "\nPorteo Group"; return "Cordialement,\n\nSERGE ADON\nInformaticien\nResponsable Telecom\nPorteo Group" + (CONF.contact ? "\n" + CONF.contact.replace(/^[^:]*:\s*/, "") : ""); }
  function lieu(l) { var s = l.map(function (x) { return x.site || x.ref; }); return l.length === 1 ? s[0] : l.length + " lignes"; }
  function mailCoupure(o) {
    var s = o.l.length > 1, lent = /lente|Micro/.test(o.s), quoi = lent ? "un dysfonctionnement" : "une coupure";
    return { subject: "URGENT – " + (lent ? "Dysfonctionnement" : "Coupure") + " " + (K === "orange_fixe" ? "téléphone fixe" : "Internet") + " – " + (o.l.length === 1 && !o.l[0].site ? "" : lieu(o.l) + " – ") + o.l.map(function (x) { return x.ref; }).slice(0, 3).join(" / "),
      body: "Bonjour,\n\nNotre activité est perturbée : nous constatons " + quoi + " sur " + (s ? "les lignes suivantes" : "la ligne suivante") + " depuis le " + fr(o.d) + ".\n\n" + detail(o.l) + "\n\nConstat : " + o.s + (o.p ? "\nPrécision : " + o.p : "") + "\nContact sur le site : " + (o.c || "—") +
        "\n\nMerci de nous communiquer :\n- le numéro de dossier\n- le délai estimé de rétablissement\n- les coordonnées du technicien avant son passage\n\n" + signature() };
  }
  function mailRelance(r) {
    var o = lire(r), n = (o.rel || 0) + 1;
    return { subject: "RELANCE " + n + " – Coupure toujours en cours – " + lieu(o.l) + (r.formule ? " – Dossier " + r.formule : ""),
      body: "Bonjour,\n\nLe problème signalé le " + r.date + " n'est toujours pas réglé, après " + duree(o.d) + "." + (r.formule ? "\n\nN° de dossier : " + r.formule : "") + "\n\n" + detail(o.l) + "\n\nConstat : " + o.s + "\nContact sur le site : " + (o.c || "—") + "\n\nMerci de nous dire où en est l'intervention et de nous donner une heure de rétablissement.\n\n" + signature() };
  }
  function envoyer(m, noter) {
    var fait = false, une = function () { if (!fait) { fait = true; noter(); } return true; };
    window.apercuMail({ op: op() === "Orange" ? "Coupure" : "Coupure " + op(), to: dest().to || A[op()], cc: copies(), subject: m.subject, body: m.body, web: une, parti: une });
  }
  async function maj(r, v) {
    var res = await SB.from("telecom_journal").update(v).eq("uid", r.uid);
    if (res.error) { showToast("Non enregistré : " + res.error.message, "warn"); return false; }
    Object.assign(r, v); return true;
  }
  function signaler() {
    if (!C.l.length && !C.n.length) { showToast("Choisissez au moins une ligne", "warn"); return; }
    if (!C.c.trim()) { showToast("Indiquez un contact sur le site", "warn"); return; }
    var o = { l: lignes().filter(function (r) { return C.l.indexOf(r.uid) >= 0; }).map(function (r) { return { ref: ref(r), site: site(r), compte: r.compte || "", t: r.t || SpaceParsers.type(r.formule), x: r.x }; }).concat(C.n.map(function (x) { return { ref: x, site: "", compte: "", t: "Ligne" }; })), s: C.s, d: C.d, c: C.c.trim(), p: C.p.trim(), k: K, o: op() };
    try { localStorage.setItem("flotte_coupure_contact", o.c); } catch (e) {}
    envoyer(mailCoupure(o), async function () {
      var r = { uid: "k" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), espace: "coupure", date: fmtNow(), type: "Coupure", numero: o.l.map(function (x) { return x.ref; }).join(", "), titulaire: lieu(o.l), societe: "", formule: "", montant: "", motif: JSON.stringify(o), admin: STATE.auth.name || "" };
      var res = await SB.from("telecom_journal").insert(r);
      if (res.error) { showToast("Suivi non enregistré : " + res.error.message, "warn"); return; }
      (H = H || []).unshift(r); C = neuf(); q = ""; ouvert = false; dessiner();
    });
  }

  function css() {
    if ($("cp-css")) return; var s = document.createElement("style"); s.id = "cp-css";
    s.textContent = ".cp{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:16px;align-items:start;color:var(--text)}.cp-c{background:var(--card-bg);border:1px solid var(--brd);border-radius:12px;padding:16px 18px}.cp h3{margin:0 0 12px;font-size:16px}.cp-l{max-height:300px;overflow:auto;border:1px solid var(--brd);border-radius:10px;margin:8px 0 14px}" +
      ".cp-l[hidden]{display:none}.cp-x{display:flex;flex-direction:column;gap:8px;margin:10px 0 14px}.cp-x:empty{margin:0 0 14px}.cp-x div{display:flex;align-items:center;gap:10px;padding:9px 9px 9px 12px;border:1px solid var(--brd);border-radius:10px;font-size:14px}.cp-x span{flex:1;min-width:0}.cp-x small{display:block;color:var(--muted);font-size:12px;margin-top:2px}.cp-l .cp-fin{position:sticky;bottom:0;padding:8px;background:var(--card-bg);border-top:1px solid var(--brd)}.cp-non{padding:14px;font-size:14px}.cp-non b{display:block;color:var(--red);margin-bottom:8px}.cp-f input,.cp-f select{box-sizing:border-box;min-width:0;max-width:100%}.cp-f input[type=datetime-local]{-webkit-appearance:none;appearance:none;min-height:42px;text-align:left}.cp-f input::-webkit-date-and-time-value{text-align:left}" +
      ".cp-l label{display:flex;gap:11px;align-items:center;padding:10px 12px;border-bottom:1px solid var(--brd);cursor:pointer;font-size:14px}.cp-l label:last-child{border-bottom:0}.cp-l input{width:20px!important;height:20px!important;min-height:0!important;flex:none;margin:0}.cp-l small,.cp-h small{display:block;color:var(--muted);font-size:12px;margin-top:2px}" +
      ".cp-f{display:block;font-size:13px;color:var(--muted);margin-bottom:12px}.cp-f input,.cp-f select,#cp-q{width:100%;margin-top:4px;padding:10px;border:1px solid var(--brd);border-radius:8px;background:var(--input-bg);color:var(--text);font:14px var(--font)}.cp-h{padding:12px 0;border-top:1px solid var(--brd);font-size:14px}.cp-h:first-of-type{border-top:0}" +
      ".cp-h .a{display:flex;gap:8px;flex-wrap:wrap;margin-top:9px;align-items:center}.cp-h .a input{width:150px;padding:8px 10px;border:1px solid var(--brd);border-radius:8px;background:var(--input-bg);color:var(--text);font:13px var(--font)}.cp-e{font-weight:700;font-size:13px}.cp-g{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}.cp-g button{padding:9px 14px;border:1px solid var(--brd);border-radius:999px;background:var(--card-bg);color:var(--text);font:600 13px var(--font);cursor:pointer}.cp-g button[aria-pressed=true]{background:var(--text);color:var(--card-bg);border-color:var(--text)}#cp-qh{width:100%;padding:10px;border:1px solid var(--brd);border-radius:8px;background:var(--input-bg);color:var(--text);font:14px var(--font);margin-bottom:6px}@media(max-width:900px){.cp{grid-template-columns:minmax(0,1fr)}}";
    document.head.appendChild(s);
  }
  function opDe(r) { var o = lire(r); return o.o || op(o.k); }
  function etat(r, o) {
    var dos = r.formule ? " · dossier " + h(r.formule) : "";
    if (r.montant === "?") return '<div class="cp-e" style="color:var(--muted);margin-top:5px">Heure de reprise non notée dans les mails' + dos + "</div>";
    if (r.montant) return '<div class="cp-e" style="color:var(--green);margin-top:5px">' + (o.h ? "Reprise confirmée le " + h(fr(r.montant)) : "Rétablie en " + h(duree(o.d, r.montant))) + dos + "</div>";
    var i = H.indexOf(r);
    return '<div class="cp-e" style="color:var(--red);margin-top:5px">' + (o.h ? "Toujours en cours au dernier mail" : "Coupée depuis " + h(duree(o.d))) + '</div><div class="a"><input data-t="' + i + '" value="' + h(r.formule) + '" placeholder="N° de dossier ' + h(opDe(r)) + '" aria-label="Numéro de dossier ' + h(opDe(r)) + '">' + (opDe(r) === op() ? '<button class="btn btn-dark btn-sm" data-r="' + i + '">Relancer</button>' : "") + '<button class="btn btn-green btn-sm" data-o="' + i + '">Rétablie</button></div>';
  }
  function historique() {
    var z = $("cp-hist"); if (!z) return;
    var m = qh.toLowerCase().split(/\s+/).filter(Boolean), base = H.filter(function (r) { return tous || opDe(r) === op(); }), an = new Date().getFullYear();
    var l = base.filter(function (r) { var t = [r.titulaire, r.numero, r.formule, r.date, r.motif].join(" ").toLowerCase(); return m.every(function (x) { return t.indexOf(x) >= 0; }); });
    l = l.filter(function (r) { return !r.montant; }).concat(l.filter(function (r) { return r.montant; }));
    $("cp-n").textContent = "Suivi : " + base.filter(function (r) { return !r.montant; }).length + " en cours, " + base.filter(function (r) { return String(r.date).indexOf("/" + an) > 0; }).length + " en " + an + ", " + base.length + " au total";
    z.innerHTML = l.slice(0, max).map(function (r) {
      var o = lire(r);
      return '<div class="cp-h"><b>' + h(r.titulaire) + "</b><small>" + h((tous ? opDe(r) + " · " : "") + r.numero) + " · signalée le " + h(r.date) + (o.rel ? " · " + o.rel + " relance" + (o.rel > 1 ? "s" : "") : "") + (!o.h && r.admin ? " · par " + h(r.admin) : "") + "</small>" + (o.h && o.s ? "<small>" + h(o.s) + "</small>" : "") + (o.n ? "<small>" + h(o.n) + "</small>" : "") + etat(r, o) + "</div>";
    }).join("") || '<div class="sp-note" style="margin:0">Aucune coupure trouvée.</div>';
    if (l.length > max) z.insertAdjacentHTML("beforeend", '<button class="btn btn-dark" id="cp-plus" style="width:100%;margin-top:8px">Afficher plus (' + (l.length - max) + " restantes)</button>");
    if ($("cp-plus")) $("cp-plus").onclick = function () { max += 50; historique(); };
    z.querySelectorAll("[data-t]").forEach(function (e) { e.onchange = async function () { if (await maj(H[e.dataset.t], { formule: e.value.trim() })) showToast("N° de dossier enregistré"); }; });
    z.querySelectorAll("[data-r]").forEach(function (e) { e.onclick = function () { var r = H[e.dataset.r]; envoyer(mailRelance(r), async function () { var o = lire(r); o.rel = (o.rel || 0) + 1; if (await maj(r, { motif: JSON.stringify(o) })) historique(); }); }; });
    z.querySelectorAll("[data-o]").forEach(function (e) { e.onclick = async function () { if (await maj(H[e.dataset.o], { montant: new Date().toISOString() })) { showToast("Ligne notée rétablie"); historique(); } }; });
  }
  // Un appui ailleurs referme la liste
  document.addEventListener("click", function (e) {
    if (!ouvert || !$("cp-l") || !e.target.isConnected || e.target.closest("#cp-l,#cp-q")) return;
    ouvert = false; $("cp-l").hidden = true;
  });
  function dessiner() {
    if (!box || !box.isConnected || [K, "coupures", K === "gva_internet" ? "gva" : ""].indexOf(FlotteSpaces.current()) < 0) return; css();
    if (!C) { box.innerHTML = '<div class="sp-empty">Chargement…</div>'; return; }
    box.innerHTML = (err ? '<div class="sp-note" style="color:var(--red)">Chargement incomplet : ' + h(err) + "</div>" : "") +
      (FlotteSpaces.current() !== "coupures" ? "" : '<div class="cp-g" role="group" aria-label="Service">' + SERV.map(function (x) { return '<button type="button" data-k="' + x[0] + '" aria-pressed="' + (x[0] === K) + '">' + x[1] + "</button>"; }).join("") + "</div>") +
      '<div class="cp no-relabel"><div class="cp-c"><h3>Signaler une coupure à ' + op() + '</h3><input type="search" id="cp-q" placeholder="Touchez ici pour choisir une ligne" aria-label="Choisir une ligne : site ou numéro" autocomplete="off" value="' + h(q) + '"><div class="cp-l" id="cp-l" hidden></div><div class="cp-x" id="cp-x"></div>' +
      '<label class="cp-f">Ce que vous constatez<select id="cp-s">' + sympt().map(function (x) { return "<option" + (x === C.s ? " selected" : "") + ">" + h(x) + "</option>"; }).join("") + "</select></label>" +
      '<label class="cp-f">Coupée depuis<input type="datetime-local" id="cp-d" value="' + h(C.d) + '"></label><label class="cp-f">Contact sur le site<input id="cp-c" value="' + h(C.c) + '" placeholder="Nom et téléphone"></label><label class="cp-f">Précision (facultatif)<input id="cp-p" value="' + h(C.p) + '"></label>' +
      '<button class="btn btn-yellow" id="cp-go" style="width:100%;padding:13px"></button>' + (dest().tel ? '<div class="sp-note" style="margin:12px 0 0">Par téléphone : ' + h(dest().tel) + "</div>" : "") + "</div>" +
      '<div class="cp-c"><h3 id="cp-n"></h3><div class="cp-g" role="group" aria-label="Opérateur"><button type="button" data-v="" aria-pressed="' + !tous + '">' + op() + '</button><button type="button" data-v="1" aria-pressed="' + tous + '">Tous les opérateurs</button></div><input type="search" id="cp-qh" placeholder="Chercher dans l\'historique" aria-label="Chercher dans l\'historique" value="' + h(qh) + '"><div id="cp-hist"></div></div></div>';
    // La liste reste fermée tant qu'on n'a pas touché le champ ; un numéro inconnu est signalé
    var liste = function () {
      $("cp-l").hidden = !ouvert; choisies(); if (!ouvert) return;
      var t0 = q.trim(), m = (/^[\d\s.+-]+$/.test(t0) ? [t0.replace(/\D/g, "")] : t0.toLowerCase().split(/\s+/)).filter(Boolean), l = lignes().filter(function (r) { var t = [site(r), r.numero, r.titulaire, r.formule, ref(r)].join(" ").toLowerCase(); return m.every(function (x) { return t.indexOf(x) >= 0; }); });
      $("cp-l").innerHTML = l.map(function (r) { return '<label><input type="checkbox" data-u="' + h(r.uid) + '"' + (C.l.indexOf(r.uid) >= 0 ? " checked" : "") + "><span>" + h(site(r) || r.titulaire || "Site non renseigné") + "<small>" + h([ref(r), r.formule].filter(Boolean).join(" · ")) + "</small></span></label>"; }).join("") || '<div class="cp-non"><b>' + (m.length ? "Cette ligne n'est pas dans " + (adm() ? "la base de données" : "votre liste") + " (" + h(SERV.find(function (x) { return x[0] === K; })[1]) + ")" : "Aucune ligne enregistrée") + "</b>" + (/\d{8}/.test(t0.replace(/\D/g, "")) || /@|^SYTHD/i.test(t0) ? "Vérifiez le numéro. S'il est bon, vous pouvez l'ajouter à l'alerte ; la base ne change pas.<button type=\"button\" class=\"btn btn-dark\" id=\"cp-qd\" style=\"width:100%;margin-top:10px\">Signaler quand même " + h(t0) + "</button>" : m.length ? "Vérifiez le nom ou le numéro." : "") + "</div>";
      $("cp-l").insertAdjacentHTML("beforeend", '<div class="cp-fin"><button type="button" class="btn btn-dark" id="cp-ok" style="width:100%">Fermer la liste</button></div>');
      $("cp-ok").onclick = function () { fermer(); };
      if ($("cp-qd")) $("cp-qd").onclick = function () { var n = /^[\d\s.+-]+$/.test(t0) ? t0.replace(/\D/g, "") : t0; if (C.n.indexOf(n) < 0) C.n.push(n); fermer(); };
      $("cp-l").querySelectorAll("[data-u]").forEach(function (e) { e.onchange = function () { var u = e.dataset.u; C.l = C.l.filter(function (x) { return x !== u; }); if (e.checked) C.l.push(u); choisies(); bouton(); }; });
    };
    var fermer = function () { ouvert = false; q = ""; $("cp-q").value = ""; $("cp-q").blur(); liste(); bouton(); };
    var choisies = function () { // lignes cochées, toujours visibles même liste fermée
      $("cp-x").innerHTML = lignes().filter(function (r) { return C.l.indexOf(r.uid) >= 0; }).map(function (r) { return "<div><span>" + h(site(r) || r.titulaire || "Site non renseigné") + "<small>" + h(ref(r)) + '</small></span><button type="button" class="btn btn-dark btn-sm" data-ote="' + h(r.uid) + '">Retirer</button></div>'; }).join("") +
        C.n.map(function (n) { return "<div><span>" + h(n) + '<small style="color:var(--red)">Pas dans la base de données</small></span><button type="button" class="btn btn-dark btn-sm" data-oten="' + h(n) + '">Retirer</button></div>'; }).join("");
      $("cp-x").querySelectorAll("[data-ote],[data-oten]").forEach(function (e) { e.onclick = function () { C.l = C.l.filter(function (x) { return x !== e.dataset.ote; }); C.n = C.n.filter(function (x) { return x !== e.dataset.oten; }); liste(); bouton(); }; });
    };
    var bouton = function () { var n = C.l.length + C.n.length; $("cp-go").textContent = n ? "Préparer l'alerte (" + n + (n > 1 ? " lignes)" : " ligne)") : "Choisissez une ligne"; };
    liste(); bouton();
    $("cp-q").onclick = function () { if (!ouvert) { ouvert = true; liste(); } };
    $("cp-q").oninput = function () { q = this.value; ouvert = true; liste(); };
    [["cp-s", "s"], ["cp-d", "d"], ["cp-c", "c"], ["cp-p", "p"]].forEach(function (x) { $(x[0]).oninput = function () { C[x[1]] = this.value; }; });
    $("cp-go").onclick = signaler;
    historique();
    $("cp-qh").oninput = function () { qh = this.value; max = 30; historique(); };
    box.querySelectorAll("[data-v]").forEach(function (e) { e.onclick = function () { tous = !!e.dataset.v; max = 30; dessiner(); }; });
    box.querySelectorAll("[data-k]").forEach(function (e) { e.onclick = function () { if (e.dataset.k !== K) { K = e.dataset.k; q = ""; ouvert = false; C = neuf(); dessiner(); } }; });
  }

  // Page des comptes autorisés (RH, cellule de contrôle)
  window.renderCoupures = function (el) {
    if (!peut()) { el.innerHTML = '<div class="sp-empty">Accès non autorisé.</div>'; return; }
    var gva = FlotteSpaces.current() === "gva";
    el.innerHTML = '<div class="sp-head"><div><div class="sp-title">' + (gva ? "GVA · Canal Box" : "Coupures") + '</div><div class="sp-sub">Signaler une ligne coupée et suivre son rétablissement</div></div></div><div id="cp-page"></div>';
    box = $("cp-page"); var k = gva ? "gva_internet" : K || SERV[0][0]; if (k !== K) { K = k; C = null; q = qh = ""; max = 30; tous = false; } ouvert = false; dessiner(); charger();
  };
  // Côté administrateur : donner ou retirer le droit à un compte
  window.basculerDroitCoupure = async function (id) {
    var u = STATE.rhUsers.find(function (x) { return x._uid === id; }); if (!u || !u.droits) return;
    var oui = u.droits.indexOf("coupure") < 0, d = u.droits.filter(function (x) { return x !== "coupure"; }).concat(oui ? ["coupure"] : []);
    var res = await SB.from("flotte_profiles").update({ droits: d }).eq("user_id", id).select("user_id");
    if (res.error || !res.data || !res.data.length) { showToast("Droit non enregistré" + (res.error ? " : " + res.error.message : ""), "warn"); return; }
    u.droits = d; renderUsers(); showToast(u.name + (oui ? " peut maintenant signaler une coupure" : " ne peut plus signaler de coupure"));
  };
  window.Coupures = { afficher: function (k, el) { if (k !== K) { C = null; q = qh = ""; max = 30; tous = false; } ouvert = false; K = k; box = el; dessiner(); charger(); }, choisir: function (u) { C = neuf(); C.l = [u]; } };
  var _lo = logout; logout = async function () { var r = await _lo.apply(this, arguments); if (!STATE.auth) { passe++; CONF = H = C = box = LIB = null; K = q = qh = ""; tous = false; } return r; };
})();
