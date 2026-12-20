import { useState, type ReactElement } from 'react'
import { approvaImportazione } from '../api.ts'
import type { Importazione, RigaImportazione } from '../tipi.ts'
import {
  IconaAggiorna,
  IconaConflitto,
  IconaErrore,
  IconaInvariato,
  IconaNuovo,
  IconaOrologio,
  IconaSpunta,
} from './icone.tsx'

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

const ICONE_AZIONE: Record<RigaImportazione['azione'], (props: { size?: number }) => ReactElement> = {
  crea: IconaNuovo,
  aggiorna: IconaAggiorna,
  nessuna_modifica: IconaInvariato,
  conflitto: IconaConflitto,
  errore: IconaErrore,
}

const ETICHETTE_STATO: Record<Importazione['stato'], string> = {
  bozza: 'In attesa di approvazione',
  approvazione_in_corso: 'Approvazione in corso',
  applicata: 'Applicata',
  applicata_con_errori: 'Applicata con errori',
}

function formatValore(v: unknown): string {
  if (v === null || v === undefined) return '—'
  return String(v)
}

function RigaTabella({ riga }: { riga: RigaImportazione }) {
  const Icona = ICONE_AZIONE[riga.azione]
  return (
    <tr className={`riga-azione-${riga.azione}`}>
      <td className="cella-riga-numero">{String(riga.numeroRiga).padStart(2, '0')}</td>
      <td className="cella-sku">{riga.sku ?? '—'}</td>
      <td>
        <span className={`etichetta etichetta-${riga.azione}`}>
          <Icona size={13} />
          {ETICHETTE_AZIONE[riga.azione]}
        </span>
      </td>
      <td>
        {riga.azione === 'errore' || riga.azione === 'conflitto' ? (
          <span className="testo-errore">{riga.messaggio}</span>
        ) : riga.azione === 'aggiorna' ? (
          <ul className="lista-differenze">
            {riga.differenze.map((d) => (
              <li key={d.campo}>
                <span className="nome-campo">{d.campo}</span>
                <span className="valore-prima">{formatValore(d.da)}</span>
                <span>→</span>
                <span className="valore-dopo">{formatValore(d.a)}</span>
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
        {riga.esito === 'applicata' && (
          <span className="esito-cella" style={{ color: 'var(--c-successo)' }}>
            <IconaSpunta size={14} />
            Applicata
          </span>
        )}
        {riga.esito === 'fallita' && (
          <div>
            <span className="esito-cella" style={{ color: 'var(--c-pericolo)' }}>
              <IconaErrore size={14} />
              Fallita
            </span>
            {riga.esitoDettaglio && <span className="esito-dettaglio">{riga.esitoDettaglio}</span>}
          </div>
        )}
        {!riga.esito && (riga.azione === 'crea' || riga.azione === 'aggiorna') && (
          <span className="esito-cella">
            <IconaOrologio size={14} />
            in attesa
          </span>
        )}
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
    <div className="sezione-manifesto anteprima">
      <div className="intestazione-anteprima">
        <div className="titolo-anteprima">
          <h2>{importazione.nomeFile}</h2>
          <p className="testo-secondario filo-stato">
            Fornitore {importazione.fornitore}
            <span className={`badge-stato badge-stato-${importazione.stato}`}>{ETICHETTE_STATO[importazione.stato]}</span>
          </p>
        </div>
        {importazione.stato === 'bozza' && (
          <button onClick={handleApprova} disabled={!puoApprovare || inCorso} className="pulsante-primario">
            {inCorso ? 'Applicazione in corso…' : `Approva e applica (${r.nuovi + r.aggiornamenti})`}
          </button>
        )}
      </div>

      <div className="riepilogo">
        <div className="voce-riepilogo voce-riepilogo-crea">
          <IconaNuovo size={17} />
          <div>
            <div className="numero">{r.nuovi}</div>
            <div className="etichetta-voce">Nuovi</div>
          </div>
        </div>
        <div className="voce-riepilogo voce-riepilogo-aggiorna">
          <IconaAggiorna size={17} />
          <div>
            <div className="numero">{r.aggiornamenti}</div>
            <div className="etichetta-voce">Aggiornamenti</div>
          </div>
        </div>
        <div className="voce-riepilogo voce-riepilogo-neutra">
          <IconaInvariato size={17} />
          <div>
            <div className="numero">{r.senzaModifiche}</div>
            <div className="etichetta-voce">Invariati</div>
          </div>
        </div>
        <div className="voce-riepilogo voce-riepilogo-conflitto">
          <IconaConflitto size={17} />
          <div>
            <div className="numero">{r.conflitti}</div>
            <div className="etichetta-voce">Conflitti</div>
          </div>
        </div>
        <div className="voce-riepilogo voce-riepilogo-errore">
          <IconaErrore size={17} />
          <div>
            <div className="numero">{r.errori}</div>
            <div className="etichetta-voce">Errori</div>
          </div>
        </div>
      </div>

      {errore && (
        <p className="messaggio-errore" role="alert">
          <IconaErrore size={16} />
          {errore}
        </p>
      )}

      <div className="contenitore-tabella">
        <table className="tabella-righe">
          <caption className="visivamente-nascosto">Dettaglio delle righe dell'importazione</caption>
          <thead>
            <tr>
              <th scope="col">Riga</th>
              <th scope="col">SKU</th>
              <th scope="col">Azione</th>
              <th scope="col">Dettaglio</th>
              <th scope="col">Esito</th>
            </tr>
          </thead>
          <tbody>
            {importazione.righe.map((riga) => (
              <RigaTabella key={riga.numeroRiga} riga={riga} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
