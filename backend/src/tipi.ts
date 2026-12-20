// Campi dell'articolo così come li espone/accetta il gestionale (vedi openapi.yaml).
export type ArticoloGestionale = {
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

// Sottoinsieme di campi che un listino fornitore può proporre di cambiare.
// giacenza e attivo sono gestiti internamente, non arrivano dai listini.
// ean/aliquota_iva/um/categoria sono opzionali: un formato fornitore che non ha quella colonna
// (es. il formato B non ha una categoria) deve ometterla, non impostarla a null: altrimenti
// un'importazione cancellerebbe un dato che il listino non stava affatto proponendo di cambiare.
export type CampiImportabili = Pick<ArticoloGestionale, 'descrizione' | 'prezzo_cent'> &
  Partial<Pick<ArticoloGestionale, 'ean' | 'aliquota_iva' | 'um' | 'categoria'>>

export type RigaGrezza = {
  numeroRiga: number
  originale: Record<string, string>
}

// Esito del parsing + normalizzazione di una riga del CSV, prima del confronto col gestionale.
export type RigaNormalizzata =
  | { tipo: 'valida'; numeroRiga: number; sku: string; campi: CampiImportabili }
  | { tipo: 'errore'; numeroRiga: number; sku: string | null; messaggio: string }

export type Parser = (contenuto: string) => RigaNormalizzata[]

export type AzioneRiga = 'crea' | 'aggiorna' | 'nessuna_modifica' | 'conflitto' | 'errore'

export type DifferenzaCampo = {
  campo: keyof CampiImportabili
  da: unknown
  a: unknown
}

export type RigaImportazione = {
  numeroRiga: number
  sku: string | null
  azione: AzioneRiga
  campiProposti: CampiImportabili | null
  articoloAttuale: ArticoloGestionale | null
  differenze: DifferenzaCampo[]
  messaggio: string | null
  esito: 'in_attesa' | 'applicata' | 'fallita' | null
  esitoDettaglio: string | null
}

export type StatoImportazione = 'bozza' | 'approvazione_in_corso' | 'applicata' | 'applicata_con_errori'

export type Importazione = {
  id: string
  fornitore: string
  nomeFile: string
  creataIl: string
  approvataIl: string | null
  stato: StatoImportazione
  righe: RigaImportazione[]
}

export type RiepilogoImportazione = {
  totale: number
  nuovi: number
  aggiornamenti: number
  senzaModifiche: number
  conflitti: number
  errori: number
}

export function riepiloga(righe: RigaImportazione[]): RiepilogoImportazione {
  const conta = (azione: AzioneRiga) => righe.filter((r) => r.azione === azione).length
  return {
    totale: righe.length,
    nuovi: conta('crea'),
    aggiornamenti: conta('aggiorna'),
    senzaModifiche: conta('nessuna_modifica'),
    conflitti: conta('conflitto'),
    errori: conta('errore'),
  }
}
