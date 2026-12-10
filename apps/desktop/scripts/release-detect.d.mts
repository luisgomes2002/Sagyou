import type { ReleaseApp } from './release-notes.mjs'
export type ReleaseDecision =
  | { action: 'release'; tag: string; message: string }
  | { action: 'none'; message: string }
  | { action: 'error'; message: string }
export function decideRelease(input: {
  app: ReleaseApp
  version: string
  file: string
  tags: string[]
  releasedTags: string[]
}): ReleaseDecision
