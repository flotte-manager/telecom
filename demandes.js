// ═══════════════════════════════════════════════════════════════════
//  Demandes RH : l'admin peut changer la dotation avant d'approuver.
//  (Ajout d'un numéro ou changement de dotation demandé par un RH.)
// ═══════════════════════════════════════════════════════════════════
(function () {
  var DOTS = [2500, 3000, 5000, 7500, 10000, 15000, 20000, 25000, 30000, 40000, 50000];
  var fmtF = function (n) { n = parseInt(n, 10); return isNaN(n) ? "—" : n.toLocaleString("fr-FR") + " FCFA"; };
  var escH = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

  function canEdit(req) { return req && (req.action === "AJOUT" || req.action === "DOTATION"); }

  window.editRequestDotation = function (reqUid) {
    var req = STATE.requests.find(function (r) { return r._uid === reqUid; });
    if (!canEdit(req)) return;
    var old = document.getElementById("dot-modal"); if (old) old.remove();
    var cur = parseInt(req.dotation, 10) || "";
    var box = document.createElement("div");
    box.id = "dot-modal"; box.className = "modal-bg open";
    box.innerHTML =
      '<div class="modal" style="max-width:420px">' +
        '<div class="modal-header"><div><div class="modal-title">💰 Modifier la dotation</div>' +
        '<div style="font-size:12px;color:var(--muted);margin-top:3px">' + escH(req.nom || "") + " · " + escH(req.msisdn || "") + "</div></div>" +
        '<button class="btn btn-dark btn-sm" id="dot-x">✕</button></div>' +
        '<div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">Demandé par ' + escH(req.rh_name || "le RH") + " : <b style=\"color:var(--text)\">" + fmtF(req.dotation) + "</b></div>" +
        '<div class="dot-grid">' + DOTS.map(function (d) {
          return '<button type="button" class="dot-chip' + (d === cur ? " on" : "") + '" data-v="' + d + '">' + d.toLocaleString("fr-FR") + "</button>";
        }).join("") + "</div>" +
        '<div class="field" style="margin-top:12px"><div class="lbl">Autre montant (FCFA)</div>' +
        '<input type="number" id="dot-other" min="0" step="500" inputmode="numeric" placeholder="ex. 12500" value="' + (DOTS.indexOf(cur) < 0 ? cur : "") + '"></div>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">' +
        '<button class="btn btn-dark" id="dot-cancel">Annuler</button>' +
        '<button class="btn btn-green" id="dot-save">✓ Enregistrer</button></div>' +
      "</div>";
    document.body.appendChild(box);
    var chosen = cur, other = box.querySelector("#dot-other");
    box.querySelectorAll(".dot-chip").forEach(function (b) {
      b.onclick = function () {
        box.querySelectorAll(".dot-chip").forEach(function (x) { x.classList.remove("on"); });
        b.classList.add("on"); chosen = parseInt(b.dataset.v, 10); other.value = "";
      };
    });
    other.oninput = function () {
      box.querySelectorAll(".dot-chip").forEach(function (x) { x.classList.remove("on"); });
      chosen = parseInt(other.value, 10) || "";
    };
    var close = function () { box.remove(); };
    box.querySelector("#dot-x").onclick = close;
    box.querySelector("#dot-cancel").onclick = close;
    box.addEventListener("click", function (e) { if (e.target === box) close(); });
    box.querySelector("#dot-save").onclick = function () {
      if (!chosen || chosen <= 0) { showToast("Choisissez une dotation", "warn"); return; }
      var before = parseInt(req.dotation, 10) || 0;
      if (chosen === before) { close(); return; }
      req.dotation = String(chosen);
      var note = "Dotation modifiée par l'admin : " + fmtF(before) + " → " + fmtF(chosen);
      req.motif = (req.motif ? req.motif + " · " : "") + note;
      saveAll();
      close();
      renderPending();
      if (typeof PENDING_VIEW_MODE !== "undefined" && PENDING_VIEW_MODE === "table") renderPendingTable();
      showToast("Dotation mise à jour : " + fmtF(chosen));
    };
  };

  // Bouton « Modifier la dotation » sur chaque fiche de demande
  var _rp = renderPending;
  renderPending = function () {
    _rp.apply(this, arguments);
    document.querySelectorAll("#pending-list .req-card").forEach(function (card) {
      var b = card.querySelector('[onclick^="approveRequest("], [onclick^="forceApproveRequest("]');
      if (!b || card.querySelector(".dot-edit")) return;
      var id = parseInt((b.getAttribute("onclick").match(/\((\d+)\)/) || [])[1], 10);
      var req = STATE.requests.find(function (r) { return r._uid === id; });
      if (!canEdit(req)) return;
      var e = document.createElement("button");
      e.className = "btn btn-dark btn-sm dot-edit"; e.style.padding = "6px 14px";
      e.textContent = "✏️ Dotation";
      e.title = "Modifier la dotation avant d'approuver";
      e.onclick = function () { editRequestDotation(id); };
      b.parentNode.insertBefore(e, b);
    });
  };

  // Vue tableau : crayon à côté de la dotation
  if (typeof renderPendingTable === "function") {
    var _rpt = renderPendingTable;
    renderPendingTable = function () {
      _rpt.apply(this, arguments);
      document.querySelectorAll("#pending-table-body tr").forEach(function (tr) {
        var chk = tr.querySelector(".pending-chk"); if (!chk) return;
        var id = parseInt(chk.dataset.uid, 10);
        var req = STATE.requests.find(function (r) { return r._uid === id; });
        var td = tr.cells[4];
        if (!td || !canEdit(req) || td.querySelector(".dot-edit-sm")) return;
        var e = document.createElement("button");
        e.className = "dot-edit-sm"; e.textContent = "✏️"; e.title = "Modifier la dotation";
        e.onclick = function () { editRequestDotation(id); };
        td.appendChild(e);
      });
    };
  }
})();
