// @vitest-environment node
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

// Claude Code loads every instruction file of a session (CLAUDE.md of the repo,
// the user's own ~/.claude/CLAUDE.md, ...) and warns once they add up past 150k
// characters. CLAUDE.md is by far the biggest one, so it gets a budget under that
// line and the user's file keeps its room. Past the budget: move a block to
// docs/claude/ and leave a summary with a link, as the Rust, mobile and
// desktop sync/remote blocks were.
const repo = join(__dirname, '..', '..', '..', '..', '..')
const read = (name: string): string => readFileSync(join(repo, name), 'utf8')

const CLAUDE_MD_BUDGET = 135_000

describe('arquivos de instrução dos agentes', () => {
  it('o CLAUDE.md cabe no orçamento de caracteres', () => {
    expect([...read('CLAUDE.md')].length).toBeLessThanOrEqual(CLAUDE_MD_BUDGET)
  })

  it('todo documento de docs/claude/ citado no CLAUDE.md existe', () => {
    const linked = [...read('CLAUDE.md').matchAll(/\(docs\/claude\/([\w.-]+\.md)\)/g)].map(
      (match) => match[1]
    )
    expect(linked.length).toBeGreaterThan(0)
    for (const file of new Set(linked)) {
      expect(existsSync(join(repo, 'docs', 'claude', file)), file).toBe(true)
    }
  })
})
