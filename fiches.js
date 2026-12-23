// ════════════════════════════════════════════════════════════════
//  Fiches imprimables tirées du modèle de la fiche d'attribution :
//  • demande (ajout, retrait, dotation, puce) : dès qu'elle est créée,
//    par le RH ou l'admin. L'imprimer ne la valide pas.
//  • sortie : numéro retiré de la flotte (archives), admin.
//  Lecture seule : aucune donnée n'est modifiée ici.
// ════════════════════════════════════════════════════════════════
(function () {
  function $(id) { return document.getElementById(id); }
  function adm() { return STATE.auth && STATE.auth.role === "admin"; }
  function rh() { return STATE.auth && STATE.auth.role === "rh"; }
  function nomOp(h, op) { return op === "Orange" ? h.replace(/(data:image[^"']*)|MTN/g, function (m, img) { return img || "Orange"; }) : h; }
  function infos(titre, l) {
    return '<div class="st">' + titre + '</div><div class="ig">' + l.map(function (x) {
      return '<div class="ic' + (x[2] ? " full" : "") + '"><span class="il">' + x[0] + '</span><span class="iv" style="font-size:8.5pt">' + (esc(x[1]) || "—") + "</span></div>";
    }).join("") + "</div>";
  }
  // Ouvre l'aperçu habituel, sans le choix d'un employé ni « Modifier » ni Word
  function montrer(html, titre, aide, nom) {
    openPrintModal();
    $("print-titre").textContent = titre; $("print-aide").textContent = aide;
    ["print-choix", "btn-fiche-modifier", "btn-print-word"].forEach(function (i) { $(i).style.display = "none"; });
    afficherFiche(html, nom);
  }
  var TITRE = $("print-titre").textContent, AIDE = $("print-aide").textContent;
  var _opm = openPrintModal; openPrintModal = function () {
    $("print-titre").textContent = TITRE; $("print-aide").textContent = AIDE;
    ["print-choix", "btn-print-word"].forEach(function (i) { $(i).style.display = ""; });
    return _opm.apply(this, arguments);
  };

  // ── Demande ──
  var D = {
    AJOUT: ["Demande d'Attribution de Ligne Téléphonique MTN", "Dotation mensuelle demandée", "Demande d'ajout"],
    RETRAIT: ["Demande de Retrait de Ligne Téléphonique MTN", "Dotation mensuelle actuelle", "Demande de retrait"],
    DOTATION: ["Demande de Changement de Dotation MTN", "Nouvelle dotation demandée", "Demande de dotation"],
    REMPLACEMENT: ["Demande de Remplacement de Puce MTN", "Dotation mensuelle", "Demande de remplacement de puce"]
  };
  function statut(r) { return r.status === "PENDING_FACTURE" ? "En attente de validation et de la facture MTN" : "En attente de validation"; }
  function demande(r, op) {
    op = op || OPERATEUR;
    var d = D[r.action] || D.AJOUT, an = (String(r.date || "").match(/\d{4}/) || [new Date().getFullYear()])[0];
    // Le matricule vient de la base quand le numéro y est déjà ; sinon il se complète à la main
    var ex = op === OPERATEUR ? STATE.records.find(function (x) { return x.msisdn === r.msisdn; }) : null;
    var rec = { _uid: r._uid, msisdn: r.msisdn, nom: r.nom, fonction: r.fonction, societe: r.societe, zone: r.zone, dotation: r.dotation, imsi: r.imsi, mtrl: ex ? ex.mtrl : "", remarques: "" };
    var h = buildFicheHTML(rec, {
      type: "demande", ref: "PORTEO/TLC/DEM/" + an + "/" + String(r._uid).slice(-6), titre: d[0], libDot: d[1],
      sous: "Justificatif de demande, remis au collaborateur en attendant la validation",
      bande: '<div class="bande att">DEMANDE EN ATTENTE DE VALIDATION<small>Cette fiche prouve que la demande a été faite. Elle ne vaut pas encore attribution.</small></div>',
      infos: infos("Suivi de la demande", [["Demandeur", (r.rh_name || "") + (r.rh_company ? " (" + r.rh_company + ")" : "")], ["Date de la demande", r.date], ["Statut", statut(r), 1]].concat(r.motif ? [["Motif", r.motif, 1]] : [])),
      corps: r.action === "RETRAIT" ? '<div class="wrn">Si le retrait est validé, la ligne quitte la flotte et une fiche de sortie est établie.</div>' : ""
    });
    montrer(nomOp(h, op), d[2] + " – Aperçu avant impression", "Imprimer cette fiche ne valide pas la demande", "Demande_" + (r.msisdn || ""));
  }

  // ── Sortie ──
  function sortie(a, op) {
    op = op || OPERATEUR;
    var an = (String(a.date_retrait || "").match(/\d{4}/) || [new Date().getFullYear()])[0], jour = String(a.date_retrait || "").split(" ")[0] || "—";
    var rec = { _uid: a.uid, msisdn: a.msisdn, nom: a.nom, fonction: a.fonction, societe: a.societe, zone: a.zone, dotation: a.dotation, imsi: a.imsi, mtrl: a.mtrl, remarques: "" };
    var h = buildFicheHTML(rec, {
      type: "sortie", ref: "PORTEO/TLC/SORTIE/" + an + "/" + String(a.msisdn || "").slice(-6), titre: "Fiche de Sortie de la Flotte MTN", libDot: "Dernière dotation mensuelle",
      sous: "Justificatif de retrait de la flotte téléphonique", titre2: "2. Ligne MTN retirée",
      bande: '<div class="bande sor">LIGNE RETIRÉE DE LA FLOTTE LE ' + esc(jour) + "</div>",
      infos: infos("Retrait", [["Date de sortie", a.date_retrait], ["Enregistré par", a.retire_par], ["Motif", a.motif, 1]]),
      corps: '<div class="st">3. Effets de la sortie</div><div class="wrn">La ligne <b>' + esc(a.msisdn) + "</b> ne fait plus partie de la flotte téléphonique de <b>PORTEO GROUP</b> depuis le <b>" + esc(jour) + "</b>. La dotation mensuelle n'est plus accordée. La carte SIM doit être restituée au Responsable Télécom.</div>"
    });
    montrer(nomOp(h, op), "Fiche de sortie – Aperçu avant impression", "Numéro retiré de la flotte", "Sortie_" + (a.msisdn || ""));
  }

  // Après un retrait fait à la main, la fiche de sortie s'ouvre toute seule
  var _dr = deleteRow; deleteRow = function (u) {
    var r = STATE.records.find(function (x) { return x._uid === u; }); r = r && Object.assign({}, r);
    _dr.apply(this, arguments);
    if (r && !STATE.records.some(function (x) { return x._uid === u; })) sortie(Object.assign(r, { uid: u, date_retrait: fmtNow(), motif: "Retrait de la flotte", retire_par: STATE.auth.name }));
  };

  // ── Onglet « Sorties » : les numéros retirés de l'opérateur ouvert ──
  var v = document.createElement("div"); v.id = "view-sorties"; v.className = "view no-relabel"; $("view-journal").parentNode.insertBefore(v, $("view-journal"));
  var A = [], q = "", max = 60, passe = 0;
  function cle(s) { var m = String(s || "").match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\D+(\d{2}):(\d{2}))?/); return m ? m[3] + m[2] + m[1] + (m[4] || "00") + (m[5] || "00") : ""; }
  function plat(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  async function charger() {
    var moi = ++passe; A = []; max = 60; v.innerHTML = '<div class="sp-empty">Chargement des sorties…</div>';
    try {
      var l = await sbSelectAll("flotte_archives", "uid"); if (moi !== passe) return;
      A = l.sort(function (a, b) { return cle(b.date_retrait).localeCompare(cle(a.date_retrait)); }); cadre();
    } catch (e) { if (moi === passe) v.innerHTML = '<div class="sp-empty">Chargement impossible : ' + esc(e.message) + "</div>"; }
  }
  function cadre() {
    v.innerHTML = '<div class="sp-title" style="margin-bottom:12px">Sorties de la flotte ' + OPERATEUR + '</div><div class="sp-toolbar"><input type="search" id="so-q" placeholder="Chercher un numéro, un nom, une société…" aria-label="Chercher dans les sorties"></div><div id="so-l"></div>';
    var t; $("so-q").value = q; $("so-q").oninput = function () { var e = this; clearTimeout(t); t = setTimeout(function () { q = e.value; max = 60; lignes(); }, 150); };
    lignes();
  }
  function lignes() {
    var m = plat(q).trim().split(/\s+/).filter(Boolean), l = A.filter(function (a) { var t = plat([a.msisdn, a.nom, a.fonction, a.societe, a.zone, a.motif, a.date_retrait].join(" ")); return m.every(function (x) { return t.indexOf(x) >= 0; }); });
    var la = {}; STATE.records.forEach(function (r) { la[r.msisdn] = 1; });
    $("so-l").innerHTML = '<div class="result-count">' + l.length + (l.length > 1 ? " numéros retirés" : " numéro retiré") + "</div>" + (l.length ? '<div class="tbl-wrap"><table><thead><tr><th>Date de sortie</th><th>Numéro</th><th>Nom</th><th>Société</th><th>Motif</th><th></th></tr></thead><tbody>' + l.slice(0, max).map(function (a, i) {
      return "<tr><td>" + esc(a.date_retrait) + '</td><td class="mono">' + esc(a.msisdn) + (la[a.msisdn] ? '<br><small style="color:var(--green)">revenu dans la flotte</small>' : "") + "</td><td>" + (esc(a.nom) || "—") + "</td><td>" + (esc(a.societe) || "—") + "</td><td>" + (esc(a.motif) || "—") + '</td><td><button class="btn btn-dark btn-sm" data-s="' + i + '" style="white-space:nowrap">Fiche de sortie</button></td></tr>';
    }).join("") + "</tbody></table></div>" : "") + (l.length > max ? '<div class="sp-more"><button class="btn btn-dark" id="so-plus">Afficher plus (' + (l.length - max) + " restants)</button></div>" : "");
    $("so-l").querySelectorAll("[data-s]").forEach(function (b) { b.onclick = function () { sortie(l[+b.dataset.s]); }; });
    if ($("so-plus")) $("so-plus").onclick = function () { max += 200; lignes(); };
  }
  var _sv = showView; showView = function (n) { _sv.apply(this, arguments); if (n === "sorties") charger(); if (n === "rh") mesDemandes(); };
  var _ra = rerenderAll; rerenderAll = function () { _ra.apply(this, arguments); mesDemandes(); };
  var _so = setOperateur; window.setOperateur = setOperateur = function (op) {
    var change = op !== OPERATEUR; if (change) q = "";
    return Promise.resolve(_so.apply(this, arguments)).then(function (r) { if (change && v.classList.contains("active")) charger(); mesDemandes(); return r; });
  };
  var _lo = logout; logout = async function () { var r = await _lo.apply(this, arguments); if (!STATE.auth) { passe++; A = []; q = ""; v.innerHTML = ""; if ($("rh-mes")) $("rh-mes").innerHTML = ""; } return r; };

  // ── Côté RH : ses demandes en cours, à revoir et à imprimer ──
  function mesDemandes() {
    var z = $("rh-mes");
    if (!z) { z = document.createElement("div"); z.id = "rh-mes"; $("view-rh").firstElementChild.appendChild(z); }
    if (!rh() || !STATE.requests.length) { z.innerHTML = ""; return; }
    var l = STATE.requests.slice().sort(function (a, b) { return cle(b.date).localeCompare(cle(a.date)); });
    z.innerHTML = '<div class="card" style="margin-top:16px"><div style="font-weight:700;font-size:16px;margin-bottom:8px">Mes demandes en attente (' + l.length + ")</div>" + l.map(function (r, i) {
      return '<div style="display:flex;gap:12px;align-items:center;padding:10px 0;border-top:1px solid var(--brd)"><div style="flex:1;min-width:0"><b>' + esc(r.nom || "Sans nom") + '</b> <span class="mono">' + esc(r.msisdn) + '</span><div style="font-size:12px;color:var(--muted)">' + esc((D[r.action] || ["", "", r.action])[2] + " · " + r.date) + '</div></div><button class="btn btn-dark btn-sm" data-m="' + i + '">Aperçu / Imprimer</button></div>';
    }).join("") + "</div>";
    z.querySelectorAll("[data-m]").forEach(function (b) { b.onclick = function () { demande(l[+b.dataset.m]); }; });
  }

  // ── Opérateur reconnu au numéro : 05 = MTN, 07 = Orange ──
  function autreOp(n, op) { var p = String(n || "").replace(/\D/g, "").slice(0, 2), o = p === "05" ? "MTN" : p === "07" ? "Orange" : ""; return o && o !== op ? o : ""; }
  var _su = submitRH; submitRH = function () {
    var n = normMsisdn($("rh-msisdn").value.trim()), o = STATE.rhAction === "AJOUT" && n ? autreOp(n, OPERATEUR) : "", moi = this, avant = STATE.requests.length;
    var envoyer = function () { avant = STATE.requests.length; _su.call(moi); if (STATE.requests.length > avant) mesDemandes(); };
    if (!o || !confirm("Le " + n + " est un numéro " + o + ". Envoyer la demande côté " + o + " ?\n\n(Annuler : la garder côté " + OPERATEUR + ".)")) return envoyer();
    FlotteSpaces.switchSpace(o === "Orange" ? "orange_mobile" : "mtn_mobile").then(function () { if (OPERATEUR === o) { showView("rh"); envoyer(); } });
  };

  window.Fiches = { demande: demande, sortie: sortie, autreOp: autreOp, derniere: function () { var r = STATE.requests[STATE.requests.length - 1]; if (r) demande(r); else showToast("Demande introuvable", "warn"); } };
})();
