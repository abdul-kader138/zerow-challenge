import { useEffect, useState } from 'react'
import { IconaLuna, IconaSole } from './icone.tsx'

type Tema = 'chiaro' | 'scuro'

function temaSistema(): Tema {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'scuro' : 'chiaro'
}

function applica(tema: Tema) {
  document.documentElement.dataset.tema = tema
}

export function SelettoreTema() {
  const [tema, setTema] = useState<Tema>(() => {
    const salvato = localStorage.getItem('tema')
    return salvato === 'chiaro' || salvato === 'scuro' ? salvato : temaSistema()
  })

  useEffect(() => applica(tema), [tema])

  function cambia() {
    const prossimo: Tema = tema === 'chiaro' ? 'scuro' : 'chiaro'
    setTema(prossimo)
    localStorage.setItem('tema', prossimo)
  }

  return (
    <button type="button" className="pulsante-tema" onClick={cambia} aria-label={tema === 'chiaro' ? 'Passa al tema scuro' : 'Passa al tema chiaro'} title={tema === 'chiaro' ? 'Tema scuro' : 'Tema chiaro'}>
      {tema === 'chiaro' ? <IconaLuna size={18} /> : <IconaSole size={18} />}
    </button>
  )
}
