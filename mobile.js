// ═══════════════════════════════════════════════════════════════════
//  Affichage téléphone : les tableaux deviennent des fiches lisibles.
//  Chaque cellule reçoit le titre de sa colonne (data-label) ; le CSS
//  (mobile.css) ne s'applique que sur les écrans ≤ 720 px.
// ═══════════════════════════════════════════════════════════════════
(function () {
  var SEL = ".tbl-wrap > table, .tbl-wrap-scroll > table";

  function labelTable(t) {
    var ths = t.tHead ? t.tHead.rows[t.tHead.rows.length - 1].cells : null;
    if (!ths || !ths.length) return;
    var names = Array.prototype.map.call(ths, function (th) {
      return (th.textContent || "").replace(/[↑↓↕⇅▲▼]/g, "").replace(/\s+/g, " ").trim();
    });
    t.classList.add("m-cards");
    Array.prototype.forEach.call(t.tBodies, function (tb) {
      Array.prototype.forEach.call(tb.rows, function (tr) {
        var i = 0;
        Array.prototype.forEach.call(tr.cells, function (td) {
          var span = td.colSpan || 1;
          if (span === 1 && !td.hasAttribute("data-label")) td.setAttribute("data-label", names[i] || "");
          i += span;
        });
      });
    });
  }
  function labelAll() { document.querySelectorAll(SEL).forEach(labelTable); }

  // Nom et rôle sous le titre (remplace le bloc de droite, trop large sur téléphone)
  function who() {
    var box = document.querySelector(".logo-box > div:last-child");
    if (!box || typeof STATE === "undefined" || !STATE || !STATE.auth) return;
    var el = document.getElementById("m-who");
    if (!el) { el = document.createElement("div"); el.id = "m-who"; box.appendChild(el); }
    var role = STATE.auth.role === "admin" ? "Admin" : STATE.auth.role === "gps" ? "Cellule de contrôle" : "RH";
    var soc = (STATE.auth.companies && STATE.auth.companies.length ? STATE.auth.companies.join(" + ") : STATE.auth.company) || "";
    var rest = " · " + role + (soc ? " · " + soc : "");
    if (el.dataset.v === (STATE.auth.name || "") + rest) return;   // rien à changer (évite une boucle)
    el.dataset.v = (STATE.auth.name || "") + rest;
    el.innerHTML = "<b></b>";
    el.firstChild.textContent = STATE.auth.name || "";
    el.appendChild(document.createTextNode(rest));
  }

  var pending = false;
  function schedule() {
    if (pending) return; pending = true;
    requestAnimationFrame(function () { pending = false; labelAll(); who(); });
  }
  function start() {
    schedule();
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
