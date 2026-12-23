// ════════════════════════════════════════════════════════════════
//  Licences Microsoft facturées par MTN : suivi séparé de la flotte.
//  Pour chaque facture : le bon pour accord (BPA) signé ou non, ce qui
//  est payé, et ce que MTN réclame encore d'après son état de compte.
//  Règle : une facture sans BPA signé n'est pas due, MTN doit la justifier.
//  Table « licences_factures » : administrateur seul. Les pièces ne sont
//  pas copiées ici : on garde seulement le lien vers OneDrive ou Outlook.
// ════════════════════════════════════════════════════════════════
(function () {
  // ── Calculs (testés à part) ──
  function n(v) { var x = typeof v === "number" ? Math.round(v) : parseInt(String(v == null ? "" : v).replace(/[^\d-]/g, ""), 10); return isNaN(x) ? 0 : x; }
  // Ce que MTN réclame se partage en trois : à payer (BPA signé), payé mais pas enregistré chez MTN, non justifié
  function calcul(r) {
    var m = n(r.montant), bpa = r.bpa === "signe" ? n(r.bpa_montant) || m : 0, paye = n(r.paye), recl = n(r.reste_mtn);
    var du = Math.max(0, Math.min(m || bpa, bpa) - paye), dejaMtn = Math.max(0, m - recl);   // dejaMtn : ce que MTN a déjà déduit
    var perdu = Math.min(recl, Math.max(0, paye - dejaMtn));
    var sans = Math.max(0, recl - perdu - du);
    return { du: du, perdu: perdu, sans: sans, recl: recl, paye: paye, etat: perdu ? "perdu" : du ? "du" : sans ? "sans" : paye ? "paye" : "attente" };
  }
  function somme(l) { return l.reduce(function (s, r) { var c = calcul(r); s.recl += c.recl; s.du += c.du; s.perdu += c.perdu; s.sans += c.sans; s.paye += c.paye; return s; }, { recl: 0, du: 0, perdu: 0, sans: 0, paye: 0 }); }
  function jour(v) {
    if (v == null || v === "") return "";
    if (v instanceof Date) return new Date(v.getTime() + 43200000).toISOString().slice(0, 10);
    var s = String(v), m = s.match(/^(\d{4})-(\d\d)-(\d\d)/); if (m) return m[0];
    m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/); return m ? m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2) : "";
  }
  // État de compte MTN : le tableau « Numéro facture | Nom structure | … | Reste à payer »
  function lireEtat(lignes) {
    var out = [], col = null;
    lignes.forEach(function (row) {
      var c = (row || []).map(function (x) { return x == null ? "" : x; }), t = c.map(function (x) { return String(x).trim().toLowerCase(); });
      if (t.some(function (x) { return /^num[ée]ro facture/.test(x); })) {
        col = null; if (!t.some(function (x) { return /structure/.test(x); })) return;
        var f = function (re) { return t.findIndex(function (x) { return re.test(x); }); };
        col = { num: f(/^num[ée]ro facture/), soc: f(/structure/), des: f(/descriptif/), ech: f(/^[ée]ch[ée]ance/), dat: f(/^date/), ttc: f(/ttc/), pay: f(/pay[ée]$/), res: f(/^reste/) }; return;
      }
      if (!col) return; var num = String(c[col.num]).trim();
      if (!num || t.indexOf("total") >= 0) { if (t.indexOf("total") >= 0) col = null; return; }
      out.push({ numero: num, societe: String(c[col.soc] || "").trim(), descriptif: String(c[col.des] || "").trim(), date_facture: jour(c[col.dat]), echeance: jour(c[col.ech]), montant: n(c[col.ttc]), reste_mtn: n(c[col.res]) });
    });
    return out;
  }
  // Rapproche l'état de compte avec le suivi : rien n'est effacé, le BPA et les paiements ne bougent pas
  function rapprocher(rows, etat) {
    var par = {}, vus = {}, maj = [], neuf = [], sortis = [];
    rows.forEach(function (r) { if (r.numero) par[r.numero] = r; });
    etat.forEach(function (e) { vus[e.numero] = 1; var r = par[e.numero];
      if (!r) neuf.push(Object.assign({ bpa: "absent", bpa_montant: 0, paye: 0, reference: "", date_paiement: "", pieces: [], remarques: "Ajoutée depuis l'état de compte MTN" }, e));
      else if (n(r.reste_mtn) !== e.reste_mtn || n(r.montant) !== e.montant) maj.push(Object.assign({}, r, { reste_mtn: e.reste_mtn, montant: e.montant })); });
    rows.forEach(function (r) { if (r.numero && !vus[r.numero] && n(r.reste_mtn)) sortis.push(Object.assign({}, r, { reste_mtn: 0 })); });
    return { maj: maj, neuf: neuf, sortis: sortis };
  }
  if (typeof module !== "undefined") { module.exports = { calcul: calcul, somme: somme, lireEtat: lireEtat, rapprocher: rapprocher }; return; }

  var L = [], pret = false, err = "", box = null, FI = "", q = "", E = null, occupe = false;
  var ETAT = { sans: ["Sans bon signé", "--orange"], du: ["À payer", "--red"], perdu: ["Payé, pas enregistré chez MTN", "--purple"], paye: ["Payé", "--green"], attente: ["Facture à recevoir", "--muted"] };
  var PIECES = { facture: "Facture", bpa: "Bon signé", paiement: "Chèque" };
  // Liens acceptés : OneDrive, SharePoint, Outlook, Google Drive
  function lienOk(u) { try { var x = new URL(u); return x.protocol === "https:" && /(^|\.)(sharepoint\.com|1drv\.ms|onedrive\.live\.com|outlook\.office(365)?\.com|outlook\.cloud\.microsoft|drive\.google\.com|docs\.google\.com)$/i.test(x.hostname); } catch (e) { return false; } }
  function pieces(r, t) { return (r.pieces || []).filter(function (p) { return (!t || p.t === t) && lienOk(p.u); }); }
  // Pièces attendues mais absentes : la facture toujours, le bon et le chèque quand ils existent
  function manque(r) { return Object.keys(PIECES).filter(function (t) { return !pieces(r, t).length && (t === "facture" ? n(r.montant) : t === "bpa" ? r.bpa === "signe" : n(r.paye)); }); }
  function $(i) { return document.getElementById(i); }
  function h(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fr(x) { return n(x).toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " "); }
  function dfr(d) { return /^\d{4}-/.test(d || "") ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : ""; }
  function table() { return SB.from("licences_factures"); }
  function ok(r) { if (r && r.error) throw new Error(r.error.message); return (r && r.data) || []; }
  function uid() { return "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  async function charger() {
    try { L = ok(await table().select("*").order("uid")); err = ""; } catch (e) { err = e.message || String(e); }
    pret = true; dessiner();
  }
  async function enregistrer(rows) {
    rows = rows.map(function (r) { return Object.assign({}, r, { uid: r.uid || uid(), updated_at: new Date().toISOString() }); });
    ok(await table().upsert(rows, { onConflict: "uid" }));
    var m = {}; L.forEach(function (r) { m[r.uid] = r; }); rows.forEach(function (r) { m[r.uid] = r; });
    L = Object.keys(m).map(function (k) { return m[k]; });
  }

  function css() {
    if ($("li-css")) return; var s = document.createElement("style"); s.id = "li-css";
    s.textContent = ".op-btn.op-licences.active{border-color:#0f6cbd;background:color-mix(in srgb,#0f6cbd 12%,var(--s1))}" +
      ".li{color:var(--text);max-width:1100px;margin:0 auto}.li-h{display:flex;gap:9px;align-items:center;flex-wrap:wrap;margin-bottom:14px}.li-h h2{font-size:20px;margin:0 auto 0 0}.li-k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:12px}.li-k button{border:1px solid var(--brd);background:var(--card-bg);border-radius:12px;padding:14px 16px;text-align:left;color:var(--text);font:14px var(--font);cursor:pointer}.li-k button[aria-pressed=true]{border-color:var(--blue);box-shadow:inset 0 0 0 1px var(--blue)}.li-k b{display:block;font-size:22px;margin:5px 0 3px;white-space:nowrap}.li-k small{font-size:13px;color:var(--muted)}" +
      ".li-n{font-size:14px;line-height:1.5;color:var(--dim);margin:0 0 12px}.li-c{background:var(--card-bg);border:1px solid var(--brd);border-radius:12px;padding:6px 16px 10px}.li-q{width:100%;padding:12px;border:1px solid var(--brd);border-radius:9px;background:var(--input-bg);color:var(--text);font:16px var(--font);margin:10px 0}" +
      ".li-l{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 14px;width:100%;text-align:left;padding:13px 4px 8px;border:0;background:none;color:var(--text);font:14px var(--font);cursor:pointer}.li-l:hover{background:var(--tbl-hover)}.li-l b{font-size:15px;overflow-wrap:anywhere}.li-l small{color:var(--muted);font-size:13px;line-height:1.45;overflow-wrap:anywhere}.li-l .r{text-align:right;white-space:nowrap}.li-e{display:inline-flex;justify-self:end;align-items:center;gap:6px;font-size:13px;font-weight:600}.li-e i{width:9px;height:9px;border-radius:50%}.li-r{border-top:1px solid var(--brd);padding-bottom:10px}.li-pc{display:flex;gap:7px;flex-wrap:wrap;padding:0 4px}.li-pc a,.li-pc button,.li-pc span{font:600 13px var(--font);padding:8px 12px;border-radius:9px;border:1px solid var(--brd);background:var(--s1);color:var(--text);text-decoration:none}.li-pc a{border-color:var(--blue);color:var(--blue)}.li-pc .tt{background:var(--blue);border-color:var(--blue);color:#fff;cursor:pointer}.li-pc span{border-style:dashed;color:var(--orange);background:none}.li-v{padding:30px 12px;text-align:center;color:var(--muted);font-size:14px}" +
      "#li-m{position:fixed;inset:0;z-index:2600;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:20px}.li-d{background:var(--card-bg);color:var(--text);border:1px solid var(--brd);border-radius:14px;width:100%;max-width:680px;max-height:100%;display:flex;flex-direction:column;overflow:hidden}.li-dt{display:flex;gap:10px;align-items:center;padding:16px 18px;border-bottom:1px solid var(--brd)}.li-dt h3{margin:0 auto 0 0;font-size:18px}.li-di{padding:14px 18px;overflow-y:auto;flex:1;min-height:0}.li-df{display:flex;gap:8px;padding:14px 18px calc(14px + env(safe-area-inset-bottom));border-top:1px solid var(--brd)}.li-df .btn-yellow{flex:1;padding:13px;font-size:15px}" +
      ".li-g{display:grid;grid-template-columns:1fr 1fr;gap:12px}.li-g label{font-size:13px;color:var(--muted)}.li-g .w{grid-column:1/-1}.li-g input,.li-g select,.li-g textarea{width:100%;margin-top:4px;padding:10px;border:1px solid var(--brd);border-radius:8px;background:var(--input-bg);color:var(--text);font:15px var(--font)}.li-p{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;align-items:center;font-size:14px}.li-p>b{flex:1 1 100%}.li-p .pc{display:inline-flex;border:1px solid var(--brd);border-radius:9px;overflow:hidden}.li-p .pc button{border:0;background:none;color:var(--text);font:600 13px var(--font);padding:9px 11px;cursor:pointer}.li-p .pc button+button{border-left:1px solid var(--brd);color:var(--red)}.li-as{flex:1 1 100%;font-size:13px;color:var(--muted);line-height:1.45}.li-up{position:relative;cursor:pointer}.li-up input{position:absolute;opacity:0;width:1px!important;height:1px!important;min-height:0!important}.li-up:focus-within{outline:2px solid var(--blue);outline-offset:2px}" +
      "@media(max-width:760px){.li-k{grid-template-columns:1fr 1fr;gap:8px}.li-k button{padding:12px}.li-k b{font-size:18px}.li-h h2{flex:1 1 100%}.li-h .btn{flex:1 1 45%}.li-g{grid-template-columns:1fr}#li-m{padding:0}.li-d{height:100%;max-width:none;border:0;border-radius:0}}";
    document.head.appendChild(s);
  }

  function visibles() {
    var k = q.toLowerCase();
    return L.filter(function (r) {
      var c = calcul(r); if (FI && !(FI === "recl" ? c.recl : FI === "du" ? c.du : FI === "sans" ? c.sans : c.paye)) return false;
      return !k || [r.numero, r.societe, r.descriptif, r.remarques, r.reference, r.montant].join(" ").toLowerCase().indexOf(k) >= 0;
    }).sort(function (a, b) { var x = calcul(a), y = calcul(b), o = { du: 0, perdu: 1, sans: 2, attente: 3, paye: 4 }; return o[x.etat] - o[y.etat] || n(b.montant) - n(a.montant); });
  }
  function ligne(r) {
    var c = calcul(r), e = ETAT[c.etat], m = n(r.montant), part = [];
    if (c.du) part.push("À payer : " + fr(c.du) + " F"); if (c.sans) part.push("Réclamé sans bon signé : " + fr(c.sans) + " F"); if (c.perdu) part.push("Payé, encore réclamé : " + fr(c.perdu) + " F"); if (c.paye) part.push("Payé : " + fr(c.paye) + " F");
    var ps = pieces(r), mq = manque(r);
    return '<div class="li-r"><button type="button" class="li-l" data-u="' + h(r.uid) + '"><b>' + h(r.societe || "Société non indiquée") + '</b><b class="r">' + (m ? fr(m) + " F" : "—") + "</b><small>" + h([r.numero ? "Facture " + r.numero : "Sans numéro", dfr(r.date_facture), r.descriptif].filter(Boolean).join(" · ")) + '</small><span class="r li-e"><i style="background:var(' + e[1] + ')"></i>' + e[0] + "</span><small>" + h(part.join(" · ")) + (r.remarques ? "<br>" + h(r.remarques) : "") + "</small></button>" +
      (ps.length || mq.length ? '<div class="li-pc">' + (ps.length > 1 ? '<button type="button" class="tt" data-tt="' + h(r.uid) + '">Tout ouvrir</button>' : "") + Object.keys(PIECES).map(function (t) { return ps.filter(function (p) { return p.t === t; }).map(function (p) { return '<a href="' + h(p.u) + '" target="_blank" rel="noopener noreferrer" title="' + h(p.nom) + '">' + PIECES[t] + (/^https:\/\/outlook/i.test(p.u) ? " (mail)" : "") + "</a>"; }).join("") + (mq.indexOf(t) >= 0 ? '<span>' + PIECES[t] + " à trouver</span>" : ""); }).join("") + "</div>" : "") + "</div>";
  }
  function liste() {
    var l = visibles(), z = $("li-li"); if (!z) return;
    z.innerHTML = l.map(ligne).join("") || '<div class="li-v">' + (L.length ? "Rien trouvé." : "Aucune facture. Importez l'état de compte MTN ou ajoutez une facture.") + "</div>";
    z.querySelectorAll("[data-tt]").forEach(function (b) { b.onclick = function () { toutOuvrir(L.find(function (r) { return r.uid === b.dataset.tt; })); }; });
    z.querySelectorAll("[data-u]").forEach(function (b) { b.onclick = function () { ouvrir(L.find(function (r) { return r.uid === b.dataset.u; })); }; });
  }
  function dessiner() {
    if (!box || !box.isConnected || FlotteSpaces.current() !== "licences") return; css();
    if (!pret) { box.innerHTML = '<div class="li-v">Chargement…</div>'; return; }
    var s = somme(L), t = function (k, l, v, d) { return '<button type="button" data-f="' + k + '" aria-pressed="' + (FI === k) + '">' + l + "<b>" + fr(v) + "</b><small>" + d + "</small></button>"; };
    box.innerHTML = '<div class="li no-relabel"><div class="li-h"><h2>Licences Microsoft (MTN)</h2><button class="btn btn-yellow" id="li-mail">Demander les justificatifs</button><label class="btn btn-dark li-up">Importer l\'état de compte<input type="file" id="li-etat" accept=".xlsx,.xls"></label><button class="btn btn-dark" id="li-add">Ajouter une facture</button><button class="btn btn-dark" id="li-xl">Excel</button></div>' +
      (err ? '<div class="li-v">Chargement impossible : ' + h(err) + "</div>" : "") +
      '<div class="li-k">' + t("recl", "MTN réclame", s.recl, "FCFA, d'après son état de compte") + t("du", "À payer", s.du, "FCFA, bon signé") + t("sans", "Sans bon signé", s.sans, "FCFA, à justifier par MTN") + t("paye", "Déjà payé", s.paye, "FCFA") + "</div>" +
      (s.perdu ? '<p class="li-n">MTN réclame encore ' + fr(s.perdu) + " FCFA déjà payés. Vérifiez que le règlement a bien été remis.</p>" : "") +
      '<div class="li-c"><input type="search" class="li-q" id="li-q" placeholder="Chercher une société, une facture, un montant" value="' + h(q) + '"><div id="li-li"></div></div></div>';
    box.querySelectorAll("[data-f]").forEach(function (b) { b.onclick = function () { FI = FI === b.dataset.f ? "" : b.dataset.f; dessiner(); }; });
    $("li-q").oninput = function () { q = this.value.trim(); liste(); };
    $("li-add").onclick = function () { ouvrir({ numero: "", societe: "", descriptif: "MICROSOFT 365", date_facture: "", echeance: "", montant: 0, bpa: "absent", bpa_montant: 0, paye: 0, reste_mtn: 0, reference: "", date_paiement: "", pieces: [], remarques: "" }); };
    $("li-mail").onclick = mail; $("li-xl").onclick = excel; $("li-etat").onchange = function () { importer(this.files[0]); };
    liste();
  }

  // ── Fiche d'une facture ──
  function fermer() { var m = $("li-m"); if (m) m.remove(); E = null; }
  function lireChamps() { document.querySelectorAll("#li-m [data-k]").forEach(function (i) { var k = i.dataset.k; E[k] = /^(montant|bpa_montant|paye|reste_mtn)$/.test(k) ? n(i.value) : i.value.trim(); }); }
  function ouvrir(r) {
    if (!r) return; E = JSON.parse(JSON.stringify(r)); E.pieces = E.pieces || []; fiche();
  }
  function fiche() {
    var ch = function (l, k, w, type) { var num = type === "num"; return "<label" + (w ? ' class="w"' : "") + ">" + l + '<input data-k="' + k + '"' + (type === "date" ? ' type="date"' : num ? ' inputmode="numeric"' : "") + ' value="' + h(num ? (n(E[k]) ? fr(E[k]) : "") : E[k]) + '"></label>'; };
    var m = $("li-m") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "li-m", className: "no-relabel" }));
    m.innerHTML = '<div class="li-d" role="dialog" aria-modal="true" aria-label="Facture"><div class="li-dt"><h3>' + (E.uid ? "Facture " + h(E.numero || "sans numéro") : "Nouvelle facture") + '</h3><button class="btn btn-dark btn-sm" id="li-x">Fermer</button></div><div class="li-di"><div class="li-g">' +
      ch("Société", "societe") + ch("Numéro de facture", "numero") + ch("Description", "descriptif", 1) + ch("Date de la facture", "date_facture", 0, "date") + ch("Échéance", "echeance", 0, "date") + ch("Montant facturé TTC", "montant", 0, "num") + ch("Encore réclamé par MTN", "reste_mtn", 0, "num") +
      '<label>Bon pour accord<select data-k="bpa">' + [["absent", "Pas de bon signé"], ["signe", "Signé"]].map(function (o) { return '<option value="' + o[0] + '"' + (E.bpa === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label>" + ch("Montant du bon signé TTC", "bpa_montant", 0, "num") + ch("Montant payé", "paye", 0, "num") + ch("Date de remise à MTN", "date_paiement", 0, "date") + ch("Chèque ou référence", "reference", 1) +
      '<label class="w">Remarque<textarea data-k="remarques" rows="3">' + h(E.remarques) + "</textarea></label></div>" +
      '<div class="li-p"><b>Pièces</b>' + E.pieces.map(function (p, i) { return '<span class="pc"><button type="button" data-voir="' + i + '" title="' + h(p.nom) + '">' + h(PIECES[p.t] || "Pièce") + '</button><button type="button" data-ot="' + i + '" aria-label="Retirer cette pièce">×</button></span>'; }).join("") +
      Object.keys(PIECES).map(function (t) { return '<button type="button" class="btn btn-dark btn-sm" data-pj="' + t + '">+ ' + PIECES[t] + "</button>"; }).join("") + '<span class="li-as">Dans OneDrive : clic droit sur le fichier, « Copier le lien », puis collez-le ici. Le fichier reste dans OneDrive.</span></div></div>' +
      '<div class="li-df"><button class="btn btn-yellow" id="li-ok">Enregistrer</button>' + (E.uid ? '<button class="btn btn-dark" id="li-sup">Supprimer</button>' : "") + "</div></div>";
    $("li-x").onclick = fermer; $("li-ok").onclick = valider; if ($("li-sup")) $("li-sup").onclick = supprimer;
    m.querySelectorAll("[data-pj]").forEach(function (i) { i.onclick = function () { joindre(i.dataset.pj); }; });
    m.querySelectorAll("[data-voir]").forEach(function (b) { b.onclick = function () { var p = E.pieces[+b.dataset.voir]; if (lienOk(p.u)) window.open(p.u, "_blank", "noopener"); }; });
    m.querySelectorAll("[data-ot]").forEach(function (b) { b.onclick = function () { if (!confirm("Retirer cette pièce ?")) return; lireChamps(); E.pieces.splice(+b.dataset.ot, 1); fiche(); }; });
  }
  async function valider() {
    if (occupe) return; lireChamps();
    if (!E.societe && !E.numero) { showToast("Indiquez au moins la société ou le numéro", "warn"); return; }
    if (E.numero && L.some(function (r) { return r.numero === E.numero && r.uid !== E.uid; })) { showToast("Cette facture est déjà dans la liste", "warn"); return; }
    if (E.bpa === "signe" && !n(E.bpa_montant)) E.bpa_montant = n(E.montant);
    if (E.bpa !== "signe") E.bpa_montant = 0;
    occupe = true;
    try {
      await enregistrer([E]); fermer(); dessiner(); showToast("Facture enregistrée");
    } catch (e) { showToast("Non enregistré : " + (e.message || e), "warn"); }
    occupe = false;
  }
  async function supprimer() {
    if (occupe || !confirm("Supprimer cette facture du suivi ? Les fichiers restent dans OneDrive.")) return; occupe = true;
    try { ok(await table().delete().eq("uid", E.uid)); var u = E.uid; L = L.filter(function (r) { return r.uid !== u; }); fermer(); dessiner(); showToast("Facture supprimée"); }
    catch (e) { showToast("Suppression impossible : " + (e.message || e), "warn"); }
    occupe = false;
  }
  function joindre(t) {
    var u = (prompt("Collez le lien OneDrive : " + PIECES[t]) || "").trim(); if (!u) return;
    if (!lienOk(u)) { showToast("Ce lien n'est pas un lien OneDrive, Outlook ou Google Drive", "warn"); return; }
    lireChamps(); E.pieces.push({ t: t, nom: PIECES[t], u: u }); fiche(); showToast("Lien ajouté, pensez à enregistrer");
  }
  function toutOuvrir(r) {
    var bloque = pieces(r).map(function (p) { var w = window.open(p.u, "_blank"); if (w) { try { w.opener = null; } catch (e) {} } return w; }).some(function (w) { return !w; });
    if (bloque) showToast("Chrome a bloqué des onglets : cliquez sur l'icône à droite de l'adresse et choisissez « Toujours autoriser »", "warn");
  }

  // ── État de compte MTN, export, mail ──
  async function importer(f) {
    if (!f || occupe) return; occupe = true;
    try {
      var wb = XLSX.read(await f.arrayBuffer(), { type: "array", cellDates: true }), e = [];
      wb.SheetNames.forEach(function (s) { e = e.concat(lireEtat(XLSX.utils.sheet_to_json(wb.Sheets[s], { header: 1, raw: true, defval: "" }))); });
      if (!e.length) throw new Error("tableau des factures Microsoft introuvable dans ce fichier");
      var d = rapprocher(L, e);
      if (!d.maj.length && !d.neuf.length && !d.sortis.length) showToast("Rien de nouveau dans cet état de compte");
      else if (confirm("État de compte lu : " + e.length + " factures.\n- " + d.neuf.length + " nouvelle(s)\n- " + d.maj.length + " montant(s) changé(s)\n- " + d.sortis.length + " que MTN ne réclame plus\n\nMettre à jour le suivi ? Les bons signés et les paiements notés ne changent pas.")) { await enregistrer(d.maj.concat(d.neuf, d.sortis)); showToast("Suivi mis à jour"); }
    } catch (x) { showToast("Import impossible : " + (x.message || x), "warn"); }
    occupe = false; dessiner();
  }
  function excel() {
    var a = [["Société", "Facture", "Description", "Date", "Échéance", "Montant TTC", "Bon signé TTC", "Payé", "Réclamé par MTN", "À payer", "Payé non enregistré", "Sans bon signé", "État", "Référence", "Pièces à trouver", "Remarque"]];
    visibles().forEach(function (r) { var c = calcul(r); a.push([r.societe, r.numero, r.descriptif, dfr(r.date_facture), dfr(r.echeance), n(r.montant), r.bpa === "signe" ? n(r.bpa_montant) : "", c.paye, c.recl, c.du, c.perdu, c.sans, ETAT[c.etat][0], r.reference, manque(r).map(function (t) { return PIECES[t]; }).join(", "), r.remarques]); });
    var s = somme(visibles()); a.push(["TOTAL", "", "", "", "", "", "", s.paye, s.recl, s.du, s.perdu, s.sans, "", "", "", ""]);
    var ws = XLSX.utils.aoa_to_sheet(a), wb = XLSX.utils.book_new(); ws["!cols"] = [30, 16, 30, 12, 12, 15, 15, 15, 16, 15, 18, 16, 26, 26, 26, 60].map(function (w) { return { wch: w }; });
    Object.keys(ws).forEach(function (k) { if (/^[F-L]\d+$/.test(k) && ws[k].t === "n") ws[k].z = "#,##0"; });
    XLSX.utils.book_append_sheet(wb, ws, "Licences Microsoft"); XLSX.writeFile(wb, "Licences_Microsoft_MTN_" + new Date().toISOString().slice(0, 10) + ".xlsx");
  }
  function mail() {
    var l = L.filter(function (r) { return calcul(r).sans; }).sort(function (a, b) { return calcul(b).sans - calcul(a).sans; });
    if (!l.length) { showToast("Aucune facture à justifier"); return; }
    var t = l.reduce(function (s, r) { return s + calcul(r).sans; }, 0);
    window.apercuMail({ op: "MTN", subject: "Factures Microsoft – Demande de justificatifs – PORTEO GROUP",
      body: "Bonjour,\n\nDans le cadre du rapprochement de notre compte, nous avons besoin de compléter nos dossiers pour les factures Microsoft ci-dessous. Notre comptabilité ne règle une facture que si elle est accompagnée du bon pour accord signé par PORTEO.\n\nPourriez-vous nous transmettre, pour chacune, la facture et le bon pour accord signé correspondant ?\n\n" +
        l.map(function (r, i) { var c = calcul(r); return (i + 1) + ". Facture " + (r.numero || "sans numéro") + (r.societe ? " – " + r.societe : "") + " – " + fr(c.sans) + " FCFA" + (c.sans < n(r.montant) ? " (partie non couverte, sur " + fr(r.montant) + " FCFA facturés)" : ""); }).join("\n") +
        "\n\nTotal à justifier : " + fr(t) + " FCFA TTC\n\nDès réception de ces documents, nous pourrons traiter les factures concernées. Ce rapprochement concerne uniquement les licences Microsoft, il est distinct de la flotte mobile.\n\nMerci d'avance pour votre retour.\n\nCordialement,\n\nSERGE ADON\nInformaticien\nResponsable Telecom\nPorteo Group\n05 65 01 47 86 / 07 77 18 40 34\nserge.adon@porteo-group.com\nwww.porteo-group.com\nBoulevard VGE, carrefour Marcory, Imm.PORTEO" });
  }

  window.LicencesMS = { somme: somme, filtrer: function (f) { FI = f; q = ""; } };   // pour le tableau de bord
  window.renderLicences = function (root) { box = root; dessiner(); charger(); };
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && $("li-m") && !occupe) fermer(); });
  var _lo = logout; logout = function () { L = []; pret = false; box = null; fermer(); return _lo.apply(this, arguments); };
})();
