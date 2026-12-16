/* Scuola di Bedinburgh: si entra con le stesse password delle Carte (solo Cristian e Gabriel).
   Usa lo stesso server e lo stesso token "carte-token": chi è già entrato nelle Carte entra subito. */
(function () {
  var API = "https://api-production-d018e720.up.railway.app";
  var KEY = "carte-token";
  var root = document.documentElement;
  root.classList.add("chiuso");
  var st = document.createElement("style");
  st.textContent =
    "html.chiuso body>*:not(#porta){display:none!important}" +
    "#porta{position:fixed;inset:0;z-index:99;display:grid;place-items:center;padding:18px;background:#1a1a2e;font:17px/1.5 system-ui,sans-serif;color:#222}" +
    "#porta form{background:#FFFDF7;border:4px solid #222;box-shadow:6px 6px 0 #FF69B4;border-radius:18px;padding:22px;width:min(420px,100%);display:grid;gap:8px}" +
    "#porta h1{margin:0;font:400 38px/1 Bangers,Impact,sans-serif;letter-spacing:.02em}" +
    "#porta input{min-height:46px;font-size:16px;padding:8px 12px;border:2px solid #222;border-radius:10px}" +
    "#porta button{min-height:46px;font:400 22px Bangers,Impact,sans-serif;letter-spacing:.03em;background:#FFD700;border:3px solid #222;border-radius:12px;box-shadow:3px 3px 0 #222;cursor:pointer}" +
    "#porta small{color:#555}#porta .err{color:#c0003c;font-weight:700;min-height:1.4em}";
  document.head.appendChild(st);

  function tok() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function apri() { root.classList.remove("chiuso"); var p = document.getElementById("porta"); if (p) { p.remove(); if (window.Scintille) window.Scintille.sincronizza(); } }
  function me(t) {
    return fetch(API + "/api/me", { headers: { Authorization: "Bearer " + t } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return !!(j && (j.admin || j.owner)); })
      .catch(function () { return false; });
  }
  function porta() {
    if (document.getElementById("porta")) return;
    var d = document.createElement("div");
    d.id = "porta";
    d.innerHTML =
      '<form novalidate><h1>Scuola di Bedinburgh</h1>' +
      '<small>Riservata a Gabriel e papà. Stessa mail e password delle Carte.</small>' +
      '<label for="pm">Mail</label><input id="pm" type="email" autocomplete="username">' +
      '<label for="pp">Password</label><input id="pp" type="password" autocomplete="current-password">' +
      '<button>Entra</button><p class="err" id="pe" aria-live="polite"></p>' +
      '<small><a href="/">Torna a Bedinburgh</a></small></form>';
    document.body.appendChild(d);
    d.querySelector("form").addEventListener("submit", function (e) {
      e.preventDefault();
      var err = document.getElementById("pe");
      err.textContent = "Controllo...";
      fetch(API + "/api/login", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: document.getElementById("pm").value, codice: document.getElementById("pp").value }) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (!x.ok || !x.j.token) { err.textContent = (x.j && x.j.errore) || "Mail o password sbagliata."; return; }
          return me(x.j.token).then(function (ok) {
            if (!ok) { err.textContent = "Questa parte è solo per Gabriel e papà."; return; }
            try { localStorage.setItem(KEY, x.j.token); } catch (e2) {}
            apri();
          });
        })
        .catch(function () { err.textContent = "Connessione assente: riprova."; });
    });
  }
  function avvia() {
    var t = tok();
    if (!t) { porta(); return; }
    me(t).then(function (ok) { if (ok) apri(); else porta(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", avvia); else avvia();
})();
