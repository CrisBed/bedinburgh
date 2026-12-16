/* Scintille della Scuola di Bedinburgh: punti di studio, medaglie e Corredo del furetto.
   Nessuna penalità per gli errori. Le Scintille non cancellano e non sostituiscono i puntini veri del patto del furetto:
   servono solo a vedere l'impegno; i premi veri li decidono papà e mamma.
   Salvate nel browser del dispositivo (localStorage), con try/catch. */
(function () {
  var KEY = "bedin-scintille-v2";
  var CORREDO = [
    [100, "Ciotola"], [250, "Amaca"], [450, "Tunnel"], [700, "Pallina con sonaglio"],
    [1000, "Cuccia"], [1400, "Guinzaglio con pettorina"], [1900, "Castello a piani"], [2500, "Kit avventura completo"]
  ];
  var MEDAGLIE = {
    radici: "Domatore di Radici", stima: "Cacciatore di Tane", dante: "Guida di Dante",
    contrappasso: "Giudice del Contrappasso", terzine: "Voce delle Terzine", serie: "Serie di fuoco",
    newton: "Allievo di Newton", fune: "Re del Tiro alla fune", verbi: "Maestro dei Verbi", jazz: "Linea del Jazz", rock: "Enciclopedia del Rock", alimenti: "Chef della Tecnologia"
  };
  function leggi() { try { return JSON.parse(localStorage.getItem(KEY)) || { tot: 0, record: {}, medaglie: [] }; } catch (e) { return { tot: 0, record: {}, medaglie: [] }; } }
  function scrivi(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
  function toast(msg) {
    var t = document.createElement("div");
    t.setAttribute("role", "status");
    t.style.cssText = "position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:50;background:#1a1a2e;color:#FFD700;border:3px solid #222;border-radius:14px;padding:10px 18px;font:700 18px 'Atkinson Hyperlegible',system-ui,sans-serif;box-shadow:4px 4px 0 #FF2E88;max-width:90vw;text-align:center";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }
  var S = {
    dati: leggi,
    aggiungi: function (n, perche) {
      var d = leggi(), prima = d.tot;
      d.tot += n; scrivi(d);
      var msg = "+" + n + " Scintille" + (perche ? ", " + perche : "");
      CORREDO.forEach(function (c) { if (prima < c[0] && d.tot >= c[0]) msg = "Nuovo nel Corredo del furetto: " + c[1] + "!"; });
      toast(msg); S.disegna();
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
    disegna: function () {
      var el = document.getElementById("scintille");
      if (!el) return;
      var d = leggi(), prossimo = CORREDO.filter(function (c) { return d.tot < c[0]; })[0];
      var presi = CORREDO.filter(function (c) { return d.tot >= c[0]; }).map(function (c) { return c[1]; });
      var base = 0; CORREDO.forEach(function (c) { if (d.tot >= c[0]) base = c[0]; });
      var perc = prossimo ? Math.round((d.tot - base) / (prossimo[0] - base) * 100) : 100;
      el.innerHTML =
        '<div style="background:#FFFDF7;border:3px solid #222;box-shadow:5px 5px 0 #222;border-radius:16px;padding:12px 16px">' +
        '<strong style="font:400 28px Bangers,Impact,sans-serif;letter-spacing:.02em">Scintille: ' + d.tot + '</strong>' +
        '<div style="height:16px;border:2px solid #222;border-radius:999px;overflow:hidden;margin:8px 0;background:#fff"><div style="height:100%;width:' + perc + '%;background:#FF2E88"></div></div>' +
        '<div>' + (prossimo ? "Prossimo pezzo del Corredo del furetto: <b>" + prossimo[1] + "</b> a " + prossimo[0] + " Scintille." : "Corredo del furetto completo!") + '</div>' +
        (presi.length ? '<div style="margin-top:4px">Corredo: ' + presi.join(", ") + '</div>' : "") +
        (d.medaglie.length ? '<div style="margin-top:4px">Medaglie: ' + d.medaglie.map(function (m) { return MEDAGLIE[m] || m; }).join(", ") + '</div>' : "") +
        '<small style="color:#555">Gli errori non tolgono niente. Le Scintille non toccano i puntini del patto.</small></div>';
    }
  };
  window.Scintille = S;
  document.addEventListener("DOMContentLoaded", S.disegna);
})();
