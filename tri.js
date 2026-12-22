// ════════════════════════════════════════════════════════════════
//  Cliquer sur un titre de colonne range le tableau (Demandes et
//  Incomplets) : 1er clic croissant, 2e clic décroissant. Le choix
//  est gardé quand la liste se met à jour. (La base a déjà son tri.)
// ════════════════════════════════════════════════════════════════
(function () {
  function valeur(td) {
    var t = (td ? td.textContent : "").replace(/\s+/g, " ").replace(/✏️/g, "").trim();
    if (!t || /^[—–-]/.test(t)) return null;                                   // vide : toujours en bas
    var d = t.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\D+(\d{2}):(\d{2}))?/);
    if (d) return +(d[3] + d[2] + d[1] + (d[4] || "00") + (d[5] || "00"));
    var n = t.replace(/FCFA|F$/, "").replace(/\s/g, "");
    return /^\d+$/.test(n) ? +n : t;
  }
  function comparer(a, b, sens) {
    if (a === null || b === null) return (a === null) - (b === null);
    if (typeof a === "number" && typeof b === "number") return (a - b) * sens;
    return String(a).localeCompare(String(b), "fr", { sensitivity: "base", numeric: true }) * sens;
  }
  function installer(tbodyId) {
    var tb = document.getElementById(tbodyId); if (!tb) return function () {};
    var ths = Array.from(tb.closest("table").tHead.rows[0].cells), col = -1, sens = 1;
    function ranger() {
      ths.forEach(function (th, i) {
        var f = th.querySelector(".tri"); if (!f) return;
        f.textContent = i === col ? (sens > 0 ? "↑" : "↓") : "↕";
        th.setAttribute("aria-sort", i === col ? (sens > 0 ? "ascending" : "descending") : "none");
      });
      if (col < 0) return;
      Array.from(tb.rows).filter(function (r) { return r.cells.length > col; })
        .map(function (r) { return { r: r, v: valeur(r.cells[col]) }; })
        .sort(function (a, b) { return comparer(a.v, b.v, sens); })
        .forEach(function (x) { tb.appendChild(x.r); });
    }
    ths.forEach(function (th, i) {
      if (!th.textContent.trim() || /^actions?$/i.test(th.textContent.trim())) return;
      var f = document.createElement("span"); f.className = "tri"; f.setAttribute("aria-hidden", "true"); f.textContent = "↕";
      f.style.cssText = "margin-left:4px;opacity:.6"; th.appendChild(f);
      th.style.cursor = "pointer"; th.style.whiteSpace = "nowrap"; th.tabIndex = 0; th.title = "Ranger par cette colonne";
      th.onclick = function () { if (col === i) sens = -sens; else { col = i; sens = 1; } ranger(); tb.closest(".tbl-wrap").scrollTop = 0; };
      th.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); th.onclick(); } };
    });
    return ranger;
  }
  var rangerDemandes = installer("pending-table-body"), rangerIncomplets = installer("missing-tbody");
  var _rpt = renderPendingTable; renderPendingTable = function () { _rpt.apply(this, arguments); rangerDemandes(); };
  var _rm = renderMissing; renderMissing = function () { _rm.apply(this, arguments); rangerIncomplets(); };
})();
