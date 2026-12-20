import { useEffect, useState } from 'react'
import { elencoImportazioni } from '../api.ts'
import type { VoceStorico } from '../tipi.ts'

type Props = {
  aggiornamento: number
  onSeleziona: (id: string) => void
}

const ETICHETTE_STATO: Record<VoceStorico['stato'], string> = {
  bozza: 'In attesa di approvazione',
  approvazione_in_corso: 'Approvazione in corso',
  applicata: 'Applicata',
  applicata_con_errori: 'Applicata con errori',
}

export function Storico({ aggiornamento, onSeleziona }: Props) {
  const [voci, setVoci] = useState<VoceStorico[]>([])
  const [errore, setErrore] = useState<string | null>(null)

  useEffect(() => {
    elencoImportazioni()
      .then(setVoci)
      .catch((err) => setErrore((err as Error).message))
  }, [aggiornamento])

  return (
    <div className="scheda storico">
      <h2>Importazioni passate</h2>
      {errore && <p className="messaggio-errore">{errore}</p>}
      {voci.length === 0 ? (
        <p className="testo-secondario">Nessuna importazione ancora effettuata.</p>
      ) : (
        <table className="tabella-righe">
          <thead>
            <tr>
              <th>File</th>
              <th>Fornitore</th>
              <th>Creata il</th>
              <th>Stato</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {voci.map((v) => (
              <tr key={v.id}>
                <td>{v.nomeFile}</td>
                <td>{v.fornitore}</td>
                <td>{new Date(v.creataIl).toLocaleString('it-IT')}</td>
                <td>
                  <span className={`etichetta etichetta-stato-${v.stato}`}>{ETICHETTE_STATO[v.stato]}</span>
                </td>
                <td>
                  <button className="pulsante-secondario" onClick={() => onSeleziona(v.id)}>
                    Apri
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
