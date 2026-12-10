import { describe, expect, it } from 'vitest'
import {
  MAX_PANES,
  detach,
  dropInto,
  edgeAt,
  groupTabs,
  leaves,
  neighbor,
  paneRects,
  prune,
  pruneAll,
  removePane,
  splitOf,
  splitPane,
  type SplitNode
} from '../../components/ai/fleet/tiling'

const alone = (key: string): SplitNode => ({ key })
const rect = (node: SplitNode, key: string): number[] => {
  const found = paneRects(node).find((pane) => pane.key === key)!
  return [found.x, found.y, found.width, found.height]
}

describe('splitPane', () => {
  it('splits the pane it was dropped on, on that side', () => {
    const right = splitPane(alone('a'), 'a', 'b', 'right')!
    expect(rect(right, 'a')).toEqual([0, 0, 50, 100])
    expect(rect(right, 'b')).toEqual([50, 0, 50, 100])
    const below = splitPane(right, 'b', 'c', 'bottom')!
    expect(rect(below, 'b')).toEqual([50, 0, 50, 50])
    expect(rect(below, 'c')).toEqual([50, 50, 50, 50])
    expect(rect(below, 'a')).toEqual([0, 0, 50, 100])
    expect(leaves(splitPane(alone('a'), 'a', 'b', 'left')!)).toEqual(['b', 'a'])
    expect(leaves(splitPane(alone('a'), 'a', 'b', 'top')!)).toEqual(['b', 'a'])
  })

  it('moves a pane already on screen instead of showing it twice', () => {
    const two = splitPane(alone('a'), 'a', 'b', 'right')!
    const moved = splitPane(two, 'a', 'b', 'bottom')!
    expect(leaves(moved)).toEqual(['a', 'b'])
    expect(rect(moved, 'b')).toEqual([0, 50, 100, 50])
  })

  it('ignores a drop on itself and anything past six panes', () => {
    expect(splitPane(alone('a'), 'a', 'a', 'left')).toEqual(alone('a'))
    let node: SplitNode = alone('0')
    for (let i = 1; i < MAX_PANES; i++) node = splitPane(node, '0', String(i), 'right')!
    expect(leaves(node)).toHaveLength(6)
    expect(splitPane(node, '0', 'x', 'right')).toBe(node)
  })
})

describe('removePane and prune', () => {
  const three = splitPane(splitPane(alone('a'), 'a', 'b', 'right')!, 'b', 'c', 'bottom')!

  it('gives the space back to the sibling', () => {
    const two = removePane(three, 'b')!
    expect(rect(two, 'c')).toEqual([50, 0, 50, 100])
    expect(removePane(alone('a'), 'a')).toBeNull()
  })

  it('drops sessions that ended; a split of one is no split', () => {
    expect(leaves(prune(three, ['a', 'c'])!)).toEqual(['a', 'c'])
    expect(prune(three, ['c'])).toBeNull()
    expect(prune(null, ['a'])).toBeNull()
    expect(prune(three, ['a', 'b', 'c'])).toBe(three)
  })
})

describe('neighbor', () => {
  const three = splitPane(splitPane(alone('a'), 'a', 'b', 'right')!, 'b', 'c', 'bottom')!

  it('moves by where the panes are, and stays put at an edge', () => {
    expect(neighbor(three, 'a', 'right')).toBe('b')
    expect(neighbor(three, 'b', 'down')).toBe('c')
    expect(neighbor(three, 'c', 'left')).toBe('a')
    expect(neighbor(three, 'a', 'left')).toBe('a')
    expect(neighbor(three, 'b', 'up')).toBe('b')
  })
})

describe('edgeAt', () => {
  const box = { left: 100, top: 100, width: 200, height: 100 }

  it('picks the side the pointer is closest to', () => {
    expect(edgeAt(box, 110, 150)).toBe('left')
    expect(edgeAt(box, 290, 150)).toBe('right')
    expect(edgeAt(box, 200, 105)).toBe('top')
    expect(edgeAt(box, 200, 195)).toBe('bottom')
  })
})

describe('várias divisões', () => {
  const pair = (a: string, b: string): SplitNode => splitPane(alone(a), a, b, 'right')!
  const full = (): SplitNode => {
    let node = alone('f0')
    for (let i = 1; i < MAX_PANES; i++) node = splitPane(node, 'f0', `f${i}`, 'right')!
    return node
  }

  it('cria uma divisão nova sem mexer nas outras', () => {
    const a = pair('a', 'b')
    const { splits, full: isFull } = dropInto([a], 'c', 'd', 'right')
    expect(isFull).toBe(false)
    expect(splits[0]).toBe(a)
    expect(leaves(splits[1])).toEqual(['c', 'd'])
    expect(splitOf(splits, 'd')).toBe(splits[1])
    expect(splitOf(splits, 'x')).toBeNull()
  })

  it('move um painel de uma divisão para outra; a que fica com um some', () => {
    const { splits } = dropInto([pair('a', 'b'), pair('c', 'd')], 'd', 'b', 'right')
    expect(splits).toHaveLength(1)
    expect(leaves(splits[0])).toEqual(['c', 'd', 'b'])
    expect(detach(splits, 'c').map(leaves)).toEqual([['d', 'b']])
    expect(detach(detach(splits, 'c'), 'd')).toEqual([])
  })

  it('recusa o sétimo painel sem tirar nada da divisão de origem', () => {
    const splits = [pair('a', 'b'), full()]
    const result = dropInto(splits, 'f0', 'a', 'right')
    expect(result).toEqual({ splits, full: true })
    expect(result.splits).toBe(splits)
  })

  it('ignora soltar em si mesmo e reordena dentro de uma divisão cheia', () => {
    const splits = [full()]
    expect(dropInto(splits, 'f0', 'f0', 'left').splits).toBe(splits)
    const moved = dropInto(splits, 'f0', 'f5', 'bottom')
    expect(moved.full).toBe(false)
    expect(leaves(moved.splits[0])).toHaveLength(MAX_PANES)
  })

  it('tira as sessões mortas e as divisões com menos de dois', () => {
    const a = pair('a', 'b')
    const result = pruneAll([a, pair('c', 'd')], ['a', 'b', 'c'])
    expect(result).toHaveLength(1)
    expect(result[0]).toBe(a)
  })

  it('agrupa as abas na posição da primeira de cada divisão', () => {
    const items = ['a', 'b', 'c', 'd'].map((key) => ({ key }))
    expect(
      groupTabs(items, [pair('d', 'b')]).map((group) => group.map((item) => item.key))
    ).toEqual([['a'], ['b', 'd'], ['c']])
  })
})
