import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export function apriDatabase(percorso: string): DatabaseSync {
  if (percorso !== ':memory:') mkdirSync(dirname(percorso), { recursive: true })
  const db = new DatabaseSync(percorso)
  db.exec('PRAGMA journal_mode = WAL;')
  db.exec('PRAGMA foreign_keys = ON;')
  migra(db)
  return db
}

function migra(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS importazioni (
      id TEXT PRIMARY KEY,
      fornitore TEXT NOT NULL,
      nome_file TEXT NOT NULL,
      creata_il TEXT NOT NULL,
      approvata_il TEXT,
      stato TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS righe_importazione (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      importazione_id TEXT NOT NULL REFERENCES importazioni(id) ON DELETE CASCADE,
      numero_riga INTEGER NOT NULL,
      sku TEXT,
      azione TEXT NOT NULL,
      campi_proposti TEXT,
      articolo_attuale TEXT,
      differenze TEXT,
      messaggio TEXT,
      esito TEXT,
      esito_dettaglio TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_righe_importazione_id ON righe_importazione(importazione_id);
  `)
}
