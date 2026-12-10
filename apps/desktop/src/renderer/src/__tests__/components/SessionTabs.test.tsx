import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { SessionTabs, type SessionItem } from '../../components/ai/fleet/SessionTabs'

const items: SessionItem[] = [
  {
    key: 'run:first',
    kind: 'run',
    title: 'Primeira',
    subtitle: 'Projeto · Codex',
    status: 'running'
  },
  { key: 'run:last', kind: 'run', title: 'Última', subtitle: 'Projeto · Codex', status: 'running' }
]

describe('SessionTabs', () => {
  it('brings a programmatically selected tab into view', () => {
    const scrollIntoView = vi.fn()
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView
    })
    const props = {
      items,
      onSelect: vi.fn(),
      onNew: vi.fn(),
      starting: false
    }
    const { rerender } = render(<SessionTabs {...props} selectedKey="run:first" />)
    scrollIntoView.mockClear()

    rerender(<SessionTabs {...props} selectedKey="run:last" />)

    expect(screen.getByRole('button', { name: /^Última/ })).toHaveAttribute('aria-current', 'true')
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' })
  })

  it('shows a Remote Control server tab named after its project', () => {
    const onSelect = vi.fn()
    render(
      <SessionTabs
        items={[
          ...items,
          {
            key: 'server:p1',
            kind: 'server',
            title: 'Servidor: Sagyou',
            subtitle: 'Rodando',
            status: 'running'
          }
        ]}
        selectedKey="run:first"
        onSelect={onSelect}
        onNew={vi.fn()}
        starting={false}
      />
    )

    const tab = screen.getByRole('button', {
      name: 'Servidor: Sagyou — Em execução — Rodando — p1'
    })
    tab.click()
    expect(onSelect).toHaveBeenCalledWith('server:p1')
    expect(screen.getByRole('button', { name: /^Primeira — .* — first$/ })).toBeInTheDocument()
    expect(screen.getByText('Ativas · 3')).toBeInTheDocument()
  })

  it('as abas são baixas e mantêm a largura', () => {
    render(
      <SessionTabs
        items={items}
        selectedKey="run:first"
        onSelect={vi.fn()}
        onNew={vi.fn()}
        starting={false}
      />
    )
    const tab = screen.getByRole('button', { name: /^Primeira/ })
    expect(tab.className).toContain('py-0.5')
    expect(tab.parentElement!.className).toContain('w-44')
    expect(screen.getByRole('navigation', { name: 'Sessões' }).className).toContain('py-1 ')
  })

  it('junta as abas de uma divisão num grupo, mantendo o status de cada uma', () => {
    const waiting: SessionItem = {
      key: 'run:wait',
      kind: 'run',
      title: 'Espera',
      subtitle: 'Projeto · Codex',
      status: 'attention'
    }
    render(
      <SessionTabs
        items={[...items, waiting]}
        splits={[{ direction: 'row', children: [{ key: 'run:wait' }, { key: 'run:first' }] }]}
        selectedKey="run:last"
        onSelect={vi.fn()}
        onNew={vi.fn()}
        starting={false}
      />
    )
    const group = screen.getByRole('group', { name: 'Divisão: Primeira, Espera' })
    expect(
      within(group).getByRole('button', { name: /^Espera — Precisa de você/ })
    ).toBeInTheDocument()
    expect(within(group).queryByRole('button', { name: /^Última/ })).toBeNull()
    expect(screen.getAllByRole('group', { name: /^Divisão:/ })).toHaveLength(1)
    expect(screen.getByText('Ativas · 3')).toBeInTheDocument()
  })
})
