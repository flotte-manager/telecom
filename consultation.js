// ════════════════════════════════════════════════════════════
//  Compte « consultation » (ex. le DSI) : il regarde, il ne modifie rien.
//  L'administrateur choisit chaque partie qu'il voit. Le vrai verrou est dans la base
//  (règles consult_read) : l'écran ne fait que suivre les mêmes droits.
// ════════════════════════════════════════════════════════════
(function () {
  var PARTIES = [["bilan", "Tableau de bord", ["bilan"]], ["mtn_mobile", "Flotte MTN", ["mtn_mobile"]], ["orange_mobile", "Flotte Orange", ["orange_mobile"]], ["mtn_internet", "Internet MTN", ["mtn_internet"]],
    ["orange_internet", "Internet Orange", ["orange_internet", "orange_fixe"]], ["orange_gps", "SIM GPS", ["orange_gps"]], ["licences", "Licences Microsoft", ["licences"]]];
  function moi() { return !!STATE.auth && STATE.auth.role === "consult"; }
  function voit(d, k) { return (d || []).indexOf("voir:" + k) >= 0; }

  var s = document.createElement("style");
  s.textContent = "body.consult #li-add,body.consult .li-up,body.consult #li-mail,body.consult #li-ok,body.consult #li-sup,body.consult #li-m [data-pj],body.consult #li-m [data-ot],body.consult .li-as{display:none!important}body.consult #li-m input,body.consult #li-m select,body.consult #li-m textarea{pointer-events:none}" +
    ".cs-d{flex:1 1 100%;display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:13px;color:var(--muted);padding-top:10px}.cs-d button{padding:8px 12px;border:1px solid var(--brd);border-radius:99px;background:none;color:var(--text);font:600 13px var(--font);cursor:pointer}.cs-d button[aria-pressed=true]{border-color:var(--green);color:var(--green)}.user-card:has(.cs-d){flex-wrap:wrap}";
  document.head.appendChild(s);

  var _start = startApp;
  startApp = function () {
    document.body.classList.toggle("consult", moi());
    _start.apply(this, arguments);
    if (moi()) document.getElementById("user-role-display").textContent = "Consultation";
  };
  function espaces() {
    var l = []; PARTIES.forEach(function (p) { if (voit(STATE.auth.droits, p[0])) l = l.concat(p[2]); });
    return l.length ? l : ["bilan"];   // rien d'accordé : tableau de bord vide, la base ne renvoie aucune ligne
  }
  // Côté administrateur : ce que la personne voit, un bouton par partie
  function choix(u) {
    if (u.role !== "consult") return "";
    return '<div class="cs-d">Voit : ' + PARTIES.map(function (p) { var o = voit(u.droits, p[0]); return '<button type="button" aria-pressed="' + o + '" onclick="Consultation.basculer(\'' + u._uid + "','" + p[0] + "')\">" + (o ? "✓ " : "") + p[1] + "</button>"; }).join("") + "</div>";
  }
  async function basculer(id, k) {
    var u = STATE.rhUsers.find(function (x) { return x._uid === id; }), p = PARTIES.find(function (x) { return x[0] === k; }); if (!u || !p) return;
    var o = !voit(u.droits, k), d = (u.droits || []).filter(function (x) { return x !== "voir:" + k; }).concat(o ? ["voir:" + k] : []);
    var r = await SB.from("flotte_profiles").update({ droits: d }).eq("user_id", id).select("user_id");
    if (r.error || !(r.data || []).length) { showToast("Non enregistré : " + (r.error ? r.error.message : "aucune modification"), "warn"); return; }
    u.droits = d; renderUsers(); showToast(u.name + (o ? " voit maintenant : " : " ne voit plus : ") + p[1]);
  }
  window.Consultation = { espaces: espaces, choix: choix, basculer: basculer };
})();
