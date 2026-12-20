import { randomUUID } from 'node:crypto'
import type { ClienteGestionale } from '../gestionale/client.ts'
import { eFornitoreSupportato, ottieniParser, type CodiceFornitore } from '../parsers/index.ts'
import type { ArticoloGestionale, CampiImportabili, DifferenzaCampo, RigaImportazione } from '../tipi.ts'
import type { DepositoImportazioni } from './deposito.ts'

export class ErroreValidazione extends Error {}

// Confronta solo i campi che il listino fornisce davvero: un campo assente nel formato
// del fornitore (es. categoria per il fornitore B) non viene toccato, non viene azzerato.
function calcolaDifferenze(attuale: ArticoloGestionale, proposti: CampiImportabili): DifferenzaCampo[] {
  const differenze: DifferenzaCampo[] = []
  for (const campo of Object.keys(proposti) as (keyof CampiImportabili)[]) {
    if (attuale[campo] !== proposti[campo]) differenze.push({ campo, da: attuale[campo], a: proposti[campo] })
  }
  return differenze
}

export class ServizioImportazioni {
  constructor(
    private readonly deposito: DepositoImportazioni,
    private readonly gestionale: ClienteGestionale,
  ) {}

  /** Analizza il CSV e prepara l'importazione confrontandola con lo stato attuale del gestionale, senza modificarlo. */
  async preparaImportazione(opzioni: { fornitore: string; nomeFile: string; contenutoCsv: string }): Promise<{ id: string }> {
    if (!eFornitoreSupportato(opzioni.fornitore)) {
      throw new ErroreValidazione(`fornitore non supportato: "${opzioni.fornitore}" (atteso A o B)`)
    }
    const fornitore: CodiceFornitore = opzioni.fornitore
    const righeNormalizzate = ottieniParser(fornitore)(opzioni.contenutoCsv)
    if (righeNormalizzate.length === 0) throw new ErroreValidazione('il file non contiene righe da importare')

    const articoliAttuali = await this.gestionale.elencoArticoli()
    const perSku = new Map(articoliAttuali.map((a) => [a.sku, a]))

    const righe: RigaImportazione[] = righeNormalizzate.map((riga) => {
      if (riga.tipo === 'errore') {
        return {
          numeroRiga: riga.numeroRiga,
          sku: riga.sku,
          azione: 'errore',
          campiProposti: null,
          articoloAttuale: null,
          differenze: [],
          messaggio: riga.messaggio,
          esito: null,
          esitoDettaglio: null,
        }
      }

      const attuale = perSku.get(riga.sku) ?? null

      // Regola di dominio: un codice articolo appartiene a un solo fornitore.
      if (attuale && attuale.fornitore !== fornitore) {
        return {
          numeroRiga: riga.numeroRiga,
          sku: riga.sku,
          azione: 'conflitto',
          campiProposti: riga.campi,
          articoloAttuale: attuale,
          differenze: [],
          messaggio: `sku "${riga.sku}" appartiene già al fornitore ${attuale.fornitore}, non al fornitore ${fornitore}`,
          esito: null,
          esitoDettaglio: null,
        }
      }

      if (!attuale) {
        return {
          numeroRiga: riga.numeroRiga,
          sku: riga.sku,
          azione: 'crea',
          campiProposti: riga.campi,
          articoloAttuale: null,
          differenze: [],
          messaggio: null,
          esito: null,
          esitoDettaglio: null,
        }
      }

      const differenze = calcolaDifferenze(attuale, riga.campi)
      return {
        numeroRiga: riga.numeroRiga,
        sku: riga.sku,
        azione: differenze.length ? 'aggiorna' : 'nessuna_modifica',
        campiProposti: riga.campi,
        articoloAttuale: attuale,
        differenze,
        messaggio: null,
        esito: null,
        esitoDettaglio: null,
      }
    })

    const id = randomUUID()
    this.deposito.creaImportazione({ id, fornitore, nomeFile: opzioni.nomeFile, creataIl: new Date().toISOString(), righe })
    return { id }
  }

  elencoImportazioni() {
    return this.deposito.elencoImportazioni()
  }

  ottieniImportazione(id: string) {
    return this.deposito.ottieniImportazione(id)
  }

  /** Applica al gestionale le righe "crea" e "aggiorna" di un'importazione in bozza. Idempotente: le righe già applicate non vengono ripetute. */
  async approvaImportazione(id: string) {
    const importazione = this.deposito.ottieniImportazione(id)
    if (!importazione) return null
    if (importazione.stato === 'applicata') return importazione // già tutto applicato, nessuna azione

    this.deposito.aggiornaStatoImportazione(id, 'approvazione_in_corso', null)

    const righeDaApplicare = importazione.righe.filter((r) => (r.azione === 'crea' || r.azione === 'aggiorna') && r.esito !== 'applicata')

    for (const riga of righeDaApplicare) {
      if (!riga.sku || !riga.campiProposti) continue
      try {
        const risultato =
          riga.azione === 'crea'
            ? await this.gestionale.creaArticolo(riga.sku, importazione.fornitore, riga.campiProposti)
            : await this.gestionale.aggiornaArticolo(riga.sku, riga.campiProposti)

        if (risultato.successo) {
          this.deposito.aggiornaEsitoRiga(id, riga.numeroRiga, 'applicata', null)
        } else {
          this.deposito.aggiornaEsitoRiga(id, riga.numeroRiga, 'fallita', risultato.messaggio)
        }
      } catch (errore) {
        this.deposito.aggiornaEsitoRiga(id, riga.numeroRiga, 'fallita', (errore as Error).message)
      }
    }

    const finale = this.deposito.ottieniImportazione(id)!
    const righeTentate = finale.righe.filter((r) => r.azione === 'crea' || r.azione === 'aggiorna')
    const tutteRiuscite = righeTentate.every((r) => r.esito === 'applicata')
    const statoFinale = righeTentate.length === 0 || tutteRiuscite ? 'applicata' : 'applicata_con_errori'
    this.deposito.aggiornaStatoImportazione(id, statoFinale, new Date().toISOString())

    return this.deposito.ottieniImportazione(id)
  }
}
