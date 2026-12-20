# Decisioni

## Scelte fatte e perché

**Node 24 + TypeScript nativo, senza transpiler in produzione.** Il backend gira con
`node --import tsx` in sviluppo; in Node 24 i file `.ts` possono anche essere eseguiti
direttamente (type-stripping nativo), lo stesso meccanismo con cui gira il
`mock-gestionale/server.ts` fornito. Ho tenuto `tsx` solo per il comfort del watch-mode in
sviluppo e per eseguire i test.

**SQLite via `node:sqlite` (nativo di Node 24), non un DB esterno.** Niente da installare,
niente account, niente container da far girare: un file sul disco. Per il volume di dati di
questa applicazione (storico di importazioni, non milioni di righe) è più che sufficiente, ed
è l'opzione più semplice che rispetta il vincolo "si avvia su qualsiasi computer senza
account né servizi a pagamento".

**Un parser per fornitore, non un parser generico configurabile — per ora.** Con due
fornitori scrivere un parser dedicato per ciascuno è il modo più diretto di gestire formati
davvero diversi (separatore, maiuscole, prezzo per confezione vs per unità, formato numerico
italiano vs con il punto). Ho isolato la logica comune (normalizzazione EAN, IVA, BOM) in
`backend/src/parsers/comune.ts` e un registry (`parsers/index.ts`) che mappa il codice
fornitore al suo parser. Il ragionamento su come evolvere questo quando i fornitori
diventeranno tanti è in `SCALABILITA.md`.

**Normalizzazione dei campi "non forniti" come assenti, non come null.** Il formato del
fornitore B non ha una colonna categoria. All'inizio l'avevo impostata a `null`: in fase di
verifica (ho caricato davvero il CSV nel browser e guardato l'anteprima generata) ho notato
che questo avrebbe cancellato la categoria già presente nel gestionale per ogni aggiornamento,
anche quando il fornitore non stava affatto proponendo di cambiarla. Ho corretto
`CampiImportabili` perché i campi opzionali (`ean`, `aliquota_iva`, `um`, `categoria`) possano
essere del tutto assenti, e il calcolo del diff (`servizio.ts`) confronta solo i campi che la
riga propone davvero. È il tipo di errore silenzioso che in produzione avrebbe corrotto dati
senza che nessuno se ne accorgesse: il test
`un campo assente nel formato del fornitore (...) non viene azzerato` lo blinda.

In una revisione finale ho trovato la stessa classe di errore sotto un'altra forma, non
coperta da questo test: non una colonna assente, ma una **cella vuota in una colonna
opzionale presente** (`ean`, `um`, `categoria` del fornitore A, `ean`/`um` del fornitore B).
Entrambi i parser impostavano in quel caso il campo a `null` anziché ometterlo, con lo stesso
rischio di azzerare un valore già presente nel gestionale — semplicemente non emergeva nei
file di esempio, dove quelle colonne sono sempre compilate. Ho corretto entrambi i parser
perché una cella vuota ometta il campo come fa già una colonna assente, e aggiunto un test
di regressione per ciascun fornitore con un file che lascia deliberatamente quelle celle
vuote.

**Separazione netta fra "preparare" e "approvare".** `POST /api/importazioni` legge lo stato
attuale del gestionale (sola lettura) e calcola un diff persistito nel database; il
gestionale non viene mai scritto in questa fase, qualsiasi cosa contenga il CSV. Solo
`POST /api/importazioni/:id/approva` scrive, e solo le righe senza errori né conflitti. È il
requisito esplicito della challenge ("vedere con calma cosa cambierebbe... e applicare le
modifiche solo dopo averle approvate"), ma è anche la base per evitare che un errore di
lettura finisca nel gestionale (vedi `SCALABILITA.md`).

**Un codice appartiene a un solo fornitore: verificato attivamente, non assunto.** Prima di
proporre un aggiornamento, l'app controlla il fornitore dell'articolo esistente nel
gestionale; se non coincide con il fornitore dichiarato nell'importazione, la riga diventa un
"conflitto" e non viene mai applicata (test dedicato in `servizio.test.ts`).

**Client del gestionale con coda, retry e idempotenza, non solo un `fetch`.** L'OpenAPI
dichiara un limite di 5 richieste al secondo e che il servizio "può non rispondere o dare
errore": ho verificato che il mock lo fa sul serio (va in errore alla scrittura numero 8).
`ClienteGestionale` spazia le chiamate, rispetta `Retry-After` sui 429 e ritenta i 5xx. Il
punto più delicato, che ho scoperto leggendo il codice del mock e poi confermato lanciando
davvero l'app contro di esso: alla scrittura che fallisce, il dato **viene comunque scritto**
prima che il mock risponda 500. Un retry ingenuo rifarebbe la `POST` e otterrebbe un 409 "sku
già esistente": lo tratto come successo, non come fallimento (vedi
`gestionale/client.ts` e il relativo test). Le `PATCH` sono naturalmente idempotenti, quindi
lì il retry è sicuro senza bisogno di questo trattamento speciale.

**Importazione idempotente anche a livello applicativo.** Approvare due volte la stessa
importazione non ripete le scritture già andate a buon fine (si guarda l'`esito` già salvato
per riga): utile se l'utente ricarica la pagina o rilancia dopo un errore di rete.

**Frontend minimale con Vite + React**, senza librerie di stato o styling aggiuntive: la UI
è un form di caricamento, una tabella di anteprima con diff per riga e uno storico. Non
serviva altro per l'ambito della challenge.

## Domande, assunzioni e riscontri

- **Prezzo del fornitore B: confezione o unità?**
  La domanda sarebbe: *il campo `PREZZO CONF.` deve essere importato direttamente oppure
  diviso per `Q.TA CONF.`?* Dal confronto con l'OpenAPI ho rilevato che il gestionale esprime
  i prezzi per unità di misura. Ho quindi assunto che il prezzo B sia per confezione e l'ho
  convertito in prezzo unitario. La verifica su `UT-1001` è coerente: 91,50 € / 6 pezzi =
  15,25 € per pezzo. Chiederei comunque una conferma esplicita, perché un'interpretazione
  errata potrebbe modificare i prezzi di un ordine di grandezza.

- **Normalizzazione delle unità di misura.**
  Ho rilevato che il fornitore B usa valori come `pz`, `pezzi`, `NR` e `mt`, mentre il
  gestionale usa valori come `PZ`, `MT` e `CF`. Ho mappato le varianti conosciute in
  `parsers/fornitore-b.ts`. Per un valore non conosciuto oggi mantengo il dato convertendolo
  in maiuscolo, invece di bloccare automaticamente la riga. La domanda da chiarire con
  operations sarebbe se preferire questa strategia oppure un errore esplicito per ogni unità
  non riconosciuta.

- **EAN duplicati.**
  Nei dati forniti ho trovato, ad esempio, lo stesso EAN per `UT-1005` e `UT-1006` del
  fornitore B. Poiché l'OpenAPI non dichiara l'EAN come un campo univoco, non ho bloccato
  queste righe. Lo considero però un riscontro da segnalare a operations, perché potrebbe
  indicare un errore nel listino del fornitore.

- **Cambio di fornitore per uno SKU esistente.**
  La domanda sarebbe: *un codice può passare da un fornitore all'altro?* La regola della
  challenge dice che un codice appartiene a un solo fornitore, quindi ho trattato il caso
  come conflitto bloccante. Ho scelto di richiedere una revisione manuale, evitando di
  correggere automaticamente il fornitore o sovrascrivere dati esistenti.

## Cosa lascerei per sviluppi futuri

Ci sono alcune funzionalità che non ho implementato perché non erano necessarie per la
challenge, ma che considererei importanti in una versione destinata alla produzione:

- **Autenticazione e autorizzazione.** L'applicazione scrive dati nel gestionale aziendale,
  quindi prima di utilizzarla fuori da un ambiente interno protetto aggiungerei utenti,
  ruoli e permessi. Non era un requisito della challenge, perciò ho mantenuto il flusso
  semplice e senza account.

- **Gestione più esplicita dei fallimenti parziali.** L'approvazione attuale lavora riga per
  riga e, in caso di problemi, salva lo stato `applicata_con_errori`. È già possibile
  riprovare la stessa importazione senza ripetere le righe completate, grazie all'idempotenza.
  In futuro aggiungerei però nella UI un'azione evidente per ritentare solo le righe fallite.

- **Paginazione e ricerca nello storico.** Con poche importazioni lo storico completo è
  sufficiente. Quando le importazioni diventeranno centinaia, aggiungerei paginazione,
  ricerca per file o fornitore e filtri per stato e intervallo di date.

- **Normalizzazione configurabile delle unità di misura.** Oggi le unità conosciute sono
  gestite con una mappa nel codice. In futuro permetterei al team operations di aggiungere
  o modificare queste corrispondenze dalla configurazione o dall'interfaccia, senza dover
  pubblicare una nuova versione dell'applicazione.

- **Dockerfile e Docker Compose.** L'avvio con npm è sufficiente e resta allineato al
  requisito di non dipendere da servizi esterni. Un setup Docker locale renderebbe comunque
  l'installazione più riproducibile e l'avvio ancora più semplice.

- **Continuous Integration.** Aggiungerei una pipeline che esegua automaticamente lint,
  typecheck e test a ogni push, così da intercettare regressioni prima del merge.

- **Motore di parsing dichiarativo.** Oggi ho scelto un parser TypeScript dedicato per ogni
  fornitore, perché con due formati diversi è più leggibile e facile da testare. Quando i
  fornitori aumenteranno, introdurrei un motore comune guidato da configurazioni con mapping
  colonna-campo e regole di normalizzazione. Per il numero attuale di fornitori sarebbe
  un'astrazione prematura; diventerebbe utile quando l'aggiunta di un nuovo formato renderà
  ripetitivo il lavoro oggi svolto manualmente.

## Come ho usato l'AI

Ho utilizzato l'AI come supporto per lo sviluppo dell'interfaccia utente, in particolare
per la struttura dei componenti, gli stili e alcuni aspetti di accessibilità. L'ho inoltre
utilizzata per una revisione finale del codice e per individuare possibili aree di
miglioramento. Le decisioni finali, le modifiche e le verifiche del progetto sono state
controllate manualmente.
