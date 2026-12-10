// Terminals side by side (spec docs/specs/2026-12-09-terminal-fleet.md): the user
// drags a session onto one side of a pane and that pane splits there. Nothing
// divides the screen by itself.

export const MAX_PANES = 6

export type Edge = 'left' | 'right' | 'top' | 'bottom'
export type Direction = 'left' | 'right' | 'up' | 'down'

export type SplitNode =
  | { key: string }
  | { direction: 'row' | 'column'; children: [SplitNode, SplitNode] }

/** Position of a pane as percentages of the area. */
export interface PaneRect {
  key: string
  x: number
  y: number
  width: number
  height: number
}

export function leaves(node: SplitNode): string[] {
  return 'key' in node ? [node.key] : node.children.flatMap(leaves)
}

/** Without that pane, its sibling taking the room. Null when nothing is left. */
export function removePane(node: SplitNode, key: string): SplitNode | null {
  if ('key' in node) return node.key === key ? null : node
  const [first, second] = node.children.map((child) => removePane(child, key))
  if (!first) return second
  if (!second) return first
  return first === node.children[0] && second === node.children[1]
    ? node
    : { ...node, children: [first, second] }
}

/** Puts `moved` on that side of the `target` pane. A pane already there is moved. */
export function splitPane(
  node: SplitNode,
  target: string,
  moved: string,
  edge: Edge
): SplitNode | null {
  if (target === moved) return node
  if (!leaves(node).includes(moved) && leaves(node).length >= MAX_PANES) return node
  const without = removePane(node, moved)
  if (!without) return node
  const before = edge === 'left' || edge === 'top'
  const split = (current: SplitNode): SplitNode => {
    if (!('key' in current))
      return { ...current, children: [split(current.children[0]), split(current.children[1])] }
    if (current.key !== target) return current
    const added = { key: moved }
    return {
      direction: edge === 'left' || edge === 'right' ? 'row' : 'column',
      children: before ? [added, current] : [current, added]
    }
  }
  return split(without)
}

/** Drops the sessions that are gone. A split with a single pane left is no split. */
export function prune(node: SplitNode | null, keys: string[]): SplitNode | null {
  if (!node) return null
  let result: SplitNode | null = node
  for (const key of leaves(node))
    if (!keys.includes(key) && result) result = removePane(result, key)
  return result && leaves(result).length > 1 ? result : null
}

// Several splits at once (spec docs/specs/2026-12-10-divisoes-terminais.md): a
// session is in at most one, and a split that is not touched keeps its identity.

export function splitOf(splits: SplitNode[], key: string): SplitNode | null {
  return splits.find((split) => leaves(split).includes(key)) ?? null
}

/** Takes that session out of its split. */
export function detach(splits: SplitNode[], key: string): SplitNode[] {
  return splits.flatMap((split) => {
    const rest = removePane(split, key)
    if (rest === split) return [split]
    return rest && leaves(rest).length > 1 ? [rest] : []
  })
}

export function pruneAll(splits: SplitNode[], keys: string[]): SplitNode[] {
  return splits.flatMap((split) => prune(split, keys) ?? [])
}

/** `moved` dropped on that side of `target`, which may be alone on screen. */
export function dropInto(
  splits: SplitNode[],
  target: string,
  moved: string,
  edge: Edge
): { splits: SplitNode[]; full: boolean } {
  const current = splitOf(splits, target)
  const next = splitPane(current ?? { key: target }, target, moved, edge)
  if (!next || leaves(next).length < 2) return { splits, full: false }
  // splitPane leaves a full split as it was.
  if (!leaves(next).includes(moved)) return { splits, full: true }
  if (target === moved) return { splits, full: false }
  const others = splits.filter((split) => split !== current)
  const index = current ? splits.indexOf(current) : splits.length
  const before = detach(others.slice(0, index), moved)
  const after = detach(others.slice(index), moved)
  return { splits: [...before, next, ...after], full: false }
}

/** The tabs in the order shown: those of a split together, where its first one was. */
export function groupTabs<T extends { key: string }>(items: T[], splits: SplitNode[]): T[][] {
  const shown = new Set<string>()
  return items.flatMap((item) => {
    if (shown.has(item.key)) return []
    const split = splitOf(splits, item.key)
    const group = split ? items.filter((other) => leaves(split).includes(other.key)) : [item]
    group.forEach((member) => shown.add(member.key))
    return [group]
  })
}

export function paneRects(node: SplitNode, x = 0, y = 0, width = 100, height = 100): PaneRect[] {
  if ('key' in node) return [{ key: node.key, x, y, width, height }]
  const [first, second] = node.children
  return node.direction === 'row'
    ? [
        ...paneRects(first, x, y, width / 2, height),
        ...paneRects(second, x + width / 2, y, width / 2, height)
      ]
    : [
        ...paneRects(first, x, y, width, height / 2),
        ...paneRects(second, x, y + height / 2, width, height / 2)
      ]
}

/** The pane next to `from` in that direction, or `from` itself at an edge. */
export function neighbor(node: SplitNode, from: string, direction: Direction): string {
  const rects = paneRects(node)
  const here = rects.find((rect) => rect.key === from)
  if (!here) return from
  const horizontal = direction === 'left' || direction === 'right'
  // A point just past that side of the pane, level with its top or left corner.
  const x =
    direction === 'left' ? here.x - 0.1 : direction === 'right' ? here.x + here.width + 0.1 : here.x
  const y =
    direction === 'up' ? here.y - 0.1 : direction === 'down' ? here.y + here.height + 0.1 : here.y
  const inside = (start: number, size: number, point: number): boolean =>
    point >= start && point < start + size
  const found = rects.find(
    (rect) =>
      inside(rect.x, rect.width, horizontal ? x : x + 0.1) &&
      inside(rect.y, rect.height, horizontal ? y + 0.1 : y)
  )
  return found?.key ?? from
}

/** The side of a box the pointer is closest to, relative to its size. */
export function edgeAt(
  box: { left: number; top: number; width: number; height: number },
  x: number,
  y: number
): Edge {
  const across = (x - box.left) / (box.width || 1)
  const down = (y - box.top) / (box.height || 1)
  const distances: [Edge, number][] = [
    ['left', across],
    ['right', 1 - across],
    ['top', down],
    ['bottom', 1 - down]
  ]
  return distances.reduce((best, next) => (next[1] < best[1] ? next : best))[0]
}
