import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ALL_FEATURE_IDS } from '@sagyou/core/types'
import type { FeatureId } from '@sagyou/core/types'
import { useViewShortcuts } from '../../hooks/useViewShortcuts'
import type { AppView } from '../../navigation'

function Probe(props: {
  unlocked?: boolean
  features?: FeatureId[]
  onView: (view: AppView) => void
  onBlur?: () => void
  current?: AppView
  dialog?: boolean
}): React.JSX.Element {
  useViewShortcuts({
    unlocked: props.unlocked ?? true,
    features: props.features ?? ALL_FEATURE_IDS,
    current: props.current ?? 'home',
    onView: props.onView
  })
  return (
    <>
      <input aria-label="campo" onBlur={props.onBlur} />
      {props.dialog && <div role="dialog" aria-modal="true" />}
    </>
  )
}

const press = (): boolean => fireEvent.keyDown(window, { code: 'Digit3', ctrlKey: true })

describe('useViewShortcuts', () => {
  it('Ctrl+3 abre o Financeiro, salvando antes o campo com foco', () => {
    const order: string[] = []
    render(
      <Probe onView={(view) => order.push(view)} onBlur={() => order.push('blur')} />
    )
    screen.getByLabelText('campo').focus()
    press()
    expect(order).toEqual(['blur', 'financial'])
  })

  it.each([
    ['área desligada', { features: ALL_FEATURE_IDS.filter((id) => id !== 'financial') }],
    ['app bloqueado', { unlocked: false }],
    ['diálogo aberto', { dialog: true }],
    ['a própria tela', { current: 'financial' as const }]
  ])('não faz nada com %s', (_name, props) => {
    const onView = vi.fn()
    render(<Probe onView={onView} {...props} />)
    press()
    expect(onView).not.toHaveBeenCalled()
  })
})
