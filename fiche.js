// ════════════════════════════════════════════════════════════════
//  Flotte mobile : toucher une ligne ouvre sa fiche d'attribution
//  (aperçu avant impression), avec « Modifier » pour l'administrateur.
//  Les boutons de la ligne gardent leur rôle.
// ════════════════════════════════════════════════════════════════
(function () {
  var OUVRIR = '[onclick^="openEditModal"],[onclick^="openPrintFromRow"]';
  ["main-tbody", "missing-tbody"].forEach(function (id) {
    var tb = document.getElementById(id); if (!tb) return;
    tb.addEventListener("click", function (e) {
      if (e.target.closest("button,a,input,select,label")) return;
      if (String(window.getSelection())) return; // texte en cours de sélection (copie d'un numéro)
      var tr = e.target.closest("tr"), b = tr && tr.querySelector(OUVRIR);
      var u = b && parseInt((b.getAttribute("onclick").match(/\((\d+)/) || [])[1], 10);
      if (u) openPrintFromRow(u);
    });
  });

  // ── Bouton « Modifier » de la fiche ──
  window.modifierDepuisFiche = function () { var u = PRINT_UID; if (!u) return; closePrintModal(); openEditModal(u); };
  var _opm = openPrintModal; openPrintModal = function () {
    _opm.apply(this, arguments);
    var adm = STATE.auth && STATE.auth.role === "admin";
    document.getElementById("btn-fiche-modifier").style.display = adm ? "" : "none";
  };

  var s = document.createElement("style");
  s.textContent = ".ac-niveau{padding:8px 14px 4px;font-size:11px;font-weight:700;color:var(--muted);background:var(--card-bg);position:sticky;top:0}" +
    "#main-tbody tr:has(button),#missing-tbody tr:has(button){cursor:pointer}" +
    "@media(hover:hover){#main-tbody tr:has(button):hover td,#missing-tbody tr:has(button):hover td{background:var(--s2)}}";
  document.head.appendChild(s);

  // Une dotation hors liste (ex. 12 500) reste affichée, sinon l'enregistrement l'effacerait
  var _oe = openEditModal; openEditModal = function (u) {
    var r = STATE.records.find(function (x) { return x._uid === u; }), sel = document.getElementById("edit-dotation"), d = r && String(r.dotation || "");
    if (d && !Array.prototype.some.call(sel.options, function (o) { return o.value === d; })) sel.add(new Option(d, d));
    _oe.apply(this, arguments); catAuto();
  };
  // Catégorie : « Automatique » montre ce que donne la fonction en cours de saisie
  function catAuto() {
    var f = document.getElementById("edit-fonction").value;
    document.getElementById("edit-categorie").options[0].text = "Automatique : " + niveauFonction(isMissing(f) ? "" : f);
  }
  document.getElementById("edit-fonction").addEventListener("input", catAuto);
  var _as = acSelect; acSelect = function (id) { _as.apply(this, arguments); if (id === "edit-fonction") catAuto(); };

  // ── Menu ⋮ : la suppression est rangée ici pour éviter les clics par erreur ──
  var menu = null;
  function fermer() { if (menu) { menu.remove(); menu = null; } }
  window.menuLigne = function (btn, u) {
    var deja = menu && menu.dataset.u === String(u); fermer(); if (deja) return;
    menu = document.createElement("div"); menu.dataset.u = u; menu.setAttribute("role", "menu");
    menu.style.cssText = "position:fixed;z-index:500;background:var(--card-bg);border:1px solid var(--brd);border-radius:10px;padding:6px;box-shadow:0 8px 24px rgba(0,0,0,.18)";
    var b = document.createElement("button"); b.type = "button"; b.className = "btn btn-dark"; b.setAttribute("role", "menuitem");
    b.style.cssText = "color:var(--red);border:0;padding:10px 14px;white-space:nowrap"; b.textContent = "🗑️ Supprimer ce numéro";
    b.onclick = function () { fermer(); deleteRow(u); };
    menu.appendChild(b); document.body.appendChild(menu);
    var r = btn.getBoundingClientRect(), h = menu.offsetHeight;
    menu.style.left = Math.max(8, r.right - menu.offsetWidth) + "px";
    menu.style.top = (r.bottom + h + 8 > innerHeight ? r.top - h - 4 : r.bottom + 4) + "px";
  };
  document.addEventListener("click", function (e) { if (menu && !menu.contains(e.target) && !e.target.closest('[onclick^="menuLigne"]')) fermer(); }, true);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") fermer(); });
  window.addEventListener("scroll", fermer, true);

  // ── Listes de choix (société, fonction, zone…) ──
  function plat(v) { return String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/Œ/g, "OE").replace(/\s+/g, " ").trim(); }
  // Les six niveaux de fonctions. La première règle qui correspond l'emporte.
  var NIVEAUX = ["Holding", "Comité exécutif", "Comité de direction", "Responsables agents de maîtrise", "Agents de maîtrise", "Ouvriers", "À classer"];
  // Le métier de la personne passe avant le titre de celui qu'elle sert : « Chauffeur du PDG » est un ouvrier.
  function niveau(f) {
    var k = plat(f).replace(/’/g, "'");
    if (!/[A-Z]{2}/.test(k)) return 6;
    if (/^SECRETAIRE GENERAL/.test(k)) return 1;
    if (/^CHEF(FE)? D ?'? ?EQUIPE|^CHEF EQUIPE/.test(k)) return 4;
    var chef = /^(RESPONS|RESP\b|RRH|RAF\b|CHEF|COND\w+ (DE |DES )?TRAV|SUPERVIS|COORD|INGENIEUR|MANAGER)/.test(k);
    if (/^(ASS|SECRETAIRE|CHARGE|ADJOINTE? AU)/.test(k) || (!chef && /\b(ASSISTANTE?|SECRETAIRE)\b/.test(k))) return 4;
    if (!chef && /\b(CHAUFFEUR|COURSIER|CUISINI\w+|GARDE|GARDIEN\w*|VIGILE|JARDINIER|MAJORDOME|NOUNOU|MENAGE|MENAGERE|SERVEU\w+|INTENDANTE?)\b/.test(k)) return 5;
    if (/^(OUVRIER|MANOEUVRE|MACON|FERRAILLEUR|COFFREUR|SOUDEUR|MECANICIEN|ELECTRICIEN|PLOMBIER|PEINTRE|CONDUCTEUR D.?ENGIN|MAGASIN|POINTEUR|AGENT D.?ENTRETIEN|POMPISTE|OPERATEUR|AIDE\b)/.test(k)) return 5;
    if (chef) return 3;
    if (/\b(PDG|PCA|PRESIDENTE?|HOLDING)\b/.test(k)) return 0;
    if (/\b(DG|DGA|SG|DEX)\b|\bDIRECT(EUR|RICE) (GENERAL|EXECUTI)/.test(k)) return 1;
    if (/^DIRECT(EUR|RICE)|\b(DAF|DAAF|DRH|DSI|DP)\b/.test(k)) return 2;
    if (/\bRESPONSABLES?\b|\bRESP\b|\bCHEF(FE)? DE PROJET/.test(k) && !/ADJOINTE? AU/.test(k)) return 3;
    // Métiers de bureau, de contrôle et techniques : par leur nom, ou par la forme du premier mot (…ien, …eur, …iste, …ier)
    if (/^(COMPTAB|AGENT\b|COMMIS\b|ARCHI|REFER[AE]NT|MAITRE\b|COLLECT|CONSULTANT|ERP\b|RELAIS\b|HRBP|TALENT|CDG\b|ACD\b|FINANCE|GESTION|SUIVI\b|RECEPTION|REMISE DE CHEQUE|EMETTEUR|PROJECT MANAG|TECHNIC|INFORMATI|CONTROL|GEOMETRE|TOPOGRAPHE)/.test(k)) return 4;
    if (/^\w+(IENNE|IEN|EUR|EUSE|RICE|ISTE|IERE?|AIRE)\b/.test(k)) return 4;
    return 6; // vide ou incompréhensible : on ne devine pas
  }
  window.niveauFonction = function (f) { return NIVEAUX[niveau(f)]; };
  // Métiers de terrain toujours proposés, même si personne ne les porte encore
  var TERRAIN = ["Ouvrier", "Manœuvre", "Maçon", "Ferrailleur", "Coffreur", "Soudeur", "Mécanicien", "Électricien", "Plombier", "Peintre",
    "Conducteur d'engins", "Chauffeur", "Magasinier", "Pointeur", "Gardien", "Agent d'entretien"];
  // Fonctions : par niveau, les plus courantes d'abord, une seule fois chacune malgré les majuscules et les accents
  var _gu = getUnique; getUnique = function (champ) {
    if (champ !== "fonction") return _gu.apply(this, arguments);
    var g = {};
    STATE.records.forEach(function (r) {
      var v = String(r.fonction || "").trim(); if (!v || isMissing(v)) return;
      var k = plat(v), e = g[k] = g[k] || { n: 0, v: {} }; e.n++; e.v[v] = (e.v[v] || 0) + 1;
    });
    TERRAIN.forEach(function (v) { var k = plat(v); if (!g[k]) { g[k] = { n: 0, v: {} }; g[k].v[v] = 1; } });
    return Object.keys(g).sort(function (a, b) { return niveau(a) - niveau(b) || (b === "OUVRIER") - (a === "OUVRIER") || g[b].n - g[a].n || a.localeCompare(b); }).map(function (k) {
      var e = g[k].v; return Object.keys(e).sort(function (a, b) { return e[b] - e[a]; })[0];
    });
  };
  function liste(inputId, ddId, choix) {
    var dd = document.getElementById(ddId); if (!dd) return;
    dd.innerHTML = "";
    var titres = /-fonction$/.test(inputId), avant = null;
    choix.forEach(function (v) {
      if (titres && niveau(v) !== avant) {
        avant = niveau(v);
        var t = document.createElement("div"); t.className = "ac-niveau"; t.textContent = NIVEAUX[avant];
        t.onmousedown = function (e) { e.preventDefault(); }; dd.appendChild(t);
      }
      var d = document.createElement("div"); d.className = "ac-item"; d.textContent = v;
      d.onmousedown = function () { acSelect(inputId, ddId, v); };
      dd.appendChild(d);
    });
    dd.classList.toggle("open", choix.length > 0); dd.scrollTop = 0;
  }
  acFilter = function (inputId, ddId, choix) {
    var q = plat(document.getElementById(inputId).value);
    liste(inputId, ddId, (q ? choix.filter(function (v) { return plat(v).indexOf(q) >= 0; }) : choix).slice(0, 60));
  };
  // À l'ouverture, toute la liste est proposée, même si le champ est déjà rempli, pour pouvoir changer
  acOpen = function (ddId, inputId, choix) {
    closeAllDropdowns();
    if (!/-(societe|fonction|zone)$/.test(inputId)) return acFilter(inputId, ddId, choix);
    document.getElementById(inputId).select();
    liste(inputId, ddId, choix);
  };
})();
