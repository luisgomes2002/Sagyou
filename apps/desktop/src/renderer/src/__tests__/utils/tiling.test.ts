import { describe, expect, it } from 'vitest'
import { MAX_PANES, neighbor, tileLayout, visiblePanes } from '../../components/ai/fleet/tiling'

const tiles = (count: number): [number, number, number][] =>
  tileLayout(count).tiles.map((tile) => [tile.column, tile.row, tile.rowSpan])

describe('tileLayout', () => {
  it('one pane takes everything, two sit side by side', () => {
    expect(tileLayout(1)).toMatchObject({ columns: 1, rows: 1 })
    expect(tileLayout(2)).toMatchObject({ columns: 2, rows: 1 })
    expect(tiles(2)).toEqual([
      [1, 1, 1],
      [2, 1, 1]
    ])
  })

  it('three: a tall one on the left and two stacked', () => {
    expect(tileLayout(3)).toMatchObject({ columns: 2, rows: 2 })
    expect(tiles(3)).toEqual([
      [1, 1, 2],
      [2, 1, 1],
      [2, 2, 1]
    ])
  })

  it('four in quarters, five and six in three columns', () => {
    expect(tileLayout(4)).toMatchObject({ columns: 2, rows: 2 })
    expect(tileLayout(5)).toMatchObject({ columns: 3, rows: 2 })
    expect(tiles(5)[0]).toEqual([1, 1, 2])
    expect(tiles(5)).toHaveLength(5)
    expect(tileLayout(6)).toMatchObject({ columns: 3, rows: 2 })
    expect(tiles(6).every(([, , span]) => span === 1)).toBe(true)
  })
})

describe('visiblePanes', () => {
  const keys = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']

  it('shows every session up to six', () => {
    expect(MAX_PANES).toBe(6)
    expect(visiblePanes(keys.slice(0, 4), 'a', [])).toEqual(['a', 'b', 'c', 'd'])
  })

  it('past six, a clicked one takes the place of the last active', () => {
    const first = visiblePanes(keys, 'a', [])
    expect(first).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
    expect(visiblePanes(keys, 'g', first, 'c')).toEqual(['a', 'b', 'g', 'd', 'e', 'f'])
  })

  it('keeps an active session visible even on the first look', () => {
    expect(visiblePanes(keys, 'h', [])).toEqual(['a', 'b', 'c', 'd', 'e', 'h'])
  })

  it('refills the space of a session that ended', () => {
    const before = ['a', 'b', 'g', 'd', 'e', 'f']
    expect(
      visiblePanes(
        keys.filter((key) => key !== 'b'),
        'a',
        before
      )
    ).toEqual(['a', 'g', 'd', 'e', 'f', 'c'])
  })
})

describe('neighbor', () => {
  it('moves by position and stays put at an edge', () => {
    const three = tileLayout(3).tiles
    expect(neighbor(three, 0, 'right')).toBe(1)
    expect(neighbor(three, 1, 'down')).toBe(2)
    expect(neighbor(three, 2, 'left')).toBe(0)
    expect(neighbor(three, 0, 'left')).toBe(0)
    expect(neighbor(three, 1, 'up')).toBe(1)
    expect(neighbor(tileLayout(6).tiles, 4, 'up')).toBe(1)
  })
})
