/* Gabriel Industries su Bedinburgh: riservata a Gabriel e papà.
   Stesso server, stessa mail e password delle Carte e della Scuola (token "carte-token"):
   chi è già entrato nelle Carte entra subito. Passano solo admin (papà) e owner (Gabriel). */
(function () {
  var API = "https://api-production-d018e720.up.railway.app";
  var KEY = "carte-token";
  var root = document.documentElement;
  root.classList.add("chiuso");
  var st = document.createElement("style");
  st.textContent =
    "html.chiuso body>*:not(#porta){display:none!important}" +
    "#porta{position:fixed;inset:0;z-index:99;display:grid;place-items:center;padding:18px;background:#0b0b0c;font:16px/1.5 Manrope,system-ui,sans-serif;color:#f1f1ef}" +
    "#porta form{background:#141416;border:1px solid #c9c9ce;padding:26px;width:min(420px,100%);display:grid;gap:8px}" +
    "#porta h1{margin:0 0 4px;font:600 22px/1.3 Montserrat,Arial,sans-serif;letter-spacing:.3em;text-transform:uppercase}" +
    "#porta label{font:500 11px Montserrat,Arial,sans-serif;letter-spacing:.28em;text-transform:uppercase;color:#9b9b9f}" +
    "#porta input{min-height:46px;font-size:16px;padding:8px 12px;border:1px solid #232326;background:#0b0b0c;color:#f1f1ef}" +
    "#porta button{min-height:46px;margin-top:6px;font:600 12px Montserrat,Arial,sans-serif;letter-spacing:.32em;text-transform:uppercase;background:#f1f1ef;color:#0b0b0c;border:0;cursor:pointer}" +
    "#porta small{color:#9b9b9f}#porta a{color:#f3b3c8}#porta .err{color:#f3b3c8;font-weight:700;min-height:1.4em;margin:0}";
  document.head.appendChild(st);

  function tok() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function apri() {
    root.classList.remove("chiuso");
    var p = document.getElementById("porta");
    if (p) p.remove();
  }
  function me(t) {
    return fetch(API + "/api/me", { headers: { Authorization: "Bearer " + t } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return !!(j && (j.admin || j.owner)); })
      .catch(function () { return false; });
  }
  function porta(messaggio) {
    if (document.getElementById("porta")) return;
    var d = document.createElement("div");
    d.id = "porta";
    d.innerHTML =
      '<form novalidate><h1>Gabriel Industries</h1>' +
      '<small>Riservata a Gabriel e papà. Stessa mail e password delle Carte.</small>' +
      '<label for="pm">Mail</label><input id="pm" type="email" autocomplete="username">' +
      '<label for="pp">Password</label><input id="pp" type="password" autocomplete="current-password">' +
      '<button>Entra</button><p class="err" id="pe" aria-live="polite"></p>' +
      '<small><a href="/">Torna a Bedinburgh</a></small></form>';
    document.body.appendChild(d);
    if (messaggio) document.getElementById("pe").textContent = messaggio;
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
