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

  // Sur téléphone, la liste passe en premier : la recherche reste en haut de l'écran,
  // les autres filtres et boutons se replient derrière « Filtres ».
  var FILT_OPEN = false;
  function compactBars() {
    document.querySelectorAll("#view-db .filters, .sp-toolbar").forEach(function (bar) {
      var input = bar.querySelector("input[type=text], input[type=search]");
      if (!input) return;
      bar.classList.add("m-bar");
      if (window.matchMedia("(max-width:720px)").matches && !input.dataset.mph) {
        input.dataset.mph = 1; input.placeholder = "🔍 Nom, numéro, fonction, zone…";
      }
      bar.classList.toggle("m-open", FILT_OPEN);
      var b = bar.querySelector(".m-filt-btn");
      if (!b) {
        b = document.createElement("button");
        b.type = "button"; b.className = "btn btn-dark m-filt-btn";
        b.onclick = function () { FILT_OPEN = !FILT_OPEN; compactBars(); };
        input.insertAdjacentElement("afterend", b);
      }
      var sels = bar.querySelectorAll("select"), n = 0;
      sels.forEach(function (x) { if (x.value && x.value !== "ALL") n++; });
      var txt = (FILT_OPEN ? "✕ Fermer" : "Filtres") + (n && !FILT_OPEN ? " (" + n + ")" : "");
      if (b.textContent !== txt) b.textContent = txt;
      b.classList.toggle("on", n > 0);
    });
    // Bouton « + » flottant pour ajouter un numéro (admin, flotte mobile)
    var admin = typeof STATE !== "undefined" && STATE && STATE.auth && STATE.auth.role === "admin";
    var db = document.getElementById("view-db"), main = document.getElementById("main");
    var show = admin && db && db.classList.contains("active") && main && main.style.display !== "none";
    var fab = document.getElementById("m-fab");
    if (show && !fab) {
      fab = document.createElement("button"); fab.id = "m-fab"; fab.type = "button";
      fab.setAttribute("aria-label", "Ajouter un numéro"); fab.textContent = "+";
      fab.onclick = function () { showView("add"); window.scrollTo(0, 0); };
      document.body.appendChild(fab);
    } else if (!show && fab) fab.remove();
  }
  // Ombre sous la barre quand elle flotte au-dessus de la liste
  window.addEventListener("scroll", function () {
    document.querySelectorAll(".m-bar").forEach(function (bar) {
      var r = bar.getBoundingClientRect();
      bar.classList.toggle("m-stuck", r.top <= 0.5 && window.scrollY > 0);
    });
  }, { passive: true });
  document.addEventListener("change", function (e) { if (e.target.closest && e.target.closest(".m-bar")) compactBars(); });

  var pending = false;
  function schedule() {
    if (pending) return; pending = true;
    requestAnimationFrame(function () { pending = false; labelAll(); who(); compactBars(); });
  }
  function start() {
    schedule();
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
