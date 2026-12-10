// How several terminals share the screen (spec docs/specs/2026-12-09-terminal-fleet.md),
// like a tiling window manager: the space divides itself as sessions come and go.

export const MAX_PANES = 6

export interface Tile {
  column: number
  row: number
  rowSpan: 1 | 2
}

const tile = (column: number, row: number, rowSpan: 1 | 2 = 1): Tile => ({ column, row, rowSpan })

const LAYOUTS: { columns: number; rows: number; tiles: Tile[] }[] = [
  { columns: 1, rows: 1, tiles: [tile(1, 1)] },
  { columns: 2, rows: 1, tiles: [tile(1, 1), tile(2, 1)] },
  { columns: 2, rows: 2, tiles: [tile(1, 1, 2), tile(2, 1), tile(2, 2)] },
  { columns: 2, rows: 2, tiles: [tile(1, 1), tile(2, 1), tile(1, 2), tile(2, 2)] },
  { columns: 3, rows: 2, tiles: [tile(1, 1, 2), tile(2, 1), tile(3, 1), tile(2, 2), tile(3, 2)] },
  {
    columns: 3,
    rows: 2,
    tiles: [tile(1, 1), tile(2, 1), tile(3, 1), tile(1, 2), tile(2, 2), tile(3, 2)]
  }
]

export function tileLayout(count: number): { columns: number; rows: number; tiles: Tile[] } {
  return LAYOUTS[Math.min(Math.max(count, 1), MAX_PANES) - 1]
}

/**
 * Which sessions are on screen. Up to six, all of them. Past that, the ones
 * already there stay put and a newly active one takes the last active's place.
 */
export function visiblePanes(
  keys: string[],
  active: string,
  previous: string[],
  previousActive?: string
): string[] {
  if (keys.length <= MAX_PANES) return keys
  const shown = previous.filter((key) => keys.includes(key))
  for (const key of keys) {
    if (shown.length >= MAX_PANES) break
    if (!shown.includes(key)) shown.push(key)
  }
  if (keys.includes(active) && !shown.includes(active)) {
    const replaced = previousActive ? shown.indexOf(previousActive) : -1
    shown[replaced >= 0 ? replaced : MAX_PANES - 1] = active
  }
  return shown
}

export type Direction = 'left' | 'right' | 'up' | 'down'

const covers = (candidate: Tile, row: number): boolean =>
  row >= candidate.row && row < candidate.row + candidate.rowSpan

/** The pane next to `from` in that direction, or `from` itself at an edge. */
export function neighbor(tiles: Tile[], from: number, direction: Direction): number {
  const here = tiles[from]
  if (!here) return 0
  const column = here.column + (direction === 'left' ? -1 : direction === 'right' ? 1 : 0)
  const row =
    direction === 'up' ? here.row - 1 : direction === 'down' ? here.row + here.rowSpan : here.row
  const found = tiles.findIndex(
    (candidate) => candidate.column === column && covers(candidate, row)
  )
  return found >= 0 ? found : from
}
