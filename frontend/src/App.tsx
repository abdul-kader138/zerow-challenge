import { useEffect, useState } from 'react'
import './App.css'
import { ottieniImportazione } from './api.ts'
import { Anteprima } from './componenti/Anteprima.tsx'
import { IconaErrore, IconaManifesto } from './componenti/icone.tsx'
import { ModuloCaricamento } from './componenti/ModuloCaricamento.tsx'
import { SelettoreTema } from './componenti/SelettoreTema.tsx'
import { Storico } from './componenti/Storico.tsx'
import type { Importazione } from './tipi.ts'

export default function App() {
  const [importazioneId, setImportazioneId] = useState<string | null>(null)
  const [importazione, setImportazione] = useState<Importazione | null>(null)
  const [contatoreStorico, setContatoreStorico] = useState(0)
  const [errore, setErrore] = useState<string | null>(null)

  useEffect(() => {
    if (!importazioneId) return
    let attiva = true
    ottieniImportazione(importazioneId)
      .then((risultato) => {
        if (attiva) setImportazione(risultato)
      })
      .catch((err) => {
        if (attiva) setErrore((err as Error).message)
      })
    return () => {
      attiva = false
    }
  }, [importazioneId])

  function selezionaImportazione(id: string) {
    setErrore(null)
    setImportazioneId(id)
  }

  function aggiornaImportazione(aggiornata: Importazione) {
    setImportazione(aggiornata)
    setContatoreStorico((c) => c + 1) // forza il refresh dello storico
  }

  return (
    <div className="app">
      <header className="intestazione-app">
        <div className="marchio">
          <div className="simbolo-marchio">
            <IconaManifesto size={22} />
          </div>
          <div className="titolo-marchio">
            <h1>Importazione listini fornitori</h1>
            <p className="testo-secondario">Carica un listino, controlla cosa cambierebbe nel gestionale e approva solo quando sei pronto.</p>
          </div>
        </div>
        <SelettoreTema />
      </header>

      <main className="contenuto-app">
        <ModuloCaricamento
          onImportazionePreparata={(id) => {
            setImportazioneId(id)
            setContatoreStorico((c) => c + 1)
          }}
        />

        {errore && (
          <p className="messaggio-errore" role="alert">
            <IconaErrore size={16} />
            {errore}
          </p>
        )}

        {importazione && <Anteprima importazione={importazione} onAggiornata={aggiornaImportazione} />}

        <Storico aggiornamento={contatoreStorico} onSeleziona={selezionaImportazione} />
      </main>
    </div>
  )
}
