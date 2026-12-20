import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFileSync } from 'node:fs'

type Articolo = {
  sku: string
  ean: string | null
  descrizione: string
  prezzo_cent: number
  aliquota_iva: number | null
  um: string | null
  categoria: string | null
  fornitore: string
  giacenza: number
  attivo: boolean
}

const PER_PAGINA = 5
const LIMITE_AL_SECONDO = 5
const MODIFICABILI = ['ean', 'descrizione', 'prezzo_cent', 'aliquota_iva', 'um', 'categoria', 'giacenza', 'attivo']

const articoli = new Map<string, Articolo>()
const seme = process.env.GESTIONALE_ARTICOLI ?? new URL('./articoli.json', import.meta.url)
for (const a of JSON.parse(readFileSync(seme, 'utf8')) as Articolo[]) articoli.set(a.sku, a)

const registro: { ora: string; metodo: string; percorso: string; corpo?: unknown; stato: number }[] = []
const chiamate: number[] = []
let scritture = 0

function rispondi(req: IncomingMessage, res: ServerResponse, stato: number, corpo: unknown, corpoRichiesta?: unknown, intestazioni: Record<string, string> = {}) {
  if (!req.url?.startsWith('/_registro')) {
    registro.push({ ora: new Date().toISOString(), metodo: req.method ?? '', percorso: req.url ?? '', corpo: corpoRichiesta, stato })
  }
  res.writeHead(stato, { 'content-type': 'application/json; charset=utf-8', ...intestazioni })
  res.end(JSON.stringify(corpo))
}

async function leggiJson(req: IncomingMessage): Promise<any> {
  let testo = ''
  for await (const pezzo of req) testo += pezzo
  try {
    return testo ? JSON.parse(testo) : {}
  } catch {
    return undefined
  }
}

function valida(campi: Record<string, unknown>): string | null {
  if ('prezzo_cent' in campi && (!Number.isInteger(campi.prezzo_cent) || (campi.prezzo_cent as number) <= 0)) return 'prezzo_cent deve essere un intero positivo (centesimi)'
  if ('aliquota_iva' in campi && campi.aliquota_iva !== null && ![0, 4, 5, 10, 22].includes(campi.aliquota_iva as number)) return 'aliquota_iva non valida'
  if ('giacenza' in campi && (!Number.isInteger(campi.giacenza) || (campi.giacenza as number) < 0)) return 'giacenza deve essere un intero non negativo'
  if ('attivo' in campi && typeof campi.attivo !== 'boolean') return 'attivo deve essere true o false'
  if ('ean' in campi && campi.ean !== null && !/^\d{13}$/.test(String(campi.ean))) return 'ean deve avere 13 cifre'
  return null
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const metodo = req.method ?? 'GET'

  if (url.pathname === '/_registro') return rispondi(req, res, 200, registro)

  const ora = Date.now()
  while (chiamate.length && chiamate[0] <= ora - 1000) chiamate.shift()
  if (chiamate.length >= LIMITE_AL_SECONDO) return rispondi(req, res, 429, { errore: 'troppe richieste' }, undefined, { 'retry-after': '1' })
  chiamate.push(ora)

  const [, risorsa, sku] = url.pathname.split('/').map(decodeURIComponent)
  if (risorsa !== 'articoli') return rispondi(req, res, 404, { errore: 'non trovato' })

  if (metodo === 'GET' && !sku) {
    const pagina = Math.max(1, Number(url.searchParams.get('pagina') ?? 1) || 1)
    const tutti = [...articoli.values()]
    return rispondi(req, res, 200, {
      articoli: tutti.slice((pagina - 1) * PER_PAGINA, pagina * PER_PAGINA),
      pagina,
      totale_pagine: Math.max(1, Math.ceil(tutti.length / PER_PAGINA)),
    })
  }

  if (metodo === 'GET') {
    const a = articoli.get(sku)
    return a ? rispondi(req, res, 200, a) : rispondi(req, res, 404, { errore: 'articolo non trovato' })
  }

  if (metodo === 'POST' && !sku) {
    const corpo = await leggiJson(req)
    if (!corpo || typeof corpo !== 'object') return rispondi(req, res, 400, { errore: 'JSON non valido' }, corpo)
    if (!corpo.sku || !corpo.descrizione || !corpo.fornitore || corpo.prezzo_cent === undefined) return rispondi(req, res, 400, { errore: 'obbligatori: sku, descrizione, prezzo_cent, fornitore' }, corpo)
    const errore = valida(corpo)
    if (errore) return rispondi(req, res, 400, { errore }, corpo)
    if (articoli.has(corpo.sku)) return rispondi(req, res, 409, { errore: 'sku già esistente' }, corpo)
    const nuovo: Articolo = {
      sku: corpo.sku, ean: corpo.ean ?? null, descrizione: corpo.descrizione, prezzo_cent: corpo.prezzo_cent,
      aliquota_iva: corpo.aliquota_iva ?? null, um: corpo.um ?? null, categoria: corpo.categoria ?? null,
      fornitore: corpo.fornitore, giacenza: corpo.giacenza ?? 0, attivo: corpo.attivo ?? true,
    }
    articoli.set(nuovo.sku, nuovo)
    if (++scritture === 8) return rispondi(req, res, 500, { errore: 'errore interno' }, corpo)
    return rispondi(req, res, 201, nuovo, corpo)
  }

  if (metodo === 'PATCH' && sku) {
    const corpo = await leggiJson(req)
    const a = articoli.get(sku)
    if (!a) return rispondi(req, res, 404, { errore: 'articolo non trovato' }, corpo)
    if (!corpo || typeof corpo !== 'object') return rispondi(req, res, 400, { errore: 'JSON non valido' }, corpo)
    const vietati = Object.keys(corpo).filter((k) => !MODIFICABILI.includes(k))
    if (vietati.length) return rispondi(req, res, 400, { errore: `campi non modificabili: ${vietati.join(', ')}` }, corpo)
    const errore = valida(corpo)
    if (errore) return rispondi(req, res, 400, { errore }, corpo)
    Object.assign(a, corpo)
    if (++scritture === 8) return rispondi(req, res, 500, { errore: 'errore interno' }, corpo)
    return rispondi(req, res, 200, a, corpo)
  }

  rispondi(req, res, 405, { errore: 'metodo non permesso' })
})

const porta = Number(process.env.GESTIONALE_PORT ?? 4000)
server.listen(porta, () => console.log(`Mock server gestionale avviato su http://localhost:${porta}`))
