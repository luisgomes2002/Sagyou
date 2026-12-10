import { useEffect, useState } from 'react'
import { useTerminalAppearance, type TerminalBackground } from '../../hooks/useTerminalAppearance'
import { ConfirmDialog } from '../ConfirmDialog'
import { SERVER_LIVE_STATES } from '../../utils/rcServers'

const LABEL: Record<TerminalBackground, string> = {
  solid: 'Sólido',
  transparent: 'Transparente',
  acrylic: 'Fosco'
}

function note(choice: TerminalBackground, platform: string): string {
  if (choice === 'solid') return 'O terminal cobre o que está atrás do Sagyou.'
  if (choice === 'acrylic')
    return 'O que está atrás aparece desfocado. O Windows pode deixar o fundo sólido quando a janela perde o foco.'
  return platform === 'linux'
    ? 'Depende do seu ambiente gráfico.'
    : 'No Windows, a janela transparente pode não redimensionar pela borda nem encaixar nas laterais.'
}

const plural = (count: number, one: string, many: string): string =>
  count ? `${count} ${count === 1 ? one : many}` : ''

/** What a restart would end, in words; empty when nothing is running. */
async function running(): Promise<string> {
  const [status, terminals, servers] = await Promise.all([
    window.electronAPI.ai.codeAgent.status(),
    window.electronAPI.terminals?.list(),
    window.electronAPI.rcServers?.list()
  ])
  return [
    plural(status.runs.length, 'sessão de agente', 'sessões de agente'),
    plural(terminals?.length ?? 0, 'terminal', 'terminais'),
    plural(
      servers?.servers.filter((server) => SERVER_LIVE_STATES.includes(server.state)).length ?? 0,
      'servidor',
      'servidores'
    )
  ]
    .filter(Boolean)
    .join(', ')
}

const action =
  'rounded-md border border-[#2b2b31] bg-[#2a2a30] px-3 py-1.5 text-xs text-[#d4d4d4] hover:bg-[#303036]'

/** Configurações → Aparência: what is behind the terminal text. */
export function TerminalAppearance(): React.JSX.Element | null {
  const { choice, active, options, platform, opacity, load, setChoice, setOpacity } =
    useTerminalAppearance()
  const [dismissed, setDismissed] = useState(false)
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')

  useEffect(() => load(), [load])

  if (options.length < 2) return null

  const restart = async (): Promise<void> => {
    setConfirm('')
    setError('')
    const result = await window.electronAPI.desktop.relaunch()
    if (!result.success) setError(result.error ?? 'Não foi possível reiniciar.')
  }

  return (
    <section className="mt-4 space-y-3 rounded-xl border border-[#2b2b31] bg-[#16161a] p-5">
      <fieldset>
        <legend className="text-sm font-medium text-[#d4d4d4]">Fundo do terminal</legend>
        <div className="mt-2 flex gap-4">
          {options.map((option) => (
            <label key={option} className="flex items-center gap-2 text-sm text-[#d4d4d4]">
              <input
                type="radio"
                name="terminal-background"
                checked={choice === option}
                onChange={() => {
                  setDismissed(false)
                  setChoice(option)
                }}
                className="accent-[#6d5bb8]"
              />
              {LABEL[option]}
            </label>
          ))}
        </div>
        <p className="mt-1 text-xs text-[#999999]">{note(choice, platform)}</p>
      </fieldset>

      <label className="flex max-w-sm items-center gap-3 text-sm text-[#d4d4d4]">
        <span className="shrink-0">Opacidade do fundo</span>
        <input
          type="range"
          min={50}
          max={100}
          step={5}
          value={opacity}
          disabled={choice === 'solid'}
          aria-label="Opacidade do fundo"
          onChange={(event) => setOpacity(Number(event.target.value))}
          className="min-w-0 flex-1 accent-[#6d5bb8] disabled:opacity-40"
        />
        <span className="w-10 shrink-0 text-right text-xs tabular-nums text-[#999999]">
          {opacity}%
        </span>
      </label>

      {choice !== active && !dismissed && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-[#d9a640]">Reinicie o Sagyou para aplicar.</p>
          <button
            type="button"
            className={action}
            onClick={() => {
              void running().then((what) => (what ? setConfirm(what) : restart()))
            }}
          >
            Reiniciar agora
          </button>
          <button type="button" className={action} onClick={() => setDismissed(true)}>
            Depois
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-[#ec6a6a]">
          {error}
        </p>
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        title="Reiniciar o Sagyou?"
        message={`Reiniciar vai encerrar o que está rodando: ${confirm}. Continuar?`}
        confirmLabel="Reiniciar"
        onCancel={() => setConfirm('')}
        onConfirm={() => void restart()}
      />
    </section>
  )
}
