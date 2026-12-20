import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ClienteGestionale } from '../gestionale/client.ts'

type RispostaFinta = { status: number; headers?: Record<string, string>; corpo: unknown }

function creaFetchFinto(risposte: RispostaFinta[]) {
  const chiamate: { url: string; init?: RequestInit }[] = []
  const fetchFinto = async (url: string, init?: RequestInit) => {
    chiamate.push({ url, init })
    const prossima = risposte.shift()
    if (!prossima) throw new Error('nessuna risposta finta disponibile')
    return {
      status: prossima.status,
      headers: { get: (nome: string) => prossima.headers?.[nome.toLowerCase()] ?? null },
      json: async () => prossima.corpo,
    } as unknown as Response
  }
  return { fetchFinto, chiamate }
}

test('su 429 riprova rispettando Retry-After, senza fallire', async () => {
  const { fetchFinto, chiamate } = creaFetchFinto([
    { status: 429, headers: { 'retry-after': '0' }, corpo: { errore: 'troppe richieste' } },
    { status: 200, corpo: { articoli: [], pagina: 1, totale_pagine: 1 } },
  ])
  const client = new ClienteGestionale({ baseUrl: 'http://finto', fetchImpl: fetchFinto as any })
  const articoli = await client.elencoArticoli()
  assert.deepEqual(articoli, [])
  assert.equal(chiamate.length, 2)
})

test('su 500 riprova con backoff e poi riesce', async () => {
  const { fetchFinto } = creaFetchFinto([
    { status: 500, corpo: { errore: 'errore interno' } },
    { status: 201, corpo: { sku: 'X', fornitore: 'A' } },
  ])
  const client = new ClienteGestionale({ baseUrl: 'http://finto', fetchImpl: fetchFinto as any })
  const risultato = await client.creaArticolo('X', 'A', { ean: null, descrizione: 'd', prezzo_cent: 100, aliquota_iva: 22, um: 'PZ', categoria: null })
  assert.equal(risultato.successo, true)
})

test('se la scrittura viene applicata dal gestionale ma risponde 500, il retry incontra 409 e va trattato come successo', async () => {
  // Riproduce il comportamento del mock: la scrittura avviene comunque, la risposta è un 500.
  const { fetchFinto } = creaFetchFinto([
    { status: 500, corpo: { errore: 'errore interno' } },
    { status: 409, corpo: { errore: 'sku già esistente' } },
  ])
  const client = new ClienteGestionale({ baseUrl: 'http://finto', fetchImpl: fetchFinto as any })
  const risultato = await client.creaArticolo('X', 'A', { ean: null, descrizione: 'd', prezzo_cent: 100, aliquota_iva: 22, um: 'PZ', categoria: null })
  assert.equal(risultato.successo, true)
  assert.equal((risultato as any).gia_esistente, true)
})

test('elencoArticoli scorre tutte le pagine', async () => {
  const { fetchFinto } = creaFetchFinto([
    { status: 200, corpo: { articoli: [{ sku: 'A1' }], pagina: 1, totale_pagine: 2 } },
    { status: 200, corpo: { articoli: [{ sku: 'A2' }], pagina: 2, totale_pagine: 2 } },
  ])
  const client = new ClienteGestionale({ baseUrl: 'http://finto', fetchImpl: fetchFinto as any })
  const articoli = await client.elencoArticoli()
  assert.deepEqual(
    articoli.map((a: any) => a.sku),
    ['A1', 'A2'],
  )
})
