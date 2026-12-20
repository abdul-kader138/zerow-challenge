import { parse } from 'csv-parse/sync'
import type { Parser, RigaNormalizzata } from '../tipi.ts'
import { arrotondaCentesimi, campi, normalizzaEan, normalizzaIva, richiedi, rimuoviBom } from './comune.ts'

// Formato fornitore A: intestazione in minuscolo, separatore virgola, decimali col punto.
// sku,ean,descrizione,prezzo,iva,um,categoria,note
export const parserFornitoreA: Parser = (contenuto) => {
  const record: Record<string, string>[] = parse(rimuoviBom(contenuto), {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  })

  const righe: RigaNormalizzata[] = []
  record.forEach((riga, indice) => {
    const numeroRiga = indice + 2 // riga 1 è l'intestazione
    const sku = (riga.sku ?? '').trim() || null
    try {
      if (!sku) throw new Error('sku mancante')
      const descrizione = richiedi(riga.descrizione, 'descrizione')
      const prezzoGrezzo = (riga.prezzo ?? '').trim()
      if (!/^\d+(?:\.\d{1,2})?$/.test(prezzoGrezzo)) throw new Error(`prezzo non valido: "${riga.prezzo}"`)
      const prezzo = Number(prezzoGrezzo)
      const ivaGrezza = (riga.iva ?? '').trim()
      if (!/^\d+$/.test(ivaGrezza)) throw new Error(`iva non valida: "${riga.iva}"`)
      const iva = Number(ivaGrezza)

      righe.push({
        tipo: 'valida',
        numeroRiga,
        sku,
        campi: campi({
          ean: normalizzaEan(riga.ean),
          descrizione,
          prezzo_cent: arrotondaCentesimi(prezzo),
          aliquota_iva: normalizzaIva(iva),
          um: (riga.um ?? '').trim().toUpperCase() || null,
          categoria: (riga.categoria ?? '').trim() || null,
        }),
      })
    } catch (errore) {
      righe.push({ tipo: 'errore', numeroRiga, sku, messaggio: (errore as Error).message })
    }
  })
  return righe
}
