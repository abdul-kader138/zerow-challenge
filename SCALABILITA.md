# Scalabilità: da 2 a 30 fornitori

**Approccio: un misto, non un solo parser per formato né un LLM in produzione.** Con due
fornitori un parser dedicato per ciascuno (come oggi) è la scelta più semplice e più facile
da testare. A 30, con uno nuovo al mese, scrivere ogni volta un parser TypeScript da zero è
lavoro ripetitivo e un punto in più dove introdurre bug: la parte che cambia da fornitore a
fornitore è quasi sempre solo "quali colonne corrispondono a quali campi, e con quali
trasformazioni note" (separatore, formato numero, prezzo per confezione vs per unità, mapping
delle unità di misura) — non la logica di validazione, diff o approvazione, che resta
identica per tutti e già oggi è indipendente dal fornitore (`servizio.ts` non sa nulla dei
formati CSV).

**Cosa cambierei nel codice.** Trasformerei il parser-per-fornitore in una **configurazione
dichiarativa per fornitore** (es. un JSON/YAML per fornitore: separatore, mapping
colonna→campo, eventuali regole tipo "prezzo diviso per quantità a confezione"), interpretata
da un motore di normalizzazione comune e già esistente (`parsers/comune.ts` fa già questo per
EAN, IVA, BOM). Il registry `parsers/index.ts` passerebbe da "nome fornitore → funzione
scritta a mano" a "nome fornitore → configurazione validata a schema". Un fornitore con un
formato davvero anomalo (es. XML, o calcoli particolari) resterebbe comunque un parser scritto
a mano, ma diventerebbe l'eccezione, non la regola.

**Un LLM entrerebbe solo come assistente offline per proporre il mapping iniziale** di un
nuovo fornitore (dato un CSV di esempio e l'elenco dei campi del gestionale, suggerisce quale
colonna corrisponde a cosa), non nel percorso di importazione a runtime: un LLM è
probabilistico, e un errore di lettura che finisce silenziosamente nel gestionale è esattamente
il rischio da evitare. Il mapping proposto andrebbe sempre rivisto da una persona, salvato come
configurazione versionata e testato su file reali prima di essere attivo — a quel punto
l'esecuzione resta deterministica come oggi.

**Lavoro per aggiungere un fornitore:** con la configurazione dichiarativa, dell'ordine di
qualche ora (scrivere il mapping, validarlo su un file di esempio reale, aggiungere un test
di regressione con quel file); con un parser scritto a mano, mezza giornata. Il secondo
resterebbe comunque necessario per il sottoinsieme di fornitori con logiche non banali.

**Come evitare che un errore di lettura finisca nel gestionale**, a 30 fornitori più che a 2:

- la separazione già presente fra **preparazione** (sola lettura, calcola il diff) e
  **approvazione** (unica fase che scrive) resta il controllo principale: non c'è un percorso
  che scriva automaticamente senza revisione umana;
- la validazione resta **per riga**: una riga malformata diventa un errore isolato e non
  blocca le altre né viene mai inviata al gestionale, esattamente come oggi;
- ogni configurazione/parser di fornitore avrebbe un **test di regressione con un file reale**
  di quel fornitore salvato nel repo, eseguito in CI: un file nuovo dallo stesso fornitore che
  rompe le assunzioni (nuova colonna, formato numerico diverso) fa fallire la build prima del
  rilascio, non in produzione;
- aggiungerei una soglia di sicurezza sul diff: se un'importazione propone di cambiare, ad
  esempio, più del 50% degli articoli di un fornitore o un prezzo che si scosta per un ordine
  di grandezza dal valore attuale, la riga verrebbe marcata "da rivedere" invece che applicata
  silenziosamente anche se tecnicamente valida — spesso un errore di lettura (colonna
  shiftata, separatore sbagliato) produce diff plausibili uno per uno ma assurdi in massa.
