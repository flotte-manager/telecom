// ════════════════════════════════════════════════════════════════
//  Flotte mobile : toucher une ligne ouvre sa fiche en lecture,
//  avec un bouton « Modifier » (administrateur) et « Imprimer ».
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
      if (u) voir(u);
    });
  });

  // ── Fiche en lecture ──
  var CHAMPS = [["msisdn", "Numéro"], ["dotation", "Dotation"], ["nom", "Nom & prénoms"], ["fonction", "Fonction"], ["societe", "Société"],
    ["zone", "Zone / chantier"], ["mtrl", "Code MTRL"], ["imsi", "IMSI"], ["remarques", "Remarques"]];
  function voir(u) {
    var r = STATE.records.find(function (x) { return x._uid === u; }); if (!r) return;
    var adm = STATE.auth && STATE.auth.role === "admin", bg = document.createElement("div");
    bg.className = "modal-bg open"; bg.id = "voir-fiche";
    bg.innerHTML = '<div class="modal" role="dialog" aria-label="Fiche du numéro" style="max-width:520px"><div class="modal-header"><div class="modal-title">Fiche du numéro</div><button class="btn btn-dark btn-sm" data-v="fermer" aria-label="Fermer">✕</button></div>' +
      '<div class="vf-l">' + CHAMPS.map(function (c) {
        var v = r[c[0]], vide = c[0] === "nom" ? isMissingNom(v) : isMissing(v);
        if (c[0] === "remarques" && vide) return "";
        return '<div class="vf' + (c[0] === "remarques" ? " tout" : "") + '"><div class="lbl">' + esc(c[1]) + '</div><div class="vf-v' + (vide ? " vide" : "") + '">' +
          (vide ? "Non renseigné" : esc(c[0] === "dotation" ? fmt(v) + " FCFA" : v)) + "</div></div>";
      }).join("") + '</div><div style="display:flex;gap:8px;margin-top:18px">' +
      (adm ? '<button class="btn btn-yellow" style="flex:1;padding:12px" data-v="modifier">✏️ Modifier</button>' : "") +
      '<button class="btn btn-dark" style="flex:1;padding:12px" data-v="imprimer">🖨️ Imprimer</button></div></div>';
    function fin() { bg.remove(); document.removeEventListener("keydown", echap); }
    function echap(e) { if (e.key === "Escape") fin(); }
    bg.addEventListener("click", function (e) {
      var b = e.target.closest("[data-v]"), a = b && b.dataset.v;
      if (!b && e.target !== bg) return;
      fin();
      if (a === "modifier") openEditModal(u);
      if (a === "imprimer") openPrintFromRow(u);
    });
    document.addEventListener("keydown", echap);
    document.body.appendChild(bg);
  }

  var s = document.createElement("style");
  s.textContent = ".vf-l{display:grid;grid-template-columns:1fr 1fr;gap:14px 18px}.vf{min-width:0}.vf.tout{grid-column:1/-1}.vf-v{font-size:15px;font-weight:600;color:var(--text);overflow-wrap:anywhere;margin-top:2px}.vf-v.vide{color:var(--red);font-weight:500}" +
    "#main-tbody tr:has(button),#missing-tbody tr:has(button){cursor:pointer}" +
    "@media(hover:hover){#main-tbody tr:has(button):hover td,#missing-tbody tr:has(button):hover td{background:var(--s2)}}";
  document.head.appendChild(s);

  // Une dotation hors liste (ex. 12 500) reste affichée, sinon l'enregistrement l'effacerait
  var _oe = openEditModal; openEditModal = function (u) {
    var r = STATE.records.find(function (x) { return x._uid === u; }), sel = document.getElementById("edit-dotation"), d = r && String(r.dotation || "");
    if (d && !Array.prototype.some.call(sel.options, function (o) { return o.value === d; })) sel.add(new Option(d, d));
    return _oe.apply(this, arguments);
  };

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
  // Fonctions : les plus courantes d'abord, une seule fois chacune malgré les majuscules et les accents
  // Métiers de terrain, toujours proposés juste après les 10 fonctions les plus courantes
  var TERRAIN = ["Ouvrier", "Manœuvre", "Maçon", "Ferrailleur", "Coffreur", "Soudeur", "Mécanicien", "Électricien", "Plombier", "Peintre",
    "Conducteur d'engins", "Chauffeur", "Magasinier", "Pointeur", "Gardien", "Agent d'entretien"];
  var _gu = getUnique; getUnique = function (champ) {
    if (champ !== "fonction") return _gu.apply(this, arguments);
    var g = {};
    STATE.records.forEach(function (r) {
      var v = String(r.fonction || "").trim(); if (!v || isMissing(v)) return;
      var k = plat(v), e = g[k] = g[k] || { n: 0, v: {} }; e.n++; e.v[v] = (e.v[v] || 0) + 1;
    });
    var ordre = Object.keys(g).sort(function (a, b) { return g[b].n - g[a].n || a.localeCompare(b); });
    var tete = ordre.slice(0, 10), base = TERRAIN.map(plat).filter(function (k) { return tete.indexOf(k) < 0; });
    TERRAIN.forEach(function (v) { var k = plat(v); if (!g[k]) { g[k] = { n: 0, v: {} }; g[k].v[v] = 1; } });
    return tete.concat(base, ordre.slice(10).filter(function (k) { return base.indexOf(k) < 0; })).map(function (k) {
      var e = g[k].v; return Object.keys(e).sort(function (a, b) { return e[b] - e[a]; })[0];
    });
  };
  function liste(inputId, ddId, choix) {
    var dd = document.getElementById(ddId); if (!dd) return;
    dd.innerHTML = "";
    choix.forEach(function (v) {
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
