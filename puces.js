// ════════════════════════════════════════════════════════════════
//  Puces vierges (MTN et Orange) et remplacement de puce.
//  1. Onglet « Puces » : le stock disponible et les puces attribuées.
//  2. Demandes : « Remplacer une puce » → la personne → une puce du
//     stock → la demande et le mail à l'opérateur sont prêts.
//  3. Quand l'opérateur a activé la puce : « Puce activée » met la
//     nouvelle SIM sur la fiche du numéro. Le numéro ne change pas.
// ════════════════════════════════════════════════════════════════
(function () {
  var OPS = ["MTN", "Orange"], P = [], pret = false, err = "", box = null, F = { op: "Tous", st: "disponible", q: "", max: 60 }, occupe = false;
  var RAISONS = ["Puce perdue", "Puce volée", "Puce défectueuse", "Changement de format"];
  var ST = { disponible: "Disponible", reservee: "En cours d'activation", attribuee: "Attribuée", hs: "Hors service" };
  function $(i) { return document.getElementById(i); }
  function h(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function brut(t) { return Object.getPrototypeOf(SB).from.call(SB, t); }
  function tab(op, t) { return brut((op === "Orange" ? "orange_" : "") + "flotte_" + t); }
  function ok(r) { if (r && r.error) throw new Error(r.error.code === "23505" ? "cette puce existe déjà dans le stock" : r.error.message); return (r && r.data) || []; }
  function code(p) { return p.imsi || p.sim; }
  function pt(op) { return '<span class="dt-op ' + op + '"><i></i>' + op + "</span>"; }
  function neuf(i) { return "p" + Date.now().toString(36) + (i || 0).toString(36) + Math.random().toString(36).slice(2, 6); }

  async function charger() {
    try {
      var a = [], i = 0; for (;;) { var l = ok(await brut("puces_vierges").select("*").order("uid", { ascending: true }).range(i, i + 999)); a = a.concat(l); if (l.length < 1000) break; i += 1000; }
      P = a; err = "";
    } catch (e) { err = e.message || String(e); }
    pret = true;
  }

  // ── Lecture d'une liste collée ou d'un fichier ──
  function devine(c) { return /^61205|^8922505/.test(c) ? "MTN" : /^61203|^8922503/.test(c) ? "Orange" : ""; }
  function lire(texte, op) {
    var out = [], vus = {};
    String(texte || "").split(/[\r\n]+/).forEach(function (l) {
      var re = /\d{12,22}[A-Za-z]?/g, c = [];
      // « 612 051 612 243 682 » écrit avec des espaces compte pour un seul numéro
      l.split(/[;,\/|\t]+/).forEach(function (m) { c = c.concat(m.match(re) || m.replace(/(\d)[ .-](?=\d)/g, "$1").match(re) || []); });
      var cartes = [], im = "", sm = "";
      c.forEach(function (x) {
        x = x.toUpperCase();
        if (/^612\d{12}$/.test(x)) { if (im) { cartes.push([im, sm]); sm = ""; } im = x; } else { if (sm) { cartes.push([im, sm]); im = ""; } sm = x; }
      });
      if (im || sm) cartes.push([im, sm]);
      cartes.forEach(function (k) { var cle = k[0] || k[1]; if (vus[cle]) return; vus[cle] = 1; out.push({ op: devine(k[0]) || devine(k[1]) || op, imsi: k[0], sim: k[1] }); });
    });
    return out;
  }
  window.PucesLire = lire;

  function css() {
    if ($("pu-css")) return; var s = document.createElement("style"); s.id = "pu-css";
    s.textContent = ".op-btn.op-puces.active{border-color:var(--purple);background:color-mix(in srgb,var(--purple) 12%,var(--s1))}" +
      ".dt-op{display:inline-flex;align-items:center;gap:7px;font-weight:700;font-size:13px;color:var(--text);white-space:nowrap}.dt-op i{width:11px;height:11px;border-radius:50%;flex:none}.dt-op.MTN i{background:var(--mtn)}.dt-op.Orange i{background:var(--orange-op)}" +
      ".pu{color:var(--text);max-width:1100px;margin:0 auto}.pu-h{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px}.pu-h h2{font-size:20px;margin:0 auto 0 0}.pu-k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:14px}.pu-k button{border:1px solid var(--brd);background:var(--card-bg);border-radius:12px;padding:14px 16px;text-align:left;color:var(--text);font-family:var(--font);cursor:pointer}.pu-k button[aria-pressed=true]{border-color:var(--blue);box-shadow:inset 0 0 0 1px var(--blue)}.pu-k b{display:block;font-size:26px;margin:4px 0}.pu-k small{font-size:13px;color:var(--muted)}.pu-k b.bas{color:var(--red)}" +
      ".pu-c{background:var(--card-bg);border:1px solid var(--brd);border-radius:12px;padding:6px 16px 12px}.pu-q{width:100%;padding:12px;border:1px solid var(--brd);border-radius:9px;background:var(--input-bg);color:var(--text);font:16px var(--font);margin:10px 0}.pu-l{display:flex;gap:12px;align-items:center;padding:12px 0;border-top:1px solid var(--brd);font-size:14px;flex-wrap:wrap}.pu-l>div{flex:1 1 200px;min-width:0;overflow-wrap:anywhere}.pu-l small{display:block;color:var(--muted);font-size:13px;margin-top:2px}.pu-v{padding:34px 12px;text-align:center;color:var(--muted);font-size:14px;line-height:1.5}" +
      "#pu-m{position:fixed;inset:0;z-index:2600;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:20px}.pu-d{background:var(--card-bg);color:var(--text);border:1px solid var(--brd);border-radius:14px;width:100%;max-width:640px;max-height:100%;display:flex;flex-direction:column;overflow:hidden}.pu-dt{display:flex;align-items:center;gap:10px;padding:16px 18px;border-bottom:1px solid var(--brd)}.pu-dt h3{margin:0 auto 0 0;font-size:18px}.pu-di{padding:6px 18px 14px;overflow-y:auto;flex:1;min-height:0}.pu-df{padding:14px 18px calc(14px + env(safe-area-inset-bottom));border-top:1px solid var(--brd)}.pu-df .btn{width:100%;padding:14px;font-size:15px}.pu-df .btn[disabled]{opacity:.5}" +
      ".pu-s{font-size:14px;font-weight:700;margin:14px 0 8px}.pu-p{display:flex;width:100%;gap:11px;align-items:center;text-align:left;border:1px solid var(--brd);background:var(--s1);color:var(--text);border-radius:10px;padding:12px;margin-bottom:7px;font:14px var(--font);cursor:pointer}.pu-p[aria-pressed=true]{border-color:var(--blue);box-shadow:inset 0 0 0 1px var(--blue)}.pu-p>span:first-child{flex:1;min-width:0;overflow-wrap:anywhere}.pu-p small{display:block;color:var(--muted);font-size:13px;margin-top:2px}.pu-r{display:flex;gap:7px;flex-wrap:wrap}.pu-r button{border:1px solid var(--brd);background:var(--s1);color:var(--text);border-radius:9px;padding:10px 13px;font:600 14px var(--font);cursor:pointer}.pu-r button[aria-pressed=true]{border-color:var(--blue);box-shadow:inset 0 0 0 1px var(--blue)}#pu-m textarea{width:100%;min-height:170px;padding:12px;border:1px solid var(--brd);border-radius:9px;background:var(--input-bg);color:var(--text);font:16px var(--mono)}" +
      "@media(max-width:700px){.pu-k{grid-template-columns:1fr 1fr;gap:8px}.pu-k button{padding:12px}#pu-m{padding:0}.pu-d{height:100%;max-width:none;border:0;border-radius:0}}";
    document.head.appendChild(s);
  }

  // ── Onglet Puces ──
  function compte(op, st) { return P.filter(function (p) { return (!op || p.op === op) && p.statut === st; }).length; }
  function dessiner() {
    if (!box || !box.isConnected || FlotteSpaces.current() !== "puces") return;
    css();
    if (!pret) { box.innerHTML = '<div class="pu-v">Chargement…</div>'; return; }
    var tuile = function (k, l, n, s, on, bas) { return '<button type="button" data-t="' + k + '" aria-pressed="' + on + '">' + l + '<b class="' + (bas ? "bas" : "") + '">' + n + "</b><small>" + s + "</small></button>"; };
    box.innerHTML = '<div class="pu no-relabel"><div class="pu-h"><h2>Puces vierges</h2><button class="btn btn-yellow" id="pu-add">Ajouter des puces</button><button class="btn btn-dark" id="pu-rem">Remplacer une puce</button></div>' + (err ? '<div class="pu-v">Chargement impossible : ' + h(err) + "</div>" : "") +
      '<div class="pu-k">' + OPS.map(function (o) { var n = compte(o, "disponible"); return tuile(o, pt(o), n, "disponible" + (n > 1 ? "s" : ""), F.st === "disponible" && F.op === o, n < 3); }).join("") +
      tuile("reservee", "En cours", compte("", "reservee"), "activation demandée", F.st === "reservee") + tuile("attribuee", "Attribuées", compte("", "attribuee"), "déjà remises", F.st === "attribuee") + "</div>" +
      '<div class="pu-c"><input type="search" class="pu-q" id="pu-q" placeholder="Chercher une puce, un numéro, un nom" value="' + h(F.q) + '"><div id="pu-li"></div></div></div>';
    box.querySelectorAll("[data-t]").forEach(function (b) { b.onclick = function () { var t = b.dataset.t, o = OPS.indexOf(t) >= 0; F.st = o ? "disponible" : t; F.op = o && !(F.op === t && F.st === "disponible" && b.getAttribute("aria-pressed") === "true") ? t : "Tous"; F.max = 60; dessiner(); }; });
    $("pu-add").onclick = ajouter; $("pu-rem").onclick = function () { remplacer(); };
    $("pu-q").oninput = function () { F.q = this.value; F.max = 60; lignes(); };
    lignes();
  }
  function lignes() {
    var z = $("pu-li"), q = F.q.trim().toLowerCase(), qn = q.replace(/\s/g, ""); if (!z) return;
    var l = P.filter(function (p) { return q ? (p.nom + " " + p.societe + " " + p.note).toLowerCase().indexOf(q) >= 0 || (qn.length > 2 && (p.imsi + " " + p.sim + " " + p.msisdn).toLowerCase().indexOf(qn) >= 0) : p.statut === F.st && (F.op === "Tous" || p.op === F.op); });
    if (F.st !== "disponible") l = l.slice().reverse();
    z.innerHTML = l.slice(0, F.max).map(function (p) {
      return '<div class="pu-l">' + pt(p.op) + "<div><b>" + h(code(p)) + "</b>" + (p.imsi && p.sim ? "<small>N° de carte " + h(p.sim) + "</small>" : "") + "<small>" +
        (p.statut === "disponible" ? "Disponible" + (p.ajout ? " · ajoutée le " + h(p.ajout) : "") + (p.note ? " · " + h(p.note) : "") : h(ST[p.statut]) + " · " + h([p.msisdn, p.nom, p.societe, p.motif, p.date_attrib].filter(Boolean).join(" · "))) + "</small></div>" +
        (p.statut === "disponible" ? '<button class="btn btn-dark btn-sm" data-u="' + p.uid + '">Attribuer</button><button class="btn btn-dark btn-sm" data-x="' + p.uid + '" aria-label="Enlever du stock">Enlever</button>' : p.statut === "reservee" ? '<button class="btn btn-dark btn-sm" data-v="1">Voir la demande</button>' : "") + "</div>";
    }).join("") + (l.length > F.max ? '<button class="btn btn-dark" id="pu-plus" style="width:100%;padding:12px">Voir plus (' + (l.length - F.max) + ")</button>" : "") ||
      '<div class="pu-v">' + (q ? "Rien trouvé." : F.st === "disponible" ? "Aucune puce vierge enregistrée. Appuie sur « Ajouter des puces » et colle leurs numéros." : "Aucune puce ici.") + "</div>";
    z.querySelectorAll("[data-u]").forEach(function (b) { b.onclick = function () { remplacer({ puce: b.dataset.u }); }; });
    z.querySelectorAll("[data-v]").forEach(function (b) { b.onclick = function () { FlotteSpaces.switchSpace("mtn_mobile").then(function () { showView("pending"); }); }; });
    z.querySelectorAll("[data-x]").forEach(function (b) { b.onclick = async function () {
      var p = P.find(function (x) { return x.uid === b.dataset.x; }); if (!confirm("Enlever la puce " + code(p) + " du stock ?")) return;
      try { ok(await brut("puces_vierges").delete().eq("uid", p.uid).eq("statut", "disponible")); await charger(); dessiner(); } catch (e) { showToast("Non enregistré : " + e.message, "warn"); }
    }; });
    if ($("pu-plus")) $("pu-plus").onclick = function () { F.max += 100; lignes(); };
  }

  // ── Fenêtre ──
  function fenetre(titre, corps, pied) {
    css(); fermer(); var m = document.createElement("div"); m.id = "pu-m"; m.className = "no-relabel";
    m.innerHTML = '<div class="pu-d" role="dialog" aria-modal="true" aria-label="' + h(titre) + '"><div class="pu-dt"><h3>' + h(titre) + '</h3><button class="btn btn-dark" id="pu-f">Fermer</button></div><div class="pu-di">' + corps + '</div><div class="pu-df">' + pied + "</div></div>";
    document.body.appendChild(m); $("pu-f").onclick = fermer; document.addEventListener("keydown", echap); return m;
  }
  function echap(e) { if (e.key === "Escape") fermer(); }
  function fermer() { var m = $("pu-m"); if (m) m.remove(); document.removeEventListener("keydown", echap); }

  // ── Ajouter au stock ──
  function ajouter() {
    var op = F.op === "Orange" ? "Orange" : "MTN", l = [];
    fenetre("Ajouter des puces", '<div class="pu-s">Opérateur</div><div class="pu-r" id="pa-op">' + OPS.map(function (o) { return '<button type="button" data-o="' + o + '">' + pt(o) + "</button>"; }).join("") + "</div>" +
      '<div class="pu-s">Numéros des puces (IMSI ou numéro de la carte), une puce par ligne</div><textarea id="pa-t" inputmode="text" placeholder="612051612243681&#10;8922503216121984570F"></textarea>' +
      '<label class="btn btn-dark" style="margin-top:8px;display:inline-block;cursor:pointer">Prendre dans un fichier Excel<input type="file" id="pa-f" accept=".xlsx,.xls,.csv,.txt" style="position:absolute;opacity:0;width:1px;height:1px"></label><div class="pu-s" id="pa-n"></div>', '<button class="btn btn-yellow" id="pa-go" disabled>Ajouter au stock</button>');
    var voir = function () {
      l = lire($("pa-t").value, op); var ex = {}; P.forEach(function (p) { if (p.imsi) ex[p.imsi] = 1; if (p.sim) ex[p.sim] = 1; });
      var d = l.filter(function (x) { return ex[x.imsi] || ex[x.sim]; }).length; l = l.filter(function (x) { return !(ex[x.imsi] || ex[x.sim]); });
      var n = function (o) { return l.filter(function (x) { return x.op === o; }).length; };
      $("pa-n").textContent = l.length || d ? OPS.filter(n).map(function (o) { return n(o) + " " + o; }).join(" et ") + (d ? (l.length ? ", " : "") + d + " déjà dans le stock" : "") : $("pa-t").value.trim() ? "Aucun numéro de puce reconnu (12 chiffres au minimum)." : "";
      $("pa-go").disabled = !l.length; $("pa-go").textContent = l.length ? "Ajouter " + l.length + (l.length > 1 ? " puces" : " puce") + " au stock" : "Ajouter au stock";
      $("pa-op").querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.o === op); });
    };
    $("pa-op").querySelectorAll("button").forEach(function (b) { b.onclick = function () { op = b.dataset.o; voir(); }; });
    $("pa-t").oninput = voir;
    $("pa-f").onchange = async function () {
      try { var wb = XLSX.read(await this.files[0].arrayBuffer(), { type: "array" }), t = wb.SheetNames.map(function (n) { return XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" }).map(function (r) { return r.map(function (c) { return typeof c === "number" ? c.toFixed(0) : c; }).join(" ; "); }).join("\n"); }).join("\n");
        $("pa-t").value = lire(t, op).map(function (x) { return [x.imsi, x.sim].filter(Boolean).join(" ; "); }).join("\n"); voir(); } catch (e) { showToast("Fichier illisible", "warn"); }
    };
    $("pa-go").onclick = async function () {
      this.disabled = true;
      try {
        // Une puce déjà posée sur une fiche n'est pas vierge
        var pris = {}, sel = l; for (var i = 0; i < OPS.length; i++) ok(await tab(OPS[i], "records").select("msisdn,nom,imsi").neq("imsi", "").range(0, 4999)).forEach(function (r) { pris[String(r.imsi).trim().toUpperCase()] = r.nom || r.msisdn; });
        var u = l.filter(function (x) { return pris[x.imsi] || pris[x.sim]; });
        if (u.length) { sel = l.filter(function (x) { return u.indexOf(x) < 0; }); alert(u.length + (u.length > 1 ? " puces sont déjà utilisées et ne sont pas ajoutées : " : " puce est déjà utilisée et n'est pas ajoutée : ") + u.slice(0, 5).map(function (x) { return (x.imsi || x.sim) + " (" + (pris[x.imsi] || pris[x.sim]) + ")"; }).join(", ")); }
        if (sel.length) ok(await brut("puces_vierges").insert(sel.map(function (x, j) { return { uid: neuf(j), op: x.op, imsi: x.imsi, sim: x.sim, statut: "disponible", ajout: new Date().toLocaleDateString("fr-FR"), par: STATE.auth.name }; })));
        fermer(); await charger(); dessiner(); if (sel.length) showToast(sel.length + (sel.length > 1 ? " puces ajoutées" : " puce ajoutée"));
      } catch (e) { showToast("Non enregistré : " + e.message, "warn"); this.disabled = false; }
    };
    voir();
  }

  // ── Remplacer : la personne, puis la puce ──
  // o : { puce: uid du stock } ou { dem: {op, r} } (demande déjà faite par un RH)
  async function remplacer(o) {
    o = o || {}; await charger();
    if (err) { showToast("Chargement impossible : " + err, "warn"); return; }
    var fixe = o.puce ? P.find(function (p) { return p.uid === o.puce; }) : null, qui = o.dem ? { op: o.dem.op, r: o.dem.r } : null, puce = fixe, raison = o.dem ? "" : RAISONS[0], gens = [];
    if (!qui) try { for (var i = 0; i < OPS.length; i++) { var op = OPS[i]; if (fixe && fixe.op !== op) continue; ok(await tab(op, "records").select("*").order("nom", { ascending: true }).range(0, 4999)).forEach(function (r) { gens.push({ op: op, r: r }); }); } } catch (e) { showToast("Chargement impossible : " + e.message, "warn"); return; }
    fenetre("Remplacer une puce", '<div id="pr-1"></div><div id="pr-2"></div><div id="pr-3"></div>', '<button class="btn btn-yellow" id="pr-go" disabled>Attribuer la puce</button>');
    var liste = function () {
      var q = $("pr-q").value.trim().toLowerCase(), qn = q.replace(/\D/g, ""), l = q ? gens.filter(function (g) { return (qn.length > 1 && String(g.r.msisdn).indexOf(qn) >= 0) || (g.r.nom + " " + g.r.fonction).toLowerCase().indexOf(q) >= 0; }) : [];
      $("pr-l").innerHTML = l.slice(0, 25).map(function (g) { return '<button type="button" class="pu-p" data-g="' + gens.indexOf(g) + '"><span><b>' + h(g.r.nom || "Sans nom") + "</b><small>" + h([g.r.msisdn, g.r.fonction, g.r.societe].filter(Boolean).join(" · ")) + "</small></span>" + pt(g.op) + "</button>"; }).join("") || (q ? '<div class="pu-v">Personne trouvé.</div>' : "");
      $("pr-l").querySelectorAll("[data-g]").forEach(function (b) { b.onclick = function () { qui = gens[+b.dataset.g]; if (!fixe) puce = null; voir(); }; });
    };
    var voir = function () {
      if (!qui) { $("pr-1").innerHTML = '<div class="pu-s">Qui a perdu sa puce ?</div><input type="search" class="pu-q" id="pr-q" style="margin-top:0" placeholder="Nom ou numéro"><div id="pr-l"></div>'; $("pr-q").oninput = liste; $("pr-q").focus(); $("pr-2").innerHTML = $("pr-3").innerHTML = ""; }
      else {
        $("pr-1").innerHTML = '<div class="pu-s">Personne</div><div class="pu-p" aria-pressed="true" style="cursor:default"><span><b>' + h(qui.r.nom || "Sans nom") + "</b><small>" + h([qui.r.msisdn, qui.r.fonction, qui.r.societe].filter(Boolean).join(" · ")) + "</small></span>" + pt(qui.op) + "</div>" + (o.dem ? (qui.r.motif ? '<small style="color:var(--muted)">' + h(qui.r.motif) + "</small>" : "") : '<button class="btn btn-dark btn-sm" id="pr-ch">Changer de personne</button>');
        if ($("pr-ch")) $("pr-ch").onclick = function () { qui = null; voir(); };
        var l = fixe ? [fixe] : P.filter(function (p) { return p.op === qui.op && p.statut === "disponible"; });
        $("pr-2").innerHTML = o.dem ? "" : '<div class="pu-s">Raison</div><div class="pu-r">' + RAISONS.map(function (r) { return '<button type="button" data-r="' + r + '" aria-pressed="' + (r === raison) + '">' + r + "</button>"; }).join("") + "</div>";
        $("pr-2").querySelectorAll("[data-r]").forEach(function (b) { b.onclick = function () { raison = b.dataset.r; voir(); }; });
        $("pr-3").innerHTML = '<div class="pu-s">Puce vierge ' + qui.op + (fixe ? "" : " (" + l.length + (l.length > 1 ? " disponibles)" : " disponible)")) + "</div>" + (l.slice(0, 40).map(function (p) { return '<button type="button" class="pu-p" data-p="' + p.uid + '" aria-pressed="' + (puce && puce.uid === p.uid) + '"><span><b>' + h(code(p)) + "</b>" + (p.imsi && p.sim ? "<small>N° de carte " + h(p.sim) + "</small>" : "") + "</span></button>"; }).join("") || '<div class="pu-v">Plus de puce ' + qui.op + " en stock. Ajoute-en dans l'onglet Puces.</div>");
        $("pr-3").querySelectorAll("[data-p]").forEach(function (b) { b.onclick = function () { puce = P.find(function (p) { return p.uid === b.dataset.p; }); voir(); }; });
      }
      $("pr-go").disabled = !(qui && puce);
    };
    voir();
    $("pr-go").onclick = async function () {
      if (occupe) return; occupe = true; this.disabled = true;
      try {
        var x = await attribuer(qui, puce, raison, o.dem); fermer(); await charger(); await apres(); showToast("Puce réservée pour " + (qui.r.nom || qui.r.msisdn)); mail(x);
      } catch (e) { showToast("Non enregistré : " + e.message, "warn"); await charger(); puce = fixe = null; if ($("pr-go") && qui) voir(); }
      occupe = false;
    };
  }
  async function attribuer(qui, p, raison, dem) {
    var r = qui.r, op = qui.op, auj = new Date().toLocaleDateString("fr-FR"), u = dem ? rowUid(r) : String(uid());
    if (!dem) { var dj = ok(await tab(op, "requests").select("*").eq("msisdn", r.msisdn).eq("action", "REMPLACEMENT")); if (dj.length) throw new Error("un remplacement est déjà en cours pour ce numéro"); }
    var fiche = dem ? ok(await tab(op, "records").select("*").eq("msisdn", r.msisdn))[0] : r;
    if (!fiche) throw new Error("ce numéro n'est plus dans la flotte " + op);
    // On réserve d'abord la puce : deux personnes ne peuvent pas prendre la même
    var pris = ok(await brut("puces_vierges").update({ statut: "reservee", msisdn: r.msisdn, nom: fiche.nom || r.nom || "", societe: fiche.societe || r.societe || "", motif: raison || r.motif || "", ancienne: fiche.imsi || "", date_attrib: auj, demande: op + ":" + u, par: STATE.auth.name }).eq("uid", p.uid).eq("statut", "disponible").select());
    if (!pris.length) throw new Error("cette puce vient d'être prise, choisis-en une autre");
    try {
      if (dem) ok(await tab(op, "requests").update({ imsi: code(p) }).eq("uid", u));
      else ok(await tab(op, "requests").insert({ uid: u, date: fmtNow(), action: "REMPLACEMENT", msisdn: r.msisdn, nom: r.nom || "", fonction: r.fonction || "", dotation: String(r.dotation || ""), societe: r.societe || "", zone: r.zone || "", imsi: code(p), motif: raison, rh_name: STATE.auth.name, rh_company: "Admin", status: "PENDING" }));
    } catch (e) { await liberer(op + ":" + u); throw e; }
    return { op: op, r: Object.assign({}, r, { imsi: code(p), nom: fiche.nom || r.nom, motif: raison || r.motif }), p: p, ancienne: fiche.imsi };
  }
  async function liberer(d) { ok(await brut("puces_vierges").update({ statut: "disponible", msisdn: "", nom: "", societe: "", motif: "", ancienne: "", date_attrib: "", demande: "" }).eq("demande", d).eq("statut", "reservee")); }
  async function apres() { await refreshTables(["flotte_records", "flotte_requests"], false); if (window.DemandesToutes) await DemandesToutes.recharger(); dessiner(); }

  function mail(x) {
    var r = x.r, n = String(r.msisdn).replace(/(\d\d)(?=\d)/g, "$1 "), p = x.p || P.find(function (q) { return code(q) === r.imsi; }) || {};
    window.apercuMail({ op: x.op, subject: "DEMANDE DE REMPLACEMENT DE SIM – " + r.msisdn + (r.nom ? " – " + r.nom : ""),
      body: "Bonjour,\n\nMerci de bien vouloir procéder au remplacement de la carte SIM du numéro suivant, et à l'activation de la nouvelle carte.\n\nRéférences :\nNuméro de la ligne : " + n + (r.nom ? "\nUtilisateur : " + r.nom : "") + (r.societe ? "\nSociété : " + r.societe : "") +
        "\n" + (p.imsi || !p.sim ? "IMSI de la nouvelle carte : " + (p.imsi || r.imsi) : "") + (p.sim ? (p.imsi ? "\n" : "") + "N° de la nouvelle carte SIM : " + p.sim : "") + (r.motif ? "\nMotif : " + String(r.motif).split(" · ")[0] : "") +
        "\n\nMerci de nous confirmer l'activation par retour de mail.\n\nCordialement,\n\nADON Serge Aristide\nResponsable Télécom – PORTEO GROUP" });
  }

  // ── Dans la page Demandes ──
  window.Puces = {
    remplacer: remplacer,
    boutons: function (x) { return x.r.imsi ? '<button class="btn btn-dark btn-sm" data-pu="mail">Mail</button><button class="btn btn-green btn-sm" data-a="ok">Puce activée</button>' : '<button class="btn btn-green btn-sm" data-pu="attr">Attribuer une puce</button>'; },
    clic: async function (a, x) { if (a === "attr") remplacer({ dem: x }); else { if (!pret) await charger(); mail(x); } },
    valider: async function (x) {
      var r = x.r, op = x.op, d = op + ":" + rowUid(r);
      if (!r.imsi) { showToast("Attribue d'abord une puce à " + (r.nom || r.msisdn), "warn"); return false; }
      if (occupe) return false; occupe = true;
      try {
        if (!ok(await tab(op, "requests").select("uid").eq("uid", rowUid(r))).length) throw new Error("cette demande a déjà été traitée");
        if (!ok(await tab(op, "records").update({ imsi: r.imsi, updated_at: new Date().toISOString() }).eq("msisdn", r.msisdn).select("uid")).length) throw new Error("ce numéro n'est plus dans la flotte " + op);
        ok(await brut("puces_vierges").update({ statut: "attribuee", date_attrib: new Date().toLocaleDateString("fr-FR") }).eq("demande", d));
        ok(await tab(op, "journal").insert({ uid: String(uid()), date: fmtNow(), type: "REMPLACEMENT", msisdn: r.msisdn, nom: r.nom || "", fonction: r.fonction || "", dotation: String(r.dotation || ""), societe: r.societe || "", zone: r.zone || "", motif: (r.motif || "Remplacement de puce") + " · nouvelle SIM " + r.imsi, admin: STATE.auth.name }));
        ok(await tab(op, "requests").delete().eq("uid", rowUid(r)));
        showToast("Nouvelle puce enregistrée pour " + (r.nom || r.msisdn)); return true;
      } catch (e) { showToast("Non enregistré : " + e.message, "warn"); return false; }
      finally { occupe = false; await charger(); await apres(); }
    },
    annuler: async function (x) {
      if (!confirm("Annuler ce remplacement ?" + (x.r.imsi ? " La puce retourne dans le stock." : ""))) return false;
      try { ok(await tab(x.op, "requests").delete().eq("uid", rowUid(x.r))); await liberer(x.op + ":" + rowUid(x.r)); showToast("Remplacement annulé"); }
      catch (e) { showToast("Non enregistré : " + e.message, "warn"); return false; } finally { await charger(); await apres(); }
    }
  };
  window.renderPuces = function (el) { box = el; dessiner(); charger().then(dessiner); };
  var _lo = logout; logout = function () { P = []; pret = false; box = null; fermer(); return _lo.apply(this, arguments); };

  // ── Formulaire de demande (admin et RH) : type « Remplacement » ──
  var tb = document.querySelector("#view-rh .type-btns");
  if (tb) { var b = document.createElement("button"); b.className = "type-btn"; b.id = "rh-type-remp"; b.textContent = "Remplacement"; b.onclick = function () { selectRHAction("REMPLACEMENT", b); }; tb.appendChild(b); tb.style.flexWrap = "wrap"; }
  var _sel = selectRHAction;
  selectRHAction = function (a, btn) {
    _sel.apply(this, arguments); var rem = a === "REMPLACEMENT", d = $("rh-dotation"), m = $("rh-motif");
    if (rem) btn.className = "type-btn selected-yellow";
    if (d) d.closest(".field").style.display = rem ? "none" : "";
    if (m) m.placeholder = rem ? "Puce perdue, volée, défectueuse…" : "Expliquez la demande...";
  };
})();
