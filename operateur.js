// ════════════════════════════════════════════════════════════════
//  Flotte mobile Orange = mêmes fonctions que la flotte mobile MTN.
//  L'application d'origine sert aux deux opérateurs ; on change
//  seulement de tables (orange_flotte_*), de libellés et de lecteur
//  de facture PDF.
// ════════════════════════════════════════════════════════════════
(function () {
  // ── Cache local séparé par opérateur ──
  var _save = save, _load = load;
  function key(k) { return OPERATEUR === "Orange" && /^(records|requests|journal)$/.test(k) ? "orange_" + k : k; }
  save = function (k, v) { return _save(key(k), v); };
  load = function (k, d) { return _load(key(k), d); };

  // ── Changement d'opérateur ──
  var switching = null;
  window.setOperateur = function (op) {
    if (op === OPERATEUR) return switching || Promise.resolve();
    switching = (async function () {
      if (_pushTimer) { clearTimeout(_pushTimer); await cloudPush(); }
      while (_pushing) await new Promise(function (r) { setTimeout(r, 100); });
      if (_pushEchec) { await cloudPush(); if (_pushEchec) { switching = null; throw new Error("non enregistré"); } }
      stopRealtime();
      OPERATEUR = op;
      STATE.records = []; STATE.requests = []; STATE.journal = [];
      try { resetFacture(); } catch (e) {}
      FACT_ARCH = new Map();
      relabel();
      await cloudLoadAll();
      rerenderAll();
      startRealtime();
      relabel();
      switching = null;
    })();
    return switching;
  };

  // ── Libellés : « MTN » devient « Orange » dans l'application d'origine ──
  var ORIG = new WeakMap(), SKIP = "#space-bar, #space-main, #login-screen, .no-relabel, script, style";
  function fixNode(n) {
    var p = n.parentElement;
    if (!p || p.closest(SKIP)) return;
    if (!ORIG.has(n)) { if (n.nodeValue.indexOf("MTN") < 0) return; ORIG.set(n, n.nodeValue); }
    var o = ORIG.get(n), v = OPERATEUR === "Orange" ? o.replace(/MTN/g, "Orange") : o;
    if (n.nodeValue !== v) n.nodeValue = v;
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) return fixNode(root);
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) fixNode(n);
  }
  function relabel() {
    walk(document.getElementById("app-screen"));
    document.querySelectorAll("body > div:not(#app-screen):not(#login-screen)").forEach(walk);
    document.querySelectorAll("#app-screen input[placeholder]").forEach(function (i) {
      if (!i.dataset.ph0) { if (i.placeholder.indexOf("MTN") < 0) return; i.dataset.ph0 = i.placeholder; }
      i.placeholder = OPERATEUR === "Orange" ? i.dataset.ph0.replace(/MTN/g, "Orange") : i.dataset.ph0;
    });
  }
  window.relabelOperateur = relabel;
  new MutationObserver(function (muts) {
    muts.forEach(function (m) {
      if (m.type === "characterData") { if (!ORIG.has(m.target) || m.target.nodeValue !== (OPERATEUR === "Orange" ? ORIG.get(m.target).replace(/MTN/g, "Orange") : ORIG.get(m.target))) { ORIG.delete(m.target); fixNode(m.target); } }
      else m.addedNodes.forEach(walk);
    });
  }).observe(document.body, { childList: true, subtree: true, characterData: true });

  // Messages des boîtes de dialogue
  ["confirm", "alert", "prompt"].forEach(function (f) {
    var o = window[f].bind(window);
    window[f] = function (msg) {
      var a = Array.prototype.slice.call(arguments);
      if (OPERATEUR === "Orange" && typeof msg === "string") a[0] = msg.replace(/MTN/g, "Orange");
      return o.apply(null, a);
    };
  });

  // ── Facture PDF Orange ──
  var _origPDF = loadFacturePDF;
  loadFacturePDF = async function (file) {
    if (OPERATEUR !== "Orange") return _origPDF.apply(this, arguments);
    var nameEl = document.getElementById("facture-file-name"), lblEl = document.getElementById("facture-upload-label");
    nameEl.textContent = "⏳ Analyse de la facture Orange…"; nameEl.style.display = "block"; lblEl.style.display = "none";
    try {
      if (typeof pdfjsLib === "undefined") throw new Error("Lecteur PDF non chargé — vérifiez votre connexion internet.");
      pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      var pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise, pages = [];
      for (var p = 1; p <= pdf.numPages; p++) {
        var tc = await (await pdf.getPage(p)).getTextContent();
        var txt = tc.items.map(function (it) { return it.str; }).join(" ");
        if (/Annexe à la facture/.test(txt) && pages.some(function (t) { return /Total pour \d+ lignes/.test(t); })) break;
        pages.push(txt);
        if (p % 10 === 0) nameEl.textContent = "⏳ Lecture de la page " + p + " / " + pdf.numPages + "…";
      }
      var seen = {}, extracted = [];
      SpaceParsers.orange(pages, "mobile").forEach(function (r) {
        var ms = normMsisdn(r.numero);
        if (!/^0\d{9}$/.test(ms) || seen[ms]) return;
        seen[ms] = 1;
        extracted.push({ msisdn: ms, dotation: r.montant || "", nom: r.titulaire || "" });
      });
      if (!extracted.length) { showFactureError("Aucun numéro Orange trouvé dans ce PDF. Vérifiez qu'il s'agit bien de la facture de la flotte mobile Orange."); nameEl.style.display = "none"; lblEl.style.display = "block"; return; }
      FACTURE_DATA = extracted;
      nameEl.innerHTML = "✓ <strong>" + esc(file.name) + "</strong> — " + extracted.length + " numéros extraits du PDF" +
        '<br><small style="color:var(--dim);font-size:10px">Montants HT de la facture Orange · ' + pages.length + " page(s) analysée(s)</small>";
      var btn = document.getElementById("facture-compare-btn"); btn.disabled = false; btn.style.opacity = "1";
      runComparison();
    } catch (err) {
      showFactureError("Erreur lors de la lecture du PDF : " + err.message);
      nameEl.style.display = "none"; lblEl.style.display = "block";
    }
  };
})();
