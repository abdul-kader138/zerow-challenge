import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apriDatabase } from '../db.ts'
import { DepositoImportazioni } from '../importazioni/deposito.ts'
import { ServizioImportazioni } from '../importazioni/servizio.ts'
import type { ArticoloGestionale, CampiImportabili } from '../tipi.ts'

/** Finto gestionale in memoria: stessa interfaccia di ClienteGestionale, usata per isolare i test dalla rete. */
class GestionaleFinto {
  chiamateScrittura = 0
  constructor(private readonly articoli: Map<string, ArticoloGestionale>) {}

  async elencoArticoli() {
    return [...this.articoli.values()]
  }

  async creaArticolo(sku: string, fornitore: string, campi: CampiImportabili) {
    this.chiamateScrittura++
    if (this.articoli.has(sku)) return { successo: true as const, gia_esistente: true as const }
    this.articoli.set(sku, { ean: null, aliquota_iva: null, um: null, categoria: null, ...campi, sku, fornitore, giacenza: 0, attivo: true })
    return { successo: true as const }
  }

  async aggiornaArticolo(sku: string, campi: Partial<CampiImportabili>) {
    this.chiamateScrittura++
    const attuale = this.articoli.get(sku)
    if (!attuale) return { successo: false as const, messaggio: 'articolo non trovato' }
    Object.assign(attuale, campi)
    return { successo: true as const }
  }
}

function articolo(parziale: Partial<ArticoloGestionale> & { sku: string; fornitore: string }): ArticoloGestionale {
  return {
    ean: null,
    descrizione: 'x',
    prezzo_cent: 100,
    aliquota_iva: 22,
    um: 'PZ',
    categoria: null,
    giacenza: 0,
    attivo: true,
    ...parziale,
  } as ArticoloGestionale
}

function costruisci(articoliIniziali: ArticoloGestionale[]) {
  const db = apriDatabase(':memory:')
  const deposito = new DepositoImportazioni(db)
  const mappa = new Map(articoliIniziali.map((a) => [a.sku, a]))
  const gestionale = new GestionaleFinto(mappa)
  const servizio = new ServizioImportazioni(deposito, gestionale as any)
  return { servizio, gestionale, mappa }
}

const CSV_A_SEMPLICE = 'sku,ean,descrizione,prezzo,iva,um,categoria,note\nVT-0310,8005550110003,Viti nuove descrizione,7.50,22,CF,Viteria,\n'

test('una riga per uno sku nuovo viene classificata come "crea"', async () => {
  const { servizio } = costruisci([])
  const { id } = await servizio.preparaImportazione({ fornitore: 'A', nomeFile: 'listino.csv', contenutoCsv: CSV_A_SEMPLICE })
  const importazione = servizio.ottieniImportazione(id)!
  assert.equal(importazione.righe[0]?.azione, 'crea')
})

test('una riga con differenze rispetto al gestionale viene classificata come "aggiorna" con il dettaglio dei campi cambiati', async () => {
  const { servizio } = costruisci([
    articolo({
      sku: 'VT-0310',
      fornitore: 'A',
      ean: '8005550110003',
      descrizione: 'Vecchia descrizione',
      prezzo_cent: 690,
      um: 'CF',
      categoria: 'Viteria',
    }),
  ])
  const { id } = await servizio.preparaImportazione({ fornitore: 'A', nomeFile: 'listino.csv', contenutoCsv: CSV_A_SEMPLICE })
  const riga = servizio.ottieniImportazione(id)!.righe[0]!
  assert.equal(riga.azione, 'aggiorna')
  const campi = riga.differenze.map((d) => d.campo).sort()
  assert.deepEqual(campi, ['descrizione', 'prezzo_cent'])
})

test('una riga identica al gestionale non genera modifiche', async () => {
  const { servizio } = costruisci([
    articolo({
      sku: 'VT-0310',
      fornitore: 'A',
      ean: '8005550110003',
      descrizione: 'Viti nuove descrizione',
      prezzo_cent: 750,
      aliquota_iva: 22,
      um: 'CF',
      categoria: 'Viteria',
    }),
  ])
  const { id } = await servizio.preparaImportazione({ fornitore: 'A', nomeFile: 'listino.csv', contenutoCsv: CSV_A_SEMPLICE })
  assert.equal(servizio.ottieniImportazione(id)!.righe[0]?.azione, 'nessuna_modifica')
})

test('uno sku già assegnato a un altro fornitore genera un conflitto e non viene applicato', async () => {
  const { servizio, mappa } = costruisci([articolo({ sku: 'VT-0310', fornitore: 'B' })])
  const { id } = await servizio.preparaImportazione({ fornitore: 'A', nomeFile: 'listino.csv', contenutoCsv: CSV_A_SEMPLICE })
  const importazione = servizio.ottieniImportazione(id)!
  assert.equal(importazione.righe[0]?.azione, 'conflitto')

  await servizio.approvaImportazione(id)
  assert.equal(mappa.get('VT-0310')?.fornitore, 'B') // non toccato
})

test('una riga con errore di parsing non viene mai inviata al gestionale', async () => {
  const csvConErrore = 'sku,ean,descrizione,prezzo,iva,um,categoria,note\nVT-9999,,Descrizione,NON_NUMERICO,22,CF,Viteria,\n'
  const { servizio, gestionale } = costruisci([])
  const { id } = await servizio.preparaImportazione({ fornitore: 'A', nomeFile: 'listino.csv', contenutoCsv: csvConErrore })
  assert.equal(servizio.ottieniImportazione(id)!.righe[0]?.azione, 'errore')

  await servizio.approvaImportazione(id)
  assert.equal(gestionale.chiamateScrittura, 0)
})

test('uno sku duplicato nello stesso file viene bloccato interamente', async () => {
  const csv = `${CSV_A_SEMPLICE}VT-0310,8005550110003,Seconda riga,8.00,22,CF,Viteria,\n`
  const { servizio, gestionale } = costruisci([])
  const { id } = await servizio.preparaImportazione({ fornitore: 'A', nomeFile: 'listino.csv', contenutoCsv: csv })
  const importazione = servizio.ottieniImportazione(id)!
  assert.ok(importazione.righe.every((riga) => riga.azione === 'errore'))
  await servizio.approvaImportazione(id)
  assert.equal(gestionale.chiamateScrittura, 0)
})

test('un campo assente nel formato del fornitore (es. categoria per B) non viene azzerato in un aggiornamento', async () => {
  const CSV_B_SEMPLICE =
    'CODICE;DESCRIZIONE;EAN;UM;Q.TA CONF.;PREZZO CONF.;IVA\nUT-1001;Martello nuovo;8005550112229;pz;1;20,00;22\n'
  const { servizio, mappa } = costruisci([
    articolo({ sku: 'UT-1001', fornitore: 'B', descrizione: 'Martello vecchio', prezzo_cent: 1250, categoria: 'Utensili' }),
  ])
  const { id } = await servizio.preparaImportazione({ fornitore: 'B', nomeFile: 'listino.csv', contenutoCsv: CSV_B_SEMPLICE })
  const riga = servizio.ottieniImportazione(id)!.righe[0]!
  assert.equal(riga.azione, 'aggiorna')
  assert.ok(!riga.differenze.some((d) => d.campo === 'categoria'))

  await servizio.approvaImportazione(id)
  assert.equal(mappa.get('UT-1001')?.categoria, 'Utensili') // non toccata: il formato B non la fornisce
})

test('approvare applica le righe "crea" e "aggiorna" e lascia lo stato "applicata"', async () => {
  const { servizio, mappa } = costruisci([articolo({ sku: 'VT-0310', fornitore: 'A', prezzo_cent: 690 })])
  const { id } = await servizio.preparaImportazione({ fornitore: 'A', nomeFile: 'listino.csv', contenutoCsv: CSV_A_SEMPLICE })
  const risultato = await servizio.approvaImportazione(id)
  assert.equal(risultato?.stato, 'applicata')
  assert.equal(mappa.get('VT-0310')?.prezzo_cent, 750)
})

test('approvare due volte la stessa importazione non ripete le chiamate di scrittura (idempotenza)', async () => {
  const { servizio, gestionale } = costruisci([])
  const { id } = await servizio.preparaImportazione({ fornitore: 'A', nomeFile: 'listino.csv', contenutoCsv: CSV_A_SEMPLICE })
  await servizio.approvaImportazione(id)
  assert.equal(gestionale.chiamateScrittura, 1)
  await servizio.approvaImportazione(id)
  assert.equal(gestionale.chiamateScrittura, 1) // non richiamato di nuovo: la riga risultava già "applicata"
})

test('non sovrascrive un valore cambiato nel gestionale dopo la preview', async () => {
  const { servizio, mappa } = costruisci([articolo({ sku: 'VT-0310', fornitore: 'A', prezzo_cent: 690 })])
  const { id } = await servizio.preparaImportazione({ fornitore: 'A', nomeFile: 'listino.csv', contenutoCsv: CSV_A_SEMPLICE })
  mappa.get('VT-0310')!.prezzo_cent = 999
  const risultato = await servizio.approvaImportazione(id)
  assert.equal(risultato?.stato, 'applicata_con_errori')
  assert.equal(mappa.get('VT-0310')?.prezzo_cent, 999)
  assert.match(risultato!.righe[0]!.esitoDettaglio!, /cambiato dopo la preview/)
})
