// ════════════════════════════════════════════════════════════════
//  Tableau de bord : chiffres, graphiques et derniers mouvements de
//  toutes les flottes (MTN + Orange). Réservé à l'administrateur.
//  Lecture seule : rien n'est modifié dans les bases.
// ════════════════════════════════════════════════════════════════
(function () {
  var MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  var F = { op: "Tous", soc: "", per: "12", mes: "n" }, D = null, busy = false, err = "", at = null, box = null;
  var OPS = ["MTN", "Orange"];
  var MV = [["ajout", "Ajouts", "var(--v1)"], ["retrait", "Retraits", "var(--v2)"], ["dot", "Dotations modifiées", "var(--v3)"]];

  function h(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function num(s) { return parseInt(String(s == null ? "" : s).replace(/[^\d]/g, ""), 10) || 0; }
  function fr(n) { return Math.round(n).toLocaleString("fr-FR"); }
  function court(n) { return n >= 1e6 ? (n / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " M" : n >= 1e4 ? fr(n / 1e3) + " k" : fr(n); }
  function k9(m) { return String(m || "").replace(/\D/g, "").slice(-9); }
  function quand(s) {
    var m = String(s || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\D+(\d{1,2}):(\d{2}))?/);
    if (m) return new Date(+m[3], m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0));
    m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? new Date(+m[1], m[2] - 1, +m[3]) : null;
  }
  function cle(d) { return d.getFullYear() * 12 + d.getMonth(); }
  function nomMois(k) { return MOIS[k % 12] + " " + Math.floor(k / 12); }
  function societe(s) { return String(s || "").trim().toUpperCase() || "Sans société"; }

  // Lecture directe des tables, sans passer par l'opérateur affiché
  async function lire(t) {
    var from = Object.getPrototypeOf(SB).from, all = [], i = 0;
    for (;;) {
      var r = await from.call(SB, t).select("*").order("uid", { ascending: true }).range(i, i + 999);
      if (r.error) throw new Error(r.error.message);
      all = all.concat(r.data || []);
      if (!r.data || r.data.length < 1000) return all;
      i += 1000;
    }
  }
  async function charger() {
    if (busy) return; busy = true; err = ""; dessiner();
    try {
      var T = ["flotte_records", "flotte_archives", "flotte_journal", "flotte_requests", "orange_flotte_records", "orange_flotte_archives", "orange_flotte_journal", "orange_flotte_requests", "mtn_internet", "orange_internet", "orange_gps", "licences_factures"];
      var R = await Promise.all(T.map(lire)), rec = [], dem = [], mv = [];
      OPS.forEach(function (op, i) {
        var o = i * 4;
        R[o].forEach(function (r) { rec.push({ op: op, soc: societe(r.societe), dot: num(r.dotation), nom: String(r.nom || "").trim(), num: r.msisdn, fn: r.fonction || "", zone: r.zone || "", cat: r.categorie || (window.niveauFonction ? niveauFonction(r.fonction || "") : "À classer") }); });
        R[o + 3].forEach(function (r) { dem.push({ op: op, action: r.action, soc: societe(r.societe), env: /envoy[ée]+e? à (MTN|Orange) le/i.test(r.motif || "") }); });
        // Le journal n'indique pas toujours la société : on la retrouve par le numéro
        var de = {};
        [R[o + 1], R[o]].forEach(function (l) { l.forEach(function (r) { if (String(r.societe || "").trim()) de[k9(r.msisdn)] = societe(r.societe); }); });
        // Un numéro compte une seule fois par mois et par type de mouvement
        // (le journal et les archives notent parfois le même retrait).
        var vu = {};
        var add = function (type, date, r) {
          var d = quand(date), n = k9(r.msisdn); if (!d || n.length < 8) return;
          var id = type + cle(d) + n; if (vu[id]) return; vu[id] = 1;
          mv.push({ op: op, type: type, d: d, m: cle(d), num: r.msisdn, nom: r.nom || "", soc: String(r.societe || "").trim() ? societe(r.societe) : de[n] || societe(""), dot: num(r.dotation), motif: r.motif || "" });
        };
        R[o + 1].forEach(function (r) { add("retrait", r.date_retrait, r); });
        R[o + 2].forEach(function (r) {
          var t = String(r.type || "").toUpperCase();
          if (t === "AJOUT" || t === "REACTIVATION") add("ajout", r.date, r);
          else if (t === "RETRAIT" || t === "RESILIATION") add("retrait", r.date, r);
          else if (t === "DOTATION" || (t === "MODIFICATION" && /dotation/i.test(r.motif || ""))) add("dot", r.date, r);
        });
      });
      mv.sort(function (a, b) { return b.d - a.d; });
      var s = function (rows) { return rows.map(function (r) { return { soc: societe(r.societe), m: num(r.montant) }; }); };
      D = { lic: R[11], rec: rec, dem: dem, mv: mv, serv: { mtn_internet: s(R[8]), orange_internet: s(R[9].filter(function (r) { return r.compte !== "32155201"; })), orange_fixe: s(R[9].filter(function (r) { return r.compte === "32155201"; })), orange_gps: s(R[10]) } };
      at = new Date();
    } catch (e) { err = e.message || String(e); }
    busy = false; dessiner();
  }

  // ── Calculs selon les filtres ──
  function okSoc(x) { return !F.soc || x.soc === F.soc; }
  function okOp(x) { return (F.op === "Tous" || x.op === F.op) && okSoc(x); }
  function serv(k) { var l = D.serv[k].filter(okSoc); return { n: l.length, m: l.reduce(function (a, r) { return a + r.m; }, 0) }; }
  function calc() {
    var now = cle(new Date()) - (F.per === "d" ? 1 : 0), mv = D.mv.filter(okOp), first = mv.length ? Math.min.apply(null, mv.map(function (x) { return x.m; })) : now;
    var from = F.per === "1" || F.per === "d" ? now : F.per === "3" ? now - 2 : F.per === "an" ? now - (now % 12) : F.per === "12" ? now - 11 : first;
    var rec = D.rec.filter(okOp); mv = mv.filter(function (x) { return x.m >= from && x.m <= now; });
    var mois = [];
    for (var k = Math.max(from, F.per === "tout" ? first : Math.min(first, now)); k <= now; k++) mois.push({ k: k, ajout: 0, retrait: 0, dot: 0 });
    var idx = {}; mois.forEach(function (m) { idx[m.k] = m; });
    var tot = { ajout: 0, retrait: 0, dot: 0, libere: 0 };
    mv.forEach(function (x) { tot[x.type]++; if (x.type === "retrait") tot.libere += x.dot; if (idx[x.m]) idx[x.m][x.type]++; });
    var soc = {};
    rec.forEach(function (r) { var s = soc[r.soc] = soc[r.soc] || { nom: r.soc, n: { MTN: 0, Orange: 0 }, d: { MTN: 0, Orange: 0 } }; s.n[r.op]++; s.d[r.op] += r.dot; });
    var tr = [["Sans dotation", 0, 0], ["Moins de 5 000", 1, 4999], ["5 000 à 9 999", 5000, 9999], ["10 000 à 19 999", 10000, 19999], ["20 000 à 29 999", 20000, 29999], ["30 000 et plus", 30000, Infinity]]
      .map(function (t) { return { nom: t[0], n: rec.filter(function (r) { return r.dot >= t[1] && r.dot <= t[2]; }).length }; });
    return { rec: rec, mv: mv, mois: mois, tot: tot, tr: tr,
      dot: rec.reduce(function (s, r) { return s + r.dot; }, 0), sansNom: rec.filter(function (r) { return !r.nom; }).length,
      dem: D.dem.filter(okOp).length, env: D.dem.filter(okOp).filter(function (x) { return x.env; }).length, soc: Object.keys(soc).map(function (s) { return soc[s]; }) };
  }

  function socs() { var o = {}; D.rec.concat(D.mv).forEach(function (r) { o[r.soc] = 1; }); return Object.keys(o).sort(function (a, b) { return a.localeCompare(b, "fr"); }); }

  // ── Dessin ──
  function pas(max) { var p = Math.pow(10, Math.floor(Math.log10(max / 4 || 1))), n = max / 4 / p; return Math.max(1, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p); }
  function barre(x, y, w, ht) { // coins arrondis en haut seulement
    var r = Math.min(4, w / 2, ht); return "M" + x + "," + (y + ht) + "V" + (y + r) + "Q" + x + "," + y + " " + (x + r) + "," + y + "H" + (x + w - r) + "Q" + (x + w) + "," + y + " " + (x + w) + "," + (y + r) + "V" + (y + ht) + "Z";
  }
  function barresH(rows, max, unite) { // rows : {nom, parts:[[label,couleur,valeur]], total}
    return '<div class="bi-hb">' + rows.map(function (r) {
      return '<div class="bi-hr" tabindex="0" data-tip="' + h("<b>" + h(r.nom) + "</b>" + r.parts.map(function (p) { return '<div><i style="background:' + p[1] + '"></i>' + p[0] + "<strong>" + fr(p[2]) + unite + "</strong></div>"; }).join("")) + '"><span class="bi-hn">' + h(r.nom) + '</span><span class="bi-ht"><span class="bi-hf">' +
        r.parts.filter(function (p) { return p[2] > 0; }).map(function (p) { return '<i style="width:' + (max ? p[2] / max * 100 : 0) + "%;background:" + p[1] + '"></i>'; }).join("") + '</span><em>' + court(r.total) + "</em></span></div>";
    }).join("") + "</div>";
  }
  function gSoc(c) {
    var k = F.mes, sum = function (s) { return s[k].MTN + s[k].Orange; }, l = c.soc.slice().sort(function (a, b) { return sum(b) - sum(a); });
    if (!l.length) return '<div class="bi-vide">Aucun numéro.</div>';
    if (l.length > 10) { var r = l.splice(9), o = { nom: "Autres (" + r.length + " sociétés)", n: { MTN: 0, Orange: 0 }, d: { MTN: 0, Orange: 0 } }; r.forEach(function (s) { OPS.forEach(function (p) { o.n[p] += s.n[p]; o.d[p] += s.d[p]; }); }); l.push(o); }
    return barresH(l.map(function (s) { return { nom: s.nom, total: sum(s), parts: OPS.filter(function (o) { return F.op === "Tous" || F.op === o; }).map(function (o) { return [o, o === "MTN" ? "var(--v4)" : "var(--v5)", s[k][o]]; }) }; }), Math.max.apply(null, l.map(sum)), k === "d" ? " F" : "");
  }
  function leg(l) { return '<div class="bi-leg">' + l.map(function (x) { return '<span><i style="background:' + x[1] + '"></i>' + x[0] + "</span>"; }).join("") + "</div>"; }
  function kpi(v, l, n, k) { return '<button type="button" class="bi-k" data-k="' + k + '"><span>' + l + "</span><b>" + v + "</b><small>" + (n || "&nbsp;") + "</small><em>Voir la liste</em></button>"; }

  // ── Une case du haut ouvre la liste qui va avec ──
  function liste(k, c, part, nom) {   // part : seulement les numéros d'une part de cercle
    if (k === "dem" && STATE.auth.role !== "admin") { showToast("Demandes en cours de traitement"); return; }
    if (k === "dem") { FlotteSpaces.switchSpace(F.op === "Orange" ? "orange_mobile" : "mtn_mobile").then(function () { showView("pending"); }); return; }
    var mvt = k === "ajout" || k === "retrait" || k === "libere", l, titre;
    if (mvt) { l = c.mv.filter(function (x) { return x.type === (k === "ajout" ? "ajout" : "retrait"); }); titre = k === "ajout" ? "Ajouts" : k === "retrait" ? "Retraits" : "Dotation des numéros retirés"; }
    else { l = c.rec.slice(); titre = k === "dot" ? "Dotation par numéro" : "Numéros actifs"; }
    if (part) { l = l.filter(part); titre = h(nom); }
    if (k === "dot" || k === "libere") l = l.slice().sort(function (a, b) { return b.dot - a.dot; });
    var m = document.getElementById("bi-liste"); if (m) m.remove();
    m = document.createElement("div"); m.id = "bi-liste"; m.className = "bi no-relabel"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", titre);
    m.innerHTML = '<div class="bi-lb"><div class="bi-lt"><h3>' + titre + '<small id="bi-ln"></small></h3><button type="button" class="btn btn-dark" id="bi-lx">Fermer</button></div><input type="search" id="bi-lq" placeholder="Chercher un nom, un numéro, une société"><div class="bi-ls" id="bi-ll"></div></div>';
    document.body.appendChild(m); document.body.style.overflow = "hidden";
    var retour = document.activeElement, max = 60;
    var fermer = function () { m.remove(); document.body.style.overflow = ""; document.removeEventListener("keydown", esc); if (retour && retour.isConnected) retour.focus(); };
    var esc = function (e) { if (e.key === "Escape") fermer(); };
    var voir = function () {
      var q = document.getElementById("bi-lq").value.trim().toLowerCase(), qn = q.replace(/\s/g, "");
      var r = q ? l.filter(function (x) { return (x.nom + " " + x.soc + " " + x.op + " " + (x.fn || "") + " " + (x.motif || "")).toLowerCase().indexOf(q) >= 0 || (/^\d+$/.test(qn) && String(x.num).indexOf(qn) >= 0); }) : l;
      document.getElementById("bi-ln").textContent = fr(r.length) + (r.length > 1 ? " numéros · " : " numéro · ") + fr(r.reduce(function (s, x) { return s + x.dot; }, 0)) + " F par mois";
      var z = document.getElementById("bi-ll");
      z.innerHTML = r.slice(0, max).map(function (x) {
        return '<div class="bi-li"><i style="background:' + (x.op === "MTN" ? "var(--v4)" : "var(--v5)") + '"></i><div><b>' + h(x.num) + "</b> " + h(x.nom || "sans nom") + "<small>" + h([x.op, x.soc, mvt ? x.d.toLocaleDateString("fr-FR") : x.fn].filter(Boolean).join(" · ")) + (mvt && x.motif ? "<br>" + h(x.motif) : "") + "</small></div><strong>" + (x.dot ? fr(x.dot) + " F" : "—") + "</strong></div>"; }).join("") || '<div class="bi-vide">Aucun numéro.</div>';
      if (r.length > max) { var b = document.createElement("button"); b.type = "button"; b.className = "btn btn-dark"; b.style.cssText = "width:100%;padding:13px;margin:10px 0"; b.textContent = "Voir plus (" + fr(r.length - max) + ")"; b.onclick = function () { max += 100; voir(); }; z.appendChild(b); }
    };
    document.getElementById("bi-lq").oninput = function () { max = 60; voir(); };
    document.getElementById("bi-lx").onclick = fermer; m.onclick = function (e) { if (e.target === m) fermer(); };
    document.addEventListener("keydown", esc); voir(); document.getElementById("bi-lx").focus();
  }
  // Trois grands cercles : numéros par société, dotation par catégorie, coût par service
  var PARTS = [];   // ce qu'ouvre chaque part
  var COUL = ["var(--v1)", "var(--v2)", "var(--v3)", "var(--v4)", "var(--v6)", "var(--v5)"];
  function groupe(l, cle, val) { var o = {}; l.forEach(function (x) { o[cle(x)] = (o[cle(x)] || 0) + val(x); }); return Object.keys(o).map(function (k) { return [k, o[k]]; }).filter(function (p) { return p[1] > 0; }); }
  function plusGrands(l, max, reste) { // les plus gros, le reste regroupé
    l = l.slice().sort(function (a, b) { return b[1] - a[1]; }); if (l.length <= max + 1) return l;
    return l.slice(0, max).concat([[reste, l.slice(max).reduce(function (t, p) { return t + p[1]; }, 0), 1, l.slice(max).map(function (p) { return p[0]; })]]);
  }
  function cercle(titre, l, unite, sous, ouvrir) {
    var tot = l.reduce(function (t, p) { return t + p[1]; }, 0), R = 82, C = 2 * Math.PI * R, pos = 0;
    if (!tot) return '<div class="bi-c bi-rond"><div class="bi-ch"><h3>' + titre + '</h3></div><div class="bi-vide">Aucune donnée.</div></div>';
    var pc = function (v) { var x = v / tot * 100; return (x >= 10 ? Math.round(x) : x.toLocaleString("fr-FR", { maximumFractionDigits: 1 })) + " %"; };
    l = l.map(function (p, i) { return { n: p[0], v: p[1], c: p[2] || i >= COUL.length ? "var(--muted)" : COUL[i], r: PARTS.push(function () { ouvrir(p[0], p[3]); }) - 1 }; });
    var arcs = l.map(function (p) {
      var a = p.v / tot * C, g = l.length > 1 ? Math.min(2.5, a * .4) : 0, t = '<circle cx="110" cy="110" r="' + R + '" fill="none" stroke="' + p.c + '" stroke-width="34" stroke-dasharray="' + (a - g) + " " + (C - a + g) + '" stroke-dashoffset="' + -pos + '" data-r="' + p.r + '" data-tip="' + h("<b>" + h(p.n) + "</b><div>" + fr(p.v) + unite + "<strong>" + pc(p.v) + "</strong></div>") + '"/>';
      pos += a; return t;
    }).join("");
    return '<div class="bi-c bi-rond"><div class="bi-ch"><h3>' + titre + '</h3></div><svg viewBox="0 0 220 220" role="img" aria-label="' + h(titre + " : " + l.map(function (p) { return p.n + " " + pc(p.v); }).join(", ")) + '"><g transform="rotate(-90 110 110)">' + arcs + '</g><text class="bi-rt" x="110" y="113" text-anchor="middle">' + court(tot) + '</text><text x="110" y="133" text-anchor="middle">' + sous + "</text></svg>" +
      '<ul>' + l.map(function (p) { return '<li><button type="button" data-r="' + p.r + '"><i style="background:' + p.c + '"></i><span>' + h(p.n) + "</span><b>" + (unite ? court(p.v) + " F" : fr(p.v)) + "</b><em>" + pc(p.v) + "</em></button></li>"; }).join("") + "</ul></div>";
  }
  // Licences Microsoft, en petit : rien si le compte n'y a pas accès (la base ne renvoie aucune facture)
  function licences() {
    if (!D.lic.length || !window.LicencesMS || F.op === "Orange") return "";
    var l = F.soc ? D.lic.filter(function (r) { return societe(r.societe) === F.soc; }) : D.lic, s = LicencesMS.somme(l); if (!l.length) return "";
    return cercle("Licences Microsoft (MTN)", [["À payer", s.du, 0, "du"], ["Réclamé sans bon signé", s.sans, 0, "sans"], ["Payé, encore réclamé", s.perdu, 0, ""], ["Déjà payé", s.paye - s.perdu, 0, "paye"]].filter(function (p) { return p[1] > 0; }), " F", fr(l.length) + " factures",
      function (n, f) { if (FlotteSpaces.visibles().indexOf("licences") < 0) return; LicencesMS.filtrer(f); FlotteSpaces.switchSpace("licences"); }).replace("bi-rond", "bi-rond petit");
  }
  function ronds(c, lignes) {
    var ordre = ["Holding", "Comité exécutif", "Comité de direction", "Responsables agents de maîtrise", "Agents de maîtrise", "Ouvriers"], cat = groupe(c.rec, function (x) { return x.cat; }, function (x) { return x.dot; }), o = {};
    cat.forEach(function (p) { o[p[0]] = p[1]; });
    var l = ordre.map(function (k) { return [k, o[k] || 0]; }), autres = cat.filter(function (p) { return ordre.indexOf(p[0]) < 0; }).reduce(function (t, p) { return t + p[1]; }, 0); if (autres) l.push(["À classer", autres, 1]);
    PARTS = [];
    var parCat = function (n) { liste("dot", c, function (x) { return n === "À classer" ? ordre.indexOf(x.cat) < 0 : x.cat === n; }, n); };
    var parSoc = function (n, plusieurs) { liste("act", c, function (x) { return plusieurs ? plusieurs.indexOf(x.soc) >= 0 : x.soc === n; }, n); };
    var ESP = { "MTN · Internet et LS": "mtn_internet", "Orange · Internet": "orange_internet", "Orange · Lignes fixes": "orange_fixe", "Orange · SIM GPS": "orange_gps" };
    var parServ = function (n) {
      if (!ESP[n]) return liste("dot", c, function (x) { return x.op === n.split(" ")[0]; }, n);
      if (FlotteSpaces.visibles().indexOf(ESP[n]) >= 0) FlotteSpaces.switchSpace(ESP[n]); else showToast(n + " : le détail n'est pas ouvert sur votre compte");
    };
    return '<div class="bi-ronds">' + cercle("Numéros par société", plusGrands(groupe(c.rec, function (x) { return x.soc; }, function () { return 1; }), 5, "Autres sociétés"), "", "numéros", parSoc) +
      cercle("Dotation par catégorie", l.filter(function (p) { return p[1]; }), " F", "F par mois", parCat) +
      cercle("Coût par service", lignes.map(function (s) { return [s[0] + " · " + s[1], s[2].m]; }).filter(function (p) { return p[1]; }), " F", "F par mois", parServ) + '</div><div class="bi-note" style="margin:-4px 0 12px">Cliquez sur une part pour ouvrir le détail. Coût par service : dotations pour les flottes mobiles, montants hors taxes pour Internet et GPS.</div>';
  }
  function seg(nom, val, opts) { return '<div class="bi-seg" role="group" aria-label="' + nom + '">' + opts.map(function (o) { return '<button data-f="' + nom + '" data-v="' + o[0] + '" aria-pressed="' + (val === o[0]) + '">' + o[1] + "</button>"; }).join("") + "</div>"; }

  function css() {
    if (document.getElementById("bi-css")) return;
    var s = document.createElement("style"); s.id = "bi-css";
    s.textContent =
      "html.light .bi{--v1:#257de0;--v2:#f47230;--v3:#00b894;--v4:#f2a600;--v5:#cc4a0a}.bi{--v1:#338ced;--v2:#e76624;--v3:#00a888;--v4:#bf8f14;--v5:#d2430d;color:var(--text)}" +
      ".op-btn.op-bilan.active{border-color:var(--yellow);background:color-mix(in srgb,var(--yellow) 12%,var(--s1))}" +
      ".bi-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}.bi-top h2{margin:0 auto 0 0;font-size:20px;font-weight:700}.bi-top h2 small{display:block;font-size:12px;font-weight:400;color:var(--muted);margin-top:2px}" +
      ".bi-seg{display:inline-flex;border:1px solid var(--brd);border-radius:9px;overflow:hidden;background:var(--s1)}.bi-seg button{border:0;background:none;color:var(--dim);font:500 13px var(--font);padding:8px 12px;cursor:pointer}.bi-seg button+button{border-left:1px solid var(--brd)}.bi-seg button[aria-pressed=true]{background:var(--accent-soft);color:var(--text);font-weight:600}" +
      ".bi #bi-soc{padding:9px 12px;border:1px solid var(--brd);border-radius:9px;background:var(--s1);color:var(--text);font:600 13px var(--font);max-width:100%;width:auto}@media(max-width:820px){.bi #bi-soc{width:100%}}" +
      ".bi-ks{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;margin-bottom:12px}.bi-k,.bi-c{background:var(--card-bg);border:1px solid var(--brd);border-radius:12px}.bi-k{padding:14px 16px;min-width:0}.bi-k span{font-size:13px;color:var(--muted);display:block}.bi-k b{display:block;font-size:26px;font-weight:700;margin:4px 0 2px;font-variant-numeric:normal;white-space:nowrap}.bi-k small{font-size:12px;color:var(--muted);display:block}.bi-k{text-align:left;font-family:var(--font);color:var(--text);cursor:pointer}.bi-k:hover{border-color:var(--blue)}.bi-k:focus-visible{outline:2px solid var(--blue);outline-offset:2px}.bi-k em{display:block;font:600 12px var(--font);color:var(--blue);margin-top:7px}@media print{.bi-k em{display:none}}" +
      "#bi-liste{position:fixed;inset:0;z-index:2500;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:24px}.bi-lb{background:var(--card-bg);border:1px solid var(--brd);border-radius:14px;width:100%;max-width:760px;max-height:100%;height:820px;display:flex;flex-direction:column;overflow:hidden}.bi-lt{display:flex;gap:12px;align-items:center;padding:16px 18px 12px}.bi-lt h3{margin:0 auto 0 0;font-size:18px;min-width:0}.bi-lt small{display:block;font-size:13px;font-weight:400;color:var(--muted);margin-top:3px}#bi-lq{margin:0 18px 10px;padding:12px;border:1px solid var(--brd);border-radius:9px;background:var(--input-bg);color:var(--text);font:16px var(--font);width:auto}.bi-ls{overflow-y:auto;padding:0 18px calc(12px + env(safe-area-inset-bottom));flex:1}.bi-li{display:flex;gap:11px;padding:11px 0;border-top:1px solid var(--brd);font-size:14px;align-items:flex-start}.bi-li i{width:10px;height:10px;border-radius:50%;flex:none;margin-top:5px}.bi-li div{flex:1;min-width:0;overflow-wrap:anywhere}.bi-li small{display:block;font-size:13px;color:var(--muted);margin-top:2px}.bi-li strong{white-space:nowrap}@media(max-width:700px){#bi-liste{padding:0}.bi-lb{border-radius:0;border:0;height:100%;max-width:none}}" +
      ".bi-g{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}.bi-c{padding:16px 18px;min-width:0}.bi-c.w{grid-column:1/-1}.bi-ch{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px}.bi-ch h3{margin:0 auto 0 0;font-size:15px;font-weight:600}" +
      ".bi svg{display:block;max-width:100%}.bi svg text{font:12px var(--font);fill:var(--muted);font-variant-numeric:tabular-nums}.bi svg .bi-val{fill:var(--text);font-weight:600}.bi-grid{stroke:var(--brd);stroke-width:1}.bi-hit{fill:transparent;outline:none}.bi-hit:hover,.bi-hit:focus-visible{fill:color-mix(in srgb,var(--text) 6%,transparent)}" +
      ".bi-leg{display:flex;gap:14px;flex-wrap:wrap;font-size:13px;color:var(--dim)}.bi-leg i,.bi-tip i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px}" +
      ".bi-hr{display:grid;grid-template-columns:minmax(90px,150px) 1fr;gap:12px;align-items:center;padding:5px 0;outline-offset:2px}.bi-hn{font-size:13px;color:var(--dim);overflow-wrap:anywhere;line-height:1.25}.bi-ht{display:flex;align-items:center;gap:8px;min-width:0}.bi-hf{display:flex;gap:2px;flex:1;height:18px;margin-right:0}.bi-hf i{height:18px;min-width:2px}.bi-hf i:last-child{border-radius:0 4px 4px 0}.bi-ht em{font:600 13px var(--font);font-variant-numeric:tabular-nums;flex:0 0 52px;text-align:right}.bi-hr:hover .bi-hf{opacity:.85}" +
      "html.light .bi{--v6:#7a5fd0}.bi{--v6:#9a82e6}.bi-ronds{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:12px}.bi-rond svg{width:100%;max-width:240px;margin:0 auto 14px}.bi-rond circle{cursor:pointer}.bi-rond circle:hover{stroke-width:38}.bi .bi-rond svg .bi-rt{font:700 30px var(--font);fill:var(--text)}.bi-rond ul{list-style:none;margin:0;padding:0;font-size:13px}.bi-rond li button{display:flex;align-items:center;gap:8px;width:100%;padding:7px 6px;border:0;border-radius:7px;background:none;font:13px var(--font);color:var(--dim);text-align:left;cursor:pointer}.bi-rond li button:hover{background:var(--tbl-hover)}.bi-rond li i{width:11px;height:11px;border-radius:3px;flex:none}.bi-rond li span{flex:1;min-width:0;overflow-wrap:anywhere}.bi-rond li b{color:var(--text);white-space:nowrap}.bi-rond li em{font-style:normal;flex:0 0 46px;text-align:right}.bi-mv{padding:10px 18px}.bi .bi-mv details{margin:0}.bi-rond.petit{display:grid;grid-template-columns:170px minmax(0,1fr);gap:4px 20px;align-items:center;align-content:start}.bi-rond.petit .bi-ch{grid-column:1/-1}.bi-rond.petit svg{margin:0}@media(max-width:520px){.bi-rond.petit{grid-template-columns:minmax(0,1fr)}.bi-rond.petit svg{margin:0 auto}}@media(max-width:900px){.bi-ronds{grid-template-columns:minmax(0,1fr)}}" +
      ".bi-t{width:100%;border-collapse:collapse;font-size:13px}.bi-t th{text-align:left;color:var(--muted);font-weight:500;padding:7px 8px;border-bottom:1px solid var(--brd)}.bi-t td{padding:8px;border-bottom:1px solid var(--brd);vertical-align:top}.bi-t .n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.bi-t tr:last-child td{border-bottom:0}.bi-sc{overflow-x:auto}" +
      ".bi-vide{padding:36px 0;text-align:center;color:var(--muted)}.bi-note{font-size:12px;color:var(--muted);margin-top:10px;line-height:1.5}.bi details{margin-top:12px;font-size:13px}.bi summary{cursor:pointer;color:var(--dim)}" +
      ".bi-tip{position:fixed;z-index:3000;pointer-events:none;background:var(--card-bg);color:var(--text);border:1px solid var(--brd);border-radius:10px;box-shadow:0 8px 24px var(--shadow);padding:9px 12px;font:13px var(--font);display:none;min-width:150px}.bi-tip div{display:flex;align-items:center;margin-top:4px}.bi-tip strong{margin-left:auto;padding-left:16px}" +
      "@media(max-width:1180px){.bi-ks{grid-template-columns:repeat(3,minmax(0,1fr))}}" +
      "@media(max-width:820px){.bi-g{grid-template-columns:minmax(0,1fr)}.bi-ks{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.bi-k{padding:12px}.bi-k b{font-size:21px}.bi-top h2{flex:1 1 100%}.bi-seg{max-width:100%;overflow-x:auto}.bi-seg button{padding:9px 10px;white-space:nowrap}.bi-c{padding:14px}.bi-hr{grid-template-columns:104px 1fr;gap:8px}}" +
      "@media print{.bi-ronds{grid-template-columns:repeat(3,minmax(0,1fr))!important}.bi-rond svg{max-width:170px}body.bi-print>*:not(#app-screen),body.bi-print #app-header,body.bi-print #main,body.bi-print .bi-act,body.bi-print .bi details,body.bi-print #m-fab{display:none!important}body.bi-print #space-main{padding:0!important}body.bi-print .bi-c,body.bi-print .bi-k{break-inside:avoid}body.bi-print .bi *{-webkit-print-color-adjust:exact;print-color-adjust:exact}@page{margin:12mm}}";
    document.head.appendChild(s);
  }

  var TYPE = { ajout: "Ajout", retrait: "Retrait", dot: "Dotation" };
  function dessiner() {
    if (!box || !box.isConnected || box.style.display === "none" || !window.FlotteSpaces || FlotteSpaces.current() !== "bilan") return;
    css();
    if (!D) { box.innerHTML = '<div class="bi"><div class="bi-vide">' + (err ? "Chargement impossible : " + h(err) + '<br><br><button class="btn btn-dark" id="bi-re">Réessayer</button>' : "Chargement du tableau de bord…") + "</div></div>"; var b = document.getElementById("bi-re"); if (b) b.onclick = charger; return; }
    var c = calc(), S = { mtn_internet: serv("mtn_internet"), orange_internet: serv("orange_internet"), orange_fixe: serv("orange_fixe"), orange_gps: serv("orange_gps") }, per = { "1": "ce mois-ci", d: "le mois dernier", "3": "sur 3 mois", an: "cette année", "12": "sur 12 mois", tout: "depuis le début" }[F.per];
    var mob = function (op) { var l = D.rec.filter(function (r) { return r.op === op && okSoc(r); }); return { n: l.length, m: l.reduce(function (s, r) { return s + r.dot; }, 0) }; };
    var lignes = [["MTN", "Flotte mobile", mob("MTN")], ["MTN", "Internet et LS", S.mtn_internet], ["Orange", "Flotte mobile", mob("Orange")], ["Orange", "Internet", S.orange_internet], ["Orange", "Lignes fixes", S.orange_fixe], ["Orange", "SIM GPS", S.orange_gps]].filter(function (s) { return F.op === "Tous" || s[0] === F.op; });
    var trMax = Math.max.apply(null, c.tr.map(function (t) { return t.n; }));
    box.innerHTML = '<div class="bi"><div class="bi-top"><h2>Tableau de bord<small>' + (busy ? "Actualisation…" : err ? "Actualisation impossible : " + h(err) : "Mis à jour à " + at.toTimeString().slice(0, 5)) + (F.op === "Tous" ? "" : " · " + F.op) + (F.soc ? " · " + h(F.soc) : "") + " · mouvements " + per + "</small></h2>" +
      '<div class="bi-act" style="display:contents">' + '<select id="bi-soc" aria-label="Société"><option value="">Toutes les sociétés</option>' + socs().map(function (s) { return "<option" + (s === F.soc ? " selected" : "") + ">" + h(s) + "</option>"; }).join("") + "</select>" + seg("op", F.op, [["Tous", "Tous"], ["MTN", "MTN"], ["Orange", "Orange"]]) + seg("per", F.per, [["1", "Ce mois"], ["d", "Mois dernier"], ["3", "3 mois"], ["an", "Cette année"], ["12", "12 mois"], ["tout", "Tout"]]) +
      '<button class="btn btn-dark" id="bi-re">Actualiser</button><button class="btn btn-dark" id="bi-xl">Excel</button><button class="btn btn-dark" id="bi-pdf">Imprimer / PDF</button></div></div>' +
      '<div class="bi-ks">' + kpi(fr(c.rec.length), "Numéros actifs", [c.tr[0].n ? fr(c.tr[0].n) + " sans dotation" : "", c.sansNom ? fr(c.sansNom) + " sans nom" : ""].filter(Boolean).join(" · ") || "tous complets", "act") + kpi(court(c.dot) + " F", "Dotation par mois", fr(c.dot) + " F", "dot") +
      kpi(fr(c.tot.ajout), "Ajouts", per, "ajout") + kpi(fr(c.tot.retrait), "Retraits", per, "retrait") + kpi(court(c.tot.libere) + " F", "Dotation des retirés", "par mois, " + per, "libere") + kpi(fr(c.dem), "Demandes en attente", fr(c.env) + " envoyée" + (c.env > 1 ? "s" : "") + " à l'opérateur · " + fr(c.dem - c.env) + " à envoyer", "dem") + "</div>" +
      ronds(c, lignes) + '<div class="bi-g"><div class="bi-c w bi-mv">' +
      '<details><summary>Voir les mouvements par mois</summary><div class="bi-sc"><table class="bi-t"><tr><th>Mois</th>' + MV.map(function (t) { return '<th class="n">' + t[1] + "</th>"; }).join("") + "</tr>" + c.mois.slice().reverse().map(function (m) { return "<tr><td>" + nomMois(m.k) + "</td>" + MV.map(function (t) { return '<td class="n">' + fr(m[t[0]]) + "</td>"; }).join("") + "</tr>"; }).join("") + "</table></div></details></div>" +
      '<div class="bi-c"><div class="bi-ch"><h3>Par société</h3>' + (F.op === "Tous" ? leg([["MTN", "var(--v4)"], ["Orange", "var(--v5)"]]) : "") + '<span class="bi-act">' + seg("mes", F.mes, [["n", "Numéros"], ["d", "Dotation"]]) + "</span></div>" + gSoc(c) + "</div>" +
      '<div class="bi-c"><div class="bi-ch"><h3>Numéros par niveau de dotation</h3></div>' + barresH(c.tr.map(function (t) { return { nom: t.nom, total: t.n, parts: [["Numéros", "var(--v1)", t.n]] }; }), trMax, "") + '<div class="bi-note">En FCFA par mois.</div></div>' +
      '<div class="bi-c"><div class="bi-ch"><h3>Toutes les lignes</h3></div><div class="bi-sc"><table class="bi-t"><tr><th>Service</th><th class="n">Lignes</th><th class="n">FCFA par mois</th></tr>' + lignes.map(function (s) { return "<tr><td>" + s[0] + " · " + s[1] + '</td><td class="n">' + fr(s[2].n) + '</td><td class="n">' + (s[2].n ? fr(s[2].m) : "—") + "</td></tr>"; }).join("") +
      '<tr><td><b>Total</b></td><td class="n"><b>' + fr(lignes.reduce(function (a, s) { return a + s[2].n; }, 0)) + '</b></td><td class="n"><b>' + fr(lignes.reduce(function (a, s) { return a + s[2].m; }, 0)) + '</b></td></tr></table></div><div class="bi-note">Flottes mobiles : dotations enregistrées dans la base. Internet et GPS : montants hors taxes.</div></div>' +
      licences() + '<div class="bi-c"><div class="bi-ch"><h3>Derniers mouvements</h3></div>' + (c.mv.length ? '<div class="bi-sc"><table class="bi-t"><tr><th>Date</th><th>Mouvement</th><th>Numéro</th><th class="n">Dotation</th></tr>' + c.mv.slice(0, 8).map(function (x) {
        return '<tr><td style="white-space:nowrap">' + x.d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }) + "</td><td>" + TYPE[x.type] + " " + x.op + "</td><td>" + h(x.num) + (x.nom ? '<br><span style="color:var(--muted)">' + h(x.nom) + "</span>" : "") + '</td><td class="n">' + (x.dot ? fr(x.dot) : "—") + "</td></tr>"; }).join("") + "</table></div>" : '<div class="bi-vide">Aucun mouvement sur cette période.</div>') + "</div></div></div>";
    box.querySelectorAll("[data-r]").forEach(function (b) { b.onclick = function () { cache(); PARTS[+b.dataset.r](); }; });
    box.querySelectorAll("[data-f]").forEach(function (b) { b.onclick = function () { F[b.dataset.f] = b.dataset.v; dessiner(); }; });
    box.querySelectorAll("[data-k]").forEach(function (b) { b.onclick = function () { liste(b.dataset.k, c); }; });
    document.getElementById("bi-re").onclick = charger;
    document.getElementById("bi-soc").onchange = function () { F.soc = this.value; dessiner(); };
    document.getElementById("bi-xl").onclick = function () { excel(c); };
    document.getElementById("bi-pdf").onclick = imprimer;
    box.querySelectorAll("[data-tip]").forEach(function (e) {
      e.addEventListener("pointermove", function (ev) { tip(e.dataset.tip, ev.clientX, ev.clientY); });
      e.addEventListener("pointerleave", cache); e.addEventListener("blur", cache);
      e.addEventListener("focus", function () { var r = e.getBoundingClientRect(); tip(e.dataset.tip, r.left + r.width / 2, r.top + 20); });
    });
  }
  function tip(html, x, y) {
    var t = document.getElementById("bi-tip"); if (!t) { t = document.createElement("div"); t.id = "bi-tip"; t.className = "bi-tip no-relabel"; document.body.appendChild(t); }
    t.className = "bi bi-tip no-relabel"; t.innerHTML = html; t.style.display = "block";
    t.style.left = Math.max(8, Math.min(x + 14, innerWidth - t.offsetWidth - 8)) + "px"; t.style.top = Math.max(8, Math.min(y + 14, innerHeight - t.offsetHeight - 8)) + "px";
  }
  function cache() { var t = document.getElementById("bi-tip"); if (t) t.style.display = "none"; }
  function imprimer() {
    cache(); document.body.classList.add("bi-print");
    var fin = function () { window.removeEventListener("afterprint", fin); document.body.classList.remove("bi-print"); dessiner(); };
    window.addEventListener("afterprint", fin); setTimeout(function () { window.print(); }, 60);
  }
  function excel(c) {
    var wb = XLSX.utils.book_new(), f = function (nom, a) { XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), nom); };
    f("Mouvements par mois", [["Mois"].concat(MV.map(function (t) { return t[1]; }))].concat(c.mois.map(function (m) { return [nomMois(m.k), m.ajout, m.retrait, m.dot]; })));
    f("Par société", [["Société", "Numéros MTN", "Numéros Orange", "Dotation MTN", "Dotation Orange"]].concat(c.soc.map(function (s) { return [s.nom, s.n.MTN, s.n.Orange, s.d.MTN, s.d.Orange]; })));
    f("Détail des mouvements", [["Date", "Opérateur", "Mouvement", "Numéro", "Nom", "Société", "Dotation", "Motif"]].concat(c.mv.map(function (x) { return [x.d.toLocaleDateString("fr-FR"), x.op, TYPE[x.type], x.num, x.nom, x.soc, x.dot || "", x.motif]; })));
    f("Liste des numéros", [["Opérateur", "Numéro", "Nom", "Fonction", "Société", "Site", "Dotation"]].concat(c.rec.map(function (r) { return [r.op, r.num, r.nom, r.fn, r.soc, r.zone, r.dot || ""]; })));
    XLSX.writeFile(wb, "Mouvements_" + (F.soc ? F.soc.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "_").replace(/_+$/, "") + "_" : "") + new Date().toISOString().slice(0, 10) + ".xlsx");
  }

  window.renderBilan = function (el) { box = el; dessiner(); charger(); };
  window.oublierBilan = function () { D = null; at = null; };
  var t; window.addEventListener("resize", function () { clearTimeout(t); t = setTimeout(function () { if (D && !document.body.classList.contains("bi-print")) dessiner(); }, 200); });
})();
