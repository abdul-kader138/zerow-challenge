import express, { type Express } from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { ClienteGestionale } from './gestionale/client.ts'
import { DepositoImportazioni } from './importazioni/deposito.ts'
import { creaRotteImportazioni } from './importazioni/rotte.ts'
import { ServizioImportazioni } from './importazioni/servizio.ts'

export function creaApp(opzioni: { db: DatabaseSync; gestionaleUrl: string }): Express {
  const deposito = new DepositoImportazioni(opzioni.db)
  const gestionale = new ClienteGestionale({ baseUrl: opzioni.gestionaleUrl })
  const servizio = new ServizioImportazioni(deposito, gestionale)

  const app = express()
  app.use(express.json())
  app.get('/api/salute', (_req, res) => res.json({ ok: true }))
  app.use('/api', creaRotteImportazioni(servizio))
  return app
}
