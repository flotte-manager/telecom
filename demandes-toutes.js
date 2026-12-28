// ════════════════════════════════════════════════════════════════
//  Une seule page « Demandes » : MTN et Orange ensemble, avec
//  l'opérateur affiché et un filtre. Chaque action va dans la base
//  du bon opérateur, quel que soit l'onglet ouvert.
//  • opérateur ouvert   : fonctions habituelles (STATE.requests)
//  • l'autre opérateur  : lecture / écriture directe dans ses tables
// ════════════════════════════════════════════════════════════════
(function () {
  var AUTRE = { MTN: [], Orange: [] }, FILTRE = "Tous", OPS = ["MTN", "Orange"], occupe = false, SEL = new Set();
  function $(id) { return document.getElementById(id); }
  function adm() { return STATE.auth && STATE.auth.role === "admin"; }
  function other() { return OPERATEUR === "Orange" ? "MTN" : "Orange"; }
  // Table exacte, sans la conversion automatique MTN → Orange
  function table(op, t) { return Object.getPrototypeOf(SB).from.call(SB, (op === "Orange" ? "orange_" : "") + "flotte_" + t); }
  function ok(r) { if (r && r.error) throw new Error(r.error.message); return r.data || []; }
  function keyOf(op, r) { return op + ":" + r._uid; }
  function all() {
    var l = [];
    OPS.forEach(function (op) { (op === OPERATEUR ? STATE.requests : AUTRE[op]).forEach(function (r) { l.push({ op: op, r: r, k: keyOf(op, r) }); }); });
    return l;
  }
  // Recherche : tous les mots tapés, sans tenir compte des accents ni des espaces dans les numéros
  var CHERCHE = "";
  function plat(v) { return String(v == null ? "" : v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function trouve(x) {
    if (!CHERCHE.trim()) return true;
    var r = x.r, t = plat([r.msisdn, r.nom, r.fonction, r.societe, r.zone, r.imsi, r.motif, r.rh_name, r.rh_company, r.date, LBL[r.action] || r.action, onglet(x)].join(" ")), q = plat(CHERCHE).trim();
    if (/^[\d\s.+-]+$/.test(q) && String(r.msisdn || "").replace(/\D/g, "").indexOf(q.replace(/\D/g, "") || "x") >= 0) return true;
    return q.split(/\s+/).every(function (m) { return t.indexOf(m) >= 0; });
  }
  function dansEtat(x) { return ETAT === "tout" || (!acces(x) && dejaEnvoye(x.r) === (ETAT === "oui")); }
  function shown() { return dansOnglet().filter(trouve).filter(dansEtat); }
  function dansOnglet() { return all().filter(function (x) { return FILTRE === "Tous" || onglet(x) === FILTRE; }); }
  // Les demandes d'accès RH ont leur propre onglet, à part des lignes MTN et Orange
  var ACC = "Accès RH";
  function acces(x) { return x.r.action === "ACCES"; }
  function onglet(x) { return acces(x) ? ACC : x.op; }
  function get(k) { return all().find(function (x) { return x.k === k; }); }

  async function charger() {
    if (!adm() || occupe) return;
    var op = other();
    try {
      var rows = ok(await table(op, "requests").select("*").order("uid", { ascending: true }).range(0, 999)).map(fromRow);
      if (op !== other() || occupe) return;
      var same = JSON.stringify(rows) === JSON.stringify(AUTRE[op]);
      AUTRE[op] = rows;
      if (!same) rafraichir();
    } catch (e) { console.warn("demandes " + op, e); }
  }
  function rafraichir() { try { updateStats(); renderPending(); } catch (e) { console.warn(e); } }

  // Compteur « Demandes (n) » : les deux opérateurs
  var _stats = stats;
  stats = function () { var s = _stats.apply(this, arguments); if (adm()) { var l = all(); s.pending = l.length; s.suivi = repartition(l); } return s; };
  // Barre de niveau : ce qui reste à faire (orange), puis ce qui est envoyé (vert), et le total entre parenthèses.
  // Une demande d'accès RH est à faire : elle ne part pas chez l'opérateur
  function repartition(l, grand) {
    if (!l.length) return "";
    var oui = l.filter(function (x) { return !acces(x) && dejaEnvoye(x.r); }).length, non = l.length - oui, env = " envoyée" + (oui > 1 ? "s" : "");
    return '<span class="dt-suivi' + (grand ? " grand" : "") + '" title="' + non + " à faire, " + oui + env + ", total " + l.length + '"><b class="non">' + non + (grand ? " à faire" : "") + '</b><span class="dt-niv" aria-hidden="true">' +
      (non ? '<i class="non" style="flex-grow:' + non + '"></i>' : "") + (oui ? '<i class="oui" style="flex-grow:' + oui + '"></i>' : "") + '</span><b class="oui">' + oui + (grand ? env : "") + "</b><em>(" + l.length + ")</em></span>";
  }
  var _us = updateStats;
  updateStats = function () {
    _us.apply(this, arguments); if (!adm()) return;
    var b = $("stat-pending-box"), z = b && b.querySelector(".dt-suivi"); if (z) z.remove(); $("stat-pending").style.display = stats().suivi ? "none" : "";
    if (b) b.insertAdjacentHTML("beforeend", stats().suivi);
  };

  function css() {
    if ($("dt-css")) return;
    var s = document.createElement("style"); s.id = "dt-css";
    s.textContent =
      ".dt-op{display:inline-flex;align-items:center;gap:7px;font-weight:700;font-size:13px;color:var(--text);white-space:nowrap}" +
      ".dt-op i{width:11px;height:11px;border-radius:50%;flex:none}.dt-op.MTN i{background:var(--mtn)}.dt-op.Orange i{background:var(--orange-op)}.dt-op.Acces i{background:var(--blue)}#view-pending .req-card.Acces{border-left:4px solid var(--blue)}" +
      "#view-pending .req-card.MTN{border-left:4px solid var(--mtn)}#view-pending .req-card.Orange{border-left:4px solid var(--orange-op)}" +
      "#dt-tete{display:flex;align-items:center;gap:14px;flex:1 1 420px;flex-wrap:wrap}#dt-q{flex:1 1 240px;max-width:420px;padding:10px 14px;border:1px solid var(--brd);border-radius:10px;background:var(--card-bg);color:var(--text);font:400 15px var(--font)}#dt-filtre{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}#dt-filtre button{padding:9px 16px;border-radius:9px;border:1px solid var(--brd);background:var(--card-bg);color:var(--text);font:600 14px var(--font);cursor:pointer;display:inline-flex;gap:7px;align-items:center}" +
      "#dt-filtre button[aria-pressed=true]{outline:2px solid var(--blue);outline-offset:-1px;font-weight:800}" +
      "#view-pending .dt-act{display:flex;gap:8px;flex-wrap:wrap}#view-pending .dt-note{font-size:13px;color:var(--muted);margin-top:8px}" +
      ".dt-gr{display:flex;align-items:center;gap:10px;margin:14px 0 8px;padding:0 14px}.dt-gr button{flex:1;display:flex;justify-content:space-between;border:0;background:none;color:var(--text);font:700 16px var(--font);padding:8px 0;cursor:pointer;text-align:left}.dt-gr i{font:400 13px var(--font);color:var(--muted)}#dt-barre{position:sticky;bottom:10px;z-index:20;display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:var(--card-bg);border:1px solid var(--brd);border-radius:12px;box-shadow:0 8px 26px rgba(0,0,0,.18);padding:10px 14px;margin-top:10px;font-size:14px}#dt-barre b{margin-right:auto}@media(max-width:720px){#dt-barre{bottom:84px}#dt-barre b{flex:1 1 100%}#dt-barre .btn{flex:1 1 auto}}" +
      ".dt-env{font-size:12px;font-weight:700;padding:4px 10px;border-radius:99px;border:1px solid;white-space:nowrap}.dt-env.oui{color:var(--green)}.dt-env.non{color:var(--orange)}.dt-sep{width:1px;background:var(--brd);margin:0 6px}" +
      "#dt-mails{display:contents}.dt-chk,.dt-gc,#dt-tout{width:20px;height:20px;flex:none;cursor:pointer;accent-color:var(--blue)}.dt-tous{display:flex;align-items:center;gap:10px;font-size:14px;color:var(--text);padding:4px 14px 12px;cursor:pointer}";
    document.head.appendChild(s);
  }
  // Envoi à l'opérateur : écrit dans la note de la demande (« envoyée à MTN le 14/12/2026 »), donc visible sur tous les postes
  var ENVOI = /envoy[ée]+e? à (MTN|Orange) le (\d{2}\/\d{2}\/\d{4}|même jour)/i, ETAT = "tout";
  function dejaEnvoye(r) { return ENVOI.test(r.motif || ""); }
  function dateEnvoi(r) { // « le même jour » renvoie à la dernière date écrite juste avant
    var m = ENVOI.exec(r.motif || ""); if (!m) return ""; if (/^\d/.test(m[2])) return m[2];
    return (r.motif.slice(0, m.index).match(/\d{2}\/\d{2}\/\d{4}/g) || [""]).pop();
  }
  function etat(x) {
    if (acces(x)) return ""; var d = dateEnvoi(x.r), oui = dejaEnvoye(x.r);
    return '<span class="dt-env ' + (oui ? "oui" : "non") + '">' + (oui ? "✓ Envoyée à " + x.op + (d ? " le " + d : "") : "Pas encore envoyée à " + x.op) + "</span>";
  }
  async function marquer(l, oui) {
    var jour = new Date().toLocaleDateString("fr-FR"), autres = [];
    l.forEach(function (x) {
      if (acces(x) || dejaEnvoye(x.r) === oui) return;
      var m = x.r.motif || "";
      m = oui ? m.replace(/[\s.]+$/, "") + (m.trim() ? ". " : "") + "Envoyée à " + x.op + " le " + jour : m.replace(new RegExp("[\\s,.–-]*" + ENVOI.source, "i"), "");
      if (x.op === OPERATEUR) x.r.motif = m; else autres.push([x, m]);
    });
    try { for (var i = 0; i < autres.length; i++) ok(await table(autres[i][0].op, "requests").update({ motif: autres[i][1] }).eq("uid", rowUid(autres[i][0].r))); }
    catch (e) { showToast("Non enregistré : " + e.message, "warn"); }
    saveAll(); if (autres.length) await charger(); updateStats(); renderPending();
  }
  // Cocher une demande, en cartes ou en tableau
  document.addEventListener("change", function (e) {
    var c = e.target; if (!c.classList || !c.classList.contains("dt-chk")) return;
    if (c.checked) SEL.add(c.dataset.k); else SEL.delete(c.dataset.k);
    entete(); compteur();
  });
  // Les demandes rangées par type
  var GROUPES = [["ACCES", "Demandes d'accès RH"], ["integration", "Intégrations"], ["reintegration", "Réintégrations"], ["RETRAIT", "Résiliations et retraits"], ["DOTATION", "Changements de dotation"], ["REMPLACEMENT", "Remplacements de puce"], ["autre", "Autres demandes"]], PLIE = {};
  function genre(x) { var a = x.r.action; return a === "AJOUT" ? Courriers.type(x.r) : /^(RETRAIT|DOTATION|REMPLACEMENT|ACCES)$/.test(a) ? a : "autre"; }
  function barre(c) { // actions sur toutes les demandes cochées
    var b = $("dt-barre"); if (!b) return; b.style.display = c.length ? "" : "none"; if (!c.length) return;
    var n = function (op) { return c.filter(function (x) { return x.op === op; }); };
    b.innerHTML = "<b>" + c.length + " choisie" + (c.length > 1 ? "s" : "") + "</b>" + OPS.map(function (op) { return n(op).length ? '<button class="btn btn-yellow" data-bm="' + op + '">Mail ' + op + " (" + n(op).length + ")</button>" : ""; }).join("") + '<button class="btn btn-green" data-ba="1">Approuver</button><button class="btn btn-dark" data-bx="1">Annuler le choix</button>';
    b.querySelectorAll("[data-bm]").forEach(function (e) { e.onclick = function () { mail(n(e.dataset.bm)); }; });
    b.querySelector("[data-bx]").onclick = function () { toggleAllPending(false); };
    b.querySelector("[data-ba]").onclick = function () { if (confirm("Approuver les " + c.length + " demandes choisies ?")) approveSelectedPending(); };
  }
  function compteur() { barre(coches()); document.querySelectorAll(".dt-gc").forEach(function (g) { var t = shown().filter(function (x) { return genre(x) === g.dataset.g; }), k = t.filter(function (x) { return SEL.has(x.k); }).length; g.checked = k > 0 && k === t.length; g.indeterminate = k > 0 && k < t.length; }); var n = coches().length, e = $("pending-sel-count"); if (e) e.textContent = "(" + n + " choisie" + (n > 1 ? "s" : "") + ")"; var t = $("dt-tout"); if (t) t.checked = n > 0 && n === shown().length; }
  toggleAllPending = function (v) { shown().forEach(function (x) { if (acces(x)) return; if (v) SEL.add(x.k); else SEL.delete(x.k); }); renderPending(); };
  function badge(op) { return '<span class="dt-op ' + (op === ACC ? "Acces" : op) + '"><i></i>' + op + "</span>"; }

  function entete() {
    barreRecherche();
    var l = all().filter(trouve), n = function (op) { return op === "Tous" ? l.length : l.filter(function (x) { return onglet(x) === op; }).length; };
    $("pending-title").textContent = CHERCHE.trim() ? l.length + " trouvée" + (l.length > 1 ? "s" : "") + " sur " + all().length : "Demandes en attente" + (l.length ? "" : " (0)");
    var g = $("dt-niveau"); if (!g) { g = document.createElement("div"); g.id = "dt-niveau"; $("view-pending").insertBefore(g, $("view-pending").children[1]); } g.innerHTML = repartition(l, true);
    var f = $("dt-filtre");
    if (!f) { f = document.createElement("div"); f.id = "dt-filtre"; $("dt-niveau").after(f); }
    f.innerHTML = ["Tous"].concat(OPS, ACC).map(function (op) {
      return '<button type="button" data-op="' + op + '" aria-pressed="' + (op === FILTRE) + '">' + (op === "Tous" ? "Tous" : badge(op)) + (op === "Tous" || op === ACC || !n(op) ? " (" + n(op) + ")" : repartition(l.filter(function (x) { return onglet(x) === op; }))) + "</button>";
    }).join("");
    var ici = dansOnglet().filter(trouve).filter(function (x) { return !acces(x); }), oui = ici.filter(function (x) { return dejaEnvoye(x.r); }).length;
    f.innerHTML += '<span class="dt-sep"></span>' + [["tout", "Toutes"], ["non", "À envoyer (" + (ici.length - oui) + ")"], ["oui", "Déjà envoyées (" + oui + ")"]].map(function (e) {
      return '<button type="button" data-etat="' + e[0] + '" aria-pressed="' + (e[0] === ETAT) + '">' + e[1] + "</button>"; }).join("");
    f.querySelectorAll("[data-op]").forEach(function (b) { b.onclick = function () { FILTRE = b.dataset.op; renderPending(); }; });
    f.querySelectorAll("[data-etat]").forEach(function (b) { b.onclick = function () { ETAT = b.dataset.etat; renderPending(); }; });
    // Un mail par opérateur ; Orange passe aussi par courrier
    var m = $("dt-mails"), vus = shown(), choisis = coches();
    var liste = function (op) { var l = (choisis.length ? choisis : vus.filter(function (x) { return !dejaEnvoye(x.r); })); return l.filter(function (x) { return x.op === op && x.r.action !== "ACCES"; }); };
    m.innerHTML = '<button class="btn btn-yellow" style="font-size:13px" data-remp="1">Remplacer une puce</button>' + OPS.map(function (op) {
      var c = liste(op).length;
      return c ? '<button class="btn btn-dark" style="font-size:12px" data-mail="' + op + '">Mail ' + op + " (" + c + (choisis.length ? " choisie" + (c > 1 ? "s" : "") : "") + ")</button>" : "";
    }).join("") + ["integration", "reintegration", "prepaye"].map(function (t) {
      var c = lettres(t).length; return c ? '<button class="btn btn-dark" style="font-size:12px" data-lettre="' + t + '">Courrier Orange : ' + Courriers.nom(t).toLowerCase() + " (" + c + ")</button>" : "";
    }).join("");
    m.querySelectorAll("[data-mail]").forEach(function (b) { b.onclick = function () { mail(liste(b.dataset.mail)); }; });
    m.querySelector("[data-remp]").onclick = function () { Puces.remplacer(); };
    m.querySelectorAll("[data-lettre]").forEach(function (b) { b.onclick = function () { Courriers.ouvrir(b.dataset.lettre, lettres(b.dataset.lettre)); }; });
  }
  function barreRecherche() {
    if ($("dt-q")) return;
    var i = document.createElement("input"), t = $("pending-title"), b = document.createElement("div"), att = null;
    i.type = "search"; i.id = "dt-q"; i.placeholder = "Chercher un nom, un numéro, une société…"; i.setAttribute("aria-label", "Chercher dans les demandes"); i.autocomplete = "off";
    i.oninput = function () { clearTimeout(att); att = setTimeout(function () { CHERCHE = i.value; renderPending(); }, 150); };
    b.id = "dt-tete"; t.parentNode.insertBefore(b, t); b.appendChild(t); b.appendChild(i);
  }
  function lettres(t) { return shown().filter(function (x) { return x.op === "Orange" && Courriers.type(x.r) === t; }).map(function (x) { return x.r; }); }
  function fiche(k) { var x = get(k); if (x) Fiches.demande(x.r, x.op); }
  function lettre(k) { var x = get(k); if (x) Courriers.ouvrir(Courriers.type(x.r), [x.r]); }

  var CLR = { AJOUT: "var(--green)", RETRAIT: "var(--red)", DOTATION: "var(--yellow)", REMPLACEMENT: "var(--blue)" }, LBL = { AJOUT: "Ajout", RETRAIT: "Retrait", DOTATION: "Dotation", REMPLACEMENT: "Remplacement", ACCES: "Accès" };
  function dot(r) { var d = parseInt(r.dotation, 10); return isNaN(d) ? "" : d.toLocaleString("fr-FR") + " FCFA"; }
  function peutDot(r) { return r.action === "AJOUT" || r.action === "DOTATION"; }

  var _rp = renderPending, _rpt = renderPendingTable;
  renderPending = function () {
    if (!adm()) return _rp.apply(this, arguments);
    css(); entete();
    var l = shown();
    var carte = function (x) {
      var r = x.r, c = CLR[r.action] || "var(--blue)", att = r.status === "PENDING_FACTURE";
      var fields = [["MSISDN", r.msisdn], ["Nom", r.nom], ["Fonction", r.fonction], ["Dotation", dot(r)], ["Société", r.societe], [r.action === "ACCES" ? "E-mail" : "Zone", r.zone], [r.action === "REMPLACEMENT" ? "Nouvelle puce" : "IMSI", r.imsi]].filter(function (f) { return f[1]; });
      return '<div class="req-card ' + (acces(x) ? "Acces" : x.op + (dejaEnvoye(r) ? " envoyee" : "")) + '" data-k="' + esc(x.k) + '"><div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;margin-bottom:8px">' +
        '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">' + (acces(x) ? "" : '<input type="checkbox" class="dt-chk" aria-label="Choisir cette demande" data-k="' + esc(x.k) + '"' + (SEL.has(x.k) ? " checked" : "") + ">") + badge(onglet(x)) + '<span class="badge" style="color:' + c + ";border:1px solid " + c + '">' + esc(LBL[r.action] || r.action) + "</span>" +
        '<span style="font-size:12px;color:var(--muted)">' + esc(r.date) + " · " + esc(r.rh_name) + (r.rh_company ? " (" + esc(r.rh_company) + ")" : "") + "</span>" + etat(x) + "</div>" +
        '<div class="dt-act">' + (acces(x) ? "" : '<button class="btn btn-dark btn-sm" data-a="' + (dejaEnvoye(r) ? "pasenvoi" : "envoi") + '">' + (dejaEnvoye(r) ? "Pas envoyée" : "Marquer envoyée") + "</button>") + (x.op === "Orange" && Courriers.type(r) ? '<button class="btn btn-yellow btn-sm" data-a="lettre">Faire le courrier</button>' : "") + (peutDot(r) ? '<button class="btn btn-dark btn-sm" data-a="dot">Dotation</button>' : "") +
        (r.action === "REMPLACEMENT" ? Puces.boutons(x) : '<button class="btn btn-green btn-sm" data-a="ok">' + (r.action === "ACCES" ? "Créer le compte" : att ? "Forcer l'approbation" : "Approuver") + "</button>") + (acces(x) ? "" : '<button class="btn btn-dark btn-sm" data-a="fiche">Aperçu / Imprimer</button>') + '<button class="btn btn-red btn-sm" data-a="non">' + (r.action === "REMPLACEMENT" ? "Annuler" : "Rejeter") + '</button></div></div>' +
        '<div class="req-fields"' + (acces(x) ? "" : ' data-ouvrir="1" style="cursor:pointer" title="' + (x.op === "Orange" && Courriers.type(r) ? "Ouvrir le courrier Orange prérempli" : "Ouvrir la fiche de la demande") + '"') + ">" + fields.map(function (f) { return '<div class="req-field"><div class="req-field-lbl">' + f[0] + '</div><div class="req-field-val">' + esc(f[1]) + "</div></div>"; }).join("") + "</div>" +
        (r.motif ? '<div class="dt-note">' + esc(r.motif) + "</div>" : "") +
        (att ? '<div class="dt-note">En attente de la facture ' + x.op + " : validée automatiquement à l'import de la facture.</div>" : "") + (acces(x) || !Fiches.autreOp(r.msisdn, x.op) ? "" : '<div class="dt-note" style="color:var(--orange)">Ce numéro ressemble à un numéro ' + Fiches.autreOp(r.msisdn, x.op) + ", mais la demande est du côté " + x.op + ".</div>") + "</div>";
    };
    $("pending-list").innerHTML = (l.filter(function (x) { return !acces(x); }).length > 1 ? '<label class="dt-tous"><input type="checkbox" id="dt-tout">Tout choisir</label>' : "") + GROUPES.map(function (g) {
      var t = l.filter(function (x) { return genre(x) === g[0]; }); if (!t.length) return "";
      return '<div class="dt-gr">' + (g[0] === "ACCES" ? "" : '<input type="checkbox" class="dt-gc" data-g="' + g[0] + '" aria-label="Choisir : ' + g[1] + '">') + '<button type="button" data-plier="' + g[0] + '" aria-expanded="' + !PLIE[g[0]] + '">' + "<span>" + g[1] + (g[0] === "ACCES" || ETAT !== "tout" ? " (" + t.length + ")" : repartition(t)) + "</span><i>" + (PLIE[g[0]] ? "Afficher" : "Masquer") + "</i></button></div>" + (PLIE[g[0]] ? "" : t.map(carte).join(""));
    }).join("") + (l.length ? '<div id="dt-barre"></div>' : "") || '<div class="empty"><div class="empty-icon">' + (CHERCHE.trim() ? "🔍" : "✅") + "</div>" + (CHERCHE.trim() ? "Aucune demande trouvée pour « " + esc(CHERCHE.trim()) + " »" : "Aucune demande en attente") + (FILTRE === "Tous" ? "" : FILTRE === ACC ? " d'accès RH" : " chez " + FILTRE) + "</div>";
    $("pending-list").querySelectorAll("[data-a]").forEach(function (b) {
      b.onclick = function () { var k = b.closest(".req-card").dataset.k; ({ ok: approuver, non: rejeter, dot: dotation, lettre: lettre, fiche: fiche, envoi: function (k) { marquer([get(k)], true); }, pasenvoi: function (k) { marquer([get(k)], false); } })[b.dataset.a](k); };
    });
    // Ouvrir une demande : Orange → courrier prérempli ; sinon → fiche de la demande
    $("pending-list").querySelectorAll("[data-ouvrir]").forEach(function (z) {
      z.onclick = function () {
        if (String(window.getSelection())) return;
        var x = get(z.closest(".req-card").dataset.k); if (!x) return;
        if (x.op === "Orange" && Courriers.type(x.r)) lettre(x.k); else fiche(x.k);
      };
    });
    $("pending-list").querySelectorAll("[data-pu]").forEach(function (b) { b.onclick = function () { Puces.clic(b.dataset.pu, get(b.closest(".req-card").dataset.k)); }; });
    $("pending-list").querySelectorAll("[data-plier]").forEach(function (b) { b.onclick = function () { PLIE[b.dataset.plier] = !PLIE[b.dataset.plier]; renderPending(); }; });
    $("pending-list").querySelectorAll(".dt-gc").forEach(function (c) { c.onchange = function () { shown().forEach(function (x) { if (genre(x) === c.dataset.g) { if (c.checked) SEL.add(x.k); else SEL.delete(x.k); } }); renderPending(); }; });
    var tt = $("dt-tout"); if (tt) tt.onchange = function () { toggleAllPending(this.checked); }; compteur();
    if (PENDING_VIEW_MODE === "table") renderPendingTable();
  };

  renderPendingTable = function () {
    if (!adm()) return _rpt.apply(this, arguments);
    var tb = $("pending-table-body"); if (!tb) return;
    tb.innerHTML = shown().map(function (x) {
      var r = x.r;
      return '<tr' + (!acces(x) && dejaEnvoye(r) ? ' class="envoyee"' : "") + '><td style="text-align:center">' + (acces(x) ? '<button class="btn btn-green btn-sm" data-acces="' + esc(x.k) + '">Créer le compte</button>' : '<input type="checkbox" class="pending-chk dt-chk" data-k="' + esc(x.k) + '"' + (SEL.has(x.k) ? " checked" : "") + '>') + '</td><td>' + badge(onglet(x)) + "</td><td>" + esc(LBL[r.action] || r.action) + (etat(x) ? "<br>" + etat(x) : "") +
        '</td><td class="mono">' + esc(r.msisdn) + '</td><td style="font-weight:600">' + (esc(r.nom) || "—") + "</td><td>" + (esc(r.fonction) || "—") + "</td><td>" + (dot(r) || "—") +
        (peutDot(r) ? ' <button class="dot-edit-sm" title="Modifier la dotation">✏️</button>' : "") + "</td><td>" + (esc(r.societe) || "—") + "</td><td>" + (esc(r.zone) || "—") +
        '</td><td style="max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(r.motif) + '">' + (esc(r.motif) || "—") + "</td><td>" + esc(r.date) + "</td><td>" + (esc(r.rh_name) || "—") + "</td></tr>";
    }).join("") || '<tr><td colspan="12" style="text-align:center;padding:30px;color:var(--muted)">' + (CHERCHE.trim() ? "Aucune demande trouvée" : "Aucune demande en attente") + "</td></tr>";
    tb.querySelectorAll(".dot-edit-sm").forEach(function (b) { b.onclick = function () { dotation(b.closest("tr").querySelector(".pending-chk").dataset.k); }; });
    tb.querySelectorAll("[data-acces]").forEach(function (b) { b.onclick = function () { approuver(b.dataset.acces); }; });
    var lignes = shown().filter(function (x) { return !acces(x); }), a = $("chk-all-pending"); if (a) a.checked = lignes.length > 0 && lignes.every(function (x) { return SEL.has(x.k); });
    compteur();
  };

  // ── Actions ──
  var _do = _doApproveRequest;
  async function chezAutre(x, fn, msg) {
    if (occupe) { showToast("Patientez, une action est en cours", "warn"); return false; }
    occupe = true;
    try {
      // La demande existe-t-elle encore ? (un autre poste a pu la traiter)
      var enCours = ok(await table(x.op, "requests").select("*").eq("uid", rowUid(x.r)));
      if (!enCours.length) { showToast("Cette demande a déjà été traitée", "warn"); return false; }
      await fn();
      if (msg) showToast(msg);
      return true;
    } catch (e) { showToast("Action non enregistrée : " + e.message, "warn"); return false; }
    finally { occupe = false; await charger(); rafraichir(); }
  }
  async function appliquer(x) {
    var op = x.op, r = x.r, t = new Date().toISOString();
    var ex = ok(await table(op, "records").select("*").eq("msisdn", r.msisdn));
    if (r.action === "AJOUT" && !ex.length) {
      var ids = ok(await table(op, "records").select("id").range(0, 4999)), max = ids.reduce(function (m, o) { return Math.max(m, parseInt(o.id, 10) || 0); }, 0);
      ok(await table(op, "records").insert(Object.assign({ uid: String(uid()) }, { id: String(max + 1), msisdn: r.msisdn, nom: r.nom || "", fonction: r.fonction || "", dotation: String(r.dotation || ""), societe: r.societe || "", zone: r.zone || "", mtrl: "", imsi: r.imsi || "", remarques: "Demande RH: " + (r.rh_name || "") })));
    } else if (r.action === "RETRAIT") ok(await table(op, "records").update({ remarques: "A RETIRER – approuvé", updated_at: t }).eq("msisdn", r.msisdn));
    else if (r.action === "DOTATION") ok(await table(op, "records").update({ dotation: String(r.dotation || ""), updated_at: t }).eq("msisdn", r.msisdn));
    ok(await table(op, "journal").insert({ uid: String(uid()), date: fmtNow(), type: r.action, msisdn: r.msisdn || "", nom: r.nom || "", fonction: r.fonction || "", dotation: String(r.dotation || ""), societe: r.societe || "", zone: r.zone || "", motif: (r.motif || "") + " (approuvé admin)", admin: STATE.auth.name }));
    ok(await table(op, "requests").delete().eq("uid", rowUid(r)));
  }
  async function approuver(k, lot) {
    var x = get(k); if (!x) return;
    if (x.r.action === "REMPLACEMENT") return Puces.valider(x);
    // Demande d'accès : on crée le compte, la demande se retire ensuite toute seule
    if (x.r.action === "ACCES") { if (!lot) AccesRH.ouvrir(x.r); return false; }
    var fait = x.op === OPERATEUR ? await _do(x.r) : await chezAutre(x, function () { return appliquer(x); }, "Demande " + x.op + " approuvée");
    // Orange : la demande approuvée ouvre tout de suite son courrier
    if (!lot && fait !== false && x.op === "Orange" && Courriers.type(x.r)) Courriers.ouvrir(Courriers.type(x.r), [x.r]);
    return fait;
  }
  var _rej = rejectRequest;
  async function rejeter(k) {
    var x = get(k); if (!x) return;
    if (x.r.action === "REMPLACEMENT") return Puces.annuler(x);
    if (x.op === OPERATEUR) return _rej(x.r._uid);
    return chezAutre(x, async function () {
      var r = x.r;
      ok(await table(x.op, "journal").insert({ uid: String(uid()), date: fmtNow(), type: "REJET", msisdn: r.msisdn || "", nom: r.nom || "", fonction: r.fonction || "", dotation: String(r.dotation || ""), societe: r.societe || "", zone: r.zone || "", motif: "Demande " + r.action + " rejetée" + (r.rh_name ? " (demandée par " + r.rh_name + ")" : "") + (r.motif ? " · " + r.motif : ""), admin: STATE.auth.name }));
      ok(await table(x.op, "requests").delete().eq("uid", rowUid(r)));
    }, "Demande " + x.op + " rejetée");
  }
  function dotation(k) {
    var x = get(k); if (!x) return;
    if (x.op === OPERATEUR) return editRequestDotation(x.r._uid);
    editRequestDotation(x.r._uid, { req: x.r, save: function (r) {
      return chezAutre(x, async function () { ok(await table(x.op, "requests").update({ dotation: r.dotation, motif: r.motif }).eq("uid", rowUid(r))); });
    } });
  }
  function mail(l) {
    if (!l.length) { showToast("Aucune demande à envoyer", "warn"); return; }
    if (l.some(function (x) { return x.op !== l[0].op; })) { showToast("Un mail par opérateur : choisissez MTN ou Orange", "warn"); return; }
    buildAndShowPendingEmail(l.map(function (x) { return x.r; }), l[0].op);
    // Une fois Outlook ouvert : noter l'envoi sur chaque demande
    var ks = l.map(function (x) { return x.k; }), op = l[0].op;
    window.apercuMail.envoi(function () {
      var k = ks.map(get).filter(function (x) { return x && !dejaEnvoye(x.r); });
      if (k.length && confirm("Le mail est ouvert dans Outlook.\n\nNoter " + (k.length > 1 ? "ces " + k.length + " demandes comme envoyées" : "cette demande comme envoyée") + " à " + op + " aujourd'hui ?")) marquer(k, true);
    });
  }
  // Les demandes cochées le restent quand on fait une autre recherche
  function coches() { return dansOnglet().filter(function (x) { return SEL.has(x.k); }); }
  approveSelectedPending = async function () {
    var l = coches(), n = 0; if (!l.length) { showToast("Sélectionnez au moins une demande", "warn"); return; }
    for (var i = 0; i < l.length; i++) if ((await approuver(l[i].k, true)) !== false) n++;
    showToast(n + " demande(s) approuvée(s)" + (n < l.length ? " sur " + l.length : ""), n < l.length ? "warn" : "ok");
  };
  exportSelectedPendingEmail = function () { mail(coches()); };
  exportPendingEmail = function () { mail(shown()); };
  exportPendingExcel = function () {
    var l = shown(); if (!l.length) { showToast("Aucune demande à exporter", "warn"); return; }
    var ws = XLSX.utils.aoa_to_sheet([["N°", "OPÉRATEUR", "ACTION", "MSISDN", "NOM", "FONCTION", "DOTATION (FCFA)", "SOCIÉTÉ", "ZONE", "IMSI", "MOTIF", "DATE", "SOUMIS PAR", "STATUT"]].concat(l.map(function (x, i) {
      var r = x.r; return [i + 1, x.op, r.action, r.msisdn, r.nom || "", r.fonction || "", parseInt(r.dotation, 10) || "", r.societe || "", r.zone || "", r.imsi || "", r.motif || "", r.date, r.rh_name || "", r.status === "PENDING_FACTURE" ? "En attente facture" : "En attente"];
    })));
    ws["!cols"] = [4, 11, 11, 14, 26, 26, 16, 18, 18, 20, 40, 17, 20, 20].map(function (w) { return { wch: w }; });
    var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Demandes");
    XLSX.writeFile(wb, "Demandes_" + (FILTRE === "Tous" ? "MTN_Orange" : FILTRE) + "_" + new Date().toLocaleDateString("fr-FR").replace(/\//g, "-") + ".xlsx");
  };

  window.DemandesToutes = { recharger: async function () { await charger(); rafraichir(); } };

  // ── Rester à jour ──
  var _so = setOperateur;
  window.setOperateur = setOperateur = function (op) {
    if (op !== OPERATEUR) AUTRE[OPERATEUR] = STATE.requests.slice();
    return Promise.resolve(_so.apply(this, arguments)).then(function (r) { charger(); return r; });
  };
  var _sa = startApp; startApp = function () { _sa.apply(this, arguments); charger(); };
  var _sv = showView; showView = function (v) { _sv.apply(this, arguments); if (v === "pending") charger(); };
  var _lo = logout; logout = function () { AUTRE = { MTN: [], Orange: [] }; SEL.clear(); PLIE = {}; FILTRE = "Tous"; CHERCHE = ""; if ($("dt-q")) $("dt-q").value = ""; return _lo.apply(this, arguments); };
  setInterval(function () { if (!document.hidden) charger(); }, 30000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) charger(); });
})();
