// ════════════════════════════════════════════════════════════════
//  Anciens points : les points faits avant l'appli (classeur Excel
//  « POINT INTERNET »), gardés en consultation seule.
//  Totalement séparé des points du mois : autre clé (histo_points),
//  aucune fonction de points.js n'est appelée ni modifiée ici.
// ════════════════════════════════════════════════════════════════
(function () {
  var NOMS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  var CLES = [/JANV/, /F[ÉE]VR/, /\bMARS/, /AVRIL/, /\bMAI\b/, /\bJUIN\b/, /JUIL/, /A(OU|UO)T|AOÛT/, /SEPT/, /OCTO/, /NOVE/, /D[ÉE]CE/];
  function txt(v) {
    if (v == null) return "";
    if (v instanceof Date) return v.toLocaleDateString("fr-FR", { timeZone: "UTC" });
    var s = String(v).replace(/[\u00a0\u202f\u2009]/g, " ").replace(/\s+/g, " ").trim();
    return /^#(VALUE|REF|N\/A|NAME)/.test(s) ? "" : s;
  }
  function nb(v) { if (typeof v === "number") return Math.round(v); var s = txt(v).replace(/ /g, ""); return /^-?\d+([.,]\d+)?$/.test(s) ? Math.round(parseFloat(s.replace(",", "."))) : null; }
  function mois(s, premier) { // « … NOVEMBRE 2026 » → 2026-11
    var u = s.toUpperCase(), a = u.match(/\b(20[12]\d)\b(?!.*\b20[12]\d\b)/), best = -1, pos = premier ? 1e9 : -1;
    CLES.forEach(function (r, i) { var p = u.search(r); if (p >= 0 && (premier ? p < pos : p > pos)) { pos = p; best = i; } });
    return a && best >= 0 ? a[1] + "-" + ("0" + (best + 1)).slice(-2) : "";
  }

  // Classeur → [{ m: "2024-11", t: titre, h: [colonnes], r: [[cellules]], s: total }]
  function lire(X, wb) {
    var out = [], vus = {};
    wb.SheetNames.filter(function (n) { return /^BUDGET INTERNET\s+20\d\d$/i.test(n.trim()); }).sort().forEach(function (n) {
      var L = X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null, blankrows: true }), M = "", titre = "", sous = "", T = null, vide = 0;
      var fin = function () {
        if (T && T.r.length) {
          var tot = T.r.filter(function (r) { return r.tot != null; }), somme = T.r.reduce(function (a, r) { return a + (r.tot == null && r.val ? r.val : 0); }, 0);
          var b = { m: T.m, t: T.t, h: T.h, r: T.r.map(function (r) { return r.c; }), s: tot.length ? tot[tot.length - 1].tot : somme };
          var k = JSON.stringify([b.m, b.t, b.r]); if (!vus[k] && T.m) { vus[k] = 1; out.push(b); }
        }
        T = null;
      };
      L.forEach(function (row) {
        var c = [1, 2, 3, 4, 5, 6].map(function (i) { return row ? row[i] : null; }), s = c.map(txt), b = s[0], ligne = s.slice(0, 4).filter(Boolean).join(" ");
        var a = txt(row && row[0]);
        if (/^MOIS\b/i.test(b)) { fin(); M = mois(ligne) || M; titre = ""; sous = ""; return; }
        if (/^BUDGET /i.test(b) || /^POINT DES FACTURES/i.test(a)) {
          fin(); titre = (/^POINT/i.test(a) ? a : ligne).replace(/\s*\(?\s*formule.*$/i, "").trim(); sous = "";
          var q = mois(titre, false);
          // Le premier tableau d'un point (Internet Orange) donne le mois ; les suivants parlent souvent du mois d'avant
          if (q && ((/^BUDGET INTERNET ORANGE (?!CI|PGD)/i.test(titre) && !/\/.*\//.test(titre)) || /^BUDGET INTERNET ORANGE CI (- )?\S+ 2022$/i.test(titre))) M = q;
          return;
        }
        if (/^(N°|PERIODE)$/i.test(b) || (/^(SITE|DESIGNATION)$/i.test(s[1]) && /TTC|MONTANT/i.test(s.join(" ")))) { if (!b) s[0] = "N°";
          fin(); var im = -1; s.forEach(function (x, i) { if (/MONTANT|TTC/i.test(x)) im = i; });
          T = { m: M, t: [titre, sous].filter(Boolean).join(" – ") || (M ? "Fiche de " + NOMS[+M.slice(5) - 1] + " " + M.slice(0, 4) : "Fiche"), h: s, im: im < 0 ? 5 : im, r: [] }; vide = 0; return;
        }
        if (!T) { if (b && !s.slice(1).some(Boolean) && b.length < 40 && !/[!\d]/.test(b)) sous = b; return; }
        if (/DIRECTION INFO|VALIDATION BUDGET/i.test(s.join(" "))) { fin(); return; }
        if (!s.some(Boolean)) { if (++vide > 2) fin(); return; }
        vide = 0;
        var v = nb(c[T.im]), lib = s.filter(function (x, i) { return i !== T.im && x; }), tot = null;
        if (lib.some(function (x) { return /^TOTAL/i.test(x); }) || (!lib.length && v != null)) { tot = v || 0; if (!lib.length) s[Math.max(0, T.im - 1)] = "TOTAL"; }
        s[T.im] = v != null ? v : s[T.im];
        T.r.push({ c: s, val: v, tot: tot });
      });
      fin();
    });
    return out;
  }
  // Corrections connues du classeur : le point d'octobre 2025 porte le titre « septembre »
  function corriger(l) {
    var sept = l.filter(function (b) { return b.m === "2025-09"; }), i = sept.findIndex(function (b) { return /GVA OCTOBRE 2025/i.test(b.t); });
    if (i > 0 && !l.some(function (b) { return b.m === "2025-10"; })) sept.slice(0, i + 1).forEach(function (b) { b.m = "2025-10"; });
    // Mois préparé d'avance mais encore vide : on ne le garde pas
    var plein = {}; l.forEach(function (b) { if (b.s) plein[b.m] = 1; });
    return l.filter(function (b) { return plein[b.m]; });
  }
  if (typeof module !== "undefined") { module.exports = function (X, wb) { return corriger(lire(X, wb)); }; return; }

  // ── En ligne (admin seul) ──
  var CLE = "histo_points", D = null, etat = "", box = null, an = "", ouvert = "", q = "";
  function conf() { return SB.from("flotte_config"); }
  function h(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fr(n) { return Number(n).toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " "); }
  function nomMois(m) { return NOMS[+m.slice(5) - 1] + " " + m.slice(0, 4); }
  async function charger() {
    etat = "Chargement…"; dessiner();
    try { var r = await conf().select("*").eq("key", CLE); if (r.error) throw new Error(r.error.message); D = r.data && r.data[0] ? JSON.parse(r.data[0].value).points : []; etat = ""; }
    catch (e) { etat = "Chargement impossible : " + (e.message || e); }
    dessiner();
  }
  async function importer(f) {
    if (!f) return; if (D && D.length && !confirm("Remplacer les anciens points déjà enregistrés par ceux de ce fichier ?")) return;
    etat = "Lecture du fichier…"; dessiner(); await new Promise(function (r) { setTimeout(r, 30); });
    try {
      var l = corriger(lire(XLSX, XLSX.read(await f.arrayBuffer(), { type: "array", cellDates: true })));
      if (!l.length) throw new Error("aucun point trouvé. Choisis le classeur POINT INTERNET.");
      var r = await conf().upsert({ key: CLE, value: JSON.stringify({ nom: f.name, d: new Date().toISOString(), points: l }) }, { onConflict: "key" });
      if (r.error) throw new Error(r.error.message);
      D = l; etat = ""; an = ""; ouvert = ""; showToast("Anciens points enregistrés");
    } catch (e) { etat = "Import impossible : " + (e.message || e); }
    dessiner();
  }
  function tableau(b) {
    var im = 5; b.h.forEach(function (x, i) { if (/MONTANT|TTC/i.test(x)) im = i; });
    return '<div class="an-b"><b>' + h(b.t) + '</b><div class="an-sc"><table><tr>' + b.h.map(function (x) { return "<th>" + h(x) + "</th>"; }).join("") + "</tr>" + b.r.map(function (r) {
      return "<tr" + (r.some(function (x) { return /^TOTAL/i.test(x); }) ? ' class="t"' : "") + ">" + r.map(function (x, i) { return "<td" + (i === im ? ' class="n"' : "") + ">" + (typeof x === "number" ? fr(x) : h(x)) + "</td>"; }).join("") + "</tr>"; }).join("") + "</table></div></div>";
  }
  function dessiner() {
    if (!box || !box.isConnected) return;
    var corps = "", ans = D ? Array.from(new Set(D.map(function (b) { return b.m.slice(0, 4); }))).sort().reverse() : [];
    if (D && D.length) {
      if (!an) an = ans[0];
      var l = D.filter(function (b) { return b.m.slice(0, 4) === an; });
      if (q) { var k = q.toLowerCase(), kn = k.replace(/[\s.]/g, ""); l = D.filter(function (b) { var j = (b.t + " " + JSON.stringify(b.r)).toLowerCase(); return j.indexOf(k) >= 0 || (kn.length > 3 && j.replace(/[\s.]/g, "").indexOf(kn) >= 0); }); }
      var ms = Array.from(new Set(l.map(function (b) { return b.m; }))).sort().reverse();
      corps = '<div class="an-f">' + ans.map(function (a) { return '<button type="button" data-an="' + a + '" aria-pressed="' + (!q && a === an) + '">' + a + "</button>"; }).join("") + '<input type="search" id="an-q" placeholder="Chercher un site, un numéro, un compte" value="' + h(q) + '"></div>' +
        (ms.map(function (m) {
          var t = l.filter(function (b) { return b.m === m; }), s = D.filter(function (b) { return b.m === m && !/^POINT DES/i.test(b.t); }).reduce(function (x, b) { return x + b.s; }, 0), o = ouvert === m;
          return '<div class="an-m"><button type="button" data-m="' + m + '" aria-expanded="' + o + '"><span>' + nomMois(m) + "</span><small>" + t.length + (t.length > 1 ? " fiches" : " fiche") + "</small><b>" + fr(s) + " F</b></button>" + (o ? t.map(tableau).join("") : "") + "</div>";
        }).join("") || '<div class="an-v">Rien trouvé.</div>') + '<div class="an-v">Le montant d\'un mois est la somme de ses fiches dans le classeur. Certaines fiches couvrent plusieurs mois ou y sont répétées.</div>';
    } else if (D) corps = '<div class="an-v">Choisis ton classeur Excel « POINT INTERNET ». Ses points seront gardés ici, en consultation seulement.</div>';
    box.innerHTML = "<style>.an{border:1px solid var(--brd);border-radius:12px;background:var(--card-bg);padding:16px;margin:14px 0;color:var(--text)}.an-h{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.an-h h3{margin:0 auto 0 0;font-size:16px}.an-v{color:var(--muted);font-size:14px;padding:12px 0 0}.an-f{display:flex;gap:7px;flex-wrap:wrap;margin:14px 0}.an-f button{padding:9px 14px;border:1px solid var(--brd);border-radius:9px;background:var(--s1);color:var(--text);font:600 14px var(--font);cursor:pointer}.an-f button[aria-pressed=true]{border-color:var(--blue);box-shadow:inset 0 0 0 1px var(--blue)}.an-f input{flex:1 1 220px;padding:10px 12px;border:1px solid var(--brd);border-radius:9px;background:var(--input-bg);color:var(--text);font:14px var(--font)}" +
      ".an-m{border-top:1px solid var(--brd)}.an-m>button{width:100%;display:flex;gap:10px;align-items:baseline;padding:13px 4px;border:0;background:none;color:var(--text);font:600 15px var(--font);cursor:pointer;text-align:left}.an-m>button:hover{background:var(--tbl-hover)}.an-m small{color:var(--muted);font-weight:400;font-size:13px}.an-m>button b{margin-left:auto;white-space:nowrap}.an-m span::first-letter{text-transform:uppercase}.an-b{margin:4px 0 18px}.an-b>b{font-size:14px;display:block;margin-bottom:6px}.an-sc{overflow-x:auto}.an table{width:100%;border-collapse:collapse;font-size:13px}.an th,.an td{border:1px solid var(--brd);padding:6px 8px;text-align:left}.an th{background:var(--s2);color:var(--dim);font-size:12px}.an .n{text-align:right;white-space:nowrap}.an .t td{font-weight:700;background:var(--s2)}</style>" +
      '<div class="an no-relabel"><div class="an-h"><h3>Anciens points</h3><label class="btn btn-dark btn-sm pt-up">' + (D && D.length ? "Remplacer le fichier" : "Importer mon fichier Excel") + '<input type="file" id="an-file" accept=".xlsx,.xls"></label></div>' + (etat ? '<div class="an-v">' + h(etat) + "</div>" : "") + corps + "</div>";
    box.querySelector("#an-file").onchange = function () { importer(this.files[0]); };
    box.querySelectorAll("[data-an]").forEach(function (b) { b.onclick = function () { an = b.dataset.an; q = ""; ouvert = ""; dessiner(); }; });
    box.querySelectorAll("[data-m]").forEach(function (b) { b.onclick = function () { ouvert = ouvert === b.dataset.m ? "" : b.dataset.m; dessiner(); }; });
    var i = box.querySelector("#an-q"), t; if (i) i.oninput = function () { clearTimeout(t); t = setTimeout(function () { q = i.value.trim(); ouvert = ""; dessiner(); var n = box.querySelector("#an-q"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
  }
  // Se place sous les points du mois, sans toucher à leur contenu
  var _r = window.renderPoints;
  window.renderPoints = function (root) {
    root.innerHTML = '<div id="pt-mois"></div><div id="pt-anciens" class="pt-wrap"></div>';
    box = root.querySelector("#pt-anciens"); _r(root.querySelector("#pt-mois"));
    if (D) dessiner(); else charger();
  };
  var _lo = logout; logout = function () { D = null; box = null; return _lo.apply(this, arguments); };
})();
