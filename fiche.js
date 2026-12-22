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
})();
