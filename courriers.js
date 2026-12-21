// ════════════════════════════════════════════════════════════════
//  Courriers à Orange : intégration, réintégration, mise en prépayé,
//  résiliation, ligne FTTH, ligne LSI. Un formulaire, l'aperçu du vrai
//  PDF à côté, puis PDF / impression / envoi. Réservé à l'admin.
//  L'en-tête, le cachet et les numéros de compte ne sont PAS dans ce
//  fichier (code public) : ils sont dans flotte_config (admin seul).
// ════════════════════════════════════════════════════════════════
(function () {
  var CLE = "courrier_modele", JSPDF = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
  var FORFAITS = [["MIX 5_Orange Mix Hybrid", 5000], ["MIX 10_Orange Mix Hybrid", 10000], ["MIX 20_Orange Mix Hybrid", 20000], ["MIX 30_Orange Mix Hybrid", 30000], ["Data initial plus", ""], ["Data normal plus", ""], ["Data Regulier", ""]];
  var FIBRES = ["Fibre Pro 1 Gbps", "Fibre UP Pro Max 1Gb", "Fibre UP Pro Premium 500M", "Fibre UP Pro Confort 300M", "Fibre UP Pro Plus 200M"];
  var DEBITS = ["10 Mbps", "20 Mbps", "30 Mbps", "50 Mbps", "60 Mbps", "100 Mbps", "200 Mbps"];
  var T = {
    integration:   { nom: "Intégration", objet: "COURRIER DE DEMANDE D'INTEGRATION", num: true, forfait: true, cpt: "mobile", dem: "AJOUT" },
    reintegration: { nom: "Réintégration", objet: "COURRIER DE DEMANDE DE REINTEGRATION", num: true, forfait: true, cpt: "mobile", dem: "AJOUT" },
    prepaye:       { nom: "Mise en prépayé", objet: "DEMANDE DE MISE EN PREPAYÉ", num: true, cpt: "mobile", dem: "RETRAIT" },
    resiliation:   { nom: "Résiliation", objet: "DEMANDE DE RESILIATION DE LIGNES", num: true, cpt: "mobile", dem: "RETRAIT" },
    ftth:          { nom: "Ligne FTTH", objet: "DEMANDE D'ABONNEMENT FIBRE", site: true, cpt: "internet" },
    lsi:           { nom: "Ligne LSI", objet: "DEMANDE DE LIGNE SPECIALISEE INTERNET (LSI)", site: true, cpt: "internet" }
  };
  var box = null, M = null, C = null, BASE = [], DEMS = [], ARCH = [], NET = [], HIST = [], pret = false, err = "", timer = null, passe = 0;

  function h(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(i) { return document.getElementById(i); }
  function dg(s) { return String(s || "").replace(/\D/g, ""); }
  function tel(s) { var d = dg(s); return d.length === 9 ? "0" + d : d; }
  function mil(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, " "); }
  function iso() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function dateFr(s) { var p = String(s).split("-"); return p.length === 3 ? parseInt(p[2], 10) + " " + ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"][p[1] - 1] + " " + p[0] : s; }
  function ligne() { return { n: "", nom: "", f: FORFAITS[1][0], d: "10000" }; }
  function neuf(type) {
    return { type: type, date: iso(), a: (M && M.destinataire) || "Orange Business", compte: M && M.comptes ? M.comptes[T[type].cpt] || "" : "", l: [ligne()], motif: "", nb: 1,
      formule: type === "lsi" ? DEBITS[4] : FIBRES[0], lien: "principale", site: "", gps: "", cachet: true, mot: "" };
  }
  function table(t) { return Object.getPrototypeOf(SB).from.call(SB, t); }

  // ── Données : modèle, flotte Orange, demandes en attente, historique ──
  async function charger() {
    err = "";
    try {
      var r = await Promise.all([table("flotte_config").select("*").eq("key", CLE), table("orange_flotte_records").select("*").order("uid").range(0, 999), table("orange_flotte_requests").select("*").order("uid").range(0, 999), table("telecom_journal").select("*").eq("espace", "courrier").order("created_at", { ascending: false }).range(0, 49), table("orange_flotte_archives").select("*").order("uid").range(0, 1999), table("orange_internet").select("*").order("uid").range(0, 999)]);
      var e = r.map(function (x) { return x.error; }).filter(Boolean)[0]; if (e) throw new Error(e.message);
      M = null; try { if (r[0].data && r[0].data[0]) M = JSON.parse(r[0].data[0].value); } catch (x) {}
      BASE = r[1].data || []; DEMS = r[2].data || []; HIST = r[3].data || []; ARCH = r[4].data || []; NET = r[5].data || [];
    } catch (e) { err = e.message || String(e); }
    pret = true; if (!C) C = neuf("integration"); else if (!C.compte && M) C.compte = M.comptes[T[C.type].cpt] || "";
    dessiner();
  }
  function script(u) { return new Promise(function (ok, no) { var s = document.createElement("script"); s.src = u; s.onload = ok; s.onerror = function () { no(new Error("Outil PDF non chargé : vérifiez la connexion internet.")); }; document.head.appendChild(s); }); }

  // ── Texte du courrier ──
  function lignes() { return C.l.filter(function (x) { return dg(x.n); }); }
  function manque() {
    var m = [];
    if (!C.compte) m.push("le numéro de compte client");
    if (T[C.type].num) {
      if (!lignes().length) m.push("au moins un numéro");
      else if (lignes().some(function (x) { return dg(x.n).length !== 10; })) m.push("des numéros à 10 chiffres");
      if (T[C.type].forfait && lignes().some(function (x) { return !x.f; })) m.push("le forfait de chaque numéro");
    } else { if (!C.site) m.push("la situation géographique"); if (!C.formule) m.push("la formule ou le débit"); }
    return m;
  }
  function contenu() { // morceaux : texte simple ; **gras**
    var l = lignes(), s = l.length > 1, x = l[0] || { n: "…", f: "…", d: "" }, p = [], tab = null, info = [];
    var frais = function (v) { return v ? " de **" + mil(dg(v)) + " F/mois**" : ""; };
    if (C.type === "integration" || C.type === "reintegration") {
      var v = C.type === "integration" ? "intégrer" : "réintégrer";
      if (!s) p.push("Nous souhaitons " + v + " le numéro **" + (dg(x.n) || "…") + "** dans notre flotte mobile de compte client **" + (C.compte || "…") + "**, à la formule **" + (x.f || "…") + "**" + frais(x.d) + "." + (x.nom ? " Utilisateur : **" + x.nom + "**." : ""));
      else { p.push("Nous souhaitons " + v + " les **" + l.length + " numéros** suivants dans notre flotte mobile de compte client **" + (C.compte || "…") + "**, selon les formules indiquées dans le tableau ci-dessous :");
        tab = { h: ["N°", "NUMERO", "NOM ET PRENOMS", "FORMULE", "DOTATION FCFA"], w: [10, 27, 60, 45, 28], a: ["center", "center", "left", "left", "right"], r: l.map(function (y, i) { return [i + 1, dg(y.n), y.nom, y.f, y.d ? mil(dg(y.d)) : ""]; }) }; }
    } else if (C.type === "prepaye") {
      p.push("Nous venons par la présente vous demander la **mise en prépayé** " + (s ? "des **" + l.length + " numéros** suivants" : "du numéro suivant") + " de notre flotte mobile (" + (s ? "qu'ils soient retirés" : "qu'il soit retiré") + " de la flotte).");
    } else if (C.type === "resiliation") {
      p.push("Nous venons par la présente vous demander la **résiliation** " + (s ? "des **" + l.length + " lignes** suivantes" : "de la ligne suivante") + ", ainsi que l'arrêt de " + (s ? "leur" : "sa") + " facturation.");
    } else if (C.type === "ftth") {
      p.push("Nous venons par la présente faire la demande " + (C.nb > 1 ? "de **" + C.nb + " nouveaux abonnements**" : "d'**un nouvel abonnement**") + " FTTH de formule **" + (C.formule || "…") + "** sur notre compte principal internet ci-après :");
    } else {
      p.push("Nous venons par la présente faire la demande " + (C.nb > 1 ? "de **" + C.nb + " nouvelles lignes spécialisées internet (LSI)**" : "d'**une nouvelle ligne spécialisée internet (LSI)**") + " d'un débit de **" + (C.formule || "…") + "**" + (C.lien === "backup" ? ", en **liaison de secours (backup)**" : "") + ", sur notre compte client ci-après :");
    }
    if (C.type === "prepaye" || C.type === "resiliation") {
      if (s) tab = { h: ["N°", "NUMERO", "NOM ET PRENOMS / DESIGNATION"], w: [12, 40, 118], a: ["center", "center", "left"], r: l.map(function (y, i) { return [i + 1, dg(y.n), y.nom]; }) };
      else { info.push(["N° de ligne", dg(x.n) || "…"]); if (x.nom) info.push(["Utilisateur", x.nom]); }
      info.push(["N° compte client", C.compte || "…"]);
    }
    if (T[C.type].site) { info.push(["Compte client", C.compte || "…"]); info.push(["Situation géographique", C.site || "…"]); if (C.gps) info.push(["Coordonnées GPS", C.gps]); }
    if (C.motif) info.push(["Motif", C.motif]);
    return { p: p, tab: tab, info: info };
  }

  // ── Le PDF (c'est lui qu'on voit dans l'aperçu) ──
  function pdf() {
    var d = new window.jspdf.jsPDF({ unit: "mm", format: "a4", compress: true }), G = 20, W = 170, y, m = M || {}, X = contenu();
    var net = function (s) { return String(s).replace(/[\u2018\u2019]/g, "'").replace(/[\u202f\u2009]/g, " ").replace(/\u2026/g, "..."); };
    var page = function () {
      if (m.fond) d.addImage(m.fond, "PNG", 26, 77, 152, 137.6, "fond", "FAST");
      if (m.logo) d.addImage(m.logo, "PNG", 14, 14.5, 46.5, 21.7, "logo", "FAST");
      if (m.pied) d.addImage(m.pied, "PNG", 12.5, 278, 185, 10.9, "pied", "FAST");
      d.setTextColor(20);
    };
    var font = function (g, t, i) { d.setFont("helvetica", g ? (i ? "bolditalic" : "bold") : i ? "italic" : "normal"); d.setFontSize(t); };
    // Paragraphe avec mots en gras, retour à la ligne automatique
    var para = function (txt, x, w, t) {
      var mots = [], g = false; net(txt).split("**").forEach(function (b) { b.split(/(\s+)/).forEach(function (k) { if (k) mots.push([k, g]); }); g = !g; });
      var cx = x; mots.forEach(function (k, i) {
        font(k[1], t); var esp = /^\s+$/.test(k[0]), l = d.getTextWidth(esp ? " " : k[0]), bloc = l;
        for (var j = i + 1; !esp && j < mots.length && !/^\s+$/.test(mots[j][0]); j++) { font(mots[j][1], t); bloc += d.getTextWidth(mots[j][0]); }
        font(k[1], t);
        if (!esp && (i === 0 || /^\s+$/.test(mots[i - 1][0])) && cx + bloc > x + w && cx > x) { cx = x; y += t * .5; }
        if (!esp) d.text(k[0], cx, y); if (!(esp && cx === x)) cx += l;
      });
      y += t * .5;
    };
    var place = function (n) { if (y + n > 268) { d.addPage(); page(); y = 48; } };
    page();
    font(false, 10.5); y = 30; d.text((m.ville || "Abidjan") + ", le " + dateFr(C.date), 193, y, { align: "right" }); d.text("A", 193, y + 5.5, { align: "right" });
    font(true, 10.5); net(C.a).split("\n").forEach(function (l, i) { d.text(l, 193, y + 11 + i * 5, { align: "right" }); });
    y = 68; font(true, 11); d.text("Objet", G, y); d.setLineWidth(.3); d.line(G, y + .9, G + d.getTextWidth("Objet"), y + .9);
    d.text(" : " + net(T[C.type].objet), G + d.getTextWidth("Objet"), y);
    y = 82; font(false, 11); d.text("Madame, Monsieur,", G, y); y += 10;
    X.p.forEach(function (t) { para(t, G, W, 11); y += 4; });
    if (X.tab) {
      var tete = function () { var x = G; d.setFillColor(23, 54, 93); d.rect(G, y, W, 8, "F"); d.setTextColor(255); font(true, 8.5); X.tab.h.forEach(function (t, i) { d.text(t, x + X.tab.w[i] / 2, y + 5.2, { align: "center" }); x += X.tab.w[i]; }); d.setTextColor(20); y += 8; };
      tete(); d.setDrawColor(60); d.setLineWidth(.2);
      X.tab.r.forEach(function (r) {
        font(false, 9.5); var c = r.map(function (v, i) { return d.splitTextToSize(net(v == null ? "" : v), X.tab.w[i] - 4); }), ht = Math.max.apply(null, c.map(function (v) { return Math.max(1, v.length); })) * 4.2 + 2.6;
        if (y + ht > 268) { d.addPage(); page(); y = 48; tete(); font(false, 9.5); }
        var x = G; c.forEach(function (v, i) { var w = X.tab.w[i], a = X.tab.a[i]; d.rect(x, y, w, ht); if (i === 1) font(true, 9.5); d.text(v, a === "center" ? x + w / 2 : a === "right" ? x + w - 2 : x + 2, y + 4.6, { align: a }); font(false, 9.5); x += w; }); y += ht;
      });
      y += 8;
    }
    X.info.forEach(function (i) {
      font(false, 11); var v = (font(true, 11.5), d.splitTextToSize(net(i[1]), W - 62)); place(v.length * 5.5 + 2);
      font(true, 10.5); d.text(net(i[0]) + " :", G + 8, y); font(true, 11.5); d.text(v, G + 58, y); y += v.length * 5.5 + 2;
    });
    y += 5; place(80);
    if (m.contact) { font(false, 9, true); d.text(d.splitTextToSize("Pour toutes informations complémentaires, nous vous prions de contacter notre Service Informatique au " + net(m.contact) + ".", W), G, y); y += 13; }
    font(false, 11); d.text("Veuillez agréer, Madame, Monsieur, l'expression de nos salutations distinguées.", G, y);
    y = Math.max(y + 16, d.getNumberOfPages() === 1 && y < 180 ? 198 : 0);
    font(true, 10.5); d.text("SIGNATURE", 172, y, { align: "center" }); var sw = d.getTextWidth("SIGNATURE"); d.line(172 - sw / 2, y + .9, 172 + sw / 2, y + .9);
    if (C.cachet && m.cachet) d.addImage(m.cachet, "PNG", 148, y + 5, 48, 18.8, "cachet", "FAST");
    var n = d.getNumberOfPages(); if (n > 1) for (var k = 1; k <= n; k++) { d.setPage(k); font(false, 8); d.text(k + " / " + n, 105, 275, { align: "center" }); }
    d.setProperties({ title: nomFichier() });
    return d;
  }
  function nomFichier() {
    var l = lignes(), q = T[C.type].num ? (l.length === 1 ? dg(l[0].n) : l.length + " numeros") : C.site.slice(0, 40);
    return ("Courrier " + T[C.type].nom + " " + q + " " + C.date).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w .-]+/g, " ").replace(/\s+/g, " ").trim();
  }
  async function apercu() {
    var z = $("co-vue"), moi = ++passe; if (!z) return;
    try {
      if (!window.jspdf) await script(JSPDF);
      var buf = pdf().output("arraybuffer");
      pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      var doc = await pdfjsLib.getDocument({ data: buf }).promise, out = [];
      for (var i = 1; i <= doc.numPages; i++) {
        var p = await doc.getPage(i), vp = p.getViewport({ scale: 1.7 }), c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
        await p.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise; out.push(c);
      }
      if (moi !== passe || !$("co-vue")) return;
      z.replaceChildren.apply(z, out); z.setAttribute("role", "img"); z.setAttribute("aria-label", "Aperçu du courrier");
    } catch (e) { if (moi === passe) z.innerHTML = '<div class="co-msg">' + h(e.message || e) + "</div>"; }
  }
  function maj() { clearTimeout(timer); timer = setTimeout(apercu, 250); var m = manque(), e = $("co-manque"); if (e) { e.textContent = m.length ? "Il manque : " + m.join(", ") + "." : ""; e.style.display = m.length ? "" : "none"; } }

  // ── Sortie ──
  function verif() { var m = manque(); if (m.length) { showToast("Il manque : " + m.join(", "), "warn"); return false; } if (!window.jspdf) { showToast("Le PDF se prépare, réessayez dans un instant", "warn"); return false; } return true; }
  async function noter() {
    var l = lignes(), r = { uid: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), espace: "courrier", date: fmtNow(), type: T[C.type].nom, numero: T[C.type].num ? l.map(function (x) { return dg(x.n); }).join(", ") : C.nb + " × " + C.formule, titulaire: l.length === 1 ? l[0].nom : "", societe: "", formule: C.site, montant: "", motif: JSON.stringify(C), admin: (STATE.auth && STATE.auth.name) || "" };
    if (HIST[0] && HIST[0].motif === r.motif) return;
    var res = await table("telecom_journal").insert(r);
    if (res.error) showToast("Historique non enregistré : " + res.error.message, "warn"); else { HIST.unshift(r); histo(); }
  }
  function telecharger() { if (!verif()) return false; pdf().save(nomFichier() + ".pdf"); noter(); return true; }
  function imprimer() {
    if (!verif()) return; var d = pdf(); d.autoPrint(); var u = d.output("bloburl"), w = window.open(u, "_blank"); if (!w) window.location.href = u; noter();
  }
  function texteMail() {
    var l = lignes(), t = T[C.type], c = { integration: "d'intégration", reintegration: "de réintégration", prepaye: "de mise en prépayé", resiliation: "de résiliation", ftth: "de demande de ligne FTTH", lsi: "de demande de ligne LSI" }[C.type];
    var det = t.num ? l.map(function (x) { return "- " + dg(x.n) + (x.nom ? " – " + x.nom : "") + (t.forfait ? " – " + x.f + (x.d ? " (" + mil(dg(x.d)) + " F/mois)" : "") : ""); }).join("\n") : "- " + C.nb + " ligne" + (C.nb > 1 ? "s" : "") + " " + (C.type === "ftth" ? "FTTH" : "LSI") + ", " + C.formule + "\n- Situation géographique : " + C.site + (C.gps ? "\n- GPS : " + C.gps : "");
    return { op: "courrier", to: M && M.mail ? M.mail.to : "", cc: M && M.mail ? M.mail.cc : "", subject: "Courrier " + c + (t.num ? " – " + (l.length === 1 ? dg(l[0].n) : l.length + " numéros") : "") + " – Compte " + C.compte,
      body: "Bonjour,\n\n" + ((C.mot || "").trim() ? C.mot.trim() + "\n\n" : "") + "Veuillez trouver ci-joint notre courrier " + c + ".\n\nRéférences :\n- Compte client : " + C.compte + "\n" + det + "\n\nMerci de nous confirmer la prise en compte par retour de mail.\n\nCordialement,\n\nSERGE ADON\nInformaticien – Responsable Télécom\nPorteo Group" + (M && M.contact ? "\n" + M.contact : "") };
  }
  async function envoyer() {
    if (!verif()) return;
    var f = new File([pdf().output("blob")], nomFichier() + ".pdf", { type: "application/pdf" }), m = texteMail();
    // Téléphone : le PDF part directement en pièce jointe
    if (matchMedia("(pointer:coarse)").matches && navigator.canShare && navigator.canShare({ files: [f] })) {
      try { await navigator.share({ files: [f], title: m.subject, text: m.body }); noter(); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    m.pj = { nom: f.name, b64: pdf().output("datauristring").split("base64,")[1] }; m.web = telecharger; m.parti = noter; window.apercuMail(m);
  }

  // ── Consolider : toutes les demandes en attente dans un seul courrier ──
  function forfaitDe(dot) { var d = parseInt(dg(dot), 10) || 0, t = d; if (d % 500 && Math.abs(Math.round(d * 1.18 / 5000) * 5000 / 1.18 - d) < 3) t = Math.round(d * 1.18 / 5000) * 5000; /* base Orange en HT, courrier en TTC */  var f = FORFAITS.filter(function (x) { return x[1] === t; })[0]; return { f: f ? f[0] : "", d: t ? String(t) : "" }; }
  function pourType() { var t = T[C.type]; return t.dem ? DEMS.filter(function (r) { if (r.action !== t.dem) return false; var re = /^demande de r[ée]int/i.test(r.motif || ""); return C.type === "reintegration" ? re : C.type === "integration" ? !re : true; }) : []; }
  function consolider() {
    var deja = {}, add = 0; C.l = lignes(); C.l.forEach(function (x) { deja[tel(x.n)] = 1; });
    pourType().forEach(function (r) { var n = tel(r.msisdn); if (deja[n]) return; deja[n] = 1; var f = forfaitDe(r.dotation); C.l.push({ n: n, nom: r.nom || "", f: f.f, d: f.d }); add++; });
    if (!C.l.length) C.l.push(ligne()); dessiner(); showToast(add ? add + " demande" + (add > 1 ? "s réunies" : " ajoutée") + " dans ce courrier" : "Toutes les demandes sont déjà dans le courrier");
  }

  // ── Écran ──
  function css() {
    if ($("co-css")) return; var s = document.createElement("style"); s.id = "co-css";
    s.textContent = ".op-btn.op-courriers.active{border-color:var(--green);background:color-mix(in srgb,var(--green) 12%,var(--s1))}" +
      ".co{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,560px);gap:16px;align-items:start;color:var(--text)}.co h2{font-size:20px;margin:0 0 12px}.co-t{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:14px}.co-t button{border:1px solid var(--brd);background:var(--s1);color:var(--dim);border-radius:10px;padding:12px 10px;font:600 14px var(--font);cursor:pointer}.co-t button[aria-pressed=true]{border-color:var(--yellow);background:var(--accent-soft);color:var(--text);box-shadow:inset 0 0 0 1px var(--yellow)}" +
      ".co-c{background:var(--card-bg);border:1px solid var(--brd);border-radius:12px;padding:16px 18px;margin-bottom:12px}.co-g{display:grid;grid-template-columns:1fr 1fr;gap:12px}.co label{display:block;font-size:13px;color:var(--muted)}.co label.w{grid-column:1/-1}.co input:not([type=checkbox]),.co select{width:100%;margin-top:4px;padding:10px;border:1px solid var(--brd);border-radius:8px;background:var(--input-bg);color:var(--text);font:14px var(--font)}" +
      ".co-l{display:grid;grid-template-columns:128px minmax(0,1fr) minmax(0,1fr) 92px 36px;gap:8px;margin-bottom:8px;align-items:end}.co-l.s{grid-template-columns:150px minmax(0,1fr) 36px}.co-l input,.co-l select{margin-top:0!important}.co-l button{height:40px;border:0;background:none;color:var(--muted);font-size:20px;cursor:pointer;border-radius:8px}.co-l button:hover{color:var(--red)}.co-lh{font-size:12px;color:var(--muted);margin-bottom:4px}" +
      ".co-envoi{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:end}.co-envoi .btn{padding:12px 20px}@media(max-width:720px){.co-envoi{grid-template-columns:1fr}}.co-l[data-i]{position:relative}.co-et{grid-column:1/-1;font-size:12px;color:var(--muted);margin-top:-3px}.co-et:empty{display:none}.co-dl{position:absolute;left:0;right:44px;top:44px;z-index:30;max-height:300px;overflow:auto;background:var(--card-bg);border:1px solid var(--brd);border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,.22);padding:4px}.co-l .co-dl button{display:flex;gap:12px;width:100%;height:auto;min-height:44px;align-items:center;text-align:left;padding:7px 10px;color:var(--text);font:14px var(--font)}.co-l .co-dl button:hover,.co-l .co-dl button.on{background:var(--accent-soft);color:var(--text)}.co-dl span{min-width:0;overflow-wrap:anywhere}.co-dl small{display:block;color:var(--muted);font-size:12px}.co-dm{padding:8px 10px;font-size:12px;color:var(--muted)}" +
      ".co-b{display:flex;gap:8px;flex-wrap:wrap}.co-b .btn-yellow{flex:1 1 200px;padding:13px}.co-manque{font-size:13px;color:var(--orange);margin-bottom:10px}.co-av{border:1px solid var(--orange);border-radius:12px;padding:14px 16px;margin-bottom:12px;font-size:14px;line-height:1.5}" +
      "#co-vue{position:sticky;top:12px}#co-vue canvas{width:100%;display:block;border:1px solid var(--brd);border-radius:6px;margin-bottom:10px;background:#fff}.co-msg{padding:60px 20px;text-align:center;color:var(--muted);border:1px dashed var(--brd);border-radius:10px}.co-h{display:flex;gap:10px;align-items:center;padding:9px 0;border-top:1px solid var(--brd);font-size:13px}.co-h:first-of-type{border-top:0}.co-h div{flex:1;min-width:0;overflow-wrap:anywhere}.co-h small{color:var(--muted);display:block}.co-ck{display:flex!important;align-items:center;gap:8px;color:var(--text)!important;font-size:14px!important;margin-top:14px}.co-ck input{width:18px;height:18px}" +
      "@media(max-width:1080px){.co{grid-template-columns:minmax(0,1fr)}#co-vue{position:static}}@media(max-width:720px){.co-t{grid-template-columns:1fr 1fr}.co-c{padding:14px}.co-l,.co-l.s{grid-template-columns:1fr 36px;border-bottom:1px solid var(--brd);padding-bottom:12px;margin-bottom:12px}.co-l>*{grid-column:1}.co-l button{grid-column:2;grid-row:1}.co-lh{display:none!important}}";
    document.head.appendChild(s);
  }
  function opt(liste, v) { var l = liste.slice(); if (v && l.indexOf(v) < 0) l.push(v); return l.map(function (x) { return "<option" + (x === v ? " selected" : "") + ">" + h(x) + "</option>"; }).join("") + '<option value="__autre">Autre…</option>'; }
  function champ(l, k, w, x) { return "<label" + (w ? ' class="w"' : "") + ">" + l + '<input data-k="' + k + '" value="' + h(C[k]) + '" ' + (x || "") + "></label>"; }
  function histo() {
    var z = $("co-histo"); if (!z) return;
    z.innerHTML = HIST.length ? HIST.slice(0, 15).map(function (r, i) { return '<div class="co-h"><div>' + h(r.type) + " : " + h(String(r.numero || "").slice(0, 90)) + "<small>" + h(r.date) + (r.titulaire ? " · " + h(r.titulaire) : "") + '</small></div><button class="btn btn-dark btn-sm" data-hist="' + i + '">Reprendre</button></div>'; }).join("") : '<div style="color:var(--muted);font-size:13px">Les courriers créés apparaîtront ici.</div>';
    z.querySelectorAll("[data-hist]").forEach(function (b) { b.onclick = function () { try { C = Object.assign(neuf("integration"), JSON.parse(HIST[b.dataset.hist].motif), { date: iso() }); dessiner(); window.scrollTo(0, 0); } catch (e) { showToast("Ce courrier ne peut pas être repris", "warn"); } }; });
  }
  function dessiner() {
    if (!box || !window.FlotteSpaces || FlotteSpaces.current() !== "courriers") return;
    css();
    if (!pret) { box.innerHTML = '<div class="co-msg">Chargement…</div>'; return; }
    var t = T[C.type], dem = pourType(), libre = C.type === "integration";
    // Hors intégration, les numéros se choisissent dans la base : une ligne vide suit toujours la dernière
    if (t.num && !libre) { C.l = C.l.filter(function (x) { return x.n || x.nom; }); C.l.push(ligne()); }
    box.innerHTML = '<div class="co no-relabel"><div><h2>Courriers à Orange</h2>' + (err ? '<div class="co-av">Chargement impossible : ' + h(err) + "</div>" : "") +
      (!M && !err ? '<div class="co-av"><b>Ajoutez d\'abord votre modèle.</b><br>Il contient le logo, le pied de page et le cachet. À faire une seule fois.<br><br><button class="btn btn-yellow" id="co-mod">Choisir le fichier modèle</button></div>' : "") +
      '<div class="co-t">' + Object.keys(T).map(function (k) { return '<button data-type="' + k + '" aria-pressed="' + (k === C.type) + '">' + T[k].nom + "</button>"; }).join("") + "</div>" +
      (t.num ? '<div class="co-c">' + (dem.length ? '<button class="btn btn-dark" id="co-cons" style="width:100%;padding:12px;margin-bottom:14px">Consolider les demandes en attente (' + dem.length + ")</button>" : "") +
        '<div class="co-l co-lh' + (t.forfait ? "" : " s") + '"><span>Numéro</span><span>Nom</span>' + (t.forfait ? "<span>Forfait</span><span>F / mois</span>" : "") + "<span></span></div>" +
        C.l.map(function (x, i) { return '<div class="co-l' + (t.forfait ? "" : " s") + '" data-i="' + i + '"><input data-c="n" autocomplete="off" placeholder="' + (i && !libre ? "Autre personne" : "Numéro ou nom") + '" aria-label="Numéro ou nom à chercher" value="' + h(x.n) + '"><input data-c="nom" autocomplete="off" placeholder="Nom" aria-label="Nom" value="' + h(x.nom) + '">' + (t.forfait ? '<select data-c="f" aria-label="Forfait"><option value="">Choisir le forfait</option>' + opt(FORFAITS.map(function (f) { return f[0]; }), x.f) + '</select><input data-c="d" inputmode="numeric" placeholder="F / mois" aria-label="Dotation par mois" value="' + h(x.d) + '">' : "") + '<button' + (!libre && !x.n && !x.nom ? ' style="visibility:hidden"' : "") + ' data-x="' + i + '" aria-label="Enlever ce numéro">×</button><small class="co-et"></small></div>'; }).join("") +
        (libre ? '<button class="btn btn-dark" id="co-plus">Ajouter un numéro</button>' : "") + "</div>" : "") +
      '<div class="co-c"><div class="co-g">' + (t.site ? "<label>" + (C.type === "ftth" ? "Formule fibre" : "Débit") + '<select data-k="formule">' + opt(C.type === "ftth" ? FIBRES : DEBITS, C.formule) + "</select></label>" + champ("Nombre de lignes", "nb", 0, 'type="number" min="1" max="50"') + (C.type === "lsi" ? '<label class="w">Type de liaison<select data-k="lien"><option value="principale"' + (C.lien === "principale" ? " selected" : "") + '>Liaison principale</option><option value="backup"' + (C.lien === "backup" ? " selected" : "") + ">Liaison de secours (backup)</option></select></label>" : "") + champ("Situation géographique", "site", 1, 'placeholder="Quartier, immeuble, repère"') + champ("Coordonnées GPS (facultatif)", "gps", 1) : "") +
      champ("Compte client", "compte") + champ("Date", "date", 0, 'type="date"') + champ("Destinataire", "a") + champ("Motif (facultatif)", "motif") + "</div>" +
      '<label class="co-ck"><input type="checkbox" id="co-cachet"' + (C.cachet ? " checked" : "") + (M && M.cachet ? "" : " disabled") + ">Mettre le cachet de l'entreprise</label></div>" +
      '<div class="co-manque" id="co-manque"></div><div class="co-c co-envoi"><label>Petit mot pour Orange (facultatif)<input data-k="mot" placeholder="Exemple : merci de traiter en urgence" value="' + h(C.mot) + '"></label><button class="btn btn-yellow" id="co-env">Envoyer à Orange</button></div><div class="co-b"><button class="btn btn-dark" id="co-pdf">Télécharger le PDF</button><button class="btn btn-dark" id="co-imp">Imprimer</button></div>' +
      '<div class="co-c" style="margin-top:12px"><b style="font-size:15px">Derniers courriers</b><div id="co-histo" style="margin-top:8px"></div></div>' +
      (M ? '<button class="btn btn-dark btn-sm" id="co-mod">Changer le modèle ou le cachet</button>' : "") + '<input type="file" id="co-file" accept=".json,application/json,image/png,image/jpeg" style="display:none"></div><div id="co-vue"><div class="co-msg">Préparation de l\'aperçu…</div></div></div>';
    box.querySelectorAll("[data-type]").forEach(function (b) { b.onclick = function () { var k = b.dataset.type, n = neuf(k); if (T[k].num && T[C.type].num) n.l = C.l; n.date = C.date; C = n; dessiner(); }; });
    box.querySelectorAll("[data-k]").forEach(function (e) { e.oninput = function () { var k = e.dataset.k; if (e.value === "__autre") { var v = prompt("Écrivez la formule ou le débit :"); if (v) C[k] = v.trim(); dessiner(); return; } C[k] = k === "nb" ? Math.max(1, parseInt(e.value, 10) || 1) : e.value; maj(); }; });
    box.querySelectorAll(".co-l[data-i]").forEach(function (r) { var x = C.l[r.dataset.i];
      var et = function () { var t = etatDe(x), z = r.querySelector(".co-et"); z.textContent = t[0]; z.style.color = t[1] ? "var(--orange)" : ""; }; et();
      r.querySelectorAll("[data-c=n],[data-c=nom]").forEach(function (e) { e.onfocus = e.onclick = function () { if (!box.querySelector(".co-dl") || !r.querySelector(".co-dl")) liste(r, x, e); }; e.onblur = fermer; e.onkeydown = clavier; });
      r.querySelectorAll("[data-c]").forEach(function (e) {
      e.oninput = function () {
        var k = e.dataset.c;
        if (k === "f") { if (e.value === "__autre") { var v = prompt("Écrivez le nom du forfait :"); if (v) { x.f = v.trim(); x.d = ""; } dessiner(); return; } x.f = e.value; var f = FORFAITS.filter(function (y) { return y[0] === x.f; })[0]; if (f) { x.d = String(f[1]); r.querySelector("[data-c=d]").value = x.d; } }
        else if (k === "n") {
          var ns = e.value.match(/\d[\d .-]{7,}\d/g) || [];                          // plusieurs numéros collés d'un coup
          if (ns.length === 1 && dg(ns[0]).length > 10 && dg(ns[0]).length % 10 === 0) ns = dg(ns[0]).match(/\d{10}/g);
          if (ns.length > 1) { var i = +r.dataset.i; C.l.splice.apply(C.l, [i, 1].concat(ns.map(function (z) { return remplir(Object.assign({}, x, { n: tel(z), nom: "" })); }))); dessiner(); return; }
          x.n = e.value; if (dg(x.n).length === 10 && (!libre || trouve(x.n))) { remplir(x); dessiner(); var q = box.querySelector('.co-l[data-i="' + r.dataset.i + '"] [data-c=n]'); q.onfocus = null; q.focus(); return; }
          et(); liste(r, x, e);
        } else { x[k] = e.value; if (k === "nom") liste(r, x, e); }
        maj();
      }; }); });
    box.querySelectorAll("[data-x]").forEach(function (b) { b.onclick = function () { C.l.splice(b.dataset.x, 1); if (!C.l.length) C.l.push(ligne()); dessiner(); }; });
    var on = function (i, f) { var e = $(i); if (e) e.onclick = f; };
    on("co-plus", function () { C.l.push(Object.assign(ligne(), { f: C.l[C.l.length - 1].f, d: C.l[C.l.length - 1].d })); dessiner(); var a = box.querySelectorAll("[data-c=n]"); a[a.length - 1].focus(); });
    on("co-cons", consolider); on("co-pdf", telecharger); on("co-imp", imprimer); on("co-env", envoyer); on("co-mod", function () { $("co-file").click(); });
    $("co-cachet").onchange = function () { C.cachet = this.checked; maj(); }; $("co-file").onchange = function () { if (this.files[0]) importer(this.files[0]); };
    histo(); maj();
  }
  // ── Numéros de la base : flotte, demandes, archives (et Internet pour une résiliation) ──
  function choix() {
    var vu = {}, out = [], ajout = C.type === "integration" || C.type === "reintegration";
    var met = function (l, etat, dedans) { l.forEach(function (b) {
      var n = tel(b.msisdn || b.numero); if (n.length !== 10 || vu[n]) return; vu[n] = 1;
      out.push({ n: n, nom: b.nom || b.titulaire || "", soc: b.societe || "", dot: b.dotation || "", compte: b.compte || "", etat: etat, dedans: dedans });
    }); };
    if (ajout) { met(pourType(), "Demande en attente", false); met(BASE, "Déjà dans la flotte", true); met(DEMS.filter(function (d) { return d.action === "AJOUT"; }), "Demande en attente", false); met(ARCH, "Archives", false); }
    else { met(BASE, "Dans la flotte", true); if (C.type === "resiliation") met(NET, "Internet", true); met(ARCH, "Archives", false); }
    out.sort(function (a, b) { return (a.dedans === b.dedans ? 0 : a.dedans ? 1 : -1) * (ajout ? 1 : -1); }); // à (ré)intégrer : archives et demandes d'abord ; à retirer : la flotte d'abord
    return out;
  }
  function trouve(n) { n = tel(n); return choix().filter(function (c) { return c.n === n; })[0]; }
  function remplir(x) {
    var c = trouve(x.n); if (!c) return x;
    x.nom = c.nom; if (c.dot) { var f = forfaitDe(c.dot); x.f = f.f; x.d = f.d; }
    if (lignes().length <= 1 && M && M.comptes) C.compte = c.compte || M.comptes[T[C.type].cpt] || C.compte;
    return x;
  }
  function etatDe(x) { // petit texte sous le numéro
    if (dg(x.n).length !== 10) return ["", 0];
    var c = trouve(x.n), ajout = C.type === "integration" || C.type === "reintegration";
    if (!c) return ajout ? ["Nouveau numéro, pas encore dans la base", 0] : ["Ce numéro n'est pas dans la base : vérifiez-le", 1];
    return [c.etat + (c.soc ? " · " + c.soc : ""), ajout ? c.dedans : !c.dedans];
  }
  function sans(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function liste(rang, x, champN) {
    fermer(); var q = sans(champN.value).trim(), nq = dg(q), pris = {}; C.l.forEach(function (y) { if (y !== x) pris[tel(y.n)] = 1; });
    if (champN.dataset.c === "nom" && dg(x.n)) return;
    var r = choix().filter(function (c) { return !pris[c.n] && (!q || (nq && !/[a-z]/.test(q) ? c.n.indexOf(nq) >= 0 : q.split(/\s+/).every(function (m) { return sans(c.nom + " " + c.soc + " " + c.n).indexOf(m) >= 0; }))); });
    if (!r.length || (r.length === 1 && r[0].n === dg(x.n))) return;
    var z = document.createElement("div"); z.className = "co-dl"; z.setAttribute("role", "listbox");
    z.innerHTML = r.slice(0, 60).map(function (c) { return '<button type="button" role="option" tabindex="-1" data-n="' + c.n + '"><b>' + c.n + "</b><span>" + (h(c.nom) || "Sans nom") + "<small>" + h([c.soc, c.etat].filter(Boolean).join(" · ")) + "</small></span></button>"; }).join("") + (r.length > 60 ? '<div class="co-dm">' + (r.length - 60) + " autres : tapez un nom ou un numéro</div>" : "");
    z.onmousedown = function (e) { e.preventDefault(); }; // garde le champ actif pendant le choix
    z.onclick = function (e) { var b = e.target.closest("[data-n]"); if (b) { x.n = b.dataset.n; x.nom = ""; remplir(x); fermer(); dessiner(); } };
    rang.appendChild(z);
  }
  function fermer() { var z = box && box.querySelector(".co-dl"); if (z) z.remove(); }
  function clavier(e) {
    var z = box.querySelector(".co-dl"); if (!z) return; var b = [].slice.call(z.querySelectorAll("button")), i = b.findIndex(function (k) { return k.classList.contains("on"); });
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (i >= 0) b[i].classList.remove("on"); i = Math.max(0, Math.min(b.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))); b[i].classList.add("on"); b[i].scrollIntoView({ block: "nearest" }); }
    else if (e.key === "Enter" && i >= 0) { e.preventDefault(); b[i].click(); } else if (e.key === "Escape") fermer();
  }
  // Fichier modèle (.json) ou simple image de cachet (PNG / JPG)
  function importer(f) {
    var img = /^image\//.test(f.type), r = new FileReader();
    r.onload = async function () {
      try {
        var m; if (img) { if (!M) throw new Error("choisissez d'abord le fichier modèle"); m = Object.assign({}, M, { cachet: await enPng(r.result) }); }
        else { m = JSON.parse(r.result); if (m.type !== "modele-courrier") throw new Error("ce n'est pas un modèle de courrier"); ["logo", "fond", "pied", "cachet"].forEach(function (k) { if (m[k] && !/^data:image\/png;base64,/.test(m[k])) throw new Error("image non valide"); }); }
        var res = await table("flotte_config").upsert({ key: CLE, value: JSON.stringify(m) }, { onConflict: "key" }); if (res.error) throw new Error(res.error.message);
        M = m; C = Object.assign(C, { compte: C.compte || (m.comptes || {})[T[C.type].cpt] || "" }); showToast(img ? "Cachet changé" : "Modèle enregistré"); dessiner();
      } catch (e) { showToast("Import impossible : " + e.message, "warn"); }
    };
    if (img) r.readAsDataURL(f); else r.readAsText(f);
  }
  function enPng(u) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { var k = Math.min(1, 700 / i.width), c = document.createElement("canvas"); c.width = i.width * k; c.height = i.height * k; c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); ok(c.toDataURL("image/png")); }; i.onerror = function () { no(new Error("image illisible")); }; i.src = u; }); }

  // Depuis « Demandes » : ouvre le bon courrier, déjà rempli avec ces demandes Orange
  function typeDe(r) { return r.action === "RETRAIT" ? "prepaye" : r.action !== "AJOUT" ? "" : /^demande de r[ée]int/i.test(r.motif || "") ? "reintegration" : "integration"; }
  window.Courriers = { type: typeDe, nom: function (t) { return T[t].nom; }, ouvrir: function (type, l) {
    C = neuf(type); C.l = l.map(function (r) { var f = forfaitDe(r.dotation); return { n: tel(r.msisdn), nom: r.nom || "", f: f.f, d: f.d }; });
    FlotteSpaces.switchSpace("courriers"); window.scrollTo(0, 0);
  } };
  window.renderCourriers = function (el) { box = el; pret = false; dessiner(); charger(); };
  window.oublierCourriers = function () { M = C = null; BASE = []; DEMS = []; ARCH = []; NET = []; HIST = []; pret = false; };
})();
