/* Oltre la scuola: sette mini lezioni. Contenuti scritti in modo semplice e controllati da Jarvis il 14/12/2026. */
(function () {
  var L = [
    { id: "soldi", t: "Educazione finanziaria", sub: "Come funzionano i soldi", s: [
      "I soldi sono <b>tempo di lavoro</b> trasformato in carta e numeri. Quando compri qualcosa, stai spendendo le ore che qualcuno ha lavorato per guadagnarli.",
      "Prima di comprare chiediti: è un <b>bisogno</b> (mi serve davvero, come le scarpe quando sono rotte) o un <b>desiderio</b> (mi piace, come una busta di carte in più)? I desideri vanno bene, ma dopo i bisogni.",
      "Regola dei tre barattoli: quando ti arrivano dei soldi, una parte la <b>spendi</b>, una la <b>risparmi</b> per un obiettivo (per esempio la gabbia del furetto) e una piccola la usi per <b>regalare</b> o aiutare.",
      "Il risparmio cresce se lo metti al lavoro. Con un interesse del 5% all'anno, 100 € diventano 105 € dopo un anno e circa 110,25 € dopo due, perché il secondo anno guadagni anche sugli interessi del primo. Si chiama <b>interesse composto</b>.",
      "Il <b>prezzo</b> è quanto paghi, il <b>valore</b> è quanto vale per te o quanto qualcuno pagherebbe dopo. Una carta rara può valere molto oggi e poco domani: il valore cambia."
    ], q: [
      { q: "Una busta di carte in più è…", o: ["un bisogno", "un desiderio", "un obbligo"], r: 1, s: "Non ti serve per vivere: è un desiderio. Va bene, ma dopo i bisogni." },
      { q: "100 € al 5% all'anno, dopo due anni (interesse composto) sono circa…", o: ["110 €", "105 €", "200 €"], r: 0, s: "100 × 1,05 = 105; 105 × 1,05 = 110,25." },
      { q: "A cosa serve il barattolo del risparmio?", o: ["A spendere subito", "A un obiettivo futuro", "A niente"], r: 1, s: "Il risparmio serve a raggiungere un obiettivo che costa più di quello che hai oggi." }
    ], f: "Per approfondire con papà: il portale «Economia per tutti» della Banca d'Italia." },
    { id: "meta", t: "Metacognizione", sub: "Pensare a come pensi", s: [
      "Metacognizione vuol dire <b>accorgersi di come stai imparando</b>. È come avere un allenatore dentro la testa che guarda la partita.",
      "<b>Prima</b> di studiare chiediti: cosa so già di questo argomento? Cosa mi chiederanno?",
      "<b>Durante</b>: ho capito davvero o sto solo leggendo? Prova a chiudere il libro e dire la cosa con parole tue.",
      "<b>Dopo</b>: spiegalo a qualcuno, anche al cane. Se riesci a spiegarlo in modo semplice, l'hai capito. Se ti blocchi, hai trovato il punto da ripassare.",
      "Un errore non è un fallimento: è un'<b>informazione</b>. Ti dice esattamente dove guardare."
    ], q: [
      { q: "Qual è un buon controllo per sapere se hai capito?", o: ["Rileggere tre volte", "Spiegarlo con parole tue", "Sottolineare tutto"], r: 1, s: "Se riesci a spiegarlo senza guardare, l'hai capito davvero." },
      { q: "Un errore in un esercizio ti dice…", o: ["che sei negato", "dove guardare per migliorare", "niente"], r: 1, s: "Gli errori sono informazioni: indicano il punto preciso da ripassare." },
      { q: "Cosa conviene chiedersi prima di studiare?", o: ["Cosa so già?", "Quanto manca alla merenda?", "Niente"], r: 0, s: "Collegare il nuovo a quello che sai già aiuta a ricordare." }
    ]},
    { id: "decisioni", t: "Prendere decisioni", sub: "Scegliere bene, senza panico", s: [
      "Prima di decidere, scrivi almeno <b>due o tre opzioni</b>. Spesso la scelta migliore è una che all'inizio non avevi visto.",
      "Per ogni opzione segna <b>pro e contro</b>. Vedere le cose scritte le rende più chiare.",
      "La prova del <b>10, 10, 10</b>: come mi sentirò tra 10 minuti, tra 10 mesi e tra 10 anni? Aiuta a non decidere solo con la voglia del momento.",
      "Ci sono decisioni <b>reversibili</b> (posso tornare indietro, come provare uno sport) e <b>irreversibili</b> (non si torna indietro). Le prime si possono prendere in fretta, le seconde con calma.",
      "Quando sei arrabbiato o stanco, se puoi, <b>dormici su</b>. Le decisioni importanti vengono meglio con la testa riposata."
    ], q: [
      { q: "Provare un nuovo sport per un mese è una decisione…", o: ["reversibile", "irreversibile", "impossibile"], r: 0, s: "Se non ti piace puoi smettere: è reversibile, si può provare." },
      { q: "A cosa serve la prova 10, 10, 10?", o: ["A contare fino a 30", "A guardare le conseguenze nel tempo", "A decidere a caso"], r: 1, s: "Ti fa pensare a come ti sentirai subito, tra mesi e tra anni." },
      { q: "Sei molto arrabbiato e devi decidere una cosa importante. Meglio…", o: ["decidere subito", "aspettare e calmarsi", "far decidere al lancio della moneta"], r: 1, s: "Con la rabbia si vede solo una parte delle cose: meglio aspettare." }
    ]},
    { id: "rimandare", t: "Perché procrastiniamo", sub: "Il trucco per smettere di rimandare", s: [
      "Procrastinare vuol dire <b>rimandare</b> una cosa che sai di dover fare. Non è pigrizia: di solito stiamo scappando da una sensazione sgradevole, come noia, paura di sbagliare o confusione.",
      "Il cervello preferisce il premio <b>subito</b> (un video) al premio <b>dopo</b> (il bel voto). Per questo il telefono vince quasi sempre, se è lì vicino.",
      "Trucco dei <b>5 minuti</b>: dici a te stesso «faccio solo 5 minuti». La parte più difficile è iniziare; spesso poi continui.",
      "<b>Spezza</b> il compito: non «studio storia», ma «leggo le prime due pagine e scrivo tre parole chiave». I pezzi piccoli fanno meno paura.",
      "Togli le distrazioni prima di iniziare (telefono in un'altra stanza) e decidi un <b>premio</b> per quando hai finito."
    ], q: [
      { q: "Di solito rimandiamo perché…", o: ["siamo pigri e basta", "scappiamo da una sensazione sgradevole", "il compito è inutile"], r: 1, s: "Rimandare è un modo per evitare noia, paura o confusione." },
      { q: "Il trucco dei 5 minuti funziona perché…", o: ["la parte più difficile è iniziare", "5 minuti bastano per tutto", "poi si può smettere per sempre"], r: 0, s: "Una volta partito, continuare è molto più facile." },
      { q: "Dove conviene tenere il telefono mentre studi?", o: ["In mano", "Sul tavolo a faccia in giù", "In un'altra stanza"], r: 2, s: "Se non è vicino, non ti chiama: il cervello non deve resistere." }
    ]},
    { id: "epi", t: "Epigenetica", sub: "Il DNA non è tutto", s: [
      "Il <b>DNA</b> è come un grande ricettario: contiene le istruzioni per costruire e far funzionare il corpo. Ogni ricetta è un <b>gene</b>.",
      "Non tutte le ricette si usano sempre. Le cellule mettono dei «<b>segnalibri</b>» chimici che dicono quali geni usare e quali lasciare chiusi. Lo studio di questi segnalibri si chiama epigenetica.",
      "I segnalibri <b>non cambiano le lettere</b> del DNA: cambiano quali pagine vengono lette. Per questo una cellula della pelle e una del cervello, con lo stesso DNA, fanno lavori diversi.",
      "Anche lo stile di vita può spostare alcuni segnalibri: sonno, alimentazione, movimento e stress sono tra le cose studiate dagli scienziati.",
      "Per esempio i gemelli identici hanno lo stesso DNA, ma crescendo possono diventare un po' diversi anche per questi segnalibri. La ricerca su questo è ancora in corso."
    ], q: [
      { q: "L'epigenetica cambia…", o: ["le lettere del DNA", "quali geni vengono usati", "il numero di cromosomi"], r: 1, s: "I segnalibri decidono quali ricette leggere, senza cambiare le lettere." },
      { q: "Perché una cellula della pelle è diversa da un neurone, se hanno lo stesso DNA?", o: ["Usano geni diversi", "Hanno DNA diverso", "Per caso"], r: 0, s: "Stesso ricettario, ricette diverse aperte." },
      { q: "Quale di queste cose è studiata per i suoi effetti sui segnalibri?", o: ["Il colore delle scarpe", "Il sonno", "Il nome che hai"], r: 1, s: "Sonno, cibo, movimento e stress sono tra i fattori studiati." }
    ]},
    { id: "neuro", t: "Neuroplasticità", sub: "Il cervello che si allena", s: [
      "Il cervello è fatto di miliardi di <b>neuroni</b> collegati tra loro. Quando impari, i collegamenti cambiano: questa capacità si chiama neuroplasticità.",
      "Ogni volta che ripeti una cosa, il collegamento si rinforza, come un <b>sentiero nel prato</b>: più ci passi, più diventa facile passarci.",
      "Per questo le tabelline, i quadrati e i cubi all'inizio costano fatica e poi vengono da soli: hai scavato il sentiero.",
      "Ripetere poco ma <b>spesso</b> funziona meglio che tanto tutto in una volta. Dieci minuti al giorno per una settimana battono un'ora la sera prima.",
      "Il <b>sonno</b> è il momento in cui il cervello sistema quello che hai imparato. Dormire bene prima di una verifica è parte dello studio."
    ], q: [
      { q: "Cosa succede quando ripeti una cosa tante volte?", o: ["Il collegamento si rinforza", "Il cervello si stanca per sempre", "Niente"], r: 0, s: "Come un sentiero: più ci passi, più diventa facile." },
      { q: "Meglio studiare…", o: ["un'ora tutta insieme la sera prima", "dieci minuti al giorno per una settimana", "solo quando ti va"], r: 1, s: "La ripetizione distanziata fissa meglio i ricordi." },
      { q: "Il sonno serve allo studio perché…", o: ["fa passare il tempo", "il cervello sistema quello che hai imparato", "non serve"], r: 1, s: "Durante il sonno il cervello consolida i ricordi." }
    ]},
    { id: "geo", t: "Geopolitica", sub: "Perché la geografia conta", s: [
      "La geopolitica studia come la <b>geografia</b> (mari, montagne, fiumi, risorse, confini) influenza il <b>potere</b> e i rapporti tra gli stati.",
      "Un paese con il mare ha porti e commerci; uno circondato da montagne è più facile da difendere ma più difficile da raggiungere.",
      "Le <b>risorse</b> contano: chi ha petrolio, gas, acqua o metalli rari ha qualcosa che gli altri vogliono, e questo crea accordi ma anche tensioni.",
      "Gli <b>stretti</b> sono passaggi di mare stretti dove passano tantissime navi. Chi li controlla ha un grande peso, perché da lì passano merci per tutto il mondo.",
      "L'<b>Unione Europea</b> è un esempio di stati che hanno scelto di unirsi: libera circolazione di persone e merci, regole comuni e, in molti paesi, la stessa moneta, l'euro."
    ], q: [
      { q: "La geopolitica studia…", o: ["solo le capitali", "come la geografia influenza il potere tra stati", "le montagne più alte"], r: 1, s: "Geografia più politica: come i luoghi influenzano i rapporti tra paesi." },
      { q: "Perché gli stretti di mare sono importanti?", o: ["Ci passano tante navi e merci", "Sono belli da vedere", "Non lo sono"], r: 0, s: "Sono strade del commercio mondiale: chi li controlla conta molto." },
      { q: "Cosa hanno in comune molti paesi dell'Unione Europea?", o: ["La stessa lingua", "La stessa moneta, l'euro", "Lo stesso re"], r: 1, s: "Molti paesi dell'UE usano l'euro; le lingue invece sono tante." }
    ]}
  ];

  var KEY = "scuola-extra-v1", fatte = {};
  try { fatte = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) {}
  function salva() { try { localStorage.setItem(KEY, JSON.stringify(fatte)); } catch (e) {} }
  var grid = document.getElementById("argomenti"), box = document.getElementById("lezione");
  function el(tag, attrs, html) { var e = document.createElement(tag); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; }

  function disegnaGriglia() {
    grid.innerHTML = "";
    L.forEach(function (x) {
      var b = el("button", { type: "button", class: fatte[x.id] ? "fatta" : "" }, x.t + "<small>" + x.sub + "</small>");
      b.onclick = function () { apri(x); };
      grid.appendChild(b);
    });
  }

  function apri(x) {
    var i = 0;
    box.hidden = false;
    function schermata() {
      box.innerHTML = "";
      box.appendChild(el("h2", { tabindex: "-1" }, x.t));
      if (i < x.s.length) {
        box.appendChild(el("p", { class: "schermo" }, x.s[i]));
        var nav = el("div", { class: "nav" });
        var indietro = el("button", { type: "button" }, "Indietro");
        indietro.disabled = i === 0;
        indietro.onclick = function () { i--; schermata(); };
        var avanti = el("button", { type: "button", class: "p" }, i === x.s.length - 1 ? "Alle domande" : "Avanti");
        avanti.onclick = function () { i++; schermata(); };
        nav.appendChild(indietro); nav.appendChild(avanti); nav.appendChild(el("span", { class: "punti" }, (i + 1) + " di " + x.s.length));
        box.appendChild(nav);
      } else {
        var scelte = {};
        x.q.forEach(function (d, qi) {
          var qd = el("div", { class: "qd" });
          qd.appendChild(el("p", {}, "<b>" + (qi + 1) + ".</b> " + d.q));
          var opz = el("div", { class: "opz" });
          d.o.forEach(function (t, j) {
            var b = el("button", { type: "button", "aria-pressed": "false" }, t);
            b.onclick = function () { scelte[qi] = j; opz.querySelectorAll("button").forEach(function (y, k) { y.setAttribute("aria-pressed", String(k === j)); }); };
            opz.appendChild(b);
          });
          qd.appendChild(opz);
          qd.appendChild(el("div", { class: "aiuto", hidden: "", "data-q": qi }));
          box.appendChild(qd);
        });
        var nav2 = el("div", { class: "nav" });
        var fine = el("button", { type: "button", class: "p" }, "Controlla");
        var ris = el("p", { class: "esito ok", "aria-live": "polite" });
        fine.onclick = function () {
          var giuste = 0;
          x.q.forEach(function (d, qi) {
            var a = box.querySelector('[data-q="' + qi + '"]');
            a.hidden = false;
            if (scelte[qi] === d.r) { giuste++; a.innerHTML = "<b>Giusto.</b> " + d.s; }
            else { a.innerHTML = "<b>Ecco perché:</b> " + d.s; }
          });
          ris.textContent = giuste === x.q.length ? "Perfetto, argomento fatto." : "Leggi le spiegazioni sotto ogni domanda: va benissimo così.";
          fatte[x.id] = 1; salva(); disegnaGriglia();
        };
        var rivedi = el("button", { type: "button" }, "Rivedi le schermate");
        rivedi.onclick = function () { i = 0; schermata(); };
        nav2.appendChild(fine); nav2.appendChild(rivedi);
        box.appendChild(nav2); box.appendChild(ris);
        if (x.f) box.appendChild(el("p", { class: "fonte" }, x.f));
      }
      var h = box.querySelector("h2"); if (h) h.focus();
    }
    schermata();
    box.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }
  disegnaGriglia();
})();
