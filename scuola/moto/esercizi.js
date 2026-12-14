/* Missione moto: esercizi a blocchi e prova generale. I progressi restano solo su questo dispositivo. */
(function () {
  var KEY = "scuola-moto-v1";
  var stato = {};
  try { stato = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { stato = {}; }
  function salva() { try { localStorage.setItem(KEY, JSON.stringify(stato)); } catch (e) {} }
  function num(s) { s = String(s).trim().replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); return s === "" ? NaN : Number(s); }
  function el(tag, attrs, html) { var e = document.createElement(tag); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; }

  var BLOCCHI = [
    { t: "Blocco A · da km/h a m/s", es: [
      { q: "Una BMX va a <b>72 km/h</b>. Quanti m/s sono?", r: 20, u: "m/s", ind: "Dividi i km/h per 3,6.", ese: "36 km/h : 3,6 = 10 m/s.", spieg: "72 km sono 72 000 m, un'ora sono 3 600 s. 72 000 : 3 600 = 20. Con la scorciatoia: 72 : 3,6 = 20 m/s." },
      { q: "Un ragazzo corre a <b>18 km/h</b>. Quanti m/s?", r: 5, u: "m/s", ind: "Stessa regola: km/h : 3,6.", ese: "36 : 3,6 = 10.", spieg: "18 : 3,6 = 5. Controllo: 5 è più piccolo di 18, quindi il verso è giusto. Sono 5 m/s." },
      { q: "Un motorino va a <b>54 km/h</b>. Quanti m/s?", r: 15, u: "m/s", ind: "54 : 3,6. Se ti aiuta, fai 540 : 36.", ese: "72 : 3,6 = 20.", spieg: "54 : 3,6 = 15 m/s. Trucco: moltiplica tutti e due per 10, 540 : 36 = 15." }
    ]},
    { t: "Blocco B · da m/s a km/h", es: [
      { q: "Un'auto va a <b>10 m/s</b>. Quanti km/h?", r: 36, u: "km/h", ind: "Da m/s a km/h si moltiplica per 3,6.", ese: "5 m/s × 3,6 = 18 km/h.", spieg: "10 × 3,6 = 36 km/h. Il numero in km/h deve venire più grande." },
      { q: "Un treno va a <b>25 m/s</b>. Quanti km/h?", r: 90, u: "km/h", ind: "25 × 3,6. Puoi fare 25 × 3 + 25 × 0,6.", ese: "10 × 3,6 = 36.", spieg: "25 × 3 = 75, 25 × 0,6 = 15, totale 90 km/h." },
      { q: "Una persona cammina a <b>3 m/s</b>. Quanti km/h?", r: 10.8, u: "km/h", ind: "3 × 3,6. Il risultato ha la virgola.", ese: "5 × 3,6 = 18.", spieg: "3 × 3,6 = 10,8 km/h. Scrivi 10,8." }
    ]},
    { t: "Blocco C · velocità media", es: [
      { q: "Un ciclista fa <b>300 m in 60 s</b>. Qual è la sua velocità in m/s?", r: 5, u: "m/s", ind: "v = s : t, cioè spazio diviso tempo.", ese: "100 m in 10 s: 100 : 10 = 10 m/s.", spieg: "300 : 60 = 5 m/s. Ogni secondo fa 5 metri." },
      { q: "La BMX fa <b>150 m in 30 s</b>. Velocità in m/s?", r: 5, u: "m/s", ind: "Spazio diviso tempo.", ese: "300 : 60 = 5.", spieg: "150 : 30 = 5 m/s." },
      { q: "Un'auto fa <b>120 km in 2 ore</b>. Velocità in km/h?", r: 60, u: "km/h", ind: "Qui restano km e ore: dividi e basta.", ese: "100 km in 2 h: 50 km/h.", spieg: "120 : 2 = 60 km/h. Le unità sono già km e ore, non serve convertire." }
    ]},
    { t: "Blocco D · formule inverse", es: [
      { q: "La BMX va a <b>12 m/s</b> per <b>5 s</b>. Quanti metri fa?", r: 60, u: "m", ind: "Cerchi lo spazio: s = v × t.", ese: "10 m/s per 10 s: 10 × 10 = 100 m.", spieg: "s = 12 × 5 = 60 m." },
      { q: "Devi fare <b>100 m</b> a <b>4 m/s</b>. Quanti secondi ci metti?", r: 25, u: "s", ind: "Cerchi il tempo: t = s : v.", ese: "60 m a 12 m/s: 60 : 12 = 5 s.", spieg: "t = 100 : 4 = 25 s." },
      { q: "Un ciclista va a <b>18 km/h</b> per <b>2 ore</b>. Quanti km fa?", r: 36, u: "km", ind: "s = v × t, unità già in km e ore.", ese: "60 km/h per 2 h = 120 km.", spieg: "s = 18 × 2 = 36 km." }
    ]}
  ];

  var host = document.getElementById("blocchi");
  BLOCCHI.forEach(function (b, bi) {
    var box = el("div", { class: "blocco" });
    var fatti = 0;
    var titolo = el("h3", {}, b.t);
    var conta = el("p", { class: "mut", "aria-live": "polite" });
    box.appendChild(titolo); box.appendChild(conta);
    function aggiorna() { fatti = b.es.filter(function (_, ei) { return stato[bi + "-" + ei]; }).length; conta.innerHTML = fatti === b.es.length ? '<span class="fatto">Blocco fatto. Pausa meritata.</span>' : "Fatti " + fatti + " su " + b.es.length; }
    b.es.forEach(function (e, ei) {
      var id = "e" + bi + "-" + ei;
      var d = el("div", { class: "eser" });
      d.appendChild(el("p", {}, (ei + 1) + ". " + e.q));
      var riga = el("div", { class: "riga" });
      var inp = el("input", { type: "text", inputmode: "decimal", id: id, "aria-label": "Risposta in " + e.u, autocomplete: "off" });
      var unit = el("span", {}, e.u);
      var bOk = el("button", { type: "button", class: "p" }, "Controlla");
      var bInd = el("button", { type: "button", class: "s" }, "Dammi un indizio");
      var bEse = el("button", { type: "button", class: "s" }, "Fammi vedere un esempio");
      [inp, unit, bOk, bInd, bEse].forEach(function (x) { riga.appendChild(x); });
      d.appendChild(riga);
      var esito = el("p", { class: "esito", "aria-live": "polite" });
      var aiuto = el("div", { class: "aiuto", hidden: "" });
      d.appendChild(esito); d.appendChild(aiuto);
      function mostra(t) { aiuto.innerHTML = t; aiuto.hidden = false; }
      bInd.onclick = function () { mostra("<b>Indizio:</b> " + e.ind); };
      bEse.onclick = function () { mostra("<b>Esempio:</b> " + e.ese); };
      function controlla() {
        var v = num(inp.value);
        if (isNaN(v)) { esito.className = "esito"; esito.textContent = "Scrivi un numero, poi premi Controlla."; return; }
        if (Math.abs(v - e.r) < 0.051) {
          esito.className = "esito ok"; esito.textContent = "Giusto: " + String(e.r).replace(".", ",") + " " + e.u + ".";
          stato[bi + "-" + ei] = 1; salva(); aggiorna();
        } else {
          esito.className = "esito no"; esito.innerHTML = "Non ancora. Riprova, oppure ";
          var nhc = el("button", { type: "button" }, "Non ho capito");
          nhc.onclick = function () { mostra("<b>Spiegazione:</b> " + e.spieg); };
          esito.appendChild(nhc);
        }
      }
      bOk.onclick = controlla;
      inp.addEventListener("keydown", function (ev) { if (ev.key === "Enter") controlla(); });
      if (stato[bi + "-" + ei]) { inp.value = String(e.r).replace(".", ","); esito.className = "esito ok"; esito.textContent = "Già fatto."; }
      box.appendChild(d);
    });
    aggiorna();
    host.appendChild(box);
  });
  var reset = el("button", { type: "button" }, "Ricomincia gli esercizi da capo");
  reset.onclick = function () { stato = {}; salva(); location.reload(); };
  host.appendChild(reset);

  var QUIZ = [
    { q: "Il passeggero seduto in macchina, rispetto al guidatore, è…", o: ["in moto", "fermo", "in caduta libera"], r: 1, s: "Resta sempre alla stessa distanza dal guidatore: rispetto a lui è fermo. Rispetto alla strada invece è in moto." },
    { q: "La formula della velocità media è…", o: ["v = s × t", "v = t : s", "v = s : t"], r: 2, s: "Velocità = spazio diviso tempo." },
    { q: "36 km/h sono…", o: ["10 m/s", "36 000 m/s", "129,6 m/s"], r: 0, s: "36 000 m : 3 600 s = 10 m/s." },
    { q: "Per passare da m/s a km/h…", o: ["divido per 3,6", "moltiplico per 3,6", "divido per 1000"], r: 1, s: "Da m/s a km/h si moltiplica per 3,6: il numero diventa più grande." },
    { q: "Perché nella conversione compare 3,6?", o: ["Perché 3600 secondi : 1000 metri = 3,6", "Perché è un numero fisso della fisica", "Perché un'ora ha 36 minuti"], r: 0, s: "Un'ora ha 3600 s e un km ha 1000 m: 3600 : 1000 = 3,6." },
    { q: "Una BMX va a 8 m/s per 10 s. Quanti metri fa?", o: ["0,8 m", "18 m", "80 m"], r: 2, s: "s = v × t = 8 × 10 = 80 m." },
    { q: "Nel grafico spazio tempo di un moto uniforme vedi…", o: ["una linea retta", "una curva a U", "un cerchio"], r: 0, s: "Spazi uguali in tempi uguali: la linea è dritta. Più è ripida, più è veloce." },
    { q: "Da ferma a 10 m/s in 5 s. L'accelerazione è…", o: ["2 m/s²", "50 m/s²", "0,5 m/s²"], r: 0, s: "(10 − 0) : 5 = 2 m/s²." },
    { q: "Senza aria, un sasso e una piuma lasciati cadere insieme…", o: ["arriva prima il sasso", "arrivano insieme", "arriva prima la piuma"], r: 1, s: "In caduta libera tutti i corpi hanno la stessa accelerazione, circa 9,8 m/s²." },
    { q: "Nel moto circolare uniforme cosa cambia?", o: ["il valore della velocità", "la direzione della velocità", "niente"], r: 1, s: "Il valore resta uguale, ma la direzione cambia in ogni punto del cerchio." }
  ];
  var qh = document.getElementById("quiz");
  var scelte = {};
  QUIZ.forEach(function (d, i) {
    var box = el("div", { class: "qd" });
    box.appendChild(el("p", {}, "<b>" + (i + 1) + ".</b> " + d.q));
    var opz = el("div", { class: "opz", role: "group", "aria-label": "Domanda " + (i + 1) });
    d.o.forEach(function (t, j) {
      var b = el("button", { type: "button", "aria-pressed": "false" }, t);
      b.onclick = function () { scelte[i] = j; opz.querySelectorAll("button").forEach(function (x, k) { x.setAttribute("aria-pressed", String(k === j)); }); };
      opz.appendChild(b);
    });
    box.appendChild(opz);
    box.appendChild(el("div", { class: "aiuto", hidden: "", "data-q": i }));
    qh.appendChild(box);
  });
  var fine = el("button", { type: "button", class: "p" }, "Ho finito: fammi vedere cosa ripassare");
  var ris = el("p", { class: "esito", "aria-live": "polite" });
  fine.onclick = function () {
    var da = [];
    QUIZ.forEach(function (d, i) {
      var a = qh.querySelector('[data-q="' + i + '"]');
      if (scelte[i] === d.r) { a.hidden = true; }
      else { da.push(i + 1); a.hidden = false; a.innerHTML = "<b>Da ripassare:</b> " + d.s; }
    });
    ris.className = "esito ok";
    ris.textContent = da.length ? "Ripassa le domande " + da.join(", ") + ": sotto ognuna c'è la spiegazione." : "Tutto a posto. Sei pronto.";
  };
  qh.appendChild(fine); qh.appendChild(ris);
})();
