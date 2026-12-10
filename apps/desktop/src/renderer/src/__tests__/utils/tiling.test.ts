import { describe, expect, it } from 'vitest'
import {
  MAX_PANES,
  edgeAt,
  leaves,
  neighbor,
  paneRects,
  prune,
  removePane,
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
