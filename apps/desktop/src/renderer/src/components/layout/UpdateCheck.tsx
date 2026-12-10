import { useState } from 'react'
import { useUpdateStatus, type UpdateStatus } from '../../hooks/useUpdateStatus'

/** A short answer for the title bar; the banner carries the buttons of a found version. */
function answer(status: UpdateStatus | null): string {
  switch (status?.state) {
    case 'checking':
      return 'Procurando…'
    case 'downloading':
      return `Baixando ${status.percent ?? 0}%`
    case 'ready':
    case 'manual':
      return 'Há uma versão nova'
    case 'none':
      return 'Você já está na versão mais recente'
    case 'error':
      return 'Não foi possível verificar'
    case 'disabled':
      return 'Só no app instalado'
    default:
      return ''
  }
}

/** Next to the version: look for a new one now, without waiting for the next launch. */
export function UpdateCheck(): React.JSX.Element {
  const status = useUpdateStatus()
  const [asked, setAsked] = useState(false)
  const [failed, setFailed] = useState(false)
  const busy = status?.state === 'checking' || status?.state === 'downloading'

  const check = (): void => {
    setAsked(true)
    setFailed(false)
    void Promise.resolve(window.electronAPI.update.check()).catch(() => setFailed(true))
  }

  return (
    <>
      <button
        type="button"
        onClick={check}
        disabled={busy}
        aria-label="Procurar atualização"
        title="Procurar atualização"
        className="ml-1 rounded p-1 text-[#8a8a92] hover:bg-[#222227] hover:text-[#d4d4d4] disabled:opacity-40"
      >
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          aria-hidden="true"
        >
          <path d="M21 12a9 9 0 1 1-2.6-6.4" />
          <polyline points="21 3 21 9 15 9" />
        </svg>
      </button>
      <span role="status" aria-live="polite" className="ml-1 text-[10px] text-[#8a8a92]">
        {failed ? 'Não foi possível verificar' : asked ? answer(status) : ''}
      </span>
    </>
  )
}
