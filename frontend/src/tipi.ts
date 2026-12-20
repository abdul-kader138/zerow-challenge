export type CampiImportabili = {
  ean: string | null
  descrizione: string
  prezzo_cent: number
  aliquota_iva: number | null
  um: string | null
  categoria: string | null
}

export type ArticoloGestionale = CampiImportabili & {
  sku: string
  fornitore: string
  giacenza: number
  attivo: boolean
}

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

export type RiepilogoImportazione = {
  totale: number
  nuovi: number
  aggiornamenti: number
  senzaModifiche: number
  conflitti: number
  errori: number
}

export type Importazione = {
  id: string
  fornitore: string
  nomeFile: string
  creataIl: string
  approvataIl: string | null
  stato: StatoImportazione
  righe: RigaImportazione[]
  riepilogo: RiepilogoImportazione
}

export type VoceStorico = {
  id: string
  fornitore: string
  nomeFile: string
  creataIl: string
  approvataIl: string | null
  stato: StatoImportazione
}
