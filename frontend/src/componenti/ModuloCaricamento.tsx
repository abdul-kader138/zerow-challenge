import { useState } from 'react'
import { caricaImportazione } from '../api.ts'

type Props = {
  onImportazionePreparata: (id: string) => void
}

export function ModuloCaricamento({ onImportazionePreparata }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [fornitore, setFornitore] = useState('A')
  const [inCorso, setInCorso] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!file) return
    setInCorso(true)
    setErrore(null)
    try {
      const { id } = await caricaImportazione(file, fornitore)
      onImportazionePreparata(id)
      setFile(null)
      ;(document.getElementById('campo-file') as HTMLInputElement).value = ''
    } catch (err) {
      setErrore((err as Error).message)
    } finally {
      setInCorso(false)
    }
  }

  return (
    <form className="scheda modulo-caricamento" onSubmit={handleSubmit}>
      <h2>Nuova importazione</h2>
      <p className="testo-secondario">
        Carica il listino ricevuto dal fornitore. Il gestionale non viene modificato finché non approvi l'anteprima.
      </p>
      <div className="riga-campi">
        <label>
          Fornitore
          <select value={fornitore} onChange={(e) => setFornitore(e.target.value)}>
            <option value="A">A</option>
            <option value="B">B</option>
          </select>
        </label>
        <label>
          File CSV
          <input id="campo-file" type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} required />
        </label>
        <button type="submit" disabled={!file || inCorso}>
          {inCorso ? 'Analisi in corso…' : 'Carica e analizza'}
        </button>
      </div>
      {errore && <p className="messaggio-errore">{errore}</p>}
    </form>
  )
}
