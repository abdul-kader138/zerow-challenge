import type { Parser } from '../tipi.ts'
import { parserFornitoreA } from './fornitore-a.ts'
import { parserFornitoreB } from './fornitore-b.ts'

export const FORNITORI_SUPPORTATI = ['A', 'B'] as const
export type CodiceFornitore = (typeof FORNITORI_SUPPORTATI)[number]

const PARSER_PER_FORNITORE: Record<CodiceFornitore, Parser> = {
  A: parserFornitoreA,
  B: parserFornitoreB,
}

export function eFornitoreSupportato(valore: string): valore is CodiceFornitore {
  return (FORNITORI_SUPPORTATI as readonly string[]).includes(valore)
}

export function ottieniParser(fornitore: CodiceFornitore): Parser {
  return PARSER_PER_FORNITORE[fornitore]
}
