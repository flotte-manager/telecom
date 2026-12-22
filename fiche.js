// ════════════════════════════════════════════════════════════════
//  Flotte mobile : toucher une ligne ouvre sa fiche
//  (administrateur : fiche à modifier ; RH : fiche à consulter).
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
      if (b) b.click();
    });
  });
  var s = document.createElement("style");
  s.textContent = "#main-tbody tr:has(button),#missing-tbody tr:has(button){cursor:pointer}" +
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
})();
