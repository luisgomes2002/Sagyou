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
  children
}: {
  text: string
  /** The wrapper takes the field's place in the layout. */
  className?: string
  children: ReactElement<{ 'aria-describedby'?: string }>
}): React.JSX.Element {
  const id = useId()
  const [focused, setFocused] = useState(false)
  return (
    <span
      className={`relative flex ${className}`}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
    >
      {cloneElement(children, {
        'aria-describedby':
          [children.props['aria-describedby'], focused ? id : undefined]
            .filter(Boolean)
            .join(' ') || undefined
      })}
      {focused && (
        <span
          id={id}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-full z-30 mt-1 whitespace-nowrap rounded border border-[#2b2b31] bg-[#16161a] px-1.5 py-0.5 text-left text-[10px] font-normal normal-case tracking-normal text-[#8a8a92]"
        >
          {text}
        </span>
      )}
    </span>
  )
}
