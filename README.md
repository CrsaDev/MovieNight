# MovieNight

[Apri MovieNight](https://crsadev.github.io/MovieNight/) · [Pubblicazioni](https://github.com/CrsaDev/MovieNight/actions/workflows/pages.yml)

Crea una stanza, scegli generi o lista e invita gli amici con il link o il codice a sei caratteri. Si gioca in 2–20, senza registrarsi. Ogni telefono mostra gli stessi film in ordine diverso. Scorri a sinistra per tenere un film e a destra per scartarlo.

- **Classica** — se ci sono più film approvati da tutti, si ripassano solo quelli. Se restano più candidati si vota. La scelta casuale richiede la maggioranza assoluta. In caso di parità fra film decide chi ospita.
- **Veloce** — vince il primo titolo piaciuto a tutti. Se manca un accordo si estrae una persona fra chi ha espresso preferenze e poi uno dei suoi film. Se tutti hanno scartato tutto, si pesca dal mazzo.

## Attivare Supabase da GitHub

Il frontend React è pubblicato da GitHub Pages. Il codice del server è nella cartella [supabase](./supabase). Per un progetto Supabase dedicato bastano questi passaggi.

1. Crea un [progetto Supabase](https://supabase.com/dashboard/new) e conserva la password del database. Copia il Project URL e la chiave **Publishable** da **Connect** o dalle impostazioni API del progetto.
2. In [GitHub → Settings → Secrets and variables → Actions → Variables](https://github.com/CrsaDev/MovieNight/settings/variables/actions) aggiungi le due variabili pubbliche della tabella. Non usare mai chiavi amministrative in questa sezione.
3. In [GitHub → Actions → Secrets](https://github.com/CrsaDev/MovieNight/settings/secrets/actions) inserisci i segreti della tabella. Puoi omettere TMDB_API_KEY se l’hai già salvata fra gli [Edge Function Secrets](https://supabase.com/dashboard/project/_/functions/secrets) su Supabase.
4. In [Settings → Pages](https://github.com/CrsaDev/MovieNight/settings/pages) scegli **GitHub Actions** come sorgente. In [Actions → MovieNight Pages](https://github.com/CrsaDev/MovieNight/actions/workflows/pages.yml) seleziona **Run workflow** sul ramo **main** e spunta **Applica le migrazioni e pubblica anche la funzione Supabase**. Il flusso esegue i test, aggiorna il database, pubblica la funzione e infine il sito.

| Nome | Dove inserirlo | Valore |
| --- | --- | --- |
| SUPABASE_URL | Variables | https://PROJECT_REF.supabase.co |
| SUPABASE_PUBLISHABLE_KEY | Variables | Chiave pubblica con prefisso sb_publishable_ |
| SUPABASE_ACCESS_TOKEN | Secrets | [Token personale Supabase](https://supabase.com/dashboard/account/tokens) per il deploy |
| SUPABASE_DB_PASSWORD | Secrets | Password PostgreSQL del progetto |
| TMDB_API_KEY | Secrets | API Key v3 di TMDB |

I push su **main** aggiornano solo il sito. Il deploy del server richiede la spunta manuale. Dopo il primo deploy puoi eliminare i segreti da GitHub e revocare il token personale se non vuoi conservarli per i successivi aggiornamenti del server. Per modifiche al solo frontend bastano le due variabili pubbliche.

**Transizione** — finché mancano entrambe le variabili pubbliche, il workflow Pages usa temporaneamente le API del sito esistente. Con entrambe configurate, il browser comunica solo con Supabase per le partite e il catalogo. Con una sola variabile la build si ferma. Le stanze già avviate sul vecchio sito restano lì. Inizia una nuova partita sul link Pages dopo il passaggio.

## Alternativa da terminale

Se preferisci tenere password e token fuori da GitHub, imposta TMDB_API_KEY nella dashboard Supabase e usa la CLI dalla radice del progetto. Sostituisci PROJECT_REF con il riferimento del progetto.

```sh
npx supabase login
npx supabase link --project-ref PROJECT_REF
npx supabase db push
npx supabase functions deploy movienight --use-api
```

Aggiungi poi le due variabili pubbliche su GitHub e avvia MovieNight Pages senza la spunta per il backend.

## Sviluppo e verifiche

Usa Node 24 e un progetto di sviluppo. Per lavorare con lo stack locale servono Docker e la CLI Supabase. Con il progetto remoto puoi saltare i due comandi della CLI locale.

```sh
npm ci
npm run check
npm test
npx supabase start
npx supabase functions serve movienight
```

In un secondo terminale crea un file `.env` nella radice con le due variabili pubbliche del progetto scelto. Per lo stack locale usa SUPABASE_URL=http://127.0.0.1:54321 e la chiave pubblicabile mostrata da `supabase status`. Avvia `npm run dev` e apri http://127.0.0.1:5173 in due schede. Per compilare la versione statica usa `node --env-file=.env build.mjs`.

Verifica l’ingresso con il codice in una seconda scheda, l’avvio riservato all’host, l’ordine delle carte, un voto contemporaneo e il risultato condiviso. Ricaricando la pagina si recupera la sessione della scheda.

## Come funziona

- La [migrazione SQL](./supabase/migrations/20261228000000_movienight.sql) conserva le stanze in uno schema riservato. Solo la funzione server può leggere e aggiornare lo stato con controllo di versione. La stanza scade dopo sei ore di inattività. La creazione di una nuova stanza ripulisce quelle scadute.
- La [Edge Function](./supabase/functions/movienight/index.ts) accetta ospiti senza account. Verifica il token personale per ogni azione successiva all’ingresso, controlla il ruolo di host e restituisce soltanto la vista del giocatore. La chiave amministrativa arriva dall’ambiente Supabase.
- Realtime Broadcast usa un canale casuale per stanza e invia solo il numero di versione. Se la connessione cade, l’app riprova via HTTP. Lascia abilitati i canali pubblici di Realtime. Per un dominio diverso imposta MOVIENIGHT_ORIGIN nella funzione con la sola origine HTTPS, senza percorso.
- TMDB alimenta il catalogo italiano, Trending e i dettagli. Se TMDB è indisponibile, i generi normali usano il catalogo incluso. Trending e i titoli salvati da TMDB richiedono la chiave. Le liste personali rimangono nel browser e possono essere esportate.
- I test eseguono la migrazione su PostgreSQL integrato con PGlite. Simulano il trasporto HTTP di PostgREST e la consegna Realtime. Verificano anche il gioco, la privacy dei voti, i conflitti e le autorizzazioni.

This product uses the TMDB API but is not endorsed or certified by TMDB.
