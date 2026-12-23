// ════════════════════════════════════════════════════════════
//  À l'import d'une facture mobile (MTN ou Orange), les demandes que la facture confirme
//  sont appliquées d'un seul clic, puis sortent de la liste :
//  • ajout    : le numéro est sur la facture → il entre dans la base
//  • dotation : la facture porte la dotation demandée → la base est mise à jour
//  • retrait  : le numéro n'est plus sur la facture → il part aux archives
//  Une demande faite après la période facturée n'est jamais confirmée par cette facture.
// ════════════════════════════════════════════════════════════
(function () {
  var FIN = null, VUE = null;   // fin de la période facturée ; facture déjà rapprochée
  function jour(s) { var m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(s || ""); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; }
  function n(v) { return parseInt(String(v || "").replace(/\D/g, ""), 10) || 0; }
  function s(k) { return k > 1 ? "s" : ""; }

  // Période écrite sur les premières pages : « du 01/11/2026 au 30/11/2026 », « du 01/10 au 31/10/2026 »
  function finPeriode(t) {
    var m = /\d{2}\/\d{2}(?:\/\d{4})?\s*(?:au|-|–)\s*(\d{2}\/\d{2}\/\d{4})/i.exec(t.replace(/[\s\u00a0\u202f]+/g, " ")); return m ? jour(m[1]) : null;
  }
  var _pdf = loadFacturePDF;
  loadFacturePDF = async function (file) {
    FIN = null; VUE = null;
    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      var pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
      for (var p = 1; p <= Math.min(5, pdf.numPages) && !FIN; p++) FIN = finPeriode((await (await pdf.getPage(p)).getTextContent()).items.map(function (i) { return i.str; }).join(" "));
      pdf.destroy();
    } catch (e) { console.warn("période facture", e); }
    return _pdf.apply(this, arguments);
  };

  var _fic = loadFactureFile;
  loadFactureFile = function () { FIN = null; VUE = null; return _fic.apply(this, arguments); };   // Excel : période inconnue

  function rapprocher(fact, base, demandes, fin) {
    var f = new Map(fact.map(function (r) { return [k9(r.msisdn), r]; })), b = new Map(base.map(function (r) { return [k9(r.msisdn), r]; }));
    // Un numéro absent ne prouve un retrait que si la facture a été lue en entier
    var communs = 0; b.forEach(function (_, k) { if (f.has(k)) communs++; });
    var complete = b.size > 0 && communs >= b.size * .7, res = { ajouts: [], dotations: [], retraits: [], recentes: 0 };
    demandes.forEach(function (d) {
      if (["AJOUT", "DOTATION", "RETRAIT"].indexOf(d.action) < 0 || k9(d.msisdn).length < 9) return;
      var x = f.get(k9(d.msisdn)), quand = jour(d.date);
      var ok = d.action === "AJOUT" ? !!x : d.action === "DOTATION" ? !!x && n(d.dotation) > 0 && Math.abs(n(x.dotation) - n(d.dotation)) <= 1 && b.has(k9(d.msisdn)) : !x && complete;
      if (!ok) return;
      if (fin && quand && quand > fin) { res.recentes++; return; }
      res[d.action === "AJOUT" ? "ajouts" : d.action === "DOTATION" ? "dotations" : "retraits"].push({ d: d, x: x, rec: b.get(k9(d.msisdn)) });
    });
    return res;
  }

  async function appliquer(c) {
    var motif = "Confirmé par la facture " + OPN() + (FIN ? " (période au " + FIN.toLocaleDateString("fr-FR") + ")" : "") , faites = [];
    if (c.retraits.length) {
      var l = c.retraits.filter(function (o) { return o.rec; }).map(function (o) { return o.rec.msisdn; });
      if (await archiveNumbers(l, "Demande de retrait – " + motif.charAt(0).toLowerCase() + motif.slice(1))) faites = faites.concat(c.retraits);
    }
    c.ajouts.forEach(function (o) {
      var d = o.d; faites.push(o);
      if (!o.rec) {
        STATE.records.push({ _uid: uid(), id: nextId(), msisdn: d.msisdn, nom: d.nom || "", fonction: d.fonction || "", dotation: o.x.dotation || d.dotation || "", societe: d.societe || "", zone: d.zone || "", mtrl: "", imsi: d.imsi || "",
          remarques: motif + (n(o.x.dotation) && n(d.dotation) && Math.abs(n(o.x.dotation) - n(d.dotation)) > 1 ? " – dotation demandée : " + n(d.dotation) : "") });
      }
      addJournalEntry({ type: "AJOUT", date: fmtNow(), msisdn: d.msisdn, nom: d.nom, fonction: d.fonction, dotation: o.x.dotation || d.dotation, societe: d.societe, zone: d.zone, imsi: d.imsi, motif: motif });
    });
    c.dotations.forEach(function (o) {
      faites.push(o); o.rec.dotation = String(n(o.d.dotation));
      addJournalEntry({ type: "DOTATION", date: fmtNow(), msisdn: o.rec.msisdn, nom: o.rec.nom, dotation: o.rec.dotation, societe: o.rec.societe, motif: motif });
    });
    var parties = new Set(faites.map(function (o) { return o.d; }));
    STATE.requests = STATE.requests.filter(function (r) { return !parties.has(r); });
    saveAll(); try { updateStats(); renderTable(); buildNav(); } catch (e) {}
    return faites.length;
  }

  var _cmp = runComparison;
  runComparison = async function () {
    _cmp.apply(this, arguments);
    if (!FACTURE_DATA || VUE === FACTURE_DATA || !STATE.requests.length) return;
    VUE = FACTURE_DATA;   // une seule proposition par facture
    var c = rapprocher(FACTURE_DATA, STATE.records, STATE.requests, FIN), t = c.ajouts.length + c.dotations.length + c.retraits.length;
    if (!t) { showToast("Aucune demande confirmée par cette facture" + (c.recentes ? " : " + c.recentes + " faite" + s(c.recentes) + " après la période facturée" : ""), "warn"); return; }
    var noms = function (l) { return l.slice(0, 8).map(function (o) { return "   " + o.d.msisdn + "  " + (o.d.nom || ""); }).join("\n") + (l.length > 8 ? "\n   … et " + (l.length - 8) + " autres" : "") + "\n"; };
    if (!confirm("La facture " + OPN() + (FIN ? " (période au " + FIN.toLocaleDateString("fr-FR") + ")" : "") + " confirme " + t + " demande" + s(t) + " sur " + STATE.requests.length + ".\n\n" +
      (c.ajouts.length ? c.ajouts.length + " ajout" + s(c.ajouts.length) + " dans la base :\n" + noms(c.ajouts) : "") +
      (c.dotations.length ? c.dotations.length + " dotation" + s(c.dotations.length) + " mise" + s(c.dotations.length) + " à jour :\n" + noms(c.dotations) : "") +
      (c.retraits.length ? c.retraits.length + " retrait" + s(c.retraits.length) + " vers les archives :\n" + noms(c.retraits) : "") +
      (FIN ? "" : "\nATTENTION : période non lue sur cette facture. Vérifie que c'est bien la dernière.\n") +
      "\nLes appliquer maintenant ?")) return;
    try {
      var k = await appliquer(c); runComparison();
      showToast("✅ " + k + " demande" + s(k) + " appliquée" + s(k) + " · " + STATE.requests.length + " en attente");
    } catch (e) { showToast("⚠️ Demandes non appliquées : " + e.message, "warn"); }
  };
  window._rapprocherDemandes = rapprocher; // pour les essais
})();
