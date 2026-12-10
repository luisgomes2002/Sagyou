// Where a shortcut is shown, next to what it works on (spec
// docs/specs/2026-12-10-atalhos-teclado.md): a neutral badge for buttons and a
// small line for a field, only while it has the cursor.
import { cloneElement, useId, useState } from 'react'
import type { ReactElement } from 'react'

export function Kbd({
  keys,
  className = ''
}: {
  keys: string
  className?: string
}): React.JSX.Element {
  // Decoration: screen readers get the key from `aria-keyshortcuts`.
  return (
    <kbd
      aria-hidden="true"
      className={`shrink-0 whitespace-nowrap rounded border border-[#2b2b31] bg-[#16161a] px-1 font-sans text-[10px] font-normal text-[#8a8a92] ${className}`}
    >
      {keys}
    </kbd>
  )
}

/** Wraps one field. The line floats under it, so nothing moves. */
export function FieldHint({
  text,
  className = '',
  keyboardOnly = false,
  off = false,
  end = false,
  children
}: {
  text: string
  /** Only when the focus came from the keyboard, not from a mouse press. */
  keyboardOnly?: boolean
  /** Something else needs the room under the field, such as an error. */
  off?: boolean
  /** Lines the hint up with the right side, for a field near that edge. */
  end?: boolean
  /** The wrapper takes the field's place in the layout. */
  className?: string
  children: ReactElement<{ 'aria-describedby'?: string }>
}): React.JSX.Element {
  const id = useId()
  const [focused, setFocused] = useState(false)
  return (
    <span
      className={`relative flex [&>:first-child]:min-w-0 ${className}`}
      onFocus={(event) => setFocused(!keyboardOnly || event.target.matches(':focus-visible'))}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
    >
      {cloneElement(children, {
        'aria-describedby':
          [children.props['aria-describedby'], focused && !off ? id : undefined]
            .filter(Boolean)
            .join(' ') || undefined
      })}
      {focused && !off && (
        <span
          id={id}
          aria-hidden="true"
          className={`pointer-events-none absolute ${end ? 'right-0' : 'left-0'} top-full z-30 mt-1 whitespace-nowrap rounded border border-[#2b2b31] bg-[#16161a] px-1.5 py-0.5 text-left text-[10px] font-normal normal-case tracking-normal text-[#8a8a92]`}
        >
          {text}
        </span>
      )}
    </span>
  )
}
