// ════════════════════════════════════════════════════════════
//  Accueil animé avec une voix, à la première connexion d'un compte « consultation ».
//  L'administrateur peut le revoir en ouvrant l'adresse de l'appli suivie de ?bienvenue
// ════════════════════════════════════════════════════════════
(function () {
  var FLOTTES = [["Flotte MTN", "#f5c400"], ["Flotte Orange", "#ff7900"], ["Internet", "#4aa3ff"], ["SIM GPS", "#2fd0a5"]];
  function textes(nom) {
    return ["Bienvenue sur Flotte Manager" + (nom ? ", " + nom : "") + ".",
      "Vous avez ici l'ensemble des flottes de PORTEO : MTN, Orange, Internet et GPS.",
      "Le tableau de bord vous montre les lignes, les dotations et les coûts, société par société.",
      "Bonne visite."];
  }
  function voixFr() { var v = speechSynthesis.getVoices().filter(function (x) { return /^fr/i.test(x.lang); }); return v.find(function (x) { return /natural|google|hortense|denise|amelie|thomas/i.test(x.name); }) || v[0] || null; }
  function css() {
    if (document.getElementById("ac-css")) return; var s = document.createElement("style"); s.id = "ac-css";
    s.textContent = "#ac{position:fixed;inset:0;z-index:9000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:34px;padding:24px;text-align:center;font-family:var(--font);overflow:hidden}#ac>*{position:relative;transition:opacity .3s}#ac.fin{pointer-events:none}#ac.fin>*{opacity:0}#ac>.ac-p,#ac.fin>.ac-p{position:absolute;top:0;bottom:0;width:50.2%;background:#14233f;opacity:1;transition:transform 1.3s cubic-bezier(.7,0,.2,1) .2s}.ac-p.g{left:0;border-right:2px solid #f5c400}.ac-p.d{right:0;border-left:2px solid #f5c400}#ac:not(.fin) .ac-p{border-color:transparent}#ac.fin .ac-p.g{transform:translateX(-101%)}#ac.fin .ac-p.d{transform:translateX(101%)}" +
      ".ac-s{width:min(300px,64vw);height:auto;overflow:visible}.ac-a{fill:none;stroke-width:13;stroke-linecap:round;stroke-dasharray:var(--l) 1000;stroke-dashoffset:var(--l);animation:ac-t .9s cubic-bezier(.3,.7,.2,1) forwards}@keyframes ac-t{to{stroke-dashoffset:0}}" +
      ".ac-r{transform-origin:150px 150px;animation:ac-tour 2.6s cubic-bezier(.2,.7,.2,1) both}@keyframes ac-tour{from{transform:rotate(-150deg)}}.ac-l{transform-origin:150px 150px;animation:ac-l .8s cubic-bezier(.2,1.3,.4,1) .15s both}@keyframes ac-l{from{opacity:0;transform:scale(.6)}}" +
      "#ac h1{margin:0;font-size:clamp(26px,5vw,42px);font-weight:750;letter-spacing:-.01em;animation:ac-m .7s 1s both}#ac p{margin:0;min-height:3.2em;max-width:34ch;font-size:clamp(17px,2.4vw,21px);line-height:1.55;color:#d5deee}#ac p span{display:inline-block;animation:ac-m .5s both}@keyframes ac-m{from{opacity:0;transform:translateY(14px)}}" +
      ".ac-f{display:flex;flex-wrap:wrap;gap:10px 22px;justify-content:center;font-size:15px;color:#d5deee}.ac-f span{display:inline-flex;align-items:center;gap:8px;animation:ac-m .5s both}.ac-f i{width:12px;height:12px;border-radius:50%}" +
      ".ac-b{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}.ac-b button{padding:14px 28px;border-radius:10px;border:1px solid #6d80a5;background:none;color:#fff;font:600 16px var(--font);cursor:pointer}.ac-b #ac-ok{background:#fff;color:#14233f;border-color:#fff}.ac-b button:focus-visible{outline:3px solid #f5c400;outline-offset:3px}@media(prefers-reduced-motion:reduce){#ac *{animation-duration:.01s!important;animation-delay:0s!important;transition-duration:.01s!important}}";
    document.head.appendChild(s);
  }
  function montrer(nom) {
    css(); var T = textes(nom), R = 118, C = 2 * Math.PI * R, q = C / 4, peut = "speechSynthesis" in window, son = false, minuteur, ferme = false, tour = 0;
    var d = document.createElement("div"); d.id = "ac"; d.className = "no-relabel"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", "Bienvenue sur Flotte Manager");
    d.innerHTML = '<div class="ac-p g"></div><div class="ac-p d"></div><svg class="ac-s" viewBox="0 0 300 300" aria-hidden="true"><g class="ac-r">' + FLOTTES.map(function (f, i) { return '<circle class="ac-a" cx="150" cy="150" r="' + R + '" stroke="' + f[1] + '" style="--l:' + (q - 26) + ";animation-delay:" + (.35 + i * .28) + 's" transform="rotate(' + (i * 90 - 84) + ' 150 150)"/>'; }).join("") +
      '</g><g class="ac-l"><rect x="92" y="92" width="116" height="116" rx="26" fill="#fff"/><text x="150" y="168" text-anchor="middle" style="font:800 52px var(--font)" fill="#14233f">FM</text></g></svg><h1>Flotte Manager</h1><div class="ac-f">' +
      FLOTTES.map(function (f, i) { return '<span style="animation-delay:' + (1.3 + i * .18) + 's"><i style="background:' + f[1] + '"></i>' + f[0] + "</span>"; }).join("") + '</div><p aria-live="polite"></p><div class="ac-b"><button type="button" id="ac-ok">Entrer</button>' + (peut ? '<button type="button" id="ac-v">Écouter la présentation</button>' : "") + "</div>";
    document.body.appendChild(d); var p = d.querySelector("p");
    function ecrire(i) { p.innerHTML = "<span></span>"; p.firstChild.textContent = T[i]; }
    function dire(i, n) { // une phrase à la fois : le texte suit la voix, ou avance seul si le navigateur se tait
      if (ferme || n !== tour || i >= T.length) return; ecrire(i); var fait = false, suite = function () { if (fait) return; fait = true; clearTimeout(minuteur); setTimeout(function () { dire(i + 1, n); }, 250); };
      minuteur = setTimeout(suite, son ? 11000 : 2200 + T[i].length * 45); if (!son) return;
      var u = new SpeechSynthesisUtterance(T[i].replace("PORTEO", "Portéo").replace("GPS", "G P S")), v = voixFr(); u.lang = "fr-FR"; if (v) u.voice = v; u.rate = .98;
      u.onend = suite; u.onerror = function () { if (fait || n !== tour) return; clearTimeout(minuteur); minuteur = setTimeout(suite, 2200 + T[i].length * 45); };
      speechSynthesis.speak(u);
    }
    function lancer() { tour++; clearTimeout(minuteur); if (peut) speechSynthesis.cancel(); dire(0, tour); }
    function fermer() { if (ferme) return; ferme = true; clearTimeout(minuteur); if (peut) speechSynthesis.cancel(); document.removeEventListener("keydown", esc); d.classList.add("fin"); setTimeout(function () { d.remove(); }, 1600); }
    function esc(e) { if (e.key === "Escape") fermer(); }
    document.addEventListener("keydown", esc); d.querySelector("#ac-ok").onclick = fermer; if (peut) { d.querySelector("#ac-v").onclick = function () { son = true; this.textContent = "Réécouter"; lancer(); }; speechSynthesis.getVoices(); }   // le son ne part que si on le demande
    d.querySelector("#ac-ok").focus(); setTimeout(lancer, 1300);
  }
  var _s = startApp;
  startApp = function () {
    _s.apply(this, arguments);
    try {
      var a = STATE.auth, k = "flotte_accueil_" + a.userId, demande = /[?&]bienvenue\b/.test(location.search);
      if (demande || (a.role === "consult" && !localStorage.getItem(k))) { localStorage.setItem(k, "1"); montrer(a.role === "consult" ? a.name : ""); }
    } catch (e) { console.warn("accueil", e); }
  };
})();
