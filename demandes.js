// ═══════════════════════════════════════════════════════════════════
//  Demandes RH : l'admin peut changer la dotation avant d'approuver.
//  (Ajout d'un numéro ou changement de dotation demandé par un RH.)
// ═══════════════════════════════════════════════════════════════════
(function () {
  var DOTS = [2500, 3000, 5000, 7500, 10000, 15000, 20000, 25000, 30000, 40000, 50000];
  var fmtF = function (n) { n = parseInt(n, 10); return isNaN(n) ? "—" : n.toLocaleString("fr-FR") + " FCFA"; };
  var escH = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

  function canEdit(req) { return req && (req.action === "AJOUT" || req.action === "DOTATION"); }

  window.editRequestDotation = function (reqUid, ctx) {
    var req = ctx ? ctx.req : STATE.requests.find(function (r) { return r._uid === reqUid; });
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
      if (ctx) req = Object.assign({}, req);   // autre opérateur : on n'affiche le changement qu'une fois enregistré
      req.dotation = String(chosen);
      var note = "Dotation modifiée par l'admin : " + fmtF(before) + " → " + fmtF(chosen);
      req.motif = (req.motif ? req.motif + " · " : "") + note;
      if (ctx) { close(); ctx.save(req).then(function (r) { if (r) showToast("Dotation mise à jour : " + fmtF(chosen)); }); return; }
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

// ═══════════════════════════════════════════════════════════════════
//  L'admin peut aussi faire une demande (onglet « Nouvelle demande »),
//  comme un RH, pour n'importe quelle société.
// ═══════════════════════════════════════════════════════════════════
(function () {
  function isAdm() { return STATE.auth && STATE.auth.role === "admin"; }

  // Liste des sociétés du formulaire : toutes pour l'admin, les siennes pour un RH
  function fillSocietes() {
    var sel = document.getElementById("rh-societe");
    if (!sel || !STATE.auth) return;
    var list = isAdm() ? SOCIETES : (STATE.auth.companies && STATE.auth.companies.length ? STATE.auth.companies : [STATE.auth.company]).filter(Boolean);
    if (!list.length) return;
    var cur = sel.value;
    sel.innerHTML = (isAdm() ? '<option value="">— Choisir —</option>' : "") +
      list.map(function (c) { return "<option" + (c === cur ? " selected" : "") + ">" + String(c).replace(/[&<>"]/g, function (x) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[x]; }) + "</option>"; }).join("");
    var sub = document.getElementById("rh-submitter");
    if (sub && isAdm()) sub.textContent = STATE.auth.name + " — Admin";
  }
  var _sa = startApp;
  startApp = function () { _sa.apply(this, arguments); fillSocietes(); };
  var _sv = showView;
  showView = function (v) { _sv.apply(this, arguments); if (v === "rh") fillSocietes(); };

  // Pour l'admin, l'enregistrement passe par la synchronisation habituelle
  // (évite un double envoi) et la demande est marquée « Admin ».
  var _submit = submitRH;
  submitRH = function () {
    if (!isAdm()) return _submit.apply(this, arguments);
    var msisdn = normMsisdn(document.getElementById("rh-msisdn").value.trim());
    if (!msisdn) { showToast("MSISDN obligatoire", "warn"); return; }
    var soc = document.getElementById("rh-societe").value;
    if (!soc) { showToast("Choisissez la société", "warn"); return; }
    var val = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ""; };
    STATE.requests.push({
      _uid: uid(), date: fmtNow(), action: STATE.rhAction, msisdn: msisdn,
      dotation: document.getElementById("rh-dotation").value,
      nom: val("rh-nom"), fonction: val("rh-fonction"), societe: soc, zone: val("rh-zone"),
      imsi: val("rh-imsi"), motif: val("rh-motif"),
      rh_name: STATE.auth.name, rh_company: "Admin",
      status: STATE.rhAction === "AJOUT" ? "PENDING_FACTURE" : "PENDING"
    });
    saveAll(); updateStats(); buildNav();
    showToast("✅ Demande enregistrée");
    document.getElementById("rh-sent-box").style.display = "block";
    document.getElementById("rh-form-box").style.display = "none";
  };

  // Import multiple par l'admin : sociétés du fichier conservées, marqué « Admin »
  if (typeof submitRHDemandes === "function") {
    var _multi = submitRHDemandes;
    submitRHDemandes = function () {
      var before = STATE.requests.length;
      var r = _multi.apply(this, arguments);
      if (isAdm()) {
        STATE.requests.slice(before).forEach(function (q) { q.rh_company = "Admin"; });
        saveAll();
      }
      return r;
    };
  }
})();

// ═══════════════════════════════════════════════════════════════════
//  Retrait / Dotation : choisir le numéro dans une liste qui se filtre
//  en tapant un numéro ou un nom (seulement les lignes visibles par
//  l'utilisateur : sa société pour un RH, tout pour l'admin).
// ═══════════════════════════════════════════════════════════════════
(function () {
  var picked = null;
  var esc3 = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var digits = function (s) { return String(s || "").replace(/\D/g, ""); };
  function choosing() { return STATE.rhAction === "RETRAIT" || STATE.rhAction === "DOTATION" || STATE.rhAction === "REMPLACEMENT"; }

  function setup() {
    var inp = document.getElementById("rh-msisdn");
    if (!inp || inp.dataset.pick) return;
    inp.dataset.pick = 1; inp.setAttribute("autocomplete", "off");
    var wrap = inp.parentNode; wrap.style.position = "relative";
    var list = document.createElement("div"); list.id = "rh-pick-list"; list.className = "pick-list"; list.style.display = "none";
    var info = document.createElement("div"); info.id = "rh-pick-info"; info.className = "pick-info"; info.style.display = "none";
    wrap.appendChild(list); wrap.appendChild(info);

    function show() {
      if (!choosing()) { list.style.display = "none"; return; }
      var q = inp.value.trim().toLowerCase(), qd = digits(q);
      var rows = STATE.records.filter(function (r) {
        if (!q) return true;
        return (qd.length >= 2 && digits(r.msisdn).indexOf(qd) >= 0) ||
               String(r.nom || "").toLowerCase().indexOf(q) >= 0 ||
               String(r.fonction || "").toLowerCase().indexOf(q) >= 0;
      });
      rows.sort(function (a, b) { return String(a.nom || "").localeCompare(String(b.nom || "")); });
      var shown = rows.slice(0, 60);
      list.innerHTML = shown.length ? shown.map(function (r, i) {
        return '<div class="pick-item" data-i="' + i + '"><div><b>' + (esc3(r.nom) || "<i>Sans nom</i>") + '</b><span>' + esc3(r.fonction || "") + (r.societe ? " · " + esc3(r.societe) : "") + "</span></div>" +
          '<div class="pick-r"><span class="mono">' + esc3(r.msisdn) + "</span><span>" + (r.dotation ? parseInt(r.dotation, 10).toLocaleString("fr-FR") + " F" : "") + "</span></div></div>";
      }).join("") + (rows.length > shown.length ? '<div class="pick-more">' + (rows.length - shown.length) + " autres — précisez la recherche</div>" : "")
        : '<div class="pick-more">Aucun numéro trouvé</div>';
      list.style.display = "block";
      list.querySelectorAll(".pick-item").forEach(function (el) {
        el.onmousedown = function (e) { e.preventDefault(); choose(shown[+el.dataset.i]); };
      });
    }
    function choose(r) {
      picked = r; inp.value = r.msisdn; list.style.display = "none";
      info.innerHTML = "✓ <b>" + esc3(r.nom || "Sans nom") + "</b> · " + esc3(r.fonction || "") + (r.societe ? " · " + esc3(r.societe) : "") +
        (r.dotation ? " · dotation actuelle <b>" + parseInt(r.dotation, 10).toLocaleString("fr-FR") + " FCFA</b>" : "");
      info.style.display = "block";
    }
    inp.placeholder = "Tapez un numéro ou un nom…";
    inp.addEventListener("focus", show);
    inp.addEventListener("input", function () { picked = null; info.style.display = "none"; show(); });
    inp.addEventListener("blur", function () { setTimeout(function () { list.style.display = "none"; }, 150); });
    inp.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && list.style.display === "block") {
        var first = list.querySelector(".pick-item"); if (first) { e.preventDefault(); first.dispatchEvent(new MouseEvent("mousedown")); }
      }
    });
  }

  // Placeholder selon le type de demande
  var _sel = selectRHAction;
  selectRHAction = function (action) {
    _sel.apply(this, arguments); setup();
    var inp = document.getElementById("rh-msisdn"), info = document.getElementById("rh-pick-info");
    if (inp) inp.placeholder = action === "AJOUT" ? "07XXXXXXXX" : "Tapez un numéro ou un nom…";
    if (info && action === "AJOUT") info.style.display = "none";
    picked = null;
  };

  // À l'envoi d'un retrait / dotation : compléter avec la fiche du numéro
  var _sub = submitRH;
  submitRH = function () {
    if (choosing()) {
      var m = normMsisdn(document.getElementById("rh-msisdn").value.trim());
      var r = picked && normMsisdn(picked.msisdn) === m ? picked : STATE.records.find(function (x) { return normMsisdn(x.msisdn) === m; });
      if (!r) { showToast("Choisissez un numéro dans la liste", "warn"); return; }
      var put = function (id, v) { var e = document.getElementById(id); if (e && !e.value.trim()) e.value = v || ""; };
      put("rh-nom", r.nom); put("rh-fonction", r.fonction); put("rh-zone", r.zone);
      if (STATE.rhAction === "REMPLACEMENT") { // la nouvelle SIM sera choisie dans le stock ; la dotation ne change pas
        document.getElementById("rh-imsi").value = "";
        var d = document.getElementById("rh-dotation"), v = String(r.dotation || "");
        if (![].some.call(d.options, function (o) { return o.value === v; })) d.add(new Option(v, v)); d.value = v;
        var mo = document.getElementById("rh-motif"); if (!mo.value.trim()) mo.value = "Puce perdue";
      } else put("rh-imsi", r.imsi);
      var s = document.getElementById("rh-societe");
      if (s && r.societe) { if (![].some.call(s.options, function (o) { return o.value === r.societe; })) s.add(new Option(r.societe, r.societe)); s.value = r.societe; }
    }
    var out = _sub.apply(this, arguments);
    picked = null; var info = document.getElementById("rh-pick-info"); if (info) info.style.display = "none";
    return out;
  };

  var _sv2 = showView;
  showView = function (v) { _sv2.apply(this, arguments); if (v === "rh") setup(); };
})();
