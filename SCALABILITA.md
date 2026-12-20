# Scalabilità: da 2 a 30 fornitori

## Approccio scelto

Userei un approccio misto: configurazione dichiarativa per i formati standard e parser
TypeScript dedicati solo per i fornitori con regole realmente particolari.

Con i due fornitori attuali, un parser dedicato per ciascuno è una scelta corretta: i formati
sono diversi per separatore, intestazioni, numeri e significato del prezzo, e il codice è
semplice da testare. Con 30 fornitori, però, mantenere 30 parser scritti interamente a mano
renderebbe l'aggiunta di nuovi formati ripetitiva e aumenterebbe il rischio di errori.

Non userei un LLM nel flusso di importazione in produzione. Un modello potrebbe interpretare
una colonna in modo errato e produrre dati apparentemente validi ma pericolosi. Il mapping
deve essere deterministico, versionato e verificabile. Un LLM potrebbe eventualmente aiutare
offline a proporre un mapping iniziale, ma quel mapping dovrebbe essere revisionato da una
persona e trasformato in una configurazione approvata prima dell'utilizzo.

## Cosa cambierei nel codice

Trasformerei il registry attuale `fornitore → parser` in `fornitore → configurazione`. Ogni
configurazione descriverebbe, per esempio:

- separatore e codifica del file;
- nomi delle colonne e corrispondenza con i campi del gestionale;
- formato dei numeri e dell'IVA;
- conversione del prezzo da confezione a unità;
- normalizzazione delle unità di misura;
- campi obbligatori e campi facoltativi.

Un motore comune leggerebbe questa configurazione, applicherebbe le validazioni già presenti
e produrrebbe lo stesso modello `RigaNormalizzata` usato oggi. La logica di diff,
approvazione, persistenza e gestione degli errori resterebbe invariata e indipendente dal
fornitore.

Per formati non rappresentabili con la configurazione, ad esempio XML o file con calcoli
complessi, manterrei la possibilità di aggiungere un parser TypeScript dedicato.

## Quanto lavoro richiederebbe aggiungere un fornitore

Con l'architettura attuale, aggiungerei un parser, alcuni test basati su un file reale e la
registrazione nel registry: circa mezza giornata per un formato semplice.

Con la configurazione dichiarativa, per un fornitore standard stimerei alcune ore per creare
il mapping, validarlo con operations e aggiungere i test di regressione. Un formato anomalo
continuerebbe a richiedere un parser dedicato e quindi più lavoro.

Ogni nuovo fornitore dovrebbe arrivare con almeno un file di esempio rappresentativo, una
configurazione versionata e test per le righe valide e per gli errori attesi.

## Come eviterei errori nel gestionale

- La preparazione e l'approvazione restano fasi separate: la preparazione legge il gestionale
  e salva una preview, mentre l'approvazione è l'unico percorso che può scrivere.
- La validazione continua a essere per riga: una riga non valida diventa un errore e non viene
  mai inviata al gestionale.
- SKU duplicati, conflitti tra fornitori e dati non coerenti vengono bloccati prima della
  scrittura.
- Ogni parser o configurazione viene testato in CI con file reali del relativo fornitore.
- Prima dell'approvazione viene verificato che i dati rilevanti del gestionale non siano
  cambiati dopo la preview.
- Aggiungerei controlli di anomalia, per esempio una soglia sul numero di modifiche proposte
  o su variazioni di prezzo molto elevate. Un'importazione che supera la soglia dovrebbe
  richiedere una revisione esplicita invece di essere applicata automaticamente.

In questo modo l'aggiunta di fornitori aumenta soprattutto la configurazione e i test, senza
duplicare la logica critica di validazione e approvazione.
