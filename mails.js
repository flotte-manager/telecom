// ════════════════════════════════════════════════════════════════
//  Mails : on voit d'abord exactement ce qui part (aperçu), puis un
//  seul bouton ouvre Outlook avec le message déjà rempli.
//  Utilisé partout : demandes, import de facture, écarts Internet/GPS.
// ════════════════════════════════════════════════════════════════
(function () {
  var DEF = { MTN: "Tidon-Rose.Koffi@mtn.com", Orange: "orangebusiness.oci@orange.com" };
  var TOUJOURS = { MTN: "DCEKEY.CI@mtn.com" };   // toujours en copie chez l'opérateur
  var XL = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  var OUTLOOK = "https://outlook.office.com/mail/deeplink/compose";
  var LINK_MAX = 7500;
  var M = null, editing = false;

  function op() { return typeof OPERATEUR === "string" ? OPERATEUR : "MTN"; }
  function mem(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function h(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(id) { return document.getElementById(id); }
  // Outlook accepte plusieurs adresses séparées par des points-virgules
  function addr(s) { return String(s || "").split(/[;,\s]+/).filter(Boolean).join(";"); }

  function css() {
    if ($("mail-css")) return;
    var s = document.createElement("style"); s.id = "mail-css";
    s.textContent =
      "#mail-modal .modal{max-width:720px;display:flex;flex-direction:column;padding:0;overflow:hidden;max-height:92vh}" +
      "#mail-modal .mail-top{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:16px 20px;border-bottom:1px solid var(--brd);margin:0!important;position:static!important}" +
      "#mail-modal .mail-in{padding:4px 20px 18px;overflow-y:auto;flex:1;min-height:0}" +
      "#mail-modal .mail-row{display:flex;gap:12px;padding:10px 0;border-bottom:1px solid var(--brd);font-size:14px;align-items:baseline}" +
      "#mail-modal .mail-row>span{flex:0 0 52px;color:var(--muted);font-size:13px}" +
      "#mail-modal .mail-row>b{font-weight:600;word-break:break-word;min-width:0}" +
      "#mail-modal .mail-row input,#mail-modal textarea{flex:1;min-width:0;width:100%;padding:9px 11px;border:1px solid var(--brd);border-radius:8px;background:var(--input-bg);color:var(--text);font:14px var(--font)}" +
      "#mail-modal .mail-txt{white-space:pre-wrap;word-break:break-word;font:15px/1.6 var(--font);color:var(--text);padding:16px 0 0}" +
      "#mail-modal textarea{min-height:320px;margin-top:14px;line-height:1.55;resize:vertical}" +
      "#mail-modal .mail-foot{display:flex;gap:8px;flex-wrap:wrap;padding:14px 20px calc(14px + env(safe-area-inset-bottom));border-top:1px solid var(--brd)}" +
      "#mail-modal .mail-go{flex:1 1 240px;padding:13px;font-size:15px}" +
      "#mail-modal .mail-warn{font-size:13px;color:var(--orange);padding-top:12px}" +
      "@media(max-width:700px){#mail-modal .modal{padding:0!important}#mail-modal .mail-foot .btn{flex:1 1 28%}#mail-modal .mail-foot .mail-go{flex:1 1 100%}}";
    document.head.appendChild(s);
  }

  function link(withBody) {
    return OUTLOOK + "?to=" + encodeURIComponent(addr(M.to)) + (addr(M.cc) ? "&cc=" + encodeURIComponent(addr(M.cc)) : "") +
      "&subject=" + encodeURIComponent(M.subject) + (withBody ? "&body=" + encodeURIComponent(M.body) : "");
  }
  function readFields() {
    if (!editing) return;
    M.to = $("mail-to").value.trim(); M.cc = $("mail-cc").value.trim();
    M.subject = $("mail-subject").value.trim(); M.body = $("mail-body").value;
    mem("flotte_mail_to_" + M.op, M.to); mem("flotte_mail_cc_" + M.op, M.cc);
  }

  function render() {
    var box = $("mail-modal"), long = link(true).length > LINK_MAX;
    var row = function (l, id, v) {
      return '<div class="mail-row"><span>' + l + "</span>" + (editing ? '<input id="' + id + '" value="' + h(v) + '">' : "<b>" + (h(v) || "—") + "</b>") + "</div>";
    };
    box.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="Aperçu du mail">' +
      '<div class="mail-top"><div class="modal-title">' + (editing ? "Modifier le mail" : "Voici le mail qui va partir") + '</div><button class="btn btn-dark btn-sm" id="mail-x">Fermer</button></div>' +
      '<div class="mail-in">' + row("À", "mail-to", M.to) + (editing || M.cc ? row("Copie", "mail-cc", M.cc) : "") + row("Objet", "mail-subject", M.subject) + (M.pj ? '<div class="mail-row"><span>Joint</span><b>' + h(M.pj.nom) + "</b></div>" : "") +
      (editing ? '<textarea id="mail-body">' + h(M.body) + "</textarea>" : '<div class="mail-txt">' + h(M.body) + "</div>") +
      (long ? '<div class="mail-warn">Ce message est long : avec « Outlook sur Internet », il est copié et il faut le coller (Ctrl+V).</div>' : "") +
      (M.pj ? '<div class="mail-warn">« Outlook sur Internet » ne peut pas joindre le fichier : il est téléchargé et il faut le glisser dans le mail. Pour l\'avoir déjà joint, utilisez le bouton bleu.</div>' : "") + "</div>" +
      '<div class="mail-foot">' + (M.pj || long ? '<button class="btn btn-blue mail-go" id="mail-pj">Ouvrir dans Outlook' + (M.pj ? (M.pj.type === XL ? ", Excel joint" : ", courrier joint") : "") + '</button><button class="btn btn-dark" id="mail-go">Outlook sur Internet' + (M.pj ? " (sans pièce jointe)" : "") + "</button>" : '<button class="btn btn-blue mail-go" id="mail-go">Ouvrir dans Outlook</button>') +
      '<button class="btn btn-dark" id="mail-edit">' + (editing ? "Voir l'aperçu" : "Modifier") + '</button><button class="btn btn-dark" id="mail-copy">Copier</button></div></div>';
    $("mail-x").onclick = close;
    $("mail-edit").onclick = function () { readFields(); editing = !editing; render(); };
    $("mail-copy").onclick = function () { readFields(); copy(M.body, "Message copié"); };
    $("mail-go").onclick = go; if ($("mail-pj")) $("mail-pj").onclick = goPj;
  }

  function copy(txt, msg) {
    var old = function () {
      var t = document.createElement("textarea"); t.value = txt; document.body.appendChild(t); t.select();
      try { document.execCommand("copy"); showToast(msg); } catch (e) { showToast("Copie impossible", "warn"); }
      t.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { showToast(msg); }, old); else old();
  }

  // Message prêt avec la pièce jointe : un fichier .eml, qui s'ouvre dans Outlook en brouillon
  function eml() {
    var b64 = function (t) { var o = new TextEncoder().encode(t), r = ""; o.forEach(function (c) { r += String.fromCharCode(c); }); return btoa(r); };
    var plis = function (t) { return t.replace(/.{1,76}/g, "$&\r\n"); }, adr = function (t) { return addr(t).split(";").join(", "); };
    var mot = function (t) { return Array.from(t).reduce(function (l, c) { if (l[l.length - 1].length >= 30) l.push(""); l[l.length - 1] += c; return l; }, [""]).map(function (x) { return "=?UTF-8?B?" + b64(x) + "?="; }).join("\r\n "); };
    // En HTML : le nouvel Outlook perd le texte d'un brouillon .eml en texte simple
    var html = '<html><body><div style="font-family:Calibri,Arial,sans-serif;font-size:11pt">' + h(M.body).replace(/^ +/gm, function (e) { return e.replace(/ /g, "&nbsp;"); }).replace(/\r?\n/g, "<br>\r\n") + "</div></body></html>";
    var bd = "=_flotte_" + Date.now().toString(36), nom = M.pj ? M.pj.nom.replace(/["\r\n]/g, "") : "";
    return "To: " + adr(M.to) + "\r\n" + (addr(M.cc) ? "Cc: " + adr(M.cc) + "\r\n" : "") + "Subject: " + mot(M.subject) + "\r\nX-Unsent: 1\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=\"" + bd + "\"\r\n\r\n--" + bd +
      "\r\nContent-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" + plis(b64(html)) + "\r\n--" + bd + (!M.pj ? "--\r\n" :
      "\r\nContent-Type: " + (M.pj.type || "application/pdf") + "; name=\"" + nom + "\"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename=\"" + nom + "\"\r\n\r\n" + plis(M.pj.b64) + "\r\n--" + bd + "--\r\n");
  }
  function goPj() {
    readFields();
    if (!addr(M.to)) { showToast("Ajoutez un destinataire", "warn"); editing = true; render(); return; }
    var a = document.createElement("a"), u = URL.createObjectURL(new Blob([eml()], { type: "message/rfc822" }));
    a.href = u; a.download = (M.pj ? M.pj.nom.replace(/\.(pdf|xlsx)$/i, "") : M.subject.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w .-]+/g, " ").replace(/\s+/g, " ").trim()) + ".eml"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
    var fait = M.envoi; if (M.parti) M.parti(); close(); if (fait) setTimeout(fait, 600); showToast("Ouvrez le fichier téléchargé : Outlook s'ouvre, il reste à cliquer sur Envoyer");
  }
  function go() {
    readFields();
    if (!addr(M.to)) { showToast("Ajoutez un destinataire", "warn"); editing = true; render(); return; }
    if (M.web && M.web() === false) return;
    var long = link(true).length > LINK_MAX;
    if (long) copy(M.body, "Message copié : collez-le dans Outlook (Ctrl+V)");
    var url = link(!long), w = window.open(url, "_blank");
    if (w) { try { w.opener = null; } catch (e) {} close(); }
    else window.location.href = url;      // fenêtre bloquée par le navigateur
    if (w && M.envoi) setTimeout(M.envoi, 600);
  }
  function close() { var b = $("mail-modal"); if (b) b.classList.remove("open"); }

  // Point d'entrée unique
  window.apercuMail = function (m) {
    css();
    var o = m.op || op();
    M = { op: o, to: mem("flotte_mail_to_" + o) || m.to || DEF[o] || "", cc: mem("flotte_mail_cc_" + o) || m.cc || "", subject: m.subject || "", body: m.body || "", pj: m.pj, web: m.web, parti: m.parti };
    var fixe = TOUJOURS[o]; if (fixe && (M.to + ";" + M.cc).toLowerCase().indexOf(fixe.toLowerCase()) < 0) M.cc = M.cc ? M.cc + "; " + fixe : fixe;
    editing = false;
    var b = $("mail-modal");
    if (!b) {
      b = document.createElement("div"); b.id = "mail-modal"; b.className = "modal-bg no-relabel";
      b.addEventListener("click", function (e) { if (e.target === b && !editing) close(); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !editing) close(); });
      document.body.appendChild(b);
    }
    render(); b.classList.add("open");
  };

  // À faire une fois le mail ouvert dans Outlook (oublié au mail suivant)
  window.apercuMail.envoi = function (f) { M.envoi = f; };

  // ── Demandes d'intégration / de réintégration ──
  function tel(n) { n = String(n || ""); return /^\d{10}$/.test(n) ? n.replace(/(\d\d)(?=\d)/g, "$1 ") : n; }
  function isRe(r, o) {
    if (/^demande de r[ée]int[ée]gration/i.test(r.motif || "")) return true;
    if (/^demande d.int[ée]gration/i.test(r.motif || "")) return false;
    return o === op() && typeof FACT_ARCH !== "undefined" && FACT_ARCH.has(String(r.msisdn || "").replace(/\D/g, "").slice(-9));
  }
  function note(r) {
    var m = String(r.motif || "").replace(/^demande (d.int|de r[ée]int)[ée]gration\s*[–-]?\s*/i, "").trim();
    return /formulaire|mail|import multiple|liste|l'admin|dotation/i.test(m) ? "" : m; // notes internes : elles ne partent pas chez l'opérateur
  }
  function lines(list) {
    if (list.length > 6) return list.map(function (r, i) { // longue liste : une ligne par numéro
      var d = parseInt(String(r.dotation || "").replace(/\D/g, ""), 10);
      return (i + 1) + ". " + [tel(r.msisdn), r.nom, d && r.action !== "RETRAIT" && r.action !== "REMPLACEMENT" && String(d).replace(/\B(?=(\d{3})+$)/g, " ") + " FCFA", r.societe, r.imsi && (r.action === "REMPLACEMENT" ? "nouvelle puce " : "SIM ") + r.imsi].filter(Boolean).join(" – ");
    }).join("\n");
    return list.map(function (r, i) {
      if (r.action === "RETRAIT" || r.action === "REMPLACEMENT") r = Object.assign({}, r, { dotation: "" });
      var d = parseInt(String(r.dotation || "").replace(/\D/g, ""), 10), n = note(r);
      var info = [r.fonction && "Fonction : " + r.fonction, d && (r.action === "DOTATION" ? "Nouvelle dotation : " : "Dotation : ") + String(d).replace(/\B(?=(\d{3})+$)/g, " ") + " FCFA",
        r.societe && "Société : " + r.societe, r.zone && "Site : " + r.zone, r.imsi && (r.action === "REMPLACEMENT" ? "Nouvelle puce : " : "SIM / IMSI : ") + r.imsi].filter(Boolean);
      return (i + 1) + ". " + tel(r.msisdn) + (r.nom ? " – " + r.nom : "") + info.map(function (x) { return "\n    " + x; }).join("") + (n ? "\n    Précision : " + n : "");
    }).join("\n\n");
  }
  // Le même contenu en Excel, une feuille par type de demande (numéros et IMSI en texte : les zéros restent)
  function classeur(feuilles, o) {
    if (typeof XLSX === "undefined" || matchMedia("(pointer:coarse)").matches) return null; // téléphone : le texte du mail suffit
    var wb = XLSX.utils.book_new();
    feuilles.forEach(function (f) {
      var rem = f.act === "REMPLACEMENT", ret = f.act === "RETRAIT";
      var t = ["Id", "Nom et Prénoms", "NUMERO", rem ? "NOUVEL IMSI" : "NUMERO IMSI"].concat(rem || ret ? [] : [f.act === "DOTATION" ? "NOUVELLE DOTATION" : "DOTATION"], ["SOCIETE"]);
      var ws = XLSX.utils.aoa_to_sheet([t].concat(f.l.map(function (r, i) {
        var d = parseInt(String(r.dotation || "").replace(/\D/g, ""), 10);
        return [i + 1, String(r.nom || ""), String(r.msisdn || ""), String(r.imsi || "")].concat(rem || ret ? [] : [d || ""], [String(r.societe || "")]);
      })));
      ws["!cols"] = [{ wch: 5 }, { wch: 38 }, { wch: 14 }, { wch: 18 }].concat(rem || ret ? [] : [{ wch: 20 }], [{ wch: 20 }]);
      XLSX.utils.book_append_sheet(wb, ws, f.nom);
    });
    var j = new Date(), z = function (n) { return ("0" + n).slice(-2); };
    return { wb: wb, pj: { nom: "Demandes_" + o + "_" + j.getFullYear() + "-" + z(j.getMonth() + 1) + "-" + z(j.getDate()) + ".xlsx", type: XL, b64: XLSX.write(wb, { bookType: "xlsx", type: "base64" }) } };
  }
  function mailDemandes(rows, oper) {
    var o = oper || op(), p = [], quois = [], feuilles = [];
    var nb = function (l) { return l.length + (l.length > 1 ? " numéros" : " numéro"); };
    [["D'INTÉGRATION", "d'intégration", function (r) { return (!r.action || r.action === "AJOUT") && !isRe(r, o); }, "Intégration"], ["DE RÉINTÉGRATION", "de réintégration", function (r) { return (!r.action || r.action === "AJOUT") && isRe(r, o); }, "Réintégration"],
      ["DE RETRAIT", "de retrait", function (r) { return r.action === "RETRAIT"; }, "Retrait"], ["DE CHANGEMENT DE DOTATION", "de changement de dotation", function (r) { return r.action === "DOTATION"; }, "Dotation"], ["DE REMPLACEMENT DE PUCE", "de remplacement de puce", function (r) { return r.action === "REMPLACEMENT"; }, "Remplacement"]].forEach(function (g) {
      var l = rows.filter(g[2]); if (l.length) { p.push("DEMANDE " + g[0] + " (" + nb(l) + ")\n\n" + lines(l)); quois.push(g[1]); feuilles.push({ nom: g[3], act: l[0].action || "AJOUT", l: l }); }
    });
    var s = quois.length > 1 ? "s" : "", quoi = quois.length > 1 ? quois.slice(0, -1).join(", ") + " et " + quois[quois.length - 1] : quois[0];
    var x = classeur(feuilles, o);
    window.apercuMail({
      op: o, pj: x && x.pj,
      web: x && function () { XLSX.writeFile(x.wb, x.pj.nom); showToast("Excel téléchargé : glissez-le dans le mail"); },
      subject: (quois.length > 2 ? "Demandes de flotte" : "Demande" + s + " " + quoi) + " – " + nb(rows) + " – Flotte " + o + " PORTEO GROUP",
      body: "Bonjour,\n\nMerci de bien vouloir traiter " + (s ? "les demandes " : "la demande ") + quoi + " ci-dessous, pour notre flotte mobile " + o + ".\n\n" + p.join("\n\n\n") +
        "\n\n\nMerci de nous confirmer la prise en compte par retour de mail.\n\nCordialement,\n\nADON Serge Aristide\nResponsable Télécom – PORTEO GROUP"
    });
  }
  buildAndShowPendingEmail = mailDemandes;
  exportEmailMTN = function () {
    var rows = getSelectedNewRows();
    if (!rows.length) { showToast("Sélectionnez au moins un numéro", "warn"); return; }
    mailDemandes(rows);
  };
})();
