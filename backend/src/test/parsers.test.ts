import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parserFornitoreA } from '../parsers/fornitore-a.ts'
import { parserFornitoreB } from '../parsers/fornitore-b.ts'

const CSV_A = readFileSync(new URL('../../../listini/fornitore_a.csv', import.meta.url), 'utf8')
const CSV_B = readFileSync(new URL('../../../listini/fornitore_b.csv', import.meta.url), 'utf8')

test('fornitore A: tutte le righe del file di esempio sono valide', () => {
  const righe = parserFornitoreA(CSV_A)
  assert.equal(righe.length, 9)
  assert.ok(righe.every((r) => r.tipo === 'valida'))
})

test('fornitore A: prezzo e iva sono normalizzati in centesimi/intero', () => {
  const righe = parserFornitoreA(CSV_A)
  const vt0310 = righe.find((r) => r.sku === 'VT-0310')
  assert.ok(vt0310?.tipo === 'valida')
  assert.deepEqual(vt0310.campi, {
    ean: '8005550110003',
    descrizione: 'Viti TPS 3x10 zincate conf. 500',
    prezzo_cent: 690,
    aliquota_iva: 22,
    um: 'CF',
    categoria: 'Viteria',
  })
})

test('fornitore B: prezzo per confezione viene riportato a prezzo per unità di misura', () => {
  const righe = parserFornitoreB(CSV_B)
  const ut1001 = righe.find((r) => r.sku === 'UT-1001')
  assert.ok(ut1001?.tipo === 'valida')
  // 91,50 € per confezione da 6 pezzi -> 15,25 € a pezzo -> 1525 centesimi
  assert.equal(ut1001.campi.prezzo_cent, 1525)
})

test('fornitore B: numeri in formato italiano con migliaia sono parsati correttamente', () => {
  const righe = parserFornitoreB(CSV_B)
  const ut1004 = righe.find((r) => r.sku === 'UT-1004')
  assert.ok(ut1004?.tipo === 'valida')
  // "1.220,00" per 1 pezzo -> 1220,00 € -> 122000 centesimi
  assert.equal(ut1004.campi.prezzo_cent, 122000)
})

test('fornitore B: ean non dichiarato in una riga viene omesso dal diff (non azzerato), non è un errore', () => {
  const righe = parserFornitoreB(CSV_B)
  const ut1002 = righe.find((r) => r.sku === 'UT-1002')
  assert.ok(ut1002?.tipo === 'valida')
  assert.ok(!('ean' in ut1002.campi), 'una cella EAN vuota non deve azzerare un EAN già presente nel gestionale')
})

test('fornitore A: una cella vuota in una colonna opzionale (ean/um/categoria) viene omessa, non azzerata', () => {
  const csvConCellaVuota = 'sku,ean,descrizione,prezzo,iva,um,categoria,note\nXX-0001,,Articolo di prova,1.00,22,,,\n'
  const righe = parserFornitoreA(csvConCellaVuota)
  assert.equal(righe.length, 1)
  const riga = righe[0]
  assert.ok(riga?.tipo === 'valida')
  assert.ok(!('ean' in riga.campi))
  assert.ok(!('um' in riga.campi))
  assert.ok(!('categoria' in riga.campi))
  assert.equal(riga.campi.descrizione, 'Articolo di prova')
})

test('fornitore B: unità di misura vengono normalizzate (pezzi/NR -> PZ)', () => {
  const righe = parserFornitoreB(CSV_B)
  const el2002 = righe.find((r) => r.sku === 'EL-2002')
  const ut1003 = righe.find((r) => r.sku === 'UT-1003')
  assert.ok(el2002?.tipo === 'valida' && ut1003?.tipo === 'valida')
  assert.equal(el2002.campi.um, 'PZ')
  assert.equal(ut1003.campi.um, 'PZ')
})

test('fornitore B: descrizione mancante è un errore di riga, non blocca le altre righe', () => {
  const righe = parserFornitoreB(CSV_B)
  const ch3001 = righe.find((r) => r.sku === 'CH-3001')
  assert.ok(ch3001?.tipo === 'errore')
  assert.match(ch3001.messaggio, /descrizione/i)
})

test('fornitore B: prezzo confezione mancante è un errore di riga', () => {
  const righe = parserFornitoreB(CSV_B)
  const ut1007 = righe.find((r) => r.sku === 'UT-1007')
  assert.ok(ut1007?.tipo === 'errore')
  assert.match(ut1007.messaggio, /prezzo/i)
})

test('fornitore B: quantità confezione mancante è un errore di riga (non si può calcolare il prezzo unitario)', () => {
  const righe = parserFornitoreB(CSV_B)
  const ut1008 = righe.find((r) => r.sku === 'UT-1008')
  assert.ok(ut1008?.tipo === 'errore')
  assert.match(ut1008.messaggio, /q\.ta conf/i)
})

test('fornitore B: righe vuote finali vengono ignorate', () => {
  const righe = parserFornitoreB(CSV_B)
  assert.equal(righe.length, 13) // 14 righe dati nel file, una vuota finale esclusa
})

test('ean non valido (lunghezza errata) produce un errore di riga', () => {
  const csv = 'sku,ean,descrizione,prezzo,iva,um,categoria,note\nVT-9999,123,Vite test,1.00,22,CF,Viteria,\n'
  const righe = parserFornitoreA(csv)
  assert.equal(righe.length, 1)
  assert.ok(righe[0]?.tipo === 'errore')
  assert.match(righe[0].messaggio, /ean/i)
})

test('aliquota iva non ammessa produce un errore di riga', () => {
  const csv = 'sku,ean,descrizione,prezzo,iva,um,categoria,note\nVT-9999,,Vite test,1.00,21,CF,Viteria,\n'
  const righe = parserFornitoreA(csv)
  assert.ok(righe[0]?.tipo === 'errore')
  assert.match(righe[0].messaggio, /iva/i)
})

test('numeri con caratteri extra non vengono accettati', () => {
  const righe = parserFornitoreA('sku,ean,descrizione,prezzo,iva,um,categoria,note\nX,,Vite,6.90abc,22foo,PZ,,\n')
  assert.ok(righe[0]?.tipo === 'errore')
})
