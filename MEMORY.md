# Note operative

1. Le prove del 14/12/2026 sono passate con Node 24, dipendenze del lockfile e PostgreSQL isolato in memoria.
2. Per ripeterle installare le dipendenze del server con npm ci e rendere disponibili ai test @electric-sql/pglite 0.6.3 e @electric-sql/pglite-socket 0.3.4. Eseguire `node --test tests/accessi.test.mjs` dalla radice.
3. L'avvio ordinario è `node index.js` nella cartella server. Lo schema iniziale, le importazioni e il rinnovo delle varianti sono operazioni separate. Usare rispettivamente `--schema`, `--importa` e `--rinnova` solo dopo verifica e copia di sicurezza.
4. Il limite di tentativi è per processo. Prima di aumentare le repliche occorre condividere i conteggi.

5. Dal 18/12/2026 la Scuola si modifica solo nel repository CrisBed/skooling-bedinburgh (skooling.bedinburgh.net, sul Mac Siti-Internet/Sito-Skooling/skooling-bedinburgh). La cartella scuola qui contiene solo rimandi.
