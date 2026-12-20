import { useState } from 'react'
import { approvaImportazione } from '../api.ts'
import type { Importazione, RigaImportazione } from '../tipi.ts'

type Props = {
  importazione: Importazione
  onAggiornata: (importazione: Importazione) => void
}

const ETICHETTE_AZIONE: Record<RigaImportazione['azione'], string> = {
  crea: 'Nuovo articolo',
  aggiorna: 'Aggiornamento',
  nessuna_modifica: 'Nessuna modifica',
  conflitto: 'Conflitto',
  errore: 'Errore',
}

function formatValore(v: unknown): string {
  if (v === null || v === undefined) return '—'
  return String(v)
}

function RigaTabella({ riga }: { riga: RigaImportazione }) {
  return (
    <tr className={`riga-azione-${riga.azione}`}>
      <td>{riga.numeroRiga}</td>
      <td>{riga.sku ?? '—'}</td>
      <td>
        <span className={`etichetta etichetta-${riga.azione}`}>{ETICHETTE_AZIONE[riga.azione]}</span>
      </td>
      <td>
        {riga.azione === 'errore' || riga.azione === 'conflitto' ? (
          <span className="testo-errore">{riga.messaggio}</span>
        ) : riga.azione === 'aggiorna' ? (
          <ul className="lista-differenze">
            {riga.differenze.map((d) => (
              <li key={d.campo}>
                <strong>{d.campo}</strong>: {formatValore(d.da)} → {formatValore(d.a)}
              </li>
            ))}
          </ul>
        ) : riga.azione === 'crea' ? (
          <span className="testo-secondario">{riga.campiProposti?.descrizione}</span>
        ) : (
          <span className="testo-secondario">—</span>
        )}
      </td>
      <td>
        {riga.esito === 'applicata' && <span className="etichetta etichetta-successo">Applicata</span>}
        {riga.esito === 'fallita' && <span className="etichetta etichetta-errore" title={riga.esitoDettaglio ?? ''}>Fallita</span>}
        {!riga.esito && (riga.azione === 'crea' || riga.azione === 'aggiorna') && <span className="testo-secondario">in attesa</span>}
      </td>
    </tr>
  )
}

export function Anteprima({ importazione, onAggiornata }: Props) {
  const [inCorso, setInCorso] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const r = importazione.riepilogo
  const puoApprovare = importazione.stato === 'bozza' && r.nuovi + r.aggiornamenti > 0

  async function handleApprova() {
    setInCorso(true)
    setErrore(null)
    try {
      onAggiornata(await approvaImportazione(importazione.id))
    } catch (err) {
      setErrore((err as Error).message)
    } finally {
      setInCorso(false)
    }
  }

  return (
    <div className="scheda anteprima">
      <div className="intestazione-anteprima">
        <div>
          <h2>Importazione {importazione.nomeFile}</h2>
          <p className="testo-secondario">
            Fornitore {importazione.fornitore} · stato: <strong>{importazione.stato}</strong>
          </p>
        </div>
        {importazione.stato === 'bozza' && (
          <button onClick={handleApprova} disabled={!puoApprovare || inCorso} className="pulsante-primario">
            {inCorso ? 'Applicazione in corso…' : `Approva e applica (${r.nuovi + r.aggiornamenti})`}
          </button>
        )}
      </div>

      <div className="riepilogo">
        <span className="pillola pillola-crea">{r.nuovi} nuovi</span>
        <span className="pillola pillola-aggiorna">{r.aggiornamenti} aggiornamenti</span>
        <span className="pillola pillola-neutra">{r.senzaModifiche} invariati</span>
        <span className="pillola pillola-conflitto">{r.conflitti} conflitti</span>
        <span className="pillola pillola-errore">{r.errori} errori</span>
      </div>

      {errore && <p className="messaggio-errore">{errore}</p>}

      <table className="tabella-righe">
        <thead>
          <tr>
            <th>Riga</th>
            <th>SKU</th>
            <th>Azione</th>
            <th>Dettaglio</th>
            <th>Esito</th>
          </tr>
        </thead>
        <tbody>
          {importazione.righe.map((riga) => (
            <RigaTabella key={riga.numeroRiga} riga={riga} />
          ))}
        </tbody>
      </table>
    </div>
  )
}
