// The one list of keyboard shortcuts of the app (spec
// docs/specs/2026-12-10-atalhos-teclado.md): the hints, the bar under the
// terminals and the article in "Como funciona" all read it.
import type { AppView } from '../navigation'

export interface Shortcut {
  keys: string
  action: string
  where: string
  /** Shown under the terminals: always, on a plain one, split, or with sessions to switch. */
  bar?: 'session' | 'shell' | 'split' | 'switch'
}

/** The numbers are fixed: hiding an area does not renumber the others. */
export const VIEW_SHORTCUTS: { code: string; view: AppView; keys: string; label: string }[] = [
  { code: 'Digit1', view: 'home', keys: 'Ctrl+1', label: 'Início' },
  { code: 'Digit2', view: 'board', keys: 'Ctrl+2', label: 'Board' },
  { code: 'Digit3', view: 'financial', keys: 'Ctrl+3', label: 'Financeiro' },
  { code: 'Digit4', view: 'ai', keys: 'Ctrl+4', label: 'Sessões de código' },
  { code: 'Digit5', view: 'upcoming', keys: 'Ctrl+5', label: 'Próximas' },
  { code: 'Digit6', view: 'goals', keys: 'Ctrl+6', label: 'Metas' },
  { code: 'Digit7', view: 'habits', keys: 'Ctrl+7', label: 'Hábitos' },
  { code: 'Digit8', view: 'planejamento', keys: 'Ctrl+8', label: 'Planejamento' },
  { code: 'Digit9', view: 'canvas', keys: 'Ctrl+9', label: 'Canvas' },
  { code: 'Comma', view: 'settings', keys: 'Ctrl+,', label: 'Configurações' }
]

export const SHORTCUTS: Shortcut[] = [
  { keys: 'Ctrl+K', action: 'Buscar no app', where: 'fora do terminal' },
  ...VIEW_SHORTCUTS.map((item) => ({
    keys: item.keys,
    action: `Ir para ${item.label}`,
    where: 'em qualquer tela (⌘ no macOS)'
  })),
  { keys: 'Alt+1…9', action: 'Ir para a sessão', where: 'Sessões de código', bar: 'switch' },
  { keys: 'Ctrl+Tab', action: 'Próxima sessão', where: 'Sessões de código' },
  { keys: 'Ctrl+Shift+Tab', action: 'Sessão anterior', where: 'Sessões de código' },
  {
    keys: 'Ctrl+Shift+F',
    action: 'Esconder tudo ou voltar',
    where: 'Sessões de código, com uma sessão aberta',
    bar: 'session'
  },
  {
    keys: 'Ctrl+Shift+C',
    action: 'Copiar a seleção ou o terminal inteiro',
    where: 'dentro de um terminal',
    bar: 'session'
  },
  {
    keys: 'Ctrl+Shift+W',
    action: 'Fechar o terminal',
    where: 'num terminal comum',
    bar: 'shell'
  },
  { keys: 'Alt+setas', action: 'Mudar de painel', where: 'com a tela dividida', bar: 'split' },
  {
    keys: 'Ctrl+Shift+Enter',
    action: 'Abrir um terminal à direita',
    where: 'com a tela dividida',
    bar: 'split'
  },
  {
    keys: 'Ctrl+Shift+M',
    action: 'Ampliar o painel ou voltar',
    where: 'com a tela dividida',
    bar: 'split'
  },
  {
    keys: 'Enter',
    action: 'Salvar ou adicionar o que está sendo digitado',
    where: 'nos campos de edição rápida'
  },
  {
    keys: 'Esc',
    action: 'Fechar ou cancelar',
    where: 'diálogos, painel de nota e edição rápida'
  },
  { keys: 'Ctrl+Enter', action: 'Salvar a descrição', where: 'meta financeira' },
  {
    keys: '↑ ↓',
    action: 'Escolher o resultado ou a seção',
    where: 'busca, Configurações e Como funciona'
  },
  { keys: '← →', action: 'Mudar a largura', where: 'divisor do painel de nota' },
  { keys: 'Espaço', action: 'Pegar e soltar o card', where: 'Board, com o card focado' }
]

const altGraph = (event: KeyboardEvent): boolean => Boolean(event.getModifierState?.('AltGraph'))

/** The screen asked for by `Ctrl+number` (`⌘` on macOS), or null. */
export function viewShortcut(event: KeyboardEvent): AppView | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || altGraph(event))
    return null
  const code = event.code?.replace(/^Numpad(\d)$/, 'Digit$1')
  return VIEW_SHORTCUTS.find((item) => item.code === code)?.view ?? null
}

/** The session asked for: a tab position or a step from the current one. */
export function sessionShortcut(
  event: KeyboardEvent
): { index: number } | { step: 1 | -1 } | null {
  if (event.metaKey || altGraph(event)) return null
  if (event.ctrlKey && !event.altKey && event.code === 'Tab')
    return { step: event.shiftKey ? -1 : 1 }
  if (!event.altKey || event.ctrlKey || event.shiftKey) return null
  // macOS has no AltGr: Option types `{`, `[` or `|` on many layouts, and those win.
  if (isMac() && /^[!-/:-@[-`{-~]$/.test(event.key)) return null
  // Not the numpad: on Windows, Alt with it types a character by its code.
  const digit = /^Digit([1-9])$/.exec(event.code ?? '')
  return digit ? { index: Number(digit[1]) - 1 } : null
}

const isMac = (): boolean => window.electron?.process?.platform === 'darwin'

/** Only for the keys that also answer to `⌘`: the screens and the search. */
export function shortcutLabel(keys: string): string {
  return isMac() ? keys.replace('Ctrl+', '⌘') : keys
}

/** The same keys in the form `aria-keyshortcuts` expects. */
export function ariaShortcut(keys: string): string {
  return keys.replace('Ctrl', isMac() ? 'Meta' : 'Control')
}
