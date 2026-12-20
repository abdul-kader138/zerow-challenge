import type { DatabaseSync } from 'node:sqlite'
import type { Importazione, RigaImportazione, StatoImportazione } from '../tipi.ts'

export class DepositoImportazioni {
  constructor(private readonly db: DatabaseSync) {}

  creaImportazione(dati: { id: string; fornitore: string; nomeFile: string; creataIl: string; righe: RigaImportazione[] }): void {
    this.db.exec('BEGIN')
    try {
      this.db
        .prepare('INSERT INTO importazioni (id, fornitore, nome_file, creata_il, approvata_il, stato) VALUES (?, ?, ?, ?, NULL, ?)')
        .run(dati.id, dati.fornitore, dati.nomeFile, dati.creataIl, 'bozza')

      const inserisciRiga = this.db.prepare(`
        INSERT INTO righe_importazione
          (importazione_id, numero_riga, sku, azione, campi_proposti, articolo_attuale, differenze, messaggio, esito, esito_dettaglio)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      for (const riga of dati.righe) {
        inserisciRiga.run(
          dati.id,
          riga.numeroRiga,
          riga.sku,
          riga.azione,
          riga.campiProposti ? JSON.stringify(riga.campiProposti) : null,
          riga.articoloAttuale ? JSON.stringify(riga.articoloAttuale) : null,
          riga.differenze.length ? JSON.stringify(riga.differenze) : null,
          riga.messaggio,
          riga.esito,
          riga.esitoDettaglio,
        )
      }
      this.db.exec('COMMIT')
    } catch (errore) {
      this.db.exec('ROLLBACK')
      throw errore
    }
  }

  elencoImportazioni(): Omit<Importazione, 'righe'>[] {
    const righe = this.db
      .prepare('SELECT id, fornitore, nome_file, creata_il, approvata_il, stato FROM importazioni ORDER BY creata_il DESC')
      .all() as any[]
    return righe.map((r) => ({
      id: r.id,
      fornitore: r.fornitore,
      nomeFile: r.nome_file,
      creataIl: r.creata_il,
      approvataIl: r.approvata_il,
      stato: r.stato as StatoImportazione,
    }))
  }

  ottieniImportazione(id: string): Importazione | null {
    const intestazione = this.db
      .prepare('SELECT id, fornitore, nome_file, creata_il, approvata_il, stato FROM importazioni WHERE id = ?')
      .get(id) as any
    if (!intestazione) return null

    const righeGrezze = this.db
      .prepare('SELECT * FROM righe_importazione WHERE importazione_id = ? ORDER BY numero_riga ASC')
      .all(id) as any[]

    const righe: RigaImportazione[] = righeGrezze.map((r) => ({
      numeroRiga: r.numero_riga,
      sku: r.sku,
      azione: r.azione,
      campiProposti: r.campi_proposti ? JSON.parse(r.campi_proposti) : null,
      articoloAttuale: r.articolo_attuale ? JSON.parse(r.articolo_attuale) : null,
      differenze: r.differenze ? JSON.parse(r.differenze) : [],
      messaggio: r.messaggio,
      esito: r.esito,
      esitoDettaglio: r.esito_dettaglio,
    }))

    return {
      id: intestazione.id,
      fornitore: intestazione.fornitore,
      nomeFile: intestazione.nome_file,
      creataIl: intestazione.creata_il,
      approvataIl: intestazione.approvata_il,
      stato: intestazione.stato,
      righe,
    }
  }

  aggiornaStatoImportazione(id: string, stato: StatoImportazione, approvataIl: string | null): void {
    this.db.prepare('UPDATE importazioni SET stato = ?, approvata_il = ? WHERE id = ?').run(stato, approvataIl, id)
  }

  aggiornaEsitoRiga(importazioneId: string, numeroRiga: number, esito: 'applicata' | 'fallita', dettaglio: string | null): void {
    this.db
      .prepare('UPDATE righe_importazione SET esito = ?, esito_dettaglio = ? WHERE importazione_id = ? AND numero_riga = ?')
      .run(esito, dettaglio, importazioneId, numeroRiga)
  }
}
