// The one list of keyboard shortcuts: the bar under the terminals and the article in
// "Como funciona" both read it, so they cannot disagree.
export interface Shortcut {
  keys: string
  action: string
  where: string
  /** Shown under the terminals: always, or only with the screen split. */
  bar?: 'session' | 'shell' | 'split'
}

export const SHORTCUTS: Shortcut[] = [
  { keys: 'Ctrl+K', action: 'Buscar no app', where: 'fora do terminal' },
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
  }
]
