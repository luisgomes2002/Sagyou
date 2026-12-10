import { useEffect, useRef } from 'react'
import type { FeatureId } from '@sagyou/core/types'
import { isViewEnabled, type AppView } from '../navigation'
import { viewShortcut } from '../utils/shortcuts'

/**
 * `Ctrl+number` goes to a screen, like clicking it in the sidebar. Nothing while
 * locked or with a dialog open; while closing, CloseLifecycle eats every key.
 */
export function useViewShortcuts(options: {
  unlocked: boolean
  features: FeatureId[]
  current: AppView
  onView: (view: AppView) => void
}): void {
  const latest = useRef(options)
  useEffect(() => {
    latest.current = options
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const view = viewShortcut(event)
      if (!view) return
      event.preventDefault()
      const { unlocked, features, current, onView } = latest.current
      // Already there: the cursor stays where it is, such as in a terminal.
      if (!unlocked || view === current || !isViewEnabled(view, features)) return
      if (document.querySelector('[aria-modal="true"]')) return
      // A field that saves on blur saves before its screen goes away.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      onView(view)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
