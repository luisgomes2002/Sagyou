/**
 * Edits an editor still holds in a local draft (the note panel waits 1.5 s
 * after the last keystroke before writing to the store). Every store save runs
 * them first, so locking, closing the app and the MCP flush never lose text
 * that was typed but not written yet.
 *
 * Outside React and the store on purpose, like lockState: it must not be persisted.
 */
const pending = new Set<() => void>()

/** Registers a function that writes the draft to the store; returns its removal. */
export function registerPendingEdit(flush: () => void): () => void {
  pending.add(flush)
  return () => {
    pending.delete(flush)
  }
}

export function flushPendingEdits(): void {
  for (const flush of [...pending]) {
    try {
      flush()
    } catch {
      // One failing draft must not keep the others, or the save itself, from running.
    }
  }
}
