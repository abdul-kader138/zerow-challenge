import { useEffect, useState } from 'react'
import { elencoImportazioni } from '../api.ts'
import type { VoceStorico } from '../tipi.ts'
import { IconaChevron, IconaCronologia, IconaErrore } from './icone.tsx'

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
    <div className="sezione-manifesto storico">
      <h2>
        <IconaCronologia size={18} />
        Importazioni passate
      </h2>
      {errore && (
        <p className="messaggio-errore" role="alert">
          <IconaErrore size={16} />
          {errore}
        </p>
      )}
      {voci.length === 0 ? (
        <div className="stato-vuoto">
          <IconaCronologia size={28} />
          <p>Nessuna importazione ancora effettuata.</p>
        </div>
      ) : (
        <div className="contenitore-tabella">
          <table className="tabella-righe">
            <caption className="visivamente-nascosto">Storico delle importazioni effettuate</caption>
            <thead>
              <tr>
                <th scope="col">File</th>
                <th scope="col">Fornitore</th>
                <th scope="col">Creata il</th>
                <th scope="col">Stato</th>
                <th scope="col"><span className="visivamente-nascosto">Azioni</span></th>
              </tr>
            </thead>
            <tbody>
              {voci.map((v) => (
                <tr key={v.id}>
                  <td>{v.nomeFile}</td>
                  <td>{v.fornitore}</td>
                  <td>{new Date(v.creataIl).toLocaleString('it-IT')}</td>
                  <td>
                    <span className={`badge-stato badge-stato-${v.stato}`}>{ETICHETTE_STATO[v.stato]}</span>
                  </td>
                  <td className="cella-apri">
                    <button className="pulsante-secondario" onClick={() => onSeleziona(v.id)}>
                      Apri
                      <IconaChevron size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
