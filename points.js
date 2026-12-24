// ════════════════════════════════════════════════════════════════
//  Points mensuels : fiches « budget » à faire signer par le DSI.
//  On dépose les factures PDF du mois (MTN, Orange, Canal…) ;
//  l'appli lit le n° de compte et le montant TTC de chaque facture,
//  remplit les fiches et les imprime (ou « Enregistrer en PDF »).
//  Une fois signées par le DSI, on y rattache le scan (PDF ou photo).
//  Réservé à l'administrateur. Montants et scans gardés en ligne
//  (flotte_config + espace privé « points »), copie locale sur ce poste.
// ════════════════════════════════════════════════════════════════
(function () {
  var MOIS = ["JANVIER", "FÉVRIER", "MARS", "AVRIL", "MAI", "JUIN", "JUILLET", "AOÛT", "SEPTEMBRE", "OCTOBRE", "NOVEMBRE", "DÉCEMBRE"];

  // ── Lecture d'une facture (texte des premières pages) ──
  var NUM = "(\\d{1,3}(?: \\d{3})*)";
  function toInt(s) { return parseInt(String(s || "").replace(/\D/g, ""), 10); }
  function parseInvoice(raw) {
    var t = String(raw || "").replace(/[\u00a0\u202f\u2009]/g, " ").replace(/\s+/g, " ");
    var r = { operateur: "", compte: "", ttc: null, periode: "", lignes: null };
    var m;
    if (/mtn\.ci|Mobile Telephone Network/i.test(t)) {
      r.operateur = "MTN";
      m = t.match(/N° de compte client\s*:\s*(\d+)/i) || t.match(/Numéro de compte\s*:\s*(\d+)/i);
      if (m) r.compte = m[1];
      m = t.match(new RegExp("Montant TTC " + NUM + " Situation")) || t.match(new RegExp("Facture de la période " + NUM + " Solde"));
      if (m) r.ttc = toInt(m[1]);
      m = t.match(/Période de facturation\s*:\s*(\d\d\/\d\d\/\d{4}) au (\d\d\/\d\d\/\d{4})/i);
      if (m) r.periode = m[1] + " au " + m[2];
    } else if (/orange/i.test(t) && /Compte client/i.test(t)) {
      r.operateur = "Orange";
      m = t.match(/N° Compte client\s*:\s*([\d.]+)/i);
      if (m) r.compte = m[1].replace(/\.+$/, "");
      m = t.match(new RegExp("Total TTC \\(2\\) " + NUM)) || t.match(new RegExp("Montant de la facture " + NUM)) || t.match(new RegExp("Montant Facture de la période : " + NUM));
      if (m) r.ttc = toInt(m[1]);
      m = t.match(/Période de facturation\s*:\s*du (\d\d\/\d\d) au (\d\d\/\d\d\/\d{4})/i);
      if (m) r.periode = m[1] + "/" + m[2].slice(-4) + " au " + m[2];
      m = t.match(/\((\d[\d ]*) lignes\)/);
      if (m) r.lignes = toInt(m[1]);
    } else if (/CANAL\s*\+\s*TELECOM|gva\.africa/i.test(t)) {
      // GVA / Canal+ Telecom : « NCC » du client (pas celui du vendeur), « PERIODE : SEPTEMBRE 2026 »
      r.operateur = "GVA";
      var vendeur = ((t.match(/Facture de vente N\S*\s*(\d{7} ?[A-Z])/i) || [])[1] || "1631165Y").replace(/ /g, "").toUpperCase(), re = /NCC\s*:\s*(\d{7} ?[A-Z])\b/gi;
      while ((m = re.exec(t))) { var ncc = m[1].replace(/ /g, "").toUpperCase(); if (ncc !== vendeur) r.compte = ncc; }
      var lu = function (nom) { var x = t.match(new RegExp(nom + "\\s*:?\\s*(\\d[\\d ]*\\d)", "i")); return x ? toInt(x[1]) : null; };
      var ht = lu("TOTAL HT"), tva = lu("TOTAL HT[\\s\\S]{0,60}?TVA"), l = [lu("TOTAL TTC"), lu("TOTAL A PAYER")].filter(function (x) { return x; });
      if (ht && tva) l.push(ht + tva);
      // Le montant retenu est celui que deux endroits de la facture confirment
      var sur = l.filter(function (x, i) { return l.indexOf(x) !== i; })[0];
      r.ttc = sur || l[0] || null; r.sur = !!sur;
      m = t.match(/P[ÉE]RIODE\s*:\s*([A-ZÀ-Ü]{3,9})\s+(20\d\d)/i);
      if (m) r.periode = m[1].toUpperCase() + " " + m[2];
    } else {
      // Autre fournisseur (Canal…) : on tente les libellés courants.
      r.operateur = /canal/i.test(t) ? "Canal" : "Autre";
      m = t.match(/(?:N°|Numéro de)\s*(?:compte|client|abonné)[^:\d]{0,20}:?\s*([A-Z0-9.\-]{4,})/i);
      if (m) r.compte = m[1].replace(/\.+$/, "");
      m = t.match(new RegExp("(?:Total TTC|Montant TTC|Net à payer|Total à payer)[^\\d]{0,25}" + NUM, "i"));
      if (m) r.ttc = toInt(m[1]);
      m = t.match(/(\d\d\/\d\d\/\d{4})\s*(?:au|à|-|–)\s*(\d\d\/\d\d\/\d{4})/i);
      if (m) r.periode = m[1] + " au " + m[2];
    }
    return r;
  }
  if (typeof module !== "undefined") { module.exports = { parseInvoice: parseInvoice }; return; }

  // ── Fiches par défaut (modèle des points de novembre 2026) ──
  function defaults() {
    return [
      { id: "mtn", titre: "BUDGET FLOTTE MOBILE / INTERNET {MOIS} {AN} (FACTURES {MOIS_FACT})",
        cols: ["SITE", "TYPE DE CONNEXION", "N°TEL ASSOCIÉ", "N°COMPTE", "MONTANT"], liste: [],
        rows: [
          { site: "FLOTTE MOBILE PRIVÉE MTN // PDG", type: "PUCE MOBILE", tel: "1 ligne", compte: "189576503" },
          { site: "FLOTTE BOX / FIBRE MTN // CHANTIER / PK 22", type: "PUCE MOBILE", tel: "35 lignes", compte: "186780916" },
          { site: "FLOTTE MOBILE GSM / 3G MTN", type: "PUCE MOBILE", tel: "1154 lignes", compte: "188041487" }
        ] },
      { id: "orange_mobile", titre: "BUDGET FLOTTE MOBILE / GPS ORANGE {MOIS} {AN} (FACTURES {MOIS_FACT})",
        cols: ["DÉSIGNATION", "TYPE", "N°TEL ASSOCIÉ", "N°COMPTE", "TTC"], liste: [],
        rows: [
          { site: "FLOTTE MOBILE", type: "PUCE MOBILE", tel: "51 lignes", compte: "5.57012" },
          { site: "FLOTTE SIM GPS (DATA TRACKING)", type: "PUCE MOBILE", tel: "2429 lignes", compte: "5.57012.128" }
        ] },
      { id: "orange_internet", titre: "BUDGET INTERNET ORANGE {MOIS} {AN}",
        cols: ["SITE", "TYPE DE CONNEXION", "N°TEL ASSOCIÉ", "N°COMPTE", "MONTANT"],
        liste: [
          ["PDG | FIBRE APPARTEMENT COCODY", "2722317608"], ["PDG | FIBRE APPARTEMENT PLATEAU", "2720270486"],
          ["PDG | FIBRE BUREAU SIÈGE 3ème étage", "2721537404"], ["PDG | FIBRE ASSINIE", "2721539078"],
          ["PDG | FIBRE MAISON MAMAN", "2721390128"], ["PDG | FIBRE MAISON 1", "2721391909"],
          ["PDG | FIBRE SIÈGE PLATEAU", "2720213131"], ["MARCORY | FIBRE BUREAU MEPROLIM ÉQUIPE NEW ERP", "2721523135"],
          ["MARCORY | FIBRE SERVEUR SAGE", "2721537411"], ["MARCORY | FIBRE CELLULE DE CONTRÔLE ext", "2720244178"],
          ["LSI ORANGE BACKUP", "LSIFO Backup 60M-379292"], ["BOX Internet WIMAX ASSINIE PDG", "2724346887"],
          ["BOX Internet WIMAX ASSINIE PDG", "2721326026"], ["BOX Internet WIMAX ASSINIE PDG", "2721521769"],
          ["MARCORY | FILIALE PORTEO COMMUNICATION", "2721591765"], ["MARCORY | FIBRE 1 SIÈGE PORTEO", "2721517199"],
          ["MARCORY | FIBRE EX TRIGONE", "2721521769"], ["MARCORY | FIBRE AXE DÉCO", "2721724968"],
          ["MARCORY | FIBRE SIÈGE PORTEO 2 (FTTH3)", "2721541850"], ["MARCORY | BACKUP BOX ORANGE (APPT PLATEAU)", "2724346887"],
          ["BWOOD (PROVISOIREMENT POUR CE MOIS)", "2721326026"], ["BWOOD (PROVISOIREMENT POUR CE MOIS)", "2721326981"],
          ["MARCORY | LIAISON DÉDIÉE SIÈGE PORTEO (back up) LSI", "SYTHD210153"], ["MARCORY | FIBRE SERVEUR COMPTA (FTTH4)", "2721597964"],
          ["MARCORY | TÉLÉPHONIE", "2720213131"], ["PLATEAU | TÉLÉPHONIE", "2721540303"]
        ],
        rows: [
          { site: "FTTH", type: "", tel: "", compte: "1.43491418" },
          { site: "BOX", type: "", tel: "", compte: "" },
          { site: "TÉLÉPHONE FIXE", type: "", tel: "", compte: "32155201" }
        ] },
      { id: "gva", titre: "BUDGET INTERNET GVA (CANAL BOX) {MOIS} {AN}",
        cols: ["SITE", "TYPE DE CONNEXION", "N°TEL ASSOCIÉ", "N°COMPTE", "MONTANT"], liste: [],
        rows: [ { site: "LSI CANAL BOX GVA {MOIS} {AN}", type: "LSI", tel: "1 ligne", compte: "1205787E" } ] }
    ];
  }

  // ── Stockage local ──
  function get(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var CFG = get("points_cfg_v1", null) || defaults();
  function saveCfg() { put("points_cfg_v1", CFG); put("points_cfg_t", Date.now()); pousser("points_cfg_v1", { t: get("points_cfg_t", 0), d: CFG }); }
  function curMonth() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
  var MONTH = get("points_month", null) || curMonth();
  function monthData() { return get("points_m_" + MONTH, { factures: {}, manuel: {} }); }
  function saveMonth(d, m) { m = m || MONTH; d.t = Date.now(); put("points_m_" + m, d); pousser("points_m_" + m, d); }

  // ── En ligne : les mêmes points sur le téléphone et l'ordinateur ──
  var file = Promise.resolve(), LIGNE = "", UP = "";
  function file_ok() { return file; }   // vrai quand le dernier enregistrement en ligne a réussi
  function conf() { return SB.from("flotte_config"); }
  function etat(s) { LIGNE = s; var e = document.getElementById("pt-ligne"); if (e) { e.textContent = s; e.style.color = /^Non/.test(s) ? "var(--red)" : ""; } }
  function pousser(cle, val) {
    var txt = JSON.stringify(val);
    file = file.then(async function () {
      var r = await conf().upsert({ key: cle, value: txt }, { onConflict: "key" });
      if (r.error) throw new Error(r.error.message);
      etat("Enregistré en ligne");
      return true;
    }).catch(function (e) { console.warn("points", e); etat("Non enregistré en ligne : vérifie la connexion"); return false; });
    return file;
  }
  async function synchro() {
    try {
      await file;
      var r = await conf().select("*").like("key", "points_%"); if (r.error) throw new Error(r.error.message);
      var L = {}, change = false; (r.data || []).forEach(function (x) { try { L[x.key] = JSON.parse(x.value); } catch (e) {} });
      // Fiches (lignes, comptes) : la version la plus récente gagne
      var ct = get("points_cfg_t", 0), rc = L.points_cfg_v1, loc = get("points_cfg_v1", null);
      if (rc && (rc.t || 0) > ct) { CFG = rc.d; put("points_cfg_v1", CFG); put("points_cfg_t", rc.t); change = true; }
      else if (loc && (!rc || ct > (rc.t || 0))) pousser("points_cfg_v1", { t: ct, d: loc });
      // Mois
      var cles = {}; Object.keys(L).forEach(function (k) { if (/^points_m_/.test(k)) cles[k] = 1; });
      for (var i = 0; i < localStorage.length; i++) if (/^points_m_/.test(localStorage.key(i))) cles[localStorage.key(i)] = 1;
      Object.keys(cles).forEach(function (k) {
        var a = get(k, null), b = L[k];
        if (a && b && !a.t) { // ancien import fait sur ce poste avant l'enregistrement en ligne : on complète
          var m = { factures: Object.assign({}, a.factures, b.factures), manuel: Object.assign({}, a.manuel, b.manuel), signes: b.signes || {}, t: Date.now() };
          put(k, m); pousser(k, m); change = true;
        } else if (b && (!a || (b.t || 0) > (a.t || 0))) { put(k, b); change = true; }
        else if (a && (!b || (a.t || 0) > (b.t || 0))) { if (!a.t) { a.t = Date.now(); put(k, a); } pousser(k, a); }
      });
      await file; if (!/^Non/.test(LIGNE)) etat("Enregistré en ligne");
      var el = document.activeElement;
      if (change && ROOT && !UP && !(el && ROOT.contains(el) && (el.isContentEditable || /^pt-(in|mv|mm)$/.test(el.className)))) render();
    } catch (e) { console.warn("points", e); etat("Non synchronisé : vérifie la connexion"); }
  }

  // ── Fiches signées : scan PDF ou photo ──
  function espace() { return SB.storage.from("points"); }
  function signesDe(md, id) { return (md.signes && md.signes[id]) || []; }
  // Photo de téléphone : réduite (lisible, mais légère à envoyer)
  async function alleger(f) {
    if (!/^image\//.test(f.type)) return f;
    try {
      var b = await createImageBitmap(f, { imageOrientation: "from-image" }), k = Math.min(1, 2400 / Math.max(b.width, b.height));
      if (k === 1 && f.size < 1500000) return f;
      var c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
      c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
      return await new Promise(function (ok) { c.toBlob(function (x) { ok(x || f); }, "image/jpeg", .85); });
    } catch (e) { return f; }
  }
  var EXT = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif" };
  async function ajouterSigne(files, ids) {
    if (UP || !files.length || !ids.length) return;
    var mois = MONTH, faits = [], rates = [];
    for (var i = 0; i < files.length; i++) {
      var f = files[i]; UP = "Envoi du scan " + (i + 1) + " sur " + files.length + "…"; render();
      try {
        var type = f.type || (/\.pdf$/i.test(f.name) ? "application/pdf" : "");
        if (!EXT[type]) throw new Error("choisis un PDF ou une photo");
        var b = await alleger(f), t = b.type || type;
        if (b.size > 20 * 1048576) throw new Error("fichier trop lourd, 20 Mo au maximum");
        var p = mois + "/" + Date.now() + "_" + Math.random().toString(36).slice(2, 7) + "." + (EXT[t] || EXT[type]);
        var r = await espace().upload(p, b, { contentType: t }); if (r.error) throw new Error(r.error.message);
        faits.push({ p: p, nom: f.name || "photo", d: new Date().toLocaleDateString("fr-FR") });
      } catch (e) { rates.push((f.name || "photo") + " : " + (e.message || e)); }
    }
    UP = "";
    if (faits.length) {
      var md = get("points_m_" + mois, null) || { factures: {}, manuel: {} }; md.signes = md.signes || {};
      ids.forEach(function (id) { md.signes[id] = (md.signes[id] || []).concat(faits); });
      saveMonth(md, mois); var ok = await file;
      showToast(ok ? (ids.length > 1 ? ids.length + " fiches marquées signées" : "Fiche signée enregistrée") : "Scan envoyé, mais le suivi n'est pas enregistré en ligne", ok ? "ok" : "warn");
    }
    if (rates.length) alert("Non ajouté :\n" + rates.join("\n"));
    render();
  }
  async function voirSigne(p) {
    var w = window.open("", "_blank"), r = await espace().createSignedUrl(p, 600);
    if (r.error || !r.data) { if (w) w.close(); showToast("Ouverture impossible : " + (r.error ? r.error.message : ""), "warn"); return; }
    if (w) { try { w.opener = null; } catch (e) {} w.location.href = r.data.signedUrl; } else window.location.href = r.data.signedUrl;
  }
  // PDF d'origine d'une facture du mois : l'exemplaire en ligne, sinon celui qui vient d'être déposé
  async function pdfDe(cle) {
    var b = RECENTS[MONTH + ":" + cle], x = monthData().factures[cle];
    if (!b) { var r = await espace().download(x.p); if (r.error || !r.data) throw new Error(r.error ? r.error.message : "PDF introuvable"); b = r.data; }
    return URL.createObjectURL(new Blob([b], { type: "application/pdf" }));
  }
  async function voirFacture(cle) {
    var x = monthData().factures[cle]; if (x && x.p) return voirSigne(x.p);
    var w = window.open("", "_blank"); try { var u = await pdfDe(cle); if (w) w.location.href = u; else window.location.href = u; } catch (e) { if (w) w.close(); showToast("Ouverture impossible : " + e.message, "warn"); }
  }
  // Imprime la première page de la facture, comme derrière la fiche (la facture entière s'imprime depuis « Voir »)
  async function imprimerFacture(cle) {
    var w = window.open("", "_blank"); if (!w) { alert("Autorise les fenêtres pop-up pour imprimer."); return; }
    try {
      var x = monthData().factures[cle], im = await premierePage({ p: x.p, local: RECENTS[MONTH + ":" + cle] });
      w.document.write('<!DOCTYPE html><meta charset="utf-8"><title>Facture ' + esc(cle) + '</title><style>@page{size:A4 portrait;margin:6mm}body{margin:0}img{display:block;margin:0 auto;max-width:100%;max-height:283mm}</style><img alt="Facture ' + esc(cle) + '" src="' + im.src + '">');
      w.document.close(); await w.document.images[0].decode().catch(function () {});
      setTimeout(function () { if (!w.closed) { w.focus(); w.print(); } }, 200);
    } catch (e) { w.close(); showToast("Impression impossible : " + e.message, "warn"); }
  }
  async function retirerSigne(id, p) {
    if (!confirm("Supprimer ce scan de la fiche signée ?")) return;
    var md = monthData(); md.signes[id] = signesDe(md, id).filter(function (s) { return s.p !== p; });
    var sert = Object.keys(md.signes).some(function (k) { return md.signes[k].some(function (s) { return s.p === p; }); });
    saveMonth(md); render();
    if (await file && !sert) { var r = await espace().remove([p]); if (r.error) console.warn("points scan", r.error); }
  }
  var RECENTS = {}; // PDF déposés depuis l'ouverture de la page (mois:compte → fichier)
  var IMPORT = []; // résultats du dernier dépôt
  var NON = {};    // fiches décochées (id → vrai) : elles ne s'impriment pas
  var NOMS = { mtn: "MTN mobile et Internet", orange_mobile: "Orange mobile et GPS", orange_internet: "Orange Internet", gva: "GVA Canal Box" };
  function choisies() { return CFG.filter(function (f) { return !NON[f.id]; }); }

  function normC(c) { return String(c || "").toUpperCase().replace(/\s/g, "").replace(/\.+$/, ""); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fmt(n) { return n == null || n === "" || isNaN(n) ? "" : Number(n).toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " "); }
  function labels() {
    var p = MONTH.split("-"), y = +p[0], mo = +p[1] - 1, py = mo === 0 ? y - 1 : y, pm = mo === 0 ? 11 : mo - 1;
    return { MOIS: MOIS[mo], AN: String(y), MOIS_FACT: MOIS[pm] + (py !== y ? " " + py : "") };
  }
  function fill(s) { var L = labels(); return String(s || "").replace(/\{(MOIS_FACT|MOIS|AN)\}/g, function (_, k) { return L[k]; }); }

  function premierDuCompte(c) {
    c = normC(c);
    for (var a = 0; a < CFG.length; a++) for (var b = 0; b < CFG[a].rows.length; b++) if (normC(CFG[a].rows[b].compte) === c) return CFG[a].rows[b];
    return null;
  }
  function manque(f, i, md) { var a = amountOf(f, i, md); return a.src !== "double" && (a.b == null || a.ex.some(function (k) { return md.factures[k].ttc == null; })); }

  // ── Plusieurs mois payés en une fois (retard) ──
  // La facture du mois est rangée sous le n° de compte ; chaque autre mois sous « compte#identifiant ».
  function autres(c, md) { c = normC(c); return c ? Object.keys(md.factures).filter(function (k) { return k.indexOf(c + "#") === 0; }).sort(function (a, b) { return moisDe(md.factures[a]) < moisDe(md.factures[b]) ? -1 : 1; }) : []; }
  function compteDe(k) { return k.split("#")[0]; }
  function moisDe(x) { if (x && x.mois) return x.mois; var p = (x && x.periode) || "", m = /(\d\d)\/(\d{4})\s*$/.exec(p); if (m) return m[2] + "-" + m[1];
    m = /^(\S+) (\d{4})$/.exec(p); var i = m ? MOIS.map(plat).indexOf(plat(m[1])) : -1; return i < 0 ? "" : m[2] + "-" + String(i + 1).padStart(2, "0"); }
  function plat(t) { return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase(); }
  function moisAvant(m) { var y = +m.slice(0, 4), n = +m.slice(5) - 1; if (!n) { n = 12; y--; } return y + "-" + String(n).padStart(2, "0"); }
  function nomMois(m) { return m ? MOIS[+m.slice(5) - 1].toLowerCase() + " " + m.slice(0, 4) : "mois à préciser"; }
  // Mois de la facture principale : lu dessus, sinon celui annoncé par le titre de la fiche
  function moisBase(f, x) { return moisDe(x) || (/\{MOIS_FACT\}/.test(f.titre) ? moisAvant(MONTH) : MONTH); }
  function ficheDuCompte(c) { return CFG.find(function (f) { return f.rows.some(function (r) { return normC(r.compte) === c; }); }) || { titre: "" }; }
  // Mois proposé pour un ajout : celui d'avant le plus ancien déjà présent
  function moisSuivant(c, md) {
    var l = autres(c, md).map(function (k) { return moisDe(md.factures[k]); }).filter(Boolean).concat(moisBase(ficheDuCompte(c), md.factures[c])).sort();
    return moisAvant(l[0]);
  }
  function nouvelleCle(c) { return c + "#" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5).toUpperCase(); }
  // Où ranger une facture déposée : même facture → remplacée ; autre mois du même compte → ajoutée
  function placeFacture(c, r, md) {
    var l = (md.factures[c] ? [c] : []).concat(autres(c, md)), mo = moisDe(r);
    var meme = l.find(function (k) { var x = md.factures[k]; return x.nom && ((x.h && x.h === r.h) || (x.periode && x.periode === r.periode) || (!x.h && !(x.periode && r.periode) && x.nom === r.nom)); });
    if (meme) return meme;
    var vide = mo && autres(c, md).find(function (k) { return !md.factures[k].nom && moisDe(md.factures[k]) === mo; });   // mois saisi à la main, sa facture arrive
    return vide || (md.factures[c] ? nouvelleCle(c) : c);
  }
  // Type de connexion d'un site : corrigé à la main > écrit dans le nom du site > formule facturée (base Internet)
  var FORMULES = null;
  function typeSite(l) {
    if (l[2]) return l[2];
    var t = l[0] + " " + l[1];
    if (/T[ÉE]L[ÉE]PHONIE/i.test(t)) return "Téléphone fixe";
    if (/\bLSI|LIAISON D[ÉE]DI[ÉE]E/i.test(t)) return "LSI";
    if (/\bBOX\b|WIMAX/i.test(t)) return "Box";
    if (/\bFIBRE\b|FTTH/i.test(t)) return "FTTH";
    var f = FORMULES && FORMULES[String(l[1]).replace(/\s/g, "").toLowerCase()];
    return f ? SpaceParsers.type(f) : "";
  }
  // Type d'une ligne de montant : écrit à la main, sinon d'après son nom (un n° de compte recopié n'est pas un type)
  function typeRow(r) { return r.type && normC(r.type) !== normC(r.compte) ? r.type : /T[ÉE]L[ÉE]PHON/i.test(r.site) ? "Téléphone fixe" : typeSite([r.site, r.tel || ""]); }
  async function lireFormules() {
    if (FORMULES) return;
    try {
      var r = await SB.from("orange_internet").select("numero,titulaire,formule"); if (r.error) throw new Error(r.error.message);
      FORMULES = {}; (r.data || []).forEach(function (x) { [x.titulaire, x.numero].forEach(function (n) { if (n) FORMULES[String(n).replace(/\s/g, "").toLowerCase()] = x.formule; }); });
      var el = document.activeElement;
      if (ROOT && !UP && !(el && ROOT.contains(el) && (el.isContentEditable || /^pt-(in|mv|mm)$/.test(el.className)))) render();
    } catch (e) { console.warn("points types", e); }
  }
  // Montant d'une ligne : (saisie manuelle > facture importée) + les autres mois du même compte
  // b = montant du mois seul, ex = clés des autres mois, v = total à payer
  function amountOf(fiche, i, md) {
    var key = fiche.id + ":" + i, row = fiche.rows[i], c = normC(row.compte), f = c && md.factures[c], ex = autres(c, md);
    var premier = !c || premierDuCompte(c) === row, man = md.manuel[key] != null && md.manuel[key] !== "";
    // Le paiement se fait par compte : si le compte est écrit sur deux lignes, sa facture ne compte qu'une fois
    if (!premier) ex = [];
    if (!man && !premier && ((f && f.ttc != null) || autres(c, md).length)) return { v: null, b: null, src: "double", ex: [] };
    var o = man ? { b: Number(md.manuel[key]), src: "manuel" } : f && f.ttc != null ? { b: f.ttc, src: "facture", f: f } : { b: null, src: "" };
    o.ex = ex;
    o.v = ex.reduce(function (t, k) { var x = md.factures[k].ttc; return x == null ? t : (t || 0) + Number(x); }, o.b);
    return o;
  }
  // Nombre de lignes : corrigé à la main pour ce mois > lu sur la facture > texte de la fiche
  function telOf(fiche, i, md) {
    var k = fiche.id + ":" + i, a = amountOf(fiche, i, md), row = fiche.rows[i], f = a.f || (row.compte && md.factures[normC(row.compte)]);
    if (md.tel && md.tel[k]) return { v: md.tel[k], src: "manuel" };
    if (f && f.lignes) return { v: fmt(f.lignes) + (f.lignes > 1 ? " lignes" : " ligne"), src: "facture" };
    return { v: fill(row.tel), src: "" };
  }
  function totalOf(fiche, md) { return fiche.rows.reduce(function (s, r, i) { var a = amountOf(fiche, i, md).v; return s + (a ? Number(a) : 0); }, 0); }

  // ── Import des PDF ──
  // MTN : l'« État récapitulatif » finit par une ligne « nombre de lignes · HT · … · TTC »
  function lignesMtn(items, ttc) {
    var n = items.map(function (s) { return String(s).replace(/[\u00a0\u202f]/g, " ").trim(); }).filter(Boolean), num = /^\d{1,3}( \d{3})*$/;
    for (var i = 0; i + 5 < n.length; i++) if (n.slice(i, i + 6).every(function (x) { return num.test(x); }) && toInt(n[i + 5]) === ttc) return toInt(n[i]);
    return null;
  }
  // ── Factures scannées : reconnaissance du texte, dans le navigateur (la facture n'est envoyée nulle part) ──
  var CDN = "https://cdn.jsdelivr.net/npm/", OCR = null;
  function ocr() {
    if (!OCR) {
      OCR = new Promise(function (ok, non) {
        if (window.Tesseract) return ok();
        var e = document.createElement("script"); e.src = CDN + "tesseract.js@5.1.1/dist/tesseract.min.js"; e.onload = ok; e.onerror = function () { non(new Error("lecteur de scans non chargé, vérifie la connexion")); };
        document.head.appendChild(e);
      }).then(function () { return Tesseract.createWorker("fra", 1, { workerPath: CDN + "tesseract.js@5.1.1/dist/worker.min.js", corePath: CDN + "tesseract.js-core@5.1.1", langPath: CDN + "@tesseract.js-data/fra@1.0.0/4.0.0_best_int" }); });
      OCR.catch(function () { OCR = null; });
    }
    return OCR;
  }
  // Efface les traits de tableau et les cachets de couleur, qui empêchent de lire les montants
  function nettoyer(c) {
    var g = c.getContext("2d"), w = c.width, h = c.height, im = g.getImageData(0, 0, w, h), D = im.data, noir = new Uint8Array(w * h), trait = new Uint8Array(w * h), L = 70, x, y, i, s, q;
    for (i = 0; i < w * h; i++) { var a = Math.max(D[4 * i], D[4 * i + 1], D[4 * i + 2]); noir[i] = a < 150 && a - Math.min(D[4 * i], D[4 * i + 1], D[4 * i + 2]) < 70 ? 1 : 0; }
    for (y = 0; y < h; y++) for (x = 0, s = -1; x <= w; x++) { if (x < w && noir[y * w + x]) { if (s < 0) s = x; } else if (s >= 0) { if (x - s >= L) for (q = s; q < x; q++) trait[y * w + q] = 1; s = -1; } }
    for (x = 0; x < w; x++) for (y = 0, s = -1; y <= h; y++) { if (y < h && noir[y * w + x]) { if (s < 0) s = y; } else if (s >= 0) { if (y - s >= L) for (q = s; q < y; q++) trait[q * w + x] = 1; s = -1; } }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x; var e = trait[i], R = D[4 * i], V = D[4 * i + 1], B = D[4 * i + 2];
      for (q = -2; q <= 2 && !e; q++) if ((y + q >= 0 && y + q < h && trait[(y + q) * w + x]) || (x + q >= 0 && x + q < w && trait[y * w + x + q])) e = 1;
      D[4 * i] = D[4 * i + 1] = D[4 * i + 2] = e || Math.max(R, V, B) - Math.min(R, V, B) >= 70 ? 255 : Math.round((R + V + B) / 3);
    }
    g.putImageData(im, 0, 0);
  }
  async function lireScan(pdf) {
    var w = await ocr(), t = "";
    for (var p = 1; p <= Math.min(2, pdf.numPages); p++) {
      var page = await pdf.getPage(p), v = page.getViewport({ scale: 1 }); v = page.getViewport({ scale: 2340 / Math.max(v.width, v.height) });
      var c = document.createElement("canvas"); c.width = Math.round(v.width); c.height = Math.round(v.height);
      await page.render({ canvasContext: c.getContext("2d", { willReadFrequently: true }), viewport: v }).promise;
      nettoyer(c); t += (await w.recognize(c)).data.text + "\n";
      var r = parseInvoice(t); if (r.compte && r.ttc != null) break;
    }
    return t;
  }
  async function readPdf(file) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    var pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise, t = "";
    for (var p = 1; p <= Math.min(3, pdf.numPages); p++) {
      var c = await (await pdf.getPage(p)).getTextContent();
      t += c.items.map(function (i) { return i.str; }).join(" ") + "\n";
    }
    var scan = t.replace(/\s/g, "").length < 40;   // photo ou photocopie : aucun texte dans le PDF
    if (scan) t = await lireScan(pdf);
    var r = parseInvoice(t); r.scan = scan;
    if (!scan && r.operateur === "MTN" && r.ttc) for (p = 2; p <= Math.min(120, pdf.numPages) && !r.lignes; p++) {
      r.lignes = lignesMtn((await (await pdf.getPage(p)).getTextContent()).items.map(function (i) { return i.str; }), r.ttc);
    }
    return r;
  }
  async function importFiles(files) {
    var mois = MONTH, known = {};
    CFG.forEach(function (f) { f.rows.forEach(function (r) { if (r.compte) known[normC(r.compte)] = f; }); });
    IMPORT = [];
    for (var i = 0; i < files.length; i++) {
      var file = files[i], res = { nom: file.name };
      if (!/\.pdf$/i.test(file.name)) { res.err = "Ce n'est pas un PDF"; IMPORT.push(res); continue; }
      res.encours = true; IMPORT.push(res); render();
      try {
        var r = await readPdf(file); r.nom = file.name;
        try { r.h = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()))).slice(0, 12).map(function (x) { return x.toString(16).padStart(2, "0"); }).join(""); } catch (e) { r.h = ""; }
        Object.assign(res, r); res.encours = false;
        if (!r.compte || r.ttc == null) res.err = "Compte ou montant introuvable : sur la fiche, utilise « + Mois à régulariser » ou saisis le montant";
        else {
          // Le PDF est gardé en ligne avec le montant ; une nouvelle version remplace l'ancienne
          var cle = normC(r.compte), chemin = mois + "/factures/" + cle.replace(/[^A-Z0-9.]/g, "") + "_" + Date.now() + ".pdf", up;
          try { up = await espace().upload(chemin, file, { contentType: "application/pdf" }); } catch (e) { up = { error: e }; }
          if (up.error) { chemin = ""; res.note = "montant gardé, PDF non enregistré en ligne"; console.warn("points facture", up.error); }
          var md = get("points_m_" + mois, null) || { factures: {}, manuel: {} }, compte = cle;
          cle = placeFacture(compte, r, md);
          // La facture du mois du point prend la place principale, même déposée après celles des mois en retard
          if (cle !== compte && !md.factures[cle] && moisDe(r) === moisBase(ficheDuCompte(compte), null) && moisDe(md.factures[compte]) && moisDe(md.factures[compte]) !== moisDe(r)) {
            md.factures[cle] = md.factures[compte]; delete md.factures[compte];
            if (RECENTS[mois + ":" + compte]) RECENTS[mois + ":" + cle] = RECENTS[mois + ":" + compte];
            cle = compte;
          }
          var avant = md.factures[cle];
          RECENTS[mois + ":" + cle] = file; // sert à l'impression si l'envoi en ligne a échoué
          md.factures[cle] = { ttc: r.ttc, periode: r.periode, nom: file.name, operateur: r.operateur, lignes: r.lignes, h: r.h, p: chemin || (avant && avant.p) || "" };
          if (avant && avant.mois) md.factures[cle].mois = avant.mois;
          if (cle !== compte && !moisDe(md.factures[cle])) md.factures[cle].mois = moisSuivant(compte, md);
          if (r.scan) res.note = (res.note ? res.note + " · " : "") + (r.sur ? "" : "scan : montant à vérifier");
          if (cle !== compte || moisDe(r)) res.plus = (cle !== compte ? "mois ajouté : " : "") + nomMois(moisDe(md.factures[cle])) + (moisDe(r) ? "" : " (à vérifier sur la fiche)");
          saveMonth(md, mois);
          if (chemin && avant && avant.p && await file_ok()) espace().remove([avant.p]);
          res.fiche = known[normC(r.compte)] ? known[normC(r.compte)].id : "";
        }
      } catch (e) { res.encours = false; res.err = "Lecture impossible (" + (e.message || e) + ")"; }
      render();
    }
  }

  // ── Affichage ──
  var ROOT = null;
  // Sites regroupés par compte : la téléphonie fixe a le sien, les autres vont avec le compte de la 1re ligne de montant
  function groupes(f) {
    if (!f.liste.length) return [];
    var meme = function (c) { return f.rows.map(function (r, i) { return c && normC(r.compte) === c ? i : -1; }).filter(function (i) { return i >= 0; }); };
    var c1 = f.rows[0] ? normC(f.rows[0].compte) : "", iFixe = -1;
    f.rows.forEach(function (r, i) { if (iFixe < 0 && i && r.compte && normC(r.compte) !== c1 && /T[ÉE]L[ÉE]PHON/i.test(r.site)) iFixe = i; });
    var fixes = iFixe < 0 ? [] : f.liste.filter(function (l) { return typeSite(l) === "Téléphone fixe"; });
    return [{ rows: c1 ? meme(c1) : f.rows[0] ? [0] : [], sites: f.liste.filter(function (l) { return fixes.indexOf(l) < 0; }) }, { rows: fixes.length ? meme(normC(f.rows[iFixe].compte)) : [], sites: fixes }].filter(function (g) { return g.sites.length; });
  }
  // Montant d'un compte : il vient de la facture qui porte ce numéro de compte, sauf saisie à la main
  function montant(f, i, md, editable, ids) {
    var l = ids.map(function (x) { return amountOf(f, x, md); }), som = function (k) { return l.reduce(function (t, x) { return x[k] == null ? t : (t || 0) + Number(x[k]); }, null); };
    var v = som("v"), base = som("b"), ex = l.reduce(function (t, x) { return t.concat(x.ex); }, []);
    var a = l.filter(function (x) { return x.src === "manuel"; })[0] || l.filter(function (x) { return x.src === "facture"; })[0] || l[0];
    var c = normC(f.rows[i].compte), fb = md.factures[c], mb = moisBase(f, fb);
    if (!editable) {
      if (!ex.length) return esc(fmt(v));
      // Fiche imprimée : le détail mois par mois, puis le total
      var det = ex.map(function (k) { return { m: moisDe(md.factures[k]), v: md.factures[k].ttc }; }); if (base) det.push({ m: mb, v: base });
      det.sort(function (x, y) { return x.m < y.m ? -1 : 1; });
      return '<div style="font-size:.85em;font-weight:400">' + det.map(function (d) { return (d.m && d.m < moisBase(f, null) ? "Régularisation " : "") + esc(nomMois(d.m)) + " : " + (d.v == null ? "—" : fmt(d.v)); }).join("<br>") + "</div><b>" + esc(fmt(v)) + "</b>";
    }
    var vus = {}; if (ex.length && base) vus[mb] = 1;
    var courant = (ex.length ? '<div class="pt-mois">' + (fb ? '<input type="month" class="pt-mm" data-k="' + esc(c) + '" value="' + mb + '" aria-label="Mois de la facture">' : "<span>" + esc(nomMois(mb)) + "</span>") : "") +
      '<input class="pt-in" data-f="' + f.id + '" data-i="' + i + '" data-g="' + ids.join(",") + '" value="' + esc(a.src === "manuel" ? base : "") + '" placeholder="' + esc(a.src === "facture" ? fmt(base) : a.src === "double" ? "—" : "à saisir") + '">' +
      (a.src === "facture" ? '<span class="pt-tag ok" title="' + esc(a.f.nom + (a.f.periode ? " · " + a.f.periode : "")) + '">facture</span>' + (a.f.p ? ' <button class="btn btn-dark btn-sm" data-voir="' + esc(a.f.p) + '">Voir</button>' : "") : a.src === "manuel" ? '<span class="pt-tag">saisi</span>' : a.src === "double" ? '<span class="pt-tag" title="Ce compte est déjà sur une autre ligne : sa facture n\'est comptée qu\'une fois">compte déjà compté</span>' : '<span class="pt-tag warn">manquant</span>') +
      (ex.length ? "</div>" : "");
    var lignes = ex.map(function (k) {
        var x = md.factures[k], m = moisDe(x), dbl = vus[m]; vus[m] = 1;
        return { m: m, h: '<div class="pt-mois"><input type="month" class="pt-mm" data-k="' + esc(k) + '" value="' + m + '" aria-label="Mois à régulariser"><input class="pt-mv" inputmode="numeric" data-k="' + esc(k) + '" value="' + esc(fmt(x.ttc)) + '" placeholder="à saisir" aria-label="Montant de ' + esc(nomMois(m)) + '">' +
          (x.nom ? '<span class="pt-tag ok" title="' + esc(x.nom) + '">facture</span>' : x.ttc == null ? '<span class="pt-tag warn">manquant</span>' : '<span class="pt-tag">saisi</span>') +
          (dbl ? '<span class="pt-tag warn">mois en double</span>' : "") + (x.p ? '<button class="btn btn-dark btn-sm" data-voir="' + esc(x.p) + '">Voir</button>' : "") +
          '<button class="btn btn-dark btn-sm" data-retirer="' + esc(k) + '" aria-label="Retirer ' + esc(nomMois(m)) + '">×</button></div>' };
      }).concat({ m: mb, h: courant }).sort(function (x, y) { return x.m < y.m ? -1 : x.m > y.m ? 1 : 0; });
    return lignes.map(function (x) { return x.h; }).join("") +
      (ex.length ? '<div class="pt-tot">Total : ' + fmt(v) + " F</div>" : "") +
      (c && a.src !== "double" ? '<div><button class="btn btn-dark btn-sm pt-plus" data-retard="' + esc(c) + '">+ Mois à régulariser</button></div>' : "");
  }
  function ficheHTML(f, md, editable) {
    var tot = totalOf(f, md), n = 0, ce = editable ? ' contenteditable="true"' : "";
    var h = '<div class="pt-titre"' + (editable ? ' data-edit="titre" data-f="' + f.id + '" data-raw="' + esc(f.titre) + '" contenteditable="true"' : "") + ">" + esc(fill(f.titre)) + "</div>";
    h += '<table class="pt-tbl"><thead><tr><th>N°</th>' + f.cols.map(function (c) { return "<th>" + esc(c) + "</th>"; }).join("") + "</tr></thead><tbody>";
    // Comme dans « Point Internet VR 3.0 » : un compte = une cellule fusionnée sur tous ses sites, et son montant fusionné à côté.
    // Les lignes de montant d'un compte qui a des sites ne s'affichent donc plus à part.
    var pris = {}, attr = function (g) { return ' rowspan="' + g.sites.length + '" style="text-align:center;vertical-align:middle;font-weight:700"'; };
    groupes(f).forEach(function (g) {
      g.rows.forEach(function (i) { pris[i] = 1; });
      var types = g.sites.map(function (l) { return typeSite(l); });
      g.sites.forEach(function (l, j) {
        var i = f.liste.indexOf(l), k0 = g.rows[0], suite = 1; n++;
        while (types[j + suite] === types[j]) suite++;
        var cell = function (k, v, plus) { return "<td" + (plus || "") + ce + ' data-edit="liste" data-f="' + f.id + '" data-i="' + i + '" data-k="' + k + '">' + esc(v) + "</td>"; };
        h += '<tr><td class="c">' + n + "</td>" + cell(0, fill(l[0])) +
          // À l'impression, les types identiques qui se suivent sont fusionnés ; à l'écran chaque case reste modifiable
          (editable || !types[j] ? cell(2, types[j]) : j && types[j - 1] === types[j] ? "" : cell(2, types[j], suite > 1 ? ' rowspan="' + suite + '" style="text-align:center;vertical-align:middle"' : ' style="text-align:center"')) +
          cell(1, l[1]) +
          (j ? "" : k0 == null ? "<td" + attr(g) + "></td><td" + attr(g) + "></td>" :
            '<td class="pt-cpt"' + attr(g) + ce + ' data-edit="row" data-f="' + f.id + '" data-i="' + k0 + '" data-k="compte" data-g="' + g.rows.join(",") + '" data-raw="' + esc(f.rows[k0].compte) + '">' + esc(fill(f.rows[k0].compte)) + "</td>" +
            '<td class="num pt-mt"' + attr(g) + ">" + montant(f, k0, md, editable, g.rows) + "</td>") +
          (editable ? '<td class="pt-x"><button data-del="liste" data-f="' + f.id + '" data-i="' + i + '" title="Supprimer">×</button></td>' : "") + "</tr>";
      });
    });
    f.rows.forEach(function (r, i) {
      if (pris[i]) return; n++;
      h += '<tr class="pt-amt"><td class="c">' + n + "</td>" +
        ["site", "type", "tel", "compte"].map(function (k) { var tl = k === "tel" ? telOf(f, i, md) : null;
          if (tl && tl.src) return "<td" + ce + ' data-edit="tel" data-f="' + f.id + '" data-i="' + i + '"' + (editable ? ' title="' + (tl.src === "facture" ? "Lu sur la facture" : "Corrigé à la main pour ce mois ; videz la case pour revenir à la facture") + '"' : "") + ">" + esc(tl.v) + "</td>";
          var val = k === "type" ? typeRow(r) : r[k];
          return "<td" + ce + ' data-edit="row" data-f="' + f.id + '" data-i="' + i + '" data-k="' + k + '" data-raw="' + esc(val) + '">' + esc(fill(val)) + "</td>"; }).join("") +
        '<td class="num">' + montant(f, i, md, editable, [i]) + "</td>" +
        (editable ? '<td class="pt-x"><button data-del="row" data-f="' + f.id + '" data-i="' + i + '" title="Supprimer">×</button></td>' : "") + "</tr>";
    });
    h += '<tr class="pt-total"><td></td><td colspan="4">TOTAL</td><td class="num">' + fmt(tot) + "</td>" + (editable ? "<td></td>" : "") + "</tr></tbody></table>";
    h += '<div class="pt-sign"><div>DIRECTION INFORMATIQUE</div><div>VALIDATION BUDGET</div></div>';
    return h;
  }

  function render() {
    if (!ROOT) return;
    var md = monthData(), L = labels();
    var nbF = Object.keys(md.factures).filter(function (k) { return md.factures[k].nom; }).length;
    var h = '<div class="sp-head"><div><div class="sp-title">Points mensuels</div><div class="sp-sub">Dépose les factures PDF du mois : les fiches se remplissent, il ne reste qu\'à imprimer et faire signer.</div></div>' +
      '<div class="sp-kpis"><div class="sp-kpi"><b>' + nbF + '</b><span>Factures lues</span></div><div class="sp-kpi"><b>' + fmt(CFG.reduce(function (s, f) { return s + totalOf(f, md); }, 0)) + '</b><span>FCFA TTC · total</span></div></div></div>' +
      '<div class="pt-bar"><label>Mois du point <input type="month" id="pt-month" value="' + MONTH + '"></label>' +
      '<span class="pt-hint">Fiches de ' + L.MOIS.toLowerCase() + " " + L.AN + " (factures de " + L.MOIS_FACT.toLowerCase() + ")</span>" + '<span class="pt-hint" id="pt-ligne">' + esc(LIGNE) + "</span>" +
      "</div>" +
      '<label class="pt-drop" id="pt-drop"><input type="file" id="pt-files" accept="application/pdf,.pdf" multiple hidden>' +
      "<b>Déposer les factures PDF ici</b><span>ou cliquer pour les choisir · MTN, Orange, Canal… plusieurs à la fois, y compris plusieurs mois du même compte</span></label>";
    if (IMPORT.length) {
      h += '<div class="pt-imp">' + IMPORT.map(function (r) {
        var st = r.encours ? '<span class="pt-tag">lecture…</span>' : r.err ? '<span class="pt-tag warn">' + esc(r.err) + "</span>"
          : r.fiche ? '<span class="pt-tag ok">placée sur la fiche</span>' + (r.plus ? '<span class="pt-tag ok">' + esc(r.plus) + "</span>" : "") + (r.note ? '<span class="pt-tag warn">' + r.note + "</span>" : "")
          : '<span class="pt-tag warn">compte inconnu</span> <select data-add="' + esc(r.compte) + '"><option value="">Ajouter à la fiche…</option>' + CFG.map(function (f) { return '<option value="' + f.id + '">' + esc(fill(f.titre)) + "</option>"; }).join("") + "</select>";
        return "<div><span class=\"pt-f\">" + esc(r.nom) + "</span><span>" + esc(r.operateur || "") + (r.compte ? " · compte " + esc(r.compte) : "") + (r.periode ? " · " + esc(r.periode) : "") + (r.lignes ? " · " + fmt(r.lignes) + (r.lignes > 1 ? " lignes" : " ligne") : "") + "</span><b>" + (r.ttc != null ? fmt(r.ttc) + " F" : "") + "</b>" + st + "</div>";
      }).join("") + "</div>";
    }
    // Factures importées ce mois : chacune se voit et s'imprime
    var cles = Object.keys(md.factures).filter(function (k) { return md.factures[k].nom; });
    if (cles.length) h += '<div class="pt-imp"><div><span class="pt-f">Factures du mois (' + cles.length + ")</span></div>" + cles.map(function (c) {
      var x = md.factures[c], ok = x.p || RECENTS[MONTH + ":" + c];
      return '<div><span class="pt-f">' + esc(x.nom || c) + "</span><span>" + esc(x.operateur || "") + " · compte " + esc(compteDe(c)) + (moisDe(x) ? " · " + nomMois(moisDe(x)) : "") + "</span><b>" + fmt(x.ttc) + " F</b>" +
        (ok ? '<button class="btn btn-dark btn-sm" data-fvoir="' + esc(c) + '">Voir</button><button class="btn btn-dark btn-sm" data-fimp="' + esc(c) + '">Imprimer</button>' : '<span class="pt-tag warn">PDF non gardé : dépose-la à nouveau</span>') + '<button class="btn btn-dark btn-sm" data-retirer="' + esc(c) + '">Retirer</button></div>';
    }).join("") + "</div>";
    // Choix des fiches à imprimer
    var ch = choisies().length;
    h += '<div class="pt-choix"><style>.pt-mois{display:flex;gap:6px;align-items:center;justify-content:flex-end;margin-bottom:6px}.pt-mois .pt-in{width:110px!important}.pt-mois .pt-mm{width:150px!important}.pt-mm,.pt-mv{font:600 13px var(--font);padding:6px 8px;border:1px solid var(--brd);border-radius:8px;background:var(--s1);color:var(--text)}.pt-mois .pt-mv{width:110px!important;text-align:right}.pt-tot{font-weight:800;margin:6px 0;color:var(--text)}.pt-plus{margin-top:6px}.pt-choix{border:1px solid var(--brd);border-radius:12px;background:var(--card-bg);padding:16px;margin:14px 0}.pt-choix h3{margin:0 0 12px;font-size:16px;color:var(--text)}' +
      '.pt-ch{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:14px}.pt-ch label{display:flex;gap:11px;align-items:flex-start;padding:13px;border:1px solid var(--brd);border-radius:10px;cursor:pointer;color:var(--text);background:var(--s1)}.pt-ch label.on{border-color:var(--blue);box-shadow:inset 0 0 0 1px var(--blue)}' +
      '.pt-ch input{width:22px!important;height:22px!important;min-height:0!important;margin:0;flex:none;accent-color:var(--blue)}.pt-ch b{display:block;font-size:14px}.pt-ch small{display:block;font-size:13px;color:var(--muted);margin-top:3px}.pt-ch small.w{color:var(--orange)}.pt-ch small.s{color:var(--green);font-weight:700}.pt-sg{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px;padding-top:12px;border-top:1px solid var(--brd);color:var(--text);font-size:14px}.pt-sg>b{margin-right:auto}.pt-sc{display:inline-flex;border:1px solid var(--green);border-radius:9px;overflow:hidden}.pt-sc button{border:0;background:none;color:var(--text);font:600 13px var(--font);padding:10px 12px;cursor:pointer}.pt-sc button+button{border-left:1px solid var(--brd);color:var(--red)}.pt-up{cursor:pointer;display:inline-flex;align-items:center}.pt-up:focus-within{outline:2px solid var(--blue);outline-offset:2px}.pt-up input{position:absolute;opacity:0;width:1px!important;height:1px!important;min-height:0!important;pointer-events:none}' +
      '.pt-go{display:flex;gap:8px;flex-wrap:wrap}.pt-go .btn-yellow{padding:13px 22px;font-size:15px}.pt-go .btn[disabled]{opacity:.5;cursor:default}@media(max-width:1000px){.pt-ch{grid-template-columns:1fr 1fr}}@media(max-width:600px){.pt-ch{grid-template-columns:1fr}.pt-go .btn-yellow{flex:1 1 100%}.pt-go .btn-dark{flex:1}}</style>' +
      '<h3>Fiches du mois</h3><div class="pt-ch">' + CFG.map(function (f) {
        var m = f.rows.filter(function (r, i) { return manque(f, i, md); }).length;
        return '<label class="' + (NON[f.id] ? "" : "on") + '"><input type="checkbox" data-choix="' + f.id + '"' + (NON[f.id] ? "" : " checked") + "><span><b>" + esc(NOMS[f.id] || fill(f.titre)) + "</b><small>" + fmt(totalOf(f, md)) + " FCFA</small>" +
          (m ? '<small class="w">' + m + (m > 1 ? " montants manquants" : " montant manquant") + "</small>" : "") + (signesDe(md, f.id).length ? '<small class="s">Signée le ' + esc(signesDe(md, f.id)[signesDe(md, f.id).length - 1].d) + "</small>" : "") + "</span></label>";
      }).join("") + '</div><div class="pt-go"><button class="btn btn-yellow" id="pt-print-all"' + (ch ? "" : " disabled") + ">" +
      (!ch ? "Coche au moins une fiche" : ch === 1 ? "Imprimer la fiche choisie" : "Imprimer les " + ch + " fiches") + '</button><button class="btn btn-dark" id="pt-tout">' + (ch === CFG.length ? "Tout décocher" : "Tout cocher") + "</button>" +
      (UP ? '<span class="btn btn-dark">' + UP + "</span>" : ch ? '<label class="btn btn-dark pt-up">Ajouter le scan signé (' + (ch === 1 ? "1 fiche" : ch + " fiches") + ')<input type="file" accept="application/pdf,image/*" multiple data-scan="*"></label>' : "") + "</div></div>";
    h += CFG.map(function (f) {
      return '<div class="pt-card" data-card="' + f.id + '">' + ficheHTML(f, md, true) +
        '<div class="pt-actions"><button class="btn btn-dark btn-sm" data-addrow="' + f.id + '">+ Ligne avec montant</button>' +
        (f.liste.length || f.id === "orange_internet" ? '<button class="btn btn-dark btn-sm" data-addliste="' + f.id + '">+ Site</button>' : "") +
        '<span style="flex:1"></span><button class="btn btn-yellow btn-sm" data-print="' + f.id + '">Imprimer cette fiche</button></div>' +
        '<div class="pt-sg"><b>' + (signesDe(md, f.id).length ? "Fiche signée" : "Pas encore signée") + "</b>" + signesDe(md, f.id).map(function (s, i) {
          return '<span class="pt-sc"><button data-voir="' + esc(s.p) + '" title="' + esc(s.nom) + '">Voir ' + (signesDe(md, f.id).length > 1 ? "le scan " + (i + 1) : "le scan") + " · " + esc(s.d) + '</button><button data-off="' + esc(s.p) + '" data-f="' + f.id + '" aria-label="Supprimer ce scan">×</button></span>'; }).join("") +
        (UP ? "" : '<label class="btn btn-dark btn-sm pt-up">Ajouter le scan ou la photo<input type="file" accept="application/pdf,image/*" multiple data-scan="' + f.id + '"></label>') + "</div></div>";
    }).join("");
    h += '<div class="pt-foot">Les montants viennent du « Montant TTC » de chaque facture. Tu peux corriger n\'importe quelle case (texte ou montant) en cliquant dessus. ' +
      '<a href="#" id="pt-reset">Remettre les fiches d\'origine</a> · <a href="#" id="pt-clear">Vider les factures de ce mois</a></div>';
    ROOT.innerHTML = '<div class="pt-wrap">' + h + "</div>";
    bind();
  }

  function findF(id) { return CFG.find(function (f) { return f.id === id; }); }
  function bind() {
    var q = function (s) { return ROOT.querySelector(s); }, qa = function (s) { return ROOT.querySelectorAll(s); };
    q("#pt-month").onchange = function () { if (this.value) { MONTH = this.value; put("points_month", MONTH); IMPORT = []; render(); } };
    q("#pt-files").onchange = function () { importFiles(Array.from(this.files)); this.value = ""; };
    var drop = q("#pt-drop");
    drop.ondragover = function (e) { e.preventDefault(); drop.classList.add("over"); };
    drop.ondragleave = function () { drop.classList.remove("over"); };
    drop.ondrop = function (e) { e.preventDefault(); drop.classList.remove("over"); importFiles(Array.from(e.dataTransfer.files)); };
    qa("[data-edit]").forEach(function (el) {
      // En édition on montre le modèle ({MOIS}, {AN}…), à l'affichage le texte rempli.
      el.onfocus = function () { if (el.dataset.raw != null && el.dataset.raw !== el.textContent) el.textContent = el.dataset.raw; };
      el.onblur = function () {
        var f = findF(el.dataset.f), v = el.textContent.trim();
        if (el.dataset.raw != null && v === el.dataset.raw) { el.textContent = fill(v); return; }
        if (el.dataset.edit === "tel") { // correction du mois seulement
          var m = monthData(), k = f.id + ":" + el.dataset.i; if (v === telOf(f, +el.dataset.i, m).v) return;
          m.tel = m.tel || {}; if (v) m.tel[k] = v; else delete m.tel[k]; saveMonth(m); render(); return;
        }
        if (el.dataset.edit === "titre") f.titre = v;
        else if (el.dataset.edit === "liste") {
          var li = f.liste[+el.dataset.i]; if (el.dataset.k === "2" && v === typeSite(li)) return; // type proposé, non corrigé
          li[+el.dataset.k] = v;
        }
        else (el.dataset.g || el.dataset.i).split(",").forEach(function (j) { f.rows[+j][el.dataset.k] = v; });
        saveCfg(); render();
      };
      el.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); el.blur(); } };
    });
    qa(".pt-in").forEach(function (inp) {
      inp.onchange = function () {
        var md = monthData(), key = inp.dataset.f + ":" + inp.dataset.i, v = inp.value.replace(/\D/g, "");
        inp.dataset.g.split(",").forEach(function (j) { delete md.manuel[inp.dataset.f + ":" + j]; });   // un seul montant par compte
        if (v !== "") md.manuel[key] = parseInt(v, 10);
        saveMonth(md); render();
      };
    });
    qa("[data-retard]").forEach(function (b) { b.onmousedown = function (e) { e.preventDefault(); }; b.onclick = function () {   // le montant en cours de saisie est enregistré avant
      if (document.activeElement && ROOT.contains(document.activeElement)) document.activeElement.blur();
      var md = monthData(), k = nouvelleCle(b.dataset.retard); md.factures[k] = { ttc: null, mois: moisSuivant(b.dataset.retard, md) }; saveMonth(md); render();
      var e = ROOT.querySelector('.pt-mv[data-k="' + k + '"]'); if (e) e.focus();
    }; });
    qa(".pt-mv").forEach(function (e) { e.onchange = function () { var md = monthData(), v = e.value.replace(/\D/g, ""); if (!md.factures[e.dataset.k]) return; md.factures[e.dataset.k].ttc = v === "" ? null : parseInt(v, 10); saveMonth(md); render(); }; });
    qa(".pt-mm").forEach(function (e) { e.onchange = function () { var md = monthData(); if (!/^2\d{3}-/.test(e.value) || !md.factures[e.dataset.k]) return; md.factures[e.dataset.k].mois = e.value; saveMonth(md); render(); }; });
    qa("[data-retirer]").forEach(function (b) { b.onclick = async function () {
      var md = monthData(), k = b.dataset.retirer, x = md.factures[k]; if (!x) return;
      if ((x.nom || x.ttc != null) && !confirm("Retirer " + (x.nom ? "la facture " + x.nom : nomMois(moisDe(x))) + (x.ttc != null ? " (" + fmt(x.ttc) + " F)" : "") + " de ce point ?")) return;
      delete md.factures[k]; delete RECENTS[MONTH + ":" + k]; saveMonth(md); render();
      if (await file && x.p) { var r = await espace().remove([x.p]); if (r.error) console.warn("points facture", r.error); }
    }; });
    qa("[data-del]").forEach(function (b) {
      b.onclick = function () {
        var f = findF(b.dataset.f);
        if (!confirm("Supprimer cette ligne de la fiche ?")) return;
        (b.dataset.del === "liste" ? f.liste : f.rows).splice(+b.dataset.i, 1);
        if (b.dataset.del === "row") { var md = monthData(); md.manuel = {}; md.tel = {}; saveMonth(md); }
        saveCfg(); render();
      };
    });
    qa("[data-addrow]").forEach(function (b) { b.onclick = function () { findF(b.dataset.addrow).rows.push({ site: "Nouvelle ligne", type: "", tel: "", compte: "" }); saveCfg(); render(); }; });
    qa("[data-addliste]").forEach(function (b) { b.onclick = function () { findF(b.dataset.addliste).liste.push(["Nouveau site", ""]); saveCfg(); render(); }; });
    qa("[data-add]").forEach(function (s) {
      s.onchange = function () {
        if (!s.value) return;
        var r = IMPORT.find(function (x) { return x.compte === s.dataset.add; });
        findF(s.value).rows.push({ site: (r && r.operateur ? r.operateur + " " : "") + "COMPTE " + s.dataset.add, type: "", tel: r && r.lignes ? r.lignes + " lignes" : "", compte: s.dataset.add });
        if (r) r.fiche = s.value;
        saveCfg(); render();
      };
    });
    qa("[data-print]").forEach(function (b) { b.onclick = function () { printFiches([findF(b.dataset.print)]); }; });
    q("#pt-print-all").onclick = function () { printFiches(choisies()); };
    qa("[data-choix]").forEach(function (c) { c.onchange = function () { NON[c.dataset.choix] = !c.checked; render(); }; });
    qa("[data-scan]").forEach(function (c) { c.onchange = function () { ajouterSigne(Array.from(c.files), c.dataset.scan === "*" ? choisies().map(function (f) { return f.id; }) : [c.dataset.scan]); }; });
    qa("[data-voir]").forEach(function (b) { b.onclick = function () { voirSigne(b.dataset.voir); }; });
    qa("[data-fvoir]").forEach(function (b) { b.onclick = function () { voirFacture(b.dataset.fvoir); }; });
    qa("[data-fimp]").forEach(function (b) { b.onclick = function () { imprimerFacture(b.dataset.fimp); }; });
    qa("[data-off]").forEach(function (b) { b.onclick = function () { retirerSigne(b.dataset.f, b.dataset.off); }; });
    q("#pt-tout").onclick = function () { var tout = choisies().length === CFG.length; CFG.forEach(function (f) { NON[f.id] = tout; }); render(); };
    q("#pt-reset").onclick = function (e) { e.preventDefault(); if (confirm("Remettre les 4 fiches comme à l'origine ? Tes modifications de lignes seront perdues (pas les factures importées).")) { CFG = defaults(); saveCfg(); render(); } };
    q("#pt-clear").onclick = function (e) { e.preventDefault(); if (confirm("Effacer les factures (PDF compris) et les montants saisis pour ce mois ? Les fiches signées sont gardées.")) { var pdfs = Object.values(monthData().factures).map(function (x) { return x.p; }).filter(Boolean); if (pdfs.length) setTimeout(async function () { if (await file) espace().remove(pdfs); }, 0); Object.keys(RECENTS).forEach(function (k) { if (k.indexOf(MONTH + ":") === 0) delete RECENTS[k]; }); saveMonth({ factures: {}, manuel: {}, signes: monthData().signes || {} }); IMPORT = []; render(); } };
  }

  // ── Impression ──
  // Factures d'une fiche, dans l'ordre du tableau, une seule fois par compte
  function facturesDe(f, md) {
    var vus = {}, out = [];
    f.rows.forEach(function (r) {
      var c = normC(r.compte); if (!c || vus[c]) return; vus[c] = 1;
      var ex = autres(c, md);
      ex.concat(ex.length && !md.factures[c] ? [] : [c]).forEach(function (k) { // les mois en retard d'abord, puis le mois du point
        var x = md.factures[k]; out.push({ cle: k, site: fill(r.site) + (k !== c ? " – " + nomMois(moisDe(x)) : ""), compte: r.compte, p: (x && x.p) || "", local: RECENTS[MONTH + ":" + k] || null });
      });
    });
    return out;
  }
  // Première page d'une facture → image A4 nette (toujours imprimée en portrait, même si le PDF est en largeur)
  async function premierePage(x) {
    var b = x.local;
    if (!b) { var r = await espace().download(x.p); if (r.error || !r.data) throw new Error(r.error ? r.error.message : "PDF introuvable"); b = r.data; }
    pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    var pdf = await pdfjsLib.getDocument({ data: await b.arrayBuffer(), standardFontDataUrl: "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/standard_fonts/" }).promise;
    try {
      var page = await pdf.getPage(1), v = page.getViewport({ scale: 1 });
      v = page.getViewport({ scale: 2340 / Math.max(v.width, v.height) });
      var c = document.createElement("canvas"); c.width = Math.round(v.width); c.height = Math.round(v.height);
      await page.render({ canvasContext: c.getContext("2d"), viewport: v, intent: "print" }).promise;
      return { src: c.toDataURL("image/jpeg", .92), w: c.width, h: c.height };
    } finally { pdf.destroy(); }
  }
  async function printFiches(list) {
    await lireFormules();   // les types de connexion viennent de la base Internet
    var md = monthData(), missing = [], sans = [];
    list.forEach(function (f) { f.rows.forEach(function (r, i) { if (manque(f, i, md)) missing.push(normC(r.site) === normC(r.compte) ? "compte " + r.compte : fill(r.site)); }); });
    var facs = list.map(function (f) { return facturesDe(f, md); });
    facs.forEach(function (l) { l.forEach(function (x) { if (!x.p && !x.local) sans.push(x.site === x.compte ? "compte " + x.compte : x.site + " (compte " + x.compte + ")"); }); });
    var avis = (missing.length ? "Montant manquant pour : " + missing.join(", ") + ".\n\n" : "") +
      (sans.length ? "Facture PDF absente, sa première page ne sera pas imprimée :\n- " + sans.join("\n- ") + "\nPour l'avoir, dépose à nouveau la facture dans ce mois.\n\n" : "");
    if (avis && !confirm(avis + "Imprimer quand même ?")) return;
    var w = window.open("", "_blank");
    if (!w) { alert("Autorise les fenêtres pop-up pour imprimer."); return; }
    var n = facs.reduce(function (t, l) { return t + l.filter(function (x) { return x.p || x.local; }).length; }, 0);
    w.document.write('<!DOCTYPE html><meta charset="utf-8"><title>Points</title><p style="font:18px Arial;padding:40px">Préparation des fiches et de ' + (n > 1 ? "leurs " + n + " factures" : "la facture") + "…</p>"); w.document.close();
    // Un vrai PDF : chaque fiche en paysage, suivie de la première page de ses factures en portrait
    var rates = [], doc;
    try {
      await outilsPdf();
      doc = new window.jspdf.jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
      for (var i = 0; i < list.length; i++) {
        if (i) doc.addPage("a4", "landscape");
        fichePdf(doc, list[i], md);
        for (var j = 0; j < facs[i].length; j++) {
          var x = facs[i][j]; if (!x.p && !x.local) continue;
          try {
            var im = await premierePage(x), k = Math.min(198 / im.w, 285 / im.h);
            doc.addPage("a4", "portrait");
            doc.addImage(im.src, "JPEG", (210 - im.w * k) / 2, 6, im.w * k, im.h * k, undefined, "FAST");
          } catch (e) { console.warn("points facture", x.compte, e); rates.push(x.compte); }
          if (w.closed) return;
        }
      }
    } catch (e) { console.warn("points pdf", e); w.close(); alert("PDF non préparé : " + (e.message || e) + ".\nVérifie la connexion, puis réessaie."); return; }
    doc.setProperties({ title: "Points " + labels().MOIS.toLowerCase() + " " + labels().AN });
    doc.autoPrint();
    if (rates.length) alert("Première page non récupérée pour : compte " + rates.join(", compte ") + ".\nVérifie la connexion, puis relance l'impression.");
    var url = URL.createObjectURL(doc.output("blob")); setTimeout(function () { URL.revokeObjectURL(url); }, 600000);
    w.location.href = url;
  }

  var PDF = null;
  function outilsPdf() {
    function charger(u) { return new Promise(function (ok, non) { var e = document.createElement("script"); e.src = CDN + u; e.onload = ok; e.onerror = function () { non(new Error("outil d'impression non chargé")); }; document.head.appendChild(e); }); }
    if (!PDF) { PDF = charger("jspdf@2.5.2/dist/jspdf.umd.min.js").then(function () { return charger("jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js"); }); PDF.catch(function () { PDF = null; }); }
    return PDF;
  }
  // Dessine une fiche sur la page courante (A4 paysage) ; les lignes se resserrent pour tenir sur une seule page
  function fichePdf(doc, f, md) {
    var boite = document.createElement("div"); boite.innerHTML = ficheHTML(f, md, false);
    var table = boite.querySelector("table"), titre = boite.querySelector(".pt-titre").textContent;
    var texte = function (td) { var d = document.createElement("div"); return td.innerHTML.split(/<br>|<\/div>/).map(function (h) { d.innerHTML = h; return d.textContent.trim(); }); };
    function dessiner(d, taille) {
      d.addImage(LOGO_DATA, "PNG", 14, 10, 38, 38 * 76 / 293);
      d.setFont("helvetica", "bold"); d.setFontSize(13); d.setTextColor(0);
      var l = d.splitTextToSize(titre, 265), y = 27; d.text(l, 148.5, y, { align: "center" });
      l.forEach(function (t, i) { var g = d.getTextWidth(t), yy = y + 1 + i * 5.3; d.setLineWidth(.3); d.line(148.5 - g / 2, yy, 148.5 + g / 2, yy); });
      d.autoTable({
        html: table, startY: y + 5 + (l.length - 1) * 5.3, margin: { left: 14, right: 14, bottom: 5 }, theme: "grid",
        styles: { font: "helvetica", fontSize: taille, cellPadding: { vertical: taille > 8.5 ? 1.5 : .45, horizontal: 1.8 }, textColor: 0, lineColor: 0, lineWidth: .2, valign: "middle", fillColor: false },
        headStyles: { fillColor: [217, 217, 217], textColor: 0, fontStyle: "bold" }, columnStyles: { 0: { cellWidth: 10 } }, rowPageBreak: "avoid",
        didParseCell: function (c) {
          var td = c.cell.raw; if (c.section !== "body" || !td || !td.classList) return;
          c.cell.text = texte(td); if (c.cell.text.length > 1) c.cell.text[c.cell.text.length - 1] = "Total : " + c.cell.text[c.cell.text.length - 1];
          if (td.classList.contains("c") || td.style.textAlign === "center") c.cell.styles.halign = "center";
          if (td.classList.contains("num")) { if (td.style.textAlign !== "center") c.cell.styles.halign = "right"; c.cell.styles.minCellWidth = 30; }
          if (td.style.fontWeight === "700") c.cell.styles.fontStyle = "bold";
          if (td.parentNode.className === "pt-total") { c.cell.styles.fontStyle = "bold"; c.cell.styles.fillColor = [242, 242, 242]; }
        }
      });
      return d.lastAutoTable.finalY;
    }
    // Essai à blanc : la plus grande taille qui laisse la place des deux cadres de signature
    var taille = 9.5;
    for (; taille > 5; taille -= .5) { var e = new window.jspdf.jsPDF({ orientation: "landscape", unit: "mm", format: "a4" }); if (dessiner(e, taille) <= 172 && e.getNumberOfPages() === 1) break; }
    var y = dessiner(doc, taille) + 6;
    doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setLineWidth(.3); doc.setDrawColor(0);
    [[14, "DIRECTION INFORMATIQUE"], [175.4, "VALIDATION BUDGET"]].forEach(function (c) { doc.rect(c[0], y, 107.6, 25); doc.text(c[1], c[0] + 53.8, y + 5, { align: "center" }); });
  }

  window.renderPoints = function (root) { ROOT = root; render(); synchro(); lireFormules(); };
  document.addEventListener("visibilitychange", function () { if (!document.hidden && ROOT && ROOT.isConnected && window.FlotteSpaces && FlotteSpaces.current() === "points" && STATE.auth) synchro(); });
  window.PointsParse = parseInvoice;
})();
