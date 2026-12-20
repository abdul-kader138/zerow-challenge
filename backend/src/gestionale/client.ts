import type { ArticoloGestionale, CampiImportabili } from '../tipi.ts'

export class ErroreGestionale extends Error {
  constructor(
    message: string,
    public readonly stato?: number,
  ) {
    super(message)
    this.name = 'ErroreGestionale'
  }
}

type OpzioniClient = {
  baseUrl: string
  /** Chiamate al secondo massime accettate dal gestionale (vedi openapi.yaml). Teniamo un margine di sicurezza. */
  limiteAlSecondo?: number
  tentativiMassimi?: number
  fetchImpl?: typeof fetch
}

/**
 * Client HTTP per il gestionale. Si occupa di:
 * - non superare il limite di richieste al secondo (coda con spaziatura minima tra chiamate);
 * - ritentare su errori transitori (429 con backoff su Retry-After, 5xx, errori di rete);
 * - riconoscere che una POST può essere realmente riuscita anche se la risposta è stata un 500
 *   (il mock scrive il dato e SOLO DOPO risponde con errore): un retry che trova 409
 *   "sku già esistente" va quindi trattato come successo, non come fallimento.
 */
export class ClienteGestionale {
  private readonly baseUrl: string
  private readonly intervalloMinimoMs: number
  private readonly tentativiMassimi: number
  private readonly fetchImpl: typeof fetch
  private ultimaChiamata = 0
  private codaChiamate: Promise<unknown> = Promise.resolve()

  constructor(opzioni: OpzioniClient) {
    this.baseUrl = opzioni.baseUrl.replace(/\/$/, '')
    const limite = opzioni.limiteAlSecondo ?? 4 // margine sotto il limite reale di 5/s
    this.intervalloMinimoMs = Math.ceil(1000 / limite)
    this.tentativiMassimi = opzioni.tentativiMassimi ?? 4
    this.fetchImpl = opzioni.fetchImpl ?? fetch
  }

  private attendi(ms: number): Promise<void> {
    return new Promise((risolvi) => setTimeout(risolvi, ms))
  }

  /** Serializza le chiamate e garantisce lo spaziamento minimo, indipendentemente dalla concorrenza del chiamante. */
  private metteInCoda<T>(azione: () => Promise<T>): Promise<T> {
    const esecuzione = this.codaChiamate.then(async () => {
      const attesa = this.intervalloMinimoMs - (Date.now() - this.ultimaChiamata)
      if (attesa > 0) await this.attendi(attesa)
      this.ultimaChiamata = Date.now()
      return azione()
    })
    // evita che un rifiuto interrompa la coda per le chiamate successive
    this.codaChiamate = esecuzione.catch(() => undefined)
    return esecuzione
  }

  private async richiesta(
    metodo: string,
    percorso: string,
    corpo?: unknown,
  ): Promise<{ stato: number; corpo: { errore?: string } & Record<string, any> }> {
    let ultimoErrore: unknown
    for (let tentativo = 1; tentativo <= this.tentativiMassimi; tentativo++) {
      try {
        const risposta = await this.metteInCoda(() =>
          this.fetchImpl(`${this.baseUrl}${percorso}`, {
            method: metodo,
            headers: corpo !== undefined ? { 'content-type': 'application/json' } : undefined,
            body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
          }),
        )
        const corpoRisposta = (await risposta.json().catch(() => ({}))) as { errore?: string } & Record<string, any>

        if (risposta.status === 429) {
          const attesaSecondi = Number(risposta.headers.get('retry-after') ?? '1') || 1
          await this.attendi(attesaSecondi * 1000)
          continue
        }
        if (risposta.status >= 500) {
          ultimoErrore = new ErroreGestionale(corpoRisposta?.errore ?? 'errore del gestionale', risposta.status)
          await this.attendi(200 * tentativo)
          continue
        }
        return { stato: risposta.status, corpo: corpoRisposta }
      } catch (errore) {
        ultimoErrore = errore
        await this.attendi(200 * tentativo)
      }
    }
    throw ultimoErrore instanceof Error ? ultimoErrore : new Error('chiamata al gestionale fallita')
  }

  /** Scarica tutte le pagine dell'elenco articoli. */
  async elencoArticoli(): Promise<ArticoloGestionale[]> {
    const tutti: ArticoloGestionale[] = []
    let pagina = 1
    while (true) {
      const { stato, corpo } = await this.richiesta('GET', `/articoli?pagina=${pagina}`)
      if (stato !== 200) throw new ErroreGestionale(corpo?.errore ?? 'errore nel leggere gli articoli', stato)
      tutti.push(...corpo.articoli)
      if (pagina >= corpo.totale_pagine) break
      pagina++
    }
    return tutti
  }

  async creaArticolo(
    sku: string,
    fornitore: string,
    campi: CampiImportabili,
  ): Promise<{ successo: true; gia_esistente?: true } | { successo: false; messaggio: string }> {
    const { stato, corpo } = await this.richiesta('POST', '/articoli', { sku, fornitore, ...campi })
    if (stato === 201) return { successo: true }
    if (stato === 409) return { successo: true, gia_esistente: true } // creata da un tentativo precedente
    return { successo: false, messaggio: corpo?.errore ?? `errore inatteso (${stato})` }
  }

  async aggiornaArticolo(
    sku: string,
    campi: Partial<CampiImportabili>,
  ): Promise<{ successo: true } | { successo: false; messaggio: string }> {
    const { stato, corpo } = await this.richiesta('PATCH', `/articoli/${encodeURIComponent(sku)}`, campi)
    if (stato === 200) return { successo: true }
    return { successo: false, messaggio: corpo?.errore ?? `errore inatteso (${stato})` }
  }
}
