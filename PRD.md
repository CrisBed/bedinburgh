# Requisiti di accesso

Il PRD 2.3 del 14/12/2026 è il riferimento funzionale.

1. Ogni utente accede con mail e password. La console è riservata all'amministratore.
2. Le credenziali restano nella configurazione privata. Una rotazione della firma invalida le sessioni e conserva i riferimenti pubblici.
3. Ogni risposta privata vieta la memorizzazione nella cache. La vetrina mantiene i suoi campi pubblici.
4. L'avvio del servizio verifica il database in sola lettura. Le operazioni di manutenzione richiedono un comando esplicito.
