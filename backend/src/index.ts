import { creaApp } from './app.ts'
import { apriDatabase } from './db.ts'

const PORT = Number(process.env.PORT ?? 3000)
const GESTIONALE_URL = process.env.GESTIONALE_URL ?? 'http://localhost:4000'
const PERCORSO_DB = process.env.DATABASE_PATH ?? new URL('../dati/importazioni.db', import.meta.url).pathname

const db = apriDatabase(PERCORSO_DB)
const app = creaApp({ db, gestionaleUrl: GESTIONALE_URL })

app.listen(PORT, () => {
  console.log(`Backend in ascolto su http://localhost:${PORT} (gestionale: ${GESTIONALE_URL})`)
})
