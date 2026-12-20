import type { CampiImportabili } from '../tipi.ts'

const IVA_VALIDE = new Set([0, 4, 5, 10, 22])

/** Converte un EAN grezzo in stringa di 13 cifre o null. Lancia se il valore non è vuoto ma non valido. */
export function normalizzaEan(grezzo: string | undefined): string | null {
  const valore = (grezzo ?? '').trim()
  if (!valore) return null
  if (!/^\d{13}$/.test(valore)) throw new Error(`ean non valido: "${valore}" (attese 13 cifre)`)
  return valore
}

export function normalizzaIva(percentuale: number): number {
  if (!IVA_VALIDE.has(percentuale)) throw new Error(`aliquota iva non valida: ${percentuale}`)
  return percentuale
}

export function arrotondaCentesimi(euro: number): number {
  return Math.round(euro * 100)
}

/** Rimuove il BOM UTF-8 che alcuni editor (es. Excel) anteposto ai file CSV, altrimenti finisce nel nome della prima colonna. */
export function rimuoviBom(contenuto: string): string {
  return contenuto.charCodeAt(0) === 0xfeff ? contenuto.slice(1) : contenuto
}

export function richiedi(valore: string | undefined, nomeCampo: string): string {
  const pulito = (valore ?? '').trim()
  if (!pulito) throw new Error(`${nomeCampo} mancante`)
  return pulito
}

export function campi(parziale: CampiImportabili): CampiImportabili {
  if (!Number.isInteger(parziale.prezzo_cent) || parziale.prezzo_cent <= 0) {
    throw new Error('prezzo calcolato non valido (deve essere un intero positivo di centesimi)')
  }
  return parziale
}
