import type { ReactNode } from 'react'

type Props = { size?: number }

const base = (children: ReactNode, size = 16) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)

export const IconaCaricamento = ({ size }: Props) =>
  base(
    <>
      <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
      <path d="M7 9l5-5 5 5" />
      <path d="M12 4v12" />
    </>,
    size,
  )

export const IconaFile = ({ size }: Props) =>
  base(
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
    </>,
    size,
  )

export const IconaNuovo = ({ size }: Props) =>
  base(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M8 12h8" />
    </>,
    size,
  )

export const IconaAggiorna = ({ size }: Props) =>
  base(
    <>
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </>,
    size,
  )

export const IconaInvariato = ({ size }: Props) =>
  base(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12h8" />
    </>,
    size,
  )

export const IconaConflitto = ({ size }: Props) =>
  base(
    <>
      <path d="M12 9v4" />
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      <path d="M12 17h.01" />
    </>,
    size,
  )

export const IconaErrore = ({ size }: Props) =>
  base(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M15 9l-6 6M9 9l6 6" />
    </>,
    size,
  )

export const IconaSpunta = ({ size }: Props) =>
  base(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.5l2.5 2.5 5-5" />
    </>,
    size,
  )

export const IconaOrologio = ({ size }: Props) =>
  base(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </>,
    size,
  )

export const IconaCronologia = ({ size }: Props) =>
  base(
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 5v5h5" />
      <path d="M12 7v5l3 2" />
    </>,
    size,
  )

export const IconaManifesto = ({ size }: Props) =>
  base(
    <>
      <path d="M9 3h6a1 1 0 0 1 1 1v1h1a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h1V4a1 1 0 0 1 1-1Z" />
      <path d="M9 12l2 2 4-4" />
      <path d="M8 17h8" />
    </>,
    size,
  )

export const IconaSole = ({ size }: Props) =>
  base(
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>,
    size,
  )

export const IconaLuna = ({ size }: Props) =>
  base(<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" />, size)

export const IconaChevron = ({ size }: Props) => base(<path d="M9 18l6-6-6-6" />, size)

export const IconaX = ({ size }: Props) => base(<path d="M18 6 6 18M6 6l12 12" />, size)
