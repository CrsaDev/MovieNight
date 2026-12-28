# MovieNight

[Apri MovieNight](https://crsadev.github.io/MovieNight/) · [Pubblicazioni](https://github.com/CrsaDev/MovieNight/actions/workflows/pages.yml)

Crea una stanza, scegli generi o lista e invita gli amici con il link o il codice a sei caratteri. Si gioca in 2–20, senza registrarsi. Ogni telefono mostra gli stessi film in ordine diverso. Scorri a sinistra per tenere un film e a destra per scartarlo.

- **Classica** — se ci sono più film approvati da tutti, si ripassano solo quelli. Se restano più candidati si vota. La scelta casuale richiede la maggioranza assoluta. In caso di parità fra film decide chi ospita.
- **Veloce** — vince il primo titolo piaciuto a tutti. Se manca un accordo si estrae una persona fra chi ha espresso preferenze e poi uno dei suoi film. Se tutti hanno scartato tutto, si pesca dal mazzo.

## Pubblicazione

GitHub Pages ospita il sito. Il database PostgreSQL, le notifiche Realtime e la funzione `movienight` sono nel [progetto Supabase](https://supabase.com/dashboard/project/jiyxpghngqgvrkiehneg). Le partite si svolgono su Supabase. Le stanze aperte prima del passaggio restano sul sito precedente.

[supabase.public.json](./supabase.public.json) contiene solo l’URL del progetto e la chiave pubblicabile destinata al browser. Per configurare TMDB, salva la chiave API v3 come `TMDB_API_KEY` in [Edge Function Secrets](https://supabase.com/dashboard/project/jiyxpghngqgvrkiehneg/functions/secrets). Non inserire mai nel repository chiavi segrete, password o token amministrativi.

### Aggiornare il sito

Ogni push su **main** esegue il controllo dei tipi, i test e la pubblicazione su GitHub Pages. Puoi riavviare il flusso da [Actions → MovieNight Pages](https://github.com/CrsaDev/MovieNight/actions/workflows/pages.yml) con **Run workflow**. Lascia disattivata l’opzione per il server se hai modificato solo il sito.

### Aggiornare il server

Dalla radice del progetto usa la CLI Supabase 3.8.0. Verifica di aver selezionato il progetto corretto prima di confermare le modifiche.

```sh
npx supabase@3.8.0 login
npx supabase@3.8.0 link --project-ref jiyxpghngqgvrkiehneg
npx supabase@3.8.0 db push --remote
npx supabase@3.8.0 functions deploy movienight --use-api
```

In alternativa puoi eseguire il deploy del server da GitHub. Configura questi [segreti di Actions](https://github.com/CrsaDev/MovieNight/settings/secrets/actions) e spunta **Applica le migrazioni e pubblica anche la funzione Supabase** quando avvii MovieNight Pages sul ramo **main**.

| Segreto | Valore |
| --- | --- |
| SUPABASE_ACCESS_TOKEN | [Token personale Supabase](https://supabase.com/dashboard/account/tokens) per il deploy |
| SUPABASE_DB_PASSWORD | Password PostgreSQL del progetto |
| TMDB_API_KEY | Facoltativa. Se impostata, aggiorna il segreto TMDB del progetto |

Questi segreti servono solo per il deploy facoltativo del backend da GitHub. Per usare un altro progetto, imposta sia SUPABASE_URL sia SUPABASE_PUBLISHABLE_KEY nelle [variabili di Actions](https://github.com/CrsaDev/MovieNight/settings/variables/actions). La build rifiuta le chiavi amministrative. Se cambi dominio, aggiorna anche MOVIENIGHT_ORIGIN nella funzione.

## Sviluppo e verifiche

Usa Node 24 e un progetto di sviluppo. Per lavorare con lo stack locale servono Docker e la CLI Supabase. Con il progetto remoto puoi saltare i due comandi della CLI locale.

```sh
npm ci
npm run check
npm test
npx supabase@3.8.0 start
npx supabase@3.8.0 functions serve movienight
```

In un secondo terminale crea un file `.env` nella radice con le due variabili pubbliche del progetto scelto. Per lo stack locale usa SUPABASE_URL=http://127.0.0.1:54321 e la chiave pubblicabile mostrata da `supabase status`. Avvia `npm run dev` e apri http://127.0.0.1:5173 in due schede. Per compilare la versione statica usa `node --env-file=.env build.mjs`.

Verifica l’ingresso con il codice in una seconda scheda, l’avvio riservato all’host, l’ordine delle carte, un voto contemporaneo e il risultato condiviso. Ricaricando la pagina si recupera la sessione della scheda.

## Come funziona

- La [migrazione SQL](./supabase/migrations/20261228094326_movienight.sql) conserva le stanze in uno schema riservato. Solo la funzione server può leggere e aggiornare lo stato con controllo di versione. La stanza scade dopo sei ore di inattività. La creazione di una nuova stanza ripulisce quelle scadute.
- La [Edge Function](./supabase/functions/movienight/index.ts) accetta ospiti senza account. Verifica il token personale per ogni azione successiva all’ingresso, controlla il ruolo di host e restituisce soltanto la vista del giocatore. La chiave amministrativa arriva dall’ambiente Supabase.
- Realtime Broadcast usa un canale casuale per stanza e invia solo il numero di versione. Se la connessione cade, l’app riprova via HTTP. Lascia abilitati i canali pubblici di Realtime. Per un dominio diverso imposta MOVIENIGHT_ORIGIN nella funzione con la sola origine HTTPS, senza percorso.
- TMDB alimenta il catalogo italiano, Trending e i dettagli. Se TMDB è indisponibile, i generi normali usano il catalogo incluso. Trending e i titoli salvati da TMDB richiedono la chiave. Le liste personali rimangono nel browser e possono essere esportate.
- I test eseguono la migrazione su PostgreSQL integrato con PGlite. Simulano il trasporto HTTP di PostgREST e la consegna Realtime. Verificano anche il gioco, la privacy dei voti, i conflitti e le autorizzazioni.

This product uses the TMDB API but is not endorsed or certified by TMDB.
