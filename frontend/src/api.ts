import type { Importazione, VoceStorico } from './tipi.ts'

async function leggiErrore(risposta: Response): Promise<string> {
  const corpo = await risposta.json().catch(() => null)
  return corpo?.errore ?? `errore inatteso (${risposta.status})`
}

export async function caricaImportazione(file: File, fornitore: string): Promise<{ id: string }> {
  const form = new FormData()
  form.append('file', file)
  form.append('fornitore', fornitore)
  const risposta = await fetch('/api/importazioni', { method: 'POST', body: form })
  if (!risposta.ok) throw new Error(await leggiErrore(risposta))
  return risposta.json()
}

export async function ottieniImportazione(id: string): Promise<Importazione> {
  const risposta = await fetch(`/api/importazioni/${id}`)
  if (!risposta.ok) throw new Error(await leggiErrore(risposta))
  return risposta.json()
}

export async function approvaImportazione(id: string): Promise<Importazione> {
  const risposta = await fetch(`/api/importazioni/${id}/approva`, { method: 'POST' })
  if (!risposta.ok) throw new Error(await leggiErrore(risposta))
  return risposta.json()
}

export async function elencoImportazioni(): Promise<VoceStorico[]> {
  const risposta = await fetch('/api/importazioni')
  if (!risposta.ok) throw new Error(await leggiErrore(risposta))
  return risposta.json()
}
