import { parse } from 'csv-parse/sync'
import type { Parser, RigaNormalizzata } from '../tipi.ts'
import { campi, normalizzaEan, normalizzaIva, richiedi, rimuoviBom } from './comune.ts'

// Formato fornitore B: intestazione in maiuscolo, separatore punto e virgola,
// prezzo per confezione (non per unità di misura) e decimali in formato italiano.
// CODICE;DESCRIZIONE;EAN;UM;Q.TA CONF.;PREZZO CONF.;IVA
const MAPPA_UM: Record<string, string> = {
  PZ: 'PZ',
  PEZZI: 'PZ',
  NR: 'PZ', // "numero": confezionamento a singolo pezzo, trattato come PZ
  MT: 'MT',
  CF: 'CF',
}

function normalizzaUm(grezzo: string | undefined): string | null {
  const valore = (grezzo ?? '').trim().toUpperCase()
  if (!valore) return null
  return MAPPA_UM[valore] ?? valore
}

/** "1.220,00" -> 1220.00, "91,50" -> 91.50 */
function numeroItaliano(grezzo: string, nomeCampo: string): number {
  const pulito = (grezzo ?? '').trim()
  if (!pulito) throw new Error(`${nomeCampo} mancante`)
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(pulito)) {
    throw new Error(`${nomeCampo} non valido: "${grezzo}"`)
  }
  const normalizzato = pulito.replace(/\./g, '').replace(',', '.')
  const valore = Number(normalizzato)
  if (!Number.isFinite(valore)) throw new Error(`${nomeCampo} non valido: "${grezzo}"`)
  return valore
}

export const parserFornitoreB: Parser = (contenuto) => {
  const record: Record<string, string>[] = parse(rimuoviBom(contenuto), {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    delimiter: ';',
  })

  const righe: RigaNormalizzata[] = []
  record.forEach((riga, indice) => {
    const numeroRiga = indice + 2
    const sku = (riga.CODICE ?? '').trim() || null
    try {
      if (!sku) throw new Error('CODICE mancante')
      const descrizione = richiedi(riga.DESCRIZIONE, 'DESCRIZIONE')

      const quantitaGrezza = (riga['Q.TA CONF.'] ?? '').trim()
      if (!/^\d+$/.test(quantitaGrezza)) {
        throw new Error(`Q.TA CONF. mancante o non valida: "${riga['Q.TA CONF.']}"`)
      }
      const quantitaConfezione = Number(quantitaGrezza)
      if (quantitaConfezione <= 0) throw new Error(`Q.TA CONF. mancante o non valida: "${riga['Q.TA CONF.']}"`)
      const prezzoConfezione = numeroItaliano(riga['PREZZO CONF.'] ?? '', 'PREZZO CONF.')
      const prezzoConfezioneCent = Math.round(prezzoConfezione * 100)
      // Il listino quota il prezzo per confezione: va riportato a prezzo per unità di misura,
      // che è la convenzione usata dal gestionale (vedi openapi.yaml).
      const prezzoUnitarioCent = Math.round(prezzoConfezioneCent / quantitaConfezione)

      const ivaGrezza = (riga.IVA ?? '').trim()
      if (!/^\d+%?$/.test(ivaGrezza)) throw new Error(`IVA non valida: "${riga.IVA}"`)
      const iva = Number(ivaGrezza.replace('%', ''))

      // Cella vuota in EAN/UM = il fornitore non dichiara nulla per quel campo in questa riga,
      // non "cancella il valore esistente": va omesso dal diff, non impostato a null (stesso
      // motivo per cui categoria è già del tutto assente, non avendo il formato B quella colonna).
      const eanValore = normalizzaEan(riga.EAN)
      const umValore = normalizzaUm(riga.UM)

      righe.push({
        tipo: 'valida',
        numeroRiga,
        sku,
        campi: campi({
          descrizione,
          prezzo_cent: prezzoUnitarioCent,
          aliquota_iva: normalizzaIva(iva),
          ...(eanValore !== null ? { ean: eanValore } : {}),
          ...(umValore !== null ? { um: umValore } : {}),
          // categoria omessa volutamente: il formato B non ha questa colonna, quindi non va
          // toccata nel gestionale (vedi calcolaDifferenze in servizio.ts).
        }),
      })
    } catch (errore) {
      righe.push({ tipo: 'errore', numeroRiga, sku, messaggio: (errore as Error).message })
    }
  })
  return righe
}
