# MovieNight

[Apri l’app attiva](https://cineluna-serata.balancedchar8.chatgpt.site)

MovieNight aiuta un gruppo di amici a scegliere un film. Si entra con un nome e un codice di sei caratteri. Chi crea la stanza sceglie i generi o una lista e avvia la partita quando ci sono almeno due persone. Le liste si possono esportare e importare in JSON.

## Regole

- La stanza estrae 5, 10, 20 o 25 film. Per una lista più corta usa quelli disponibili. Tutti vedono gli stessi titoli in ordine personale, stabile alla riconnessione. Le prime carte sono diverse finché ci sono abbastanza titoli.
- Scorri a sinistra per tenere, a destra per togliere. Funzionano anche i pulsanti e le frecce della tastiera. Tocca la locandina per la trama.
- In Classica, un solo sì unanime determina il risultato. Se i titoli unanimi sono più di uno si svolge un secondo giro solo tra quelli, rimescolati. Se restano più finalisti si vota un titolo o Casuale. Il sorteggio tra tutti i finalisti richiede oltre metà dei partecipanti. Altrimenti vince il più votato e in parità decide chi gestisce la stanza tra i primi a pari merito. Se un giro finisce senza unanimità si sorteggia tra i film tenuti da qualcuno. Se nessuno ha tenuto nulla si può ripartire.
- In Veloce vince immediatamente il primo titolo tenuto da tutti. Senza unanimità si estrae una persona fra chi ha tenuto almeno un titolo, poi un suo film. Se tutti hanno scartato tutto si pesca dall’intera selezione.
- Prima dello spareggio i client non ricevono né i voti individuali degli altri né l’elenco dei risultati parziali. A fine partita tutti vedono la stessa scelta.

## Avvio locale

Installa Node.js 24 e apri il terminale nella cartella del repository. Per TMDB crea un file locale .dev.vars con la variabile TMDB_API_KEY impostata alla tua chiave v3. Non aggiungerlo a Git. Senza chiave è disponibile il catalogo locale, esclusi Trending e le liste che richiedono titoli remoti.

```sh
npm ci
npm test
npm run dev
```

Apri l’indirizzo indicato da Wrangler in due finestre, di cui una privata. L’app usa D1 locale e WebSocket. Il comando inizializza il database locale. Riavvia dopo modifiche al client. Per una build statica esegui `npm run build`. Non aprire index.html direttamente dal disco.

## Installazioni

Il sito attivo usa il server esistente con D1 e WebSocket. La logica di gioco è in lib/game.ts. worker/service.ts applica le azioni con controllo di versione condiviso fra D1 e Firebase. Le stanze scadono dopo sei ore di inattività e vengono ripulite alla creazione di altre stanze. I dati non vengono migrati automaticamente fra server. Le liste personali rimangono nel browser sul dominio di creazione.

### Firebase opzionale

La variante Firebase usa Hosting, Cloud Functions di seconda generazione, Secret Manager e Realtime Database. Il deploy delle funzioni richiede un progetto con piano Blaze, che può comportare costi. Prima di procedere controlla prezzi e budget. Usa un progetto dedicato di prova. Il deploy delle regole sostituisce quelle della banca dati di destinazione.

1. Dalla console Firebase crea un progetto dedicato, crea il Realtime Database predefinito in modalità bloccata e scegli la regione europea. Verifica che il database sia quello del progetto, senza dati o regole da preservare.
2. Installa la CLI ufficiale e collega il progetto. Sostituisci PROJECT_ID con l’ID Firebase. Se usi più progetti verifica l’alias prima di pubblicare.

```sh
npm install -g firebase-tools
firebase login
firebase use --add
npm ci
npm ci --prefix functions
firebase functions:secrets:set TMDB_API_KEY --project PROJECT_ID
npm run build:firebase
```

3. Inserisci il valore solo al prompt del comando per il segreto. Con `firebase use` controlla il progetto selezionato. Per pubblicare, quando sei pronto, esegui `npm run deploy:firebase`. Il comando esegue test, build e deploy di regole, funzioni e Hosting. Usa il link web.app stampato dalla CLI.
4. Su due telefoni apri il nuovo dominio, crea una stanza, scegli Trending e verifica che entrambi vedano lo stesso risultato. Le regole negano la lettura dello stato e ogni scrittura diretta dal client. Solo il numero di versione di una singola stanza è leggibile per notificare aggiornamenti via EventSource. Il server con Admin SDK convalida i voti e usa transazioni. In assenza di notifiche il client risincronizza via HTTP.

Per collaudare la variante senza un progetto reale installa la CLI Firebase, Java 21 e le dipendenze in entrambe le cartelle con i comandi npm ci indicati sopra. Esegui `npm run test:firebase`. Il comando usa un progetto demo, avvia un database locale e verifica le regole di lettura, due giri con voti concorrenti, il sorteggio e la chiusura della stanza. Per questo test non serve una chiave TMDB.

[Guida Firebase](https://firebase.google.com/docs/functions/get-started) · [Segreti](https://firebase.google.com/docs/functions/config-env)

### GitHub Pages opzionale

La build Pages usa come backend il sito già attivo, con l’origine https://crsadev.github.io consentita dal server. La pagina e gli inviti mantengono il percorso /MovieNight/. Non occorre mettere segreti nelle Actions. Per attivare il deploy nel repository scegli Settings → Pages → Source → GitHub Actions, imposta la variabile di repository PUBLISH_PAGES a true in Settings → Secrets and variables → Actions → Variables e avvia MovieNight Pages dalla scheda Actions. Fino a quel momento il workflow verifica e compila senza pubblicare. Se cambi dominio aggiorna la provenienza delle API in app/api.ts e l’origine autorizzata in worker/room.ts.

## Film

TMDB fornisce il catalogo tramite Discover e le tendenze settimanali, le schede in italiano e le locandine. Il filtro Disney include anche Pixar. Il server richiede film usciti, con locandina e trama. Se Discover non è disponibile integra il mazzo con i 268 titoli locali. Trending segnala l’indisponibilità invece di simulare le tendenze. I crediti e i tempi dei film remoti si caricano all’apertura della scheda.

This product uses the TMDB API but is not endorsed or certified by TMDB.

Font e licenza in public. Le locandine e i marchi appartengono ai rispettivi titolari. Fonti delle locandine locali in posters.json per il gruppo iniziale e images.metahub.space per i file con identificativo IMDb. Per i termini TMDB consulta https://developer.themoviedb.org/docs/faq.
