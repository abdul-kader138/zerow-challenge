# Importazione listini fornitori

Applicazione per importare nel gestionale i listini CSV inviati dai fornitori: si carica il
file, si controlla in anteprima cosa cambierebbe (senza toccare nulla) e si applica solo dopo
averlo approvato. Lo storico delle importazioni resta consultabile.

## Struttura del repository

```
backend/              API REST + logica di importazione (Node 24, TypeScript, Express, SQLite)
frontend/             interfaccia web (Vite + React + TypeScript)
mock-gestionale/      mock del gestionale fornito con la challenge (non modificato)
listini/              CSV di esempio dei due fornitori (non modificati)
```

## Prerequisiti

- **Node.js 24** (richiesto esplicitamente dalla consegna). Se usi [nvm](https://github.com/nvm-sh/nvm):
  ```
  nvm install 24
  nvm use 24
  ```
- Nessun account o servizio a pagamento: il database è SQLite su file (tramite il modulo
  nativo `node:sqlite` di Node 24, zero dipendenze da compilare).

## Avvio, passo per passo

Servono tre terminali (o un unico comando con `concurrently`, vedi sotto). Dalla radice del repository:

**1. Il mock del gestionale** (fornito dalla challenge, non modificarlo):

```
node mock-gestionale/server.ts
```

Risponde su `http://localhost:4000`. Tiene i dati in memoria: un riavvio lo riporta allo stato
iniziale di `mock-gestionale/articoli.json`.

**2. Il backend:**

```
cd backend
npm install
PORT=3000 GESTIONALE_URL=http://localhost:4000 npm run dev
```

Risponde su `http://localhost:3000`. `PORT` e `GESTIONALE_URL` sono le due variabili
d'ambiente richieste; se non le imposti, i valori di default sono gli stessi mostrati sopra.
Il database SQLite viene creato in `backend/dati/importazioni.db` al primo avvio (puoi
cambiarne il percorso con `DATABASE_PATH`).

**3. Il frontend:**

```
cd frontend
npm install
npm run dev
```

Apri `http://localhost:5173`. In sviluppo il frontend instrada le chiamate `/api/*` verso il
backend (vedi `frontend/vite.config.ts`); se il backend gira su una porta diversa da 3000,
avvia con `BACKEND_URL=http://localhost:<porta> npm run dev`.

### Tutto con un comando solo (opzionale)

Dalla radice:

```
npm install
npm run dev
```

Avvia mock, backend e frontend insieme (richiede che `backend` e `frontend` abbiano già
eseguito `npm install` una volta).

## Come si usa

1. Vai su `http://localhost:5173`.
2. Scegli il fornitore (A o B) e carica il suo CSV: l'app prepara l'anteprima **senza
   toccare il gestionale**.
3. In anteprima vedi, riga per riga: se è un articolo nuovo, un aggiornamento (con i campi
   che cambierebbero), un errore di lettura (riga scartata) o un conflitto (codice già
   assegnato a un altro fornitore).
4. Premi "Approva e applica": solo le righe valide (nuove o da aggiornare) vengono inviate
   al gestionale.
5. Lo storico in fondo alla pagina elenca tutte le importazioni passate, con il loro stato.

## Endpoint principali

- `POST /api/importazioni` — multipart `file` (CSV) + `fornitore` (`A` o `B`). Prepara
  l'importazione e restituisce `{ id }`.
- `GET /api/importazioni/:id` — dettaglio con tutte le righe e il riepilogo.
- `POST /api/importazioni/:id/approva` — applica al gestionale le righe valide di
  quell'importazione. Idempotente: si può richiamare più volte in sicurezza.
- `GET /api/importazioni` — storico.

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

I test del backend includono il comportamento "difficile" del mock: un retry dopo un 500 che
in realtà ha già scritto il dato, e deve essere riconosciuto come successo (vedi
`backend/src/test/client-gestionale.test.ts`).

## Altri documenti

- [`DECISIONS.md`](./DECISIONS.md) — scelte fatte, domande, cosa lascerei per dopo, uso dell'AI.
- [`SCALABILITA.md`](./SCALABILITA.md) — come scalerei a 30 fornitori.
