import { useRef, useState, type DragEvent, type FormEvent } from 'react'
import { caricaImportazione } from '../api.ts'
import { IconaCaricamento, IconaErrore, IconaFile, IconaX } from './icone.tsx'

type Props = {
  onImportazionePreparata: (id: string) => void
}

function formattaDimensione(byte: number): string {
  if (byte < 1024) return `${byte} B`
  return `${(byte / 1024).toFixed(1)} KB`
}

export function ModuloCaricamento({ onImportazionePreparata }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [fornitore, setFornitore] = useState<'A' | 'B'>('A')
  const [inCorso, setInCorso] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const [sulBersaglio, setSulBersaglio] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function scegliFile(f: File | null) {
    setErrore(null)
    setFile(f)
  }

  function gestisciRilascio(e: DragEvent) {
    e.preventDefault()
    setSulBersaglio(false)
    const f = e.dataTransfer.files?.[0]
    if (f) scegliFile(f)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!file) return
    setInCorso(true)
    setErrore(null)
    try {
      const { id } = await caricaImportazione(file, fornitore)
      onImportazionePreparata(id)
      setFile(null)
      if (inputRef.current) inputRef.current.value = ''
    } catch (err) {
      setErrore((err as Error).message)
    } finally {
      setInCorso(false)
    }
  }

  return (
    <form className="scheda modulo-caricamento" onSubmit={handleSubmit} aria-busy={inCorso}>
      <div className="intestazione-modulo">
        <div className="titolo-marchio">
          <h2>Nuova importazione</h2>
          <p className="testo-secondario">Il gestionale non viene modificato finché non approvi l'anteprima.</p>
        </div>
        <div className="segmento-fornitore" role="radiogroup" aria-label="Fornitore">
          {(['A', 'B'] as const).map((f) => (
            <button key={f} type="button" role="radio" aria-checked={fornitore === f} onClick={() => setFornitore(f)}>
              Fornitore {f}
            </button>
          ))}
        </div>
      </div>

      <label
        className={`zona-rilascio${sulBersaglio ? ' sul-bersaglio' : ''}`}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            inputRef.current?.click()
          }
        }}
        onDragOver={(e) => {
          e.preventDefault()
          setSulBersaglio(true)
        }}
        onDragLeave={() => setSulBersaglio(false)}
        onDrop={gestisciRilascio}
      >
        <span className="mira-dx" aria-hidden="true" />
        <span className="mira-sx" aria-hidden="true" />
        <span className="icona-rilascio">
          <IconaCaricamento size={26} />
        </span>
        <span>
          <strong>Trascina qui il CSV</strong> oppure clicca per scegliere il file
        </span>
        <input ref={inputRef} type="file" accept=".csv,text/csv" onChange={(e) => scegliFile(e.target.files?.[0] ?? null)} />
      </label>

      {file && (
        <div className="file-scelto">
          <span className="nome-file">
            <IconaFile size={16} />
            <span title={file.name}>{file.name}</span>
            <span className="testo-secondario">({formattaDimensione(file.size)})</span>
          </span>
          <button type="button" className="pulsante-testo" onClick={() => scegliFile(null)} aria-label="Rimuovi il file scelto">
            <IconaX size={16} />
          </button>
        </div>
      )}

      {errore && (
        <p className="messaggio-errore" role="alert">
          <IconaErrore size={16} />
          {errore}
        </p>
      )}

      <div className="azioni-modulo">
        <button type="submit" className="pulsante-primario" disabled={!file || inCorso}>
          {inCorso ? 'Analisi in corso…' : 'Carica e analizza'}
        </button>
      </div>
    </form>
  )
}
