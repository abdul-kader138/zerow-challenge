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

## Domande che avrei fatto e come le ho gestite

Il README della challenge invita a scrivere all'indirizzo da cui è arrivata per qualsiasi
dubbio. In questo esercizio non ho un indirizzo reale a cui scrivere, quindi ho trattato i
punti ambigui come **assunzioni esplicite**, documentate qui, così che in un contesto reale
sarebbero le prime domande da fare:

- *Il prezzo del fornitore B è per confezione, quello del gestionale è per unità di misura.*
  Ho dedotto (confrontando `Q.TA CONF.` e `PREZZO CONF.` con `um` nel gestionale) che va
  diviso per la quantità a confezione per ottenere il prezzo per unità. L'ho verificato
  manualmente sulla riga `UT-1001` (91,50 € / 6 pezzi = 15,25 €) ed è coerente con la
  descrizione dell'OpenAPI ("prezzi... per unità di misura"). In un caso reale chiederei
  conferma esplicita: un'interpretazione sbagliata qui sposta il prezzo di un ordine di
  grandezza.
- *Le unità di misura del fornitore B* (`pz`, `pezzi`, `NR`, `mt`) non coincidono con quelle
  del gestionale (`PZ`, `MT`, `CF`...). Ho mappato le varianti note a quelle del gestionale
  (`parsers/fornitore-b.ts`); un valore sconosciuto viene comunque accettato (uppercased) invece
  di bloccare la riga, ma andrebbe confermato con operations se sia la scelta giusta o se
  preferirebbero un errore esplicito.
- *EAN duplicati fra righe diverse* (es. `UT-1005` e `UT-1006` nel listino B hanno lo stesso
  EAN): non è un vincolo dichiarato nell'OpenAPI del gestionale, quindi non lo blocco; lo
  segnalerei comunque a operations come possibile errore del fornitore.
- *Cosa succede a un codice che cambia fornitore nel tempo* (oggi è un conflitto bloccante):
  ho assunto che sia sempre un errore da rivedere a mano, mai un'auto-correzione silenziosa.

## Cosa lascerei per dopo

- **Autenticazione/autorizzazione.** Non richiesta dalla challenge, ma un'app che scrive sul
  gestionale aziendale ne avrebbe bisogno prima di andare oltre un ambiente interno protetto.
- **Gestione del fallimento parziale in approvazione** oggi si ferma riga per riga e segna lo
  stato finale come `applicata_con_errori`, ma non offre un modo dalla UI di ritentare solo le
  righe fallite (bisognerebbe solo approvare di nuovo la stessa importazione: lo fa già in
  modo idempotente, ma non è segnalato esplicitamente in UI).
- **Paginazione/ricerca nello storico** quando le importazioni saranno centinaia.
- **Normalizzazione configurabile delle unità di misura** invece della mappa fissa in codice,
  così operations potrebbe aggiungerne una da interfaccia senza un rilascio.
- **Dockerfile / docker-compose** per un avvio a comando singolo ancora più semplice (ho
  preferito npm diretto per restare aderente al vincolo "nessun servizio esterno", ma un
  compose locale sarebbe comunque comodo).
- **CI** (lint + typecheck + test) su ogni push.
- **Un motore di parsing a configurazione dichiarativa** (un parser generico guidato da un
  mapping colonna→campo per fornitore, invece di un file `.ts` scritto a mano per ciascuno):
  lo descrivo come direzione in `SCALABILITA.md`, ma non lo costruisco ora. Con due soli
  fornitori sarebbe un'astrazione prematura, costruita per un problema che non c'è ancora;
  ha senso solo quando il numero di fornitori rende ripetitivo il lavoro che generalizzerebbe.

## Come ho usato l'AI

Ho costruito l'intero progetto con Claude Code in un'unica sessione agentica, in modo
concreto e verificabile, non solo "generando codice alla cieca":

- Ho fatto analizzare all'agente i file forniti (README, CSV, mock, OpenAPI) per dedurre le
  regole di business non scritte esplicitamente (prezzo per confezione nel formato B,
  mapping delle unità di misura, righe malformate nei CSV di esempio — descrizione mancante,
  prezzo mancante, quantità mancante, riga vuota finale — che si sono rivelate casi di test
  reali, non inventati).
- Ho fatto scrivere backend, frontend e test dall'agente, ma ho fatto **eseguire davvero**
  ogni parte: Node 24 installato ed effettivamente usato per i test, mock-gestionale e
  backend avviati insieme e interrogati con `curl`, log delle scritture del mock ispezionato
  per confermare che il trucco del 500-dopo-scrittura-riuscita fosse gestito correttamente, e
  la UI guidata in un browser headless reale (upload di file, click su "Approva", screenshot)
  invece di fidarmi che il codice "sembrasse giusto".
- Proprio da quella verifica visiva è emerso il bug sulla `categoria` del fornitore B
  descritto sopra: l'ho notato guardando la tabella di anteprima mostrare
  `categoria: Utensili → —` su ogni riga, non da una revisione statica del codice.
- Ho scritto io stesso questi tre documenti di decisione sulla base di scelte e problemi
  realmente incontrati durante la costruzione, non come testo generico postumo.
