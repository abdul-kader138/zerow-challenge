# Importazione listini fornitori

Applicazione per importare nel gestionale i listini CSV inviati dai fornitori: si carica il
file, si controlla in anteprima cosa cambierebbe (senza toccare nulla) e si applica solo dopo
averlo approvato. Lo storico delle importazioni resta consultabile.

## Copertura dei requisiti della challenge

L'applicazione consegnata comprende tutti i componenti richiesti:

- backend TypeScript su Node.js 24;
- frontend web TypeScript con React e Vite;
- database SQLite locale, senza account o servizi a pagamento;
- parser dedicati per i formati CSV dei fornitori A e B;
- anteprima delle modifiche prima di qualsiasi scrittura;
- storico persistente delle importazioni e dei relativi esiti;
- test automatici per parser, diff, approvazione, retry e gestione degli errori;
- documentazione delle decisioni in [`DECISIONS.md`](./DECISIONS.md);
- strategia di evoluzione a più fornitori in [`SCALABILITA.md`](./SCALABILITA.md).

Gli endpoint obbligatori sono implementati esattamente nei percorsi richiesti:

| Metodo | Endpoint | Comportamento |
|---|---|---|
| `POST` | `/api/importazioni` | Riceve `file` e `fornitore` tramite `multipart/form-data`, prepara l'importazione senza modificare il gestionale e restituisce un JSON con `id`. |
| `POST` | `/api/importazioni/:id/approva` | Applica al gestionale le righe valide dell'importazione indicata. |

Il backend supporta inoltre le variabili d'ambiente richieste:

```text
PORT              porta HTTP del backend
GESTIONALE_URL    URL del gestionale esterno
```

Durante la preparazione l'applicazione legge il gestionale ma non esegue scritture. Le
scritture avvengono solo dopo l'approvazione. Errori di parsing, SKU duplicati e conflitti
tra fornitori vengono esclusi dall'applicazione automatica. Le approvazioni sono idempotenti
e la preview viene ricontrollata prima della scrittura per evitare di sovrascrivere dati
cambiati nel frattempo.

## Indice

- [Struttura del repository](#struttura-del-repository)
- [Prerequisiti](#prerequisiti)
- [Avvio, passo per passo](#avvio-passo-per-passo)
- [Come si usa (dalla UI)](#come-si-usa-dalla-ui)
- [API](#api)
- [Comportamenti da conoscere](#comportamenti-da-conoscere)
- [Test](#test)
- [Risoluzione problemi](#risoluzione-problemi)
- [Altri documenti](#altri-documenti)

## Struttura del repository

```
backend/              API REST + logica di importazione (Node 24, TypeScript, Express, SQLite)
frontend/              interfaccia web (Vite + React + TypeScript)
mock-gestionale/       mock del gestionale fornito con la challenge (non modificato)
listini/               CSV di esempio dei due fornitori (non modificati)
```

```
┌────────────┐  carica CSV   ┌──────────┐  legge/scrive   ┌──────────────────┐
│  Frontend  │ ───────────▶ │ Backend  │ ───────────────▶ │ Gestionale (mock) │
│ (porta     │ ◀─────────── │ (porta   │ ◀─────────────── │  (porta 4000)     │
│  5173)     │   anteprima   │  3000)   │   articoli       └──────────────────┘
└────────────┘               └────┬─────┘
                                   │ legge/scrive
                                   ▼
                          SQLite (backend/dati)
                          storico importazioni
```

## Prerequisiti

- **Node.js 24** (richiesto esplicitamente dalla consegna). Con [nvm](https://github.com/nvm-sh/nvm),
  dalla radice del repository (c'è già un `.nvmrc`):
  ```
  nvm install
  nvm use
  ```
  Verifica con `node --version` → deve iniziare con `v24`.
- Nessun account o servizio a pagamento: il database è SQLite su file, tramite il modulo
  nativo `node:sqlite` di Node 24 (zero dipendenze native da compilare).

## Avvio, passo per passo

Servono tre processi: il mock del gestionale, il backend e il frontend. Si possono avviare in
tre terminali separati, oppure tutti insieme con un comando solo (vedi in fondo a questa sezione).

**1. Il mock del gestionale** (fornito dalla challenge, non modificarlo):

```
node mock-gestionale/server.ts
```

Risponde su `http://localhost:4000`. Tiene i dati in memoria: un riavvio lo riporta allo stato
iniziale di `mock-gestionale/articoli.json`.

**2. Il backend**, in un altro terminale:

```
cd backend
npm install
cp .env.example .env
npm run dev
```

Modifica `backend/.env` se devi cambiare gli indirizzi:

```dotenv
PORT=3000
GESTIONALE_URL=http://localhost:4000
```

Il backend carica automaticamente questo file tramite Node 24. Sono supportate anche le
variabili impostate direttamente nella shell, per esempio `PORT=3000 GESTIONALE_URL=...`.
Se non le imposti, usa i valori di default mostrati sopra. Il database SQLite viene creato al
primo avvio in `backend/dati/importazioni.db` (percorso personalizzabile con `DATABASE_PATH`).

Conferma che risponda:

```
curl http://localhost:3000/api/salute
# {"ok":true}
```

**3. Il frontend**, in un terzo terminale:

```
cd frontend
npm install
npm run dev
```

Apri **http://localhost:5173**. In sviluppo il frontend instrada le chiamate `/api/*` verso
il backend (vedi `frontend/vite.config.ts`); se il backend gira su una porta diversa da 3000,
avvia invece con `BACKEND_URL=http://localhost:<porta> npm run dev`.

### Tutto con un comando solo (opzionale)

Dopo aver eseguito `npm install` in `backend/` e `frontend/` almeno una volta, dalla radice:

```
npm install
npm run dev
```

Avvia mock, backend e frontend insieme (usa [`concurrently`](https://www.npmjs.com/package/concurrently)), con l'output dei tre processi colorato e distinto per nome.

## Come si usa (dalla UI)

1. Vai su `http://localhost:5173`.
2. Scegli il fornitore (A o B) e carica il suo CSV: l'app prepara l'anteprima **senza
   toccare il gestionale**.
3. In anteprima vedi, riga per riga, una di queste classificazioni:
   - **nuovo articolo** — lo sku non esiste ancora nel gestionale;
   - **aggiornamento** — lo sku esiste, con l'elenco preciso dei campi che cambierebbero;
   - **nessuna modifica** — lo sku esiste ed è già identico al listino;
   - **conflitto** — lo sku esiste ma è assegnato a un altro fornitore: riga bloccata, mai applicata;
   - **errore** — la riga del CSV non è leggibile (campo obbligatorio mancante, numero non
     valido, sku duplicato nello stesso file...): riga scartata, mai applicata.
4. Premi "Approva e applica": solo le righe valide (nuove o da aggiornare) vengono inviate
   al gestionale, rispettando il suo limite di richieste al secondo.
5. Lo storico in fondo alla pagina elenca tutte le importazioni passate, con il loro stato;
   puoi riaprirne una per rivedere il dettaglio riga per riga.

## API

Le due obbligatorie dalla consegna, più lo storico:

| Metodo | Percorso | Cosa fa |
|---|---|---|
| `POST` | `/api/importazioni` | multipart `file` (CSV) + `fornitore` (`A` o `B`). Legge il gestionale e calcola il diff, **senza scriverci**. Risponde `{ "id": "..." }`. |
| `GET` | `/api/importazioni/:id` | dettaglio: tutte le righe classificate, con il riepilogo (`nuovi`/`aggiornamenti`/`senzaModifiche`/`conflitti`/`errori`). |
| `POST` | `/api/importazioni/:id/approva` | applica al gestionale le righe `crea`/`aggiorna` dell'importazione. Idempotente: si può richiamare più volte in sicurezza. |
| `GET` | `/api/importazioni` | storico delle importazioni. |

Esempio da riga di comando (con mock e backend già avviati come sopra):

```
# 1. carica un listino di esempio
curl -s -X POST http://localhost:3000/api/importazioni \
  -F "fornitore=A" \
  -F "file=@listini/fornitore_a.csv" | tee /tmp/importazione.json

# 2. guarda l'anteprima (sostituisci <id> con quello restituito sopra)
curl -s http://localhost:3000/api/importazioni/<id>

# 3. approva: scrive davvero sul gestionale
curl -s -X POST http://localhost:3000/api/importazioni/<id>/approva
```

## Comportamenti da conoscere

Alcuni comportamenti non ovvi, pensati per un'importazione che tocca dati reali:

- **Un codice appartiene a un solo fornitore** (regola esplicita della consegna): se un CSV
  propone uno sku già presente nel gestionale ma assegnato a un altro fornitore, la riga
  diventa un conflitto e non viene mai applicata, nemmeno dopo "approva".
- **Un campo assente nel formato del fornitore non viene mai azzerato.** Il formato del
  fornitore B, ad esempio, non ha una colonna categoria: un aggiornamento da quel formato non
  tocca la categoria già presente nel gestionale, anche se il CSV non la cita.
- **La preview è una fotografia**: se tra la preparazione e l'approvazione qualcun altro ha
  cambiato lo stesso articolo nel gestionale, quella riga non viene applicata alla cieca — fallisce con un messaggio esplicito che invita a ricaricare il listino.
- **Approvare due volte la stessa importazione è sicuro**: le righe già applicate con
  successo non vengono rimandate al gestionale una seconda volta.
- **Il gestionale ha un limite di richieste al secondo e può rispondere con errori
  transitori** (vedi `mock-gestionale/openapi.yaml`): il backend mette in coda le chiamate,
  rispetta `Retry-After` sui 429 e ritenta i 5xx. Riconosce anche il caso in cui una scrittura
  sul gestionale è di fatto riuscita ma la risposta è stata comunque un errore (il mock lo
  riproduce apposta): un retry che incontra "sku già esistente" viene trattato come successo,
  non ripetuto come fallimento.

## Test

```
cd backend
npm test        # suite su parser, logica di diff/approvazione, client del gestionale
npm run typecheck
```

```
cd frontend
npm run build    # include il typecheck del frontend
```

La suite del backend copre, fra l'altro: i due CSV di esempio forniti così come sono
(inclusi i loro dati malformati — descrizione mancante, prezzo mancante, quantità mancante,
riga vuota finale), la regola del conflitto fra fornitori, l'idempotenza dell'approvazione, e
il comportamento "difficile" del mock descritto sopra (`backend/src/test/client-gestionale.test.ts`).

## Risoluzione problemi

- **`ERR_UNKNOWN_BUILTIN_MODULE: node:sqlite`** o **`Unknown file extension ".ts"`** — stai
  usando una versione di Node precedente alla 24. Esegui `node --version` e, con nvm, `nvm use`
  dalla radice del repository.
- **Il frontend carica ma le chiamate `/api/*` falliscono** — controlla che il backend sia
  davvero in ascolto (`curl http://localhost:3000/api/salute`) e che, se gira su una porta
  diversa da 3000, tu abbia avviato il frontend con `BACKEND_URL` impostata di conseguenza.
- **Il backend risponde 502 "il gestionale non ha risposto correttamente"** — il mock
  (`mock-gestionale/server.ts`) non è avviato, oppure `GESTIONALE_URL` non punta alla sua porta.
- **Vuoi ripartire da zero** (gestionale e storico importazioni azzerati) — ferma mock e
  backend, cancella `backend/dati/`, riavvia entrambi: il mock riparte da
  `mock-gestionale/articoli.json`, il backend ricrea un database vuoto.

## Altri documenti

- [`DECISIONS.md`](./DECISIONS.md) — scelte fatte, domande, cosa lascerei per dopo, uso dell'AI.
- [`SCALABILITA.md`](./SCALABILITA.md) — come scalerei a 30 fornitori.
