// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  collect,
  previousTag,
  pullRequestOf,
  renderNotes,
  tagInfo,
  touchesApp
} from '../../../scripts/release-notes.mjs'

// Desktop and Android releases come from one repository: each one's notes
// must list only the pull requests that changed that app.
describe('notas de release por app', () => {
  it('reconhece as tags de cada app', () => {
    expect(tagInfo('v1.1.0')).toEqual({ app: 'desktop', version: [1, 1, 0] })
    expect(tagInfo('mobile-v0.2.10')).toEqual({ app: 'mobile', version: [0, 2, 10] })
    expect(tagInfo('v1.1')).toBeNull()
    expect(tagInfo('mobile-1.0.0')).toBeNull()
  })

  it('compara com a versão anterior do mesmo app, ignorando tags maiores e as do outro', () => {
    const tags = ['v1.0.0', 'v1.3.0', 'v1.5.1', 'mobile-v0.0.1', 'mobile-v0.1.0', 'v0.9.0']
    expect(previousTag(tags, 'v1.1.0')).toBe('v1.0.0')
    expect(previousTag(tags, 'mobile-v0.1.1')).toBe('mobile-v0.1.0')
    expect(previousTag(tags, 'mobile-v0.0.1')).toBeNull()
    expect(previousTag(['v1.0.0', 'v1.0.10', 'v1.0.9'], 'v1.1.0')).toBe('v1.0.10')
  })

  it('separa o que é de cada app; o core conta para os dois', () => {
    expect(touchesApp(['apps/mobile/src/App.tsx'], 'desktop')).toBe(false)
    expect(touchesApp(['apps/mobile/src/App.tsx'], 'mobile')).toBe(true)
    expect(touchesApp(['apps/desktop/src/main/index.ts'], 'mobile')).toBe(false)
    expect(touchesApp(['packages/core/src/money.ts'], 'desktop')).toBe(true)
    expect(touchesApp(['packages/core/src/money.ts'], 'mobile')).toBe(true)
    expect(touchesApp(['docs/workflow.md', 'sync-server/src/routes.ts'], 'desktop')).toBe(false)
  })

  it('lê o pull request do merge ou do squash', () => {
    expect(
      pullRequestOf(
        'Merge pull request #36 from luisgomes2002/feature/motor-bandeja',
        'feat(desktop): motor na bandeja\n'
      )
    ).toEqual({ number: 36, title: 'feat(desktop): motor na bandeja' })
    expect(pullRequestOf('fix(mobile): data no fuso (#40)', '')).toEqual({
      number: 40,
      title: 'fix(mobile): data no fuso'
    })
    expect(pullRequestOf('docs: ajuste', '')).toBeNull()
  })

  it('ignora o PR de release (develop → main) e o merge de volta (main → develop)', () => {
    expect(
      pullRequestOf(
        'Merge pull request #90 from luisgomes2002/develop',
        'release: desktop 1.19.0\n'
      )
    ).toBeNull()
    expect(
      pullRequestOf(
        'Merge pull request #91 from luisgomes2002/main',
        'chore: main de volta na develop\n'
      )
    ).toBeNull()
    expect(
      pullRequestOf('Merge pull request #92 from luisgomes2002/feature/develop-tools', 'feat: x\n')
    ).toEqual({ number: 92, title: 'feat: x' })
    // A fork's main or develop is a real contribution: only the repository's own branches are skipped.
    expect(
      pullRequestOf(
        'Merge pull request #77 from evil-fork/main',
        'feat: inocente\n',
        'luisgomes2002'
      )
    ).toEqual({ number: 77, title: 'feat: inocente' })
    expect(
      pullRequestOf(
        'Merge pull request #90 from luisgomes2002/develop',
        'release\n',
        'luisgomes2002'
      )
    ).toBeNull()
  })

  it('deixa o lembrete de descrever as mudanças e a comparação', () => {
    const notes = renderNotes({
      app: 'desktop',
      tag: 'v1.1.0',
      previous: 'v1.0.0',
      repo: 'luisgomes2002/Sagyou',
      prs: [{ number: 36, title: 'feat(desktop): motor na bandeja' }]
    })
    expect(notes).toContain('**Antes de publicar:**')
    expect(notes).toContain('app desktop')
    expect(notes).toContain('- feat(desktop): motor na bandeja (#36)')
    expect(notes).toContain('https://github.com/luisgomes2002/Sagyou/compare/v1.0.0...v1.1.0')
    expect(notes).not.toContain('Latest')

    const mobile = renderNotes({
      app: 'mobile',
      tag: 'mobile-v0.0.1',
      previous: null,
      repo: 'luisgomes2002/Sagyou',
      prs: []
    })
    expect(mobile).toContain('app Android')
    expect(mobile).toContain('Nenhum pull request mexeu no app Android')
    expect(mobile).toContain('o Latest é do desktop')
    expect(mobile).toContain('**Primeira versão deste app.**')
  })
})

// The PRs reach main through develop: the notes must list the feature PRs
// merged into develop, not the release PR that brought them to main.
describe('notas de release com a branch develop', () => {
  let dir = ''
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true })
    dir = ''
  })

  // CI runners have no git identity, and a signing config must not apply here.
  const git = (...args: string[]): string =>
    execFileSync(
      'git',
      ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args],
      { cwd: dir, encoding: 'utf8' }
    ).trim()

  const write = (file: string, text: string): void => {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), text)
  }

  /** A PR branch off develop, merged with a GitHub-shaped merge commit. */
  const mergePr = (number: number, branch: string, file: string, title: string): void => {
    git('switch', '-q', '-c', branch, 'develop')
    write(file, title)
    git('add', '.')
    git('commit', '-q', '-m', title)
    git('switch', '-q', 'develop')
    git(
      'merge',
      '-q',
      '--no-ff',
      branch,
      '-m',
      `Merge pull request #${number} from o/${branch}`,
      '-m',
      title
    )
  }

  const build = (): string => {
    dir = mkdtempSync(join(tmpdir(), 'sagyou-notes-'))
    git('init', '-q', '-b', 'main')
    write('README.md', 'inicio')
    git('add', '.')
    git('commit', '-q', '-m', 'inicio')
    git('tag', 'v1.0.0')
    git('switch', '-q', '-c', 'develop')
    mergePr(10, 'feature/a', 'apps/desktop/a.ts', 'feat a')
    mergePr(11, 'feature/b', 'apps/mobile/b.ts', 'feat b')
    git('switch', '-q', 'main')
    git(
      'merge',
      '-q',
      '--no-ff',
      'develop',
      '-m',
      'Merge pull request #12 from o/develop',
      '-m',
      'release'
    )
    return git('rev-parse', 'HEAD')
  }

  it('lista os PRs que entraram pela develop até um commit, antes de a tag existir', () => {
    const sha = build()
    const notes = collect('v1.1.0', 'o/r', sha, dir)
    expect(notes).toContain('- feat a (#10)')
    expect(notes).not.toContain('#11')
    expect(notes).not.toContain('#12')
    expect(notes).toContain('https://github.com/o/r/compare/v1.0.0...v1.1.0')
  })

  it('dá o mesmo resultado pela tag, quando ela já existe', () => {
    const sha = build()
    git('tag', 'v1.1.0', sha)
    expect(collect('v1.1.0', 'o/r', undefined, dir)).toBe(collect('v1.1.0', 'o/r', sha, dir))
  })
})
