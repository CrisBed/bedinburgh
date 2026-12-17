/* Scintille della Scuola di Bedinburgh (v3, 16/12/2026).
   Regole volute da papà:
   1. Un esercizio giusto dà Scintille solo la prima volta. Se lo rifai giusto prendi 0.
   2. Ogni risposta giusta nuova vale 5 Scintille (10 nelle missioni Oltre la scuola), ogni errore ne toglie 2 (mai sotto zero), in tutti i giochi.
   3. Le Scintille stanno sul server (stesso accesso delle Carte): non spariscono più dall'iPad.
      Nel browser resta solo una copia di appoggio, per quando manca la connessione.
   4. Le Scintille si confrontano col prezzo vero di ogni pezzo della gabbia del furetto: 1 euro = 10 Scintille.
   Le Scintille non cancellano e non sostituiscono i puntini del patto del furetto: i premi veri li decidono papà e mamma. */
(function () {
  var API = "https://api-production-d018e720.up.railway.app";
  var KEY = "bedin-scintille-v3", VECCHIA = "bedin-scintille-v2", TOKEN = "carte-token";
  var EURO = 10; // Scintille per ogni euro
  var GIUSTA = 5, ERRORE = 2;
  // Bonus, deciso il 16/12/2026: serie di 10 risposte giuste nuove senza errori +20; Scintilla d'oro a sorpresa, circa 1 volta su 15, +10.
  var SERIE = 10, BONUS_SERIE = 20, ORO = 15, BONUS_ORO = 10;
  // Extra bonus Oltre la scuola (lezioni di vita vera), deciso il 16/12/2026: risposte che valgono il doppio e +30 quando finisce la lezione.
  var GIUSTA_VITA = 10, BONUS_VITA = 30; // deciso da papà il 16/12/2026: +5 per ogni risposta giusta nuova, -2 per ogni errore, in tutti i giochi
  // Prezzi indicativi trovati online il 16/12/2026: si ricontrollano prima di comprare.
  var CORREDO = [
    { id: "lettiera", nome: "Lettiera ad angolo", euro: 3.99, dove: "Trixie, zooplus" },
    { id: "spazzola", nome: "Spazzola per il pelo", euro: 4.19, dove: "kooa, zooplus" },
    { id: "nido", nome: "Tunnel morbido da appendere", euro: 6.99, dove: "Trixie, 20 x 45 cm" },
    { id: "tubo", nome: "Tubo gioco gigante", euro: 7.19, dove: "Savic, zooplus" },
    { id: "snack", nome: "Snack di carne", euro: 9.49, dove: "Dokas, 2 x 250 g" },
    { id: "salice", nome: "Tunnel di salice", euro: 11.49, dove: "Trixie, 20 x 38 cm" },
    { id: "sughero", nome: "Tunnel di sughero", euro: 14.99, dove: "Trixie, taglia L" },
    { id: "pellet", nome: "Lettiera di paglia 60 litri", euro: 24.99, dove: "Porta Pellis" },
    { id: "gabbia", nome: "Gabbia grande a 3 piani", euro: 256.00, dove: "Ferplast Furet XL, 80 x 75 x 86 cm, con mangiatoia, beverino, toilette, amaca, scaletta e tubi" }
  ];
  CORREDO.forEach(function (c) { c.costo = Math.round(c.euro * EURO); });
  var MEDAGLIE = {
    radici: "Domatore di Radici", stima: "Cacciatore di Tane", dante: "Guida di Dante",
    contrappasso: "Giudice del Contrappasso", terzine: "Voce delle Terzine", serie: "Serie di fuoco",
    newton: "Allievo di Newton", fune: "Re del Tiro alla fune", verbi: "Maestro dei Verbi", jazz: "Linea del Jazz", rock: "Enciclopedia del Rock", alimenti: "Chef della Tecnologia", francia: "Esploratore di Francia"
  };

  function vuoto() { return { tot: 0, fatti: {}, record: {}, medaglie: [], storia: [], ver: 0, serie: 0 }; }
  function sistema(d) {
    var v = vuoto();
    if (!d || typeof d !== "object") return v;
    v.tot = Math.max(0, Number(d.tot) || 0);
    v.fatti = d.fatti && typeof d.fatti === "object" ? d.fatti : {};
    v.record = d.record && typeof d.record === "object" ? d.record : {};
    v.medaglie = Array.isArray(d.medaglie) ? d.medaglie : [];
    v.storia = Array.isArray(d.storia) ? d.storia.slice(0, 40) : [];
    v.ver = Number(d.ver) || 0;
    v.serie = Number(d.serie) || 0;
    return v;
  }
  function leggi() {
    try {
      var d = localStorage.getItem(KEY);
      if (d) return sistema(JSON.parse(d));
      var vecchia = localStorage.getItem(VECCHIA); // porta dentro le Scintille della versione di prima
      if (vecchia) { var x = sistema(JSON.parse(vecchia)); x.ver = 1; return x; }
    } catch (e) {}
    return vuoto();
  }
  function scriviLocale(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
  function tok() { try { return localStorage.getItem(TOKEN); } catch (e) { return null; } }

  var invio = null, inCorso = false, sincronizzato = false;
  function salvaServer() {
    clearTimeout(invio);
    invio = setTimeout(function () {
      var t = tok(); if (!t || inCorso) return;
      inCorso = true;
      fetch(API + "/api/scintille", { method: "PUT", headers: { "Content-Type": "application/json", Authorization: "Bearer " + t }, body: JSON.stringify({ dati: leggi() }) })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { if (j && j.dati && j.dati.ver > leggi().ver) { scriviLocale(sistema(j.dati)); S.disegna(); } })
        .catch(function () {})
        .then(function () { inCorso = false; });
    }, 600);
  }
  function scrivi(d) { d.ver = (d.ver || 0) + 1; scriviLocale(d); salvaServer(); }

  function toast(msg, colore) {
    if (!document.body) return;
    var t = document.createElement("div");
    t.setAttribute("role", "status");
    t.style.cssText = "position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:50;background:#1a1a2e;color:" + (colore || "#FFD700") + ";border:3px solid #222;border-radius:14px;padding:10px 18px;font:700 18px 'Atkinson Hyperlegible',system-ui,sans-serif;box-shadow:4px 4px 0 #FF2E88;max-width:90vw;text-align:center";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }
  function annota(d, n, perche) {
    d.storia.unshift({ n: n, p: String(perche || "").slice(0, 60), t: Date.now() });
    d.storia = d.storia.slice(0, 40);
  }

  var S = {
    CORREDO: CORREDO, EURO: EURO, MEDAGLIE: MEDAGLIE,
    dati: leggi,
    /* chiave: nome unico dell'esercizio. Se è già stato fatto giusto, 0 Scintille. */
    aggiungi: function (n, perche, chiave, vita) {
      n = vita ? GIUSTA_VITA : GIUSTA;
      // Oltre la scuola (cose che servono nella vita): Scintille doppie, deciso il 16/12/2026
      if (chiave && chiave.indexOf("vita|") === 0) n = GIUSTA * 2;
      var d = leggi();
      if (chiave) {
        if (d.fatti[chiave]) { toast("Già fatto giusto: questa volta 0 Scintille", "#9ee6ff"); return false; }
        d.fatti[chiave] = 1;
      }
      var prima = d.tot;
      d.tot += n; annota(d, n, perche);
      var msg = "+" + n + " Scintille" + (perche ? ", " + perche : "");
      d.serie = (d.serie || 0) + 1;
      if (d.serie >= SERIE) { d.serie = 0; d.tot += BONUS_SERIE; annota(d, BONUS_SERIE, "bonus serie: " + SERIE + " giuste senza errori"); msg = "BONUS SERIE! " + SERIE + " giuste di fila: +" + BONUS_SERIE + " Scintille"; }
      else if (Math.random() < 1 / ORO) { d.tot += BONUS_ORO; annota(d, BONUS_ORO, "Scintilla d'oro"); msg = "SCINTILLA D'ORO! +" + BONUS_ORO + " Scintille in regalo"; }
      scrivi(d);
      CORREDO.forEach(function (c) { if (prima < c.costo && d.tot >= c.costo) msg = "Si accende: " + c.nome + "!"; });
      toast(msg); S.disegna();
      return true;
    },
    /* Oltre la scuola: risposta giusta nuova a +10 */
    aggiungiVita: function (perche, chiave) { return S.aggiungi(0, perche, chiave, true); },
    /* Oltre la scuola: lezione finita, +30 una volta sola */
    bonusVita: function (chiave, perche) {
      var d = leggi(), k = "bonus-vita|" + chiave;
      if (d.fatti[k]) return false;
      d.fatti[k] = 1; d.tot += BONUS_VITA; annota(d, BONUS_VITA, "extra bonus vita: " + perche); scrivi(d);
      toast("EXTRA BONUS VITA! +" + BONUS_VITA + " Scintille, " + perche); S.disegna(); return true;
    },
    /* errore: toglie n Scintille, mai sotto zero */
    togli: function (n, perche) {
      n = ERRORE;
      var d = leggi(), via = Math.min(n, d.tot);
      d.serie = 0;
      d.tot -= via; annota(d, -via, perche ? "errore: " + perche : "errore"); scrivi(d);
      toast("Errore: -" + via + " Scintille" + (perche ? ", " + perche : ""), "#ff9ec4"); S.disegna();
    },
    record: function (gioco, valore) {
      var d = leggi(), vecchio = d.record[gioco] || 0;
      if (valore > vecchio) { d.record[gioco] = valore; scrivi(d); if (vecchio) toast("Nuovo record: " + valore + "!"); return true; }
      return false;
    },
    medaglia: function (id) {
      var d = leggi();
      if (d.medaglie.indexOf(id) >= 0) return;
      d.medaglie.push(id); scrivi(d); toast("Medaglia: " + (MEDAGLIE[id] || id) + "!"); S.disegna();
    },
    /* scarica dal server e tiene la copia più nuova */
    sincronizza: function () {
      var t = tok(); if (!t) return;
      fetch(API + "/api/scintille", { headers: { Authorization: "Bearer " + t } })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (!j) return;
          sincronizzato = true;
          var loc = leggi(), srv = j.dati ? sistema(j.dati) : null;
          if (srv && srv.ver >= loc.ver) { scriviLocale(srv); S.disegna(); }
          else if (loc.ver > 0) salvaServer();
          S.disegna();
        })
        .catch(function () {});
    },
    disegna: function () {
      var el = document.getElementById("scintille");
      if (el) {
        var d = leggi(), prossimo = CORREDO.filter(function (c) { return d.tot < c.costo; })[0];
        var accesi = CORREDO.filter(function (c) { return d.tot >= c.costo; }).length;
        var perc = prossimo ? Math.min(100, Math.round(d.tot / prossimo.costo * 100)) : 100;
        el.innerHTML =
          '<div style="background:#FFFDF7;border:3px solid #222;box-shadow:5px 5px 0 #222;border-radius:16px;padding:12px 16px">' +
          '<strong style="font:400 28px Bangers,Impact,sans-serif;letter-spacing:.02em">Scintille: ' + d.tot + '</strong>' +
          '<div style="height:16px;border:2px solid #222;border-radius:999px;overflow:hidden;margin:8px 0;background:#fff"><div style="height:100%;width:' + perc + '%;background:#FF2E88"></div></div>' +
          '<div>' + (prossimo ? "Prossimo pezzo: <b>" + prossimo.nome + "</b>, " + prossimo.costo + " Scintille (" + prossimo.euro.toFixed(2).replace(".", ",") + " euro)." : "Hai acceso tutta la gabbia del furetto!") + '</div>' +
          '<div style="margin-top:4px">Pezzi accesi: ' + accesi + ' su ' + CORREDO.length + '</div>' +
          (d.medaglie.length ? '<div style="margin-top:4px">Medaglie: ' + d.medaglie.map(function (m) { return MEDAGLIE[m] || m; }).join(", ") + '</div>' : "") +
          '<a href="/scuola/scintille/" style="display:inline-block;margin-top:8px;background:#FFD700;border:3px solid #222;border-radius:12px;padding:6px 14px;font:400 20px Bangers,Impact,sans-serif;text-decoration:none;box-shadow:3px 3px 0 #222">Guarda la gabbia del furetto</a>' +
          '<div><small style="color:#555">Giusto la prima volta: +5. Rifatto giusto: 0. Sbagliato: -2.' + (sincronizzato ? "" : " Salvataggio sul server in attesa.") + '</small></div></div>';
      }
      if (typeof S.dopoDisegno === "function") S.dopoDisegno(leggi());
    }
  };
  window.Scintille = S;
  document.addEventListener("DOMContentLoaded", function () { S.disegna(); S.sincronizza(); });
})();
