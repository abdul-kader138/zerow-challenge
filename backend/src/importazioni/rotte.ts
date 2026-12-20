import { Router, type NextFunction, type Request, type Response } from 'express'
import multer from 'multer'
import { riepiloga } from '../tipi.ts'
import { ErroreValidazione, type ServizioImportazioni } from './servizio.ts'

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } })

export function creaRotteImportazioni(servizio: ServizioImportazioni): Router {
  const router = Router()

  router.post('/importazioni', upload.single('file'), async (req, res) => {
    const fornitore = typeof req.body?.fornitore === 'string' ? req.body.fornitore.trim().toUpperCase() : ''
    if (!req.file) return res.status(400).json({ errore: 'file mancante (campo multipart "file")' })
    if (!fornitore) return res.status(400).json({ errore: 'fornitore mancante (campo "fornitore": A o B)' })

    try {
      const { id } = await servizio.preparaImportazione({
        fornitore,
        nomeFile: req.file.originalname,
        contenutoCsv: req.file.buffer.toString('utf8'),
      })
      res.status(201).json({ id })
    } catch (errore) {
      if (errore instanceof ErroreValidazione) return res.status(400).json({ errore: errore.message })
      console.error('errore nella preparazione importazione:', errore)
      res.status(502).json({ errore: 'il gestionale non ha risposto correttamente, riprovare' })
    }
  })

  router.get('/importazioni', (_req, res) => {
    res.json(servizio.elencoImportazioni())
  })

  router.get('/importazioni/:id', (req, res) => {
    const importazione = servizio.ottieniImportazione(req.params.id)
    if (!importazione) return res.status(404).json({ errore: 'importazione non trovata' })
    res.json({ ...importazione, riepilogo: riepiloga(importazione.righe) })
  })

  router.post('/importazioni/:id/approva', async (req, res) => {
    try {
      const importazione = await servizio.approvaImportazione(req.params.id)
      if (!importazione) return res.status(404).json({ errore: 'importazione non trovata' })
      res.json({ ...importazione, riepilogo: riepiloga(importazione.righe) })
    } catch (errore) {
      console.error('errore nell\'approvazione importazione:', errore)
      res.status(502).json({ errore: 'il gestionale non ha risposto correttamente, riprovare' })
    }
  })

  // Multer runs before the handler above, so upload errors need an explicit JSON response.
  router.use((errore: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (errore instanceof multer.MulterError) {
      const messaggio = errore.code === 'LIMIT_FILE_SIZE' ? 'file troppo grande (massimo 10 MB)' : `upload non valido: ${errore.message}`
      return res.status(400).json({ errore: messaggio })
    }
    if (errore instanceof Error) return res.status(400).json({ errore: errore.message })
    return res.status(400).json({ errore: 'upload non valido' })
  })

  return router
}
