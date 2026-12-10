// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import {
  MAX_SHELL_TERMINALS,
  PROMPT_SCRIPT,
  SHELL_TERMINAL_TEXT,
  createShellTerminals,
  resolveShellCommand,
  shellEnv,
  type ShellTerminalsDeps
} from '../modules/terminal/shell-terminals'

vi.mock('node-pty', () => ({ spawn: vi.fn() }))

interface FakePty {
  command: string
  args: string[]
  options: { cwd: string; cols: number; rows: number; env: NodeJS.ProcessEnv }
  written: string[]
  killed: boolean
  emit(data: string): void
  exit(code: number): void
}

const PROJECT = {
  id: 'p1',
  codePaths: [
    { id: 'a', path: 'E:\\Code\\app' },
    { id: 'b', path: 'E:\\Code\\off' }
  ],
  activeCodePathIds: ['a']
}

function harness(over: Partial<ShellTerminalsDeps> = {}): {
  manager: ReturnType<typeof createShellTerminals>
  deps: ShellTerminalsDeps
  ptys: FakePty[]
  spawner: NonNullable<ShellTerminalsDeps['spawner']>
} {
  const ptys: FakePty[] = []
  const spawner = vi.fn((command: string, args: string[], options: FakePty['options']) => {
    let data: (chunk: string) => void = () => {}
    let exit: (event: { exitCode: number }) => void = () => {}
    const pty: FakePty = {
      command,
      args,
      options,
      written: [],
      killed: false,
      emit: (chunk) => data(chunk),
      exit: (exitCode) => exit({ exitCode })
    }
    ptys.push(pty)
    return {
      write: (chunk: string) => pty.written.push(chunk),
      resize: vi.fn(),
      kill: () => {
        pty.killed = true
      },
      onData: (listener: (chunk: string) => void) => (data = listener),
      onExit: (listener: (event: { exitCode: number }) => void) => (exit = listener)
    } as never
  })
  let ids = 0
  const deps: ShellTerminalsDeps = {
    platform: 'win32',
    env: { PATH: 'C:\\Windows\\System32', SystemRoot: 'C:\\Windows' },
    homeDir: 'C:\\Users\\ana',
    findProject: (id) => (id === PROJECT.id ? PROJECT : null),
    fileExists: () => false,
    isDirectory: () => true,
    spawner,
    now: () => 1000,
    newId: () => `id${++ids}`,
    onOutput: vi.fn(),
    onExit: vi.fn(),
    onChanged: vi.fn(),
    log: vi.fn(),
    ...over
  }
  return { manager: createShellTerminals(deps), deps, ptys, spawner }
}

const HOME = { projectId: null, rootPath: '' }

describe('resolveShellCommand', () => {
  it('prefere o PowerShell 7 achado no PATH, com o caminho inteiro', () => {
    expect(
      resolveShellCommand(
        'win32',
        { Path: 'C:\\Windows;C:\\Program Files\\PowerShell\\7' },
        (path) => path === 'C:\\Program Files\\PowerShell\\7\\pwsh.exe'
      )
    ).toEqual({
      command: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe',
      args: ['-NoLogo', '-NoExit', '-Command', PROMPT_SCRIPT]
    })
  })

  it('sem ele, o Windows PowerShell pelo caminho do sistema', () => {
    expect(resolveShellCommand('win32', { SystemRoot: 'C:\\Windows' }, () => false)).toEqual({
      command: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
      args: ['-NoLogo', '-NoExit', '-Command', PROMPT_SCRIPT]
    })
  })

  it('ignora entradas relativas do PATH (um pwsh.exe plantado na pasta atual)', () => {
    const seen: string[] = []
    resolveShellCommand('win32', { PATH: '.;bin', SystemRoot: 'C:\\Windows' }, (path) => {
      seen.push(path)
      return true
    })
    expect(seen).toEqual([])
  })

  it('no Linux usa o $SHELL; sem ele ou inexistente, /bin/bash', () => {
    expect(resolveShellCommand('linux', { SHELL: '/usr/bin/zsh' }, () => true)).toEqual({
      command: '/usr/bin/zsh',
      args: []
    })
    expect(resolveShellCommand('linux', {}, () => true).command).toBe('/bin/bash')
    expect(resolveShellCommand('darwin', { SHELL: '/gone' }, () => false).command).toBe('/bin/bash')
  })
})

describe('PROMPT_SCRIPT', () => {
  it('só troca o prompt padrão do PowerShell, nunca um que o perfil definiu', () => {
    expect(PROMPT_SCRIPT).toContain('if ($function:prompt.ToString().Contains(')
    expect(PROMPT_SCRIPT).toContain(
      `'"PS $($executionContext.SessionState.Path.CurrentLocation)$(''>'' * ($nestedPromptLevel + 1)) "'`
    )
  })

  it('mostra [usuario@pc pasta]$ com cores', () => {
    for (const part of ['$env:USERNAME', '$env:COMPUTERNAME', '[1;32m', '[1;34m', "'~'"])
      expect(PROMPT_SCRIPT).toContain(part)
  })

  it('não usa aspas duplas fora do texto que compara (a linha de comando as quebraria)', () => {
    expect(PROMPT_SCRIPT.split('"')).toHaveLength(3)
  })
})

describe('shellEnv', () => {
  it('tira as variáveis do Sagyou e do Electron e mantém o resto', () => {
    expect(
      shellEnv({
        PATH: '/bin',
        SAGYOU_MCP_TOKEN: 'x',
        ELECTRON_RUN_AS_NODE: '1',
        electron_renderer_url: 'u'
      })
    ).toEqual({ PATH: '/bin' })
  })
})

describe('createShellTerminals', () => {
  it('abre na pasta do usuário quando não há projeto', () => {
    const { manager, ptys, deps } = harness()
    const result = manager.open(HOME)
    expect(result).toEqual({
      success: true,
      terminal: { id: 'shell:id1', number: 1, folder: 'ana', startedAt: 1000 }
    })
    expect(ptys[0].options.cwd).toBe('C:\\Users\\ana')
    expect(ptys[0].args).toEqual(['-NoLogo', '-NoExit', '-Command', PROMPT_SCRIPT])
    expect(deps.onChanged).toHaveBeenCalled()
  })

  it('abre na raiz de código ativa do projeto', () => {
    const { manager, ptys } = harness()
    const result = manager.open({ projectId: 'p1', rootPath: 'E:\\Code\\app' })
    expect(result.success).toBe(true)
    expect(ptys[0].options.cwd).toBe('E:\\Code\\app')
  })

  it.each([
    ['raiz não marcada', { projectId: 'p1', rootPath: 'E:\\Code\\off' }],
    ['pasta qualquer', { projectId: 'p1', rootPath: 'C:\\Windows' }],
    ['projeto inexistente', { projectId: 'p2', rootPath: 'E:\\Code\\app' }],
    ['pasta sem projeto', { projectId: null, rootPath: 'C:\\Windows' }],
    ['projeto sem pasta', { projectId: 'p1', rootPath: '' }],
    ['tipos errados', { projectId: 7, rootPath: null }],
    ['sem pedido', undefined]
  ])('recusa %s e não cria processo', (_, request) => {
    const { manager, spawner } = harness()
    expect(manager.open(request).success).toBe(false)
    expect(spawner).not.toHaveBeenCalled()
  })

  it('recusa a pasta de um projeto arquivado', () => {
    const { manager, spawner } = harness({
      findProject: () => ({ ...PROJECT, archived: true })
    })
    expect(manager.open({ projectId: 'p1', rootPath: 'E:\\Code\\app' }).success).toBe(false)
    expect(spawner).not.toHaveBeenCalled()
  })

  it('pasta que não existe mais', () => {
    const { manager, spawner } = harness({ isDirectory: () => false })
    expect(manager.open(HOME)).toEqual({
      success: false,
      error: 'Essa pasta não existe neste PC.'
    })
    expect(spawner).not.toHaveBeenCalled()
  })

  it('shell que não abre', () => {
    const { manager } = harness({
      spawner: () => {
        throw new Error('ENOENT')
      }
    })
    expect(manager.open(HOME)).toEqual({
      success: false,
      error: 'Não foi possível abrir o terminal.'
    })
    expect(manager.list()).toEqual([])
  })

  it('limita a 10 abertos', () => {
    const { manager, spawner } = harness()
    for (let i = 0; i < MAX_SHELL_TERMINALS; i++) manager.open(HOME)
    expect(manager.open(HOME)).toEqual({
      success: false,
      error: 'Limite de 10 terminais abertos. Feche um para abrir outro.'
    })
    expect(spawner).toHaveBeenCalledTimes(10)
    expect(SHELL_TERMINAL_TEXT.limit).toContain('10')
  })

  it('numera com o menor número livre', () => {
    const { manager, ptys } = harness()
    manager.open(HOME)
    manager.open(HOME)
    ptys[0].exit(0)
    manager.open(HOME)
    expect(manager.list().map((item) => item.number)).toEqual([1, 2])
  })

  it('repassa a saída e guarda só o fim dela', () => {
    const { manager, ptys, deps } = harness()
    manager.open(HOME)
    ptys[0].emit('a'.repeat(8000))
    ptys[0].emit('fim')
    expect(deps.onOutput).toHaveBeenLastCalledWith('shell:id1', 'fim')
    const snapshot = manager.snapshot('shell:id1')
    expect(snapshot?.log).toHaveLength(8000)
    expect(snapshot?.log.endsWith('fim')).toBe(true)
    expect(snapshot).toMatchObject({ cols: 100, rows: 30 })
  })

  it('envia o que foi digitado e lembra o tamanho', () => {
    const { manager, ptys } = harness()
    manager.open(HOME)
    expect(manager.input('shell:id1', 'dir\r')).toBe(true)
    expect(manager.resize('shell:id1', 120, 40)).toBe(true)
    expect(ptys[0].written).toEqual(['dir\r'])
    expect(manager.snapshot('shell:id1')).toMatchObject({ cols: 120, rows: 40 })
    expect(manager.input('shell:nada', 'x')).toBe(false)
    expect(manager.resize('shell:nada', 120, 40)).toBe(false)
    expect(manager.snapshot('shell:nada')).toBeNull()
  })

  it('o exit do shell tira o terminal da lista', () => {
    const { manager, ptys, deps } = harness()
    manager.open(HOME)
    ptys[0].exit(3)
    expect(manager.list()).toEqual([])
    expect(deps.onExit).toHaveBeenCalledWith('shell:id1', 3)
  })

  it('fechar mata o processo e avisa uma vez só', () => {
    const { manager, ptys, deps } = harness()
    manager.open(HOME)
    expect(manager.close('shell:id1')).toBe(true)
    ptys[0].exit(1)
    expect(ptys[0].killed).toBe(true)
    expect(manager.list()).toEqual([])
    expect(deps.onExit).toHaveBeenCalledTimes(1)
    expect(manager.close('shell:id1')).toBe(false)
  })

  it('closeAll mata todos', () => {
    const { manager, ptys } = harness()
    manager.open(HOME)
    manager.open(HOME)
    manager.closeAll()
    expect(ptys.every((pty) => pty.killed)).toBe(true)
    expect(manager.list()).toEqual([])
  })

  it('o log nunca recebe o que foi digitado, a saída nem a pasta', () => {
    const { manager, ptys, deps } = harness()
    manager.open(HOME)
    manager.input('shell:id1', 'senha-secreta')
    ptys[0].emit('saida-secreta')
    ptys[0].exit(0)
    const logged = JSON.stringify(vi.mocked(deps.log).mock.calls)
    expect(logged).toContain('shell:id1')
    expect(logged).not.toMatch(/secreta|Users/)
  })
})
