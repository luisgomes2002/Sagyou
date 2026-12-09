import { fireEvent, render, screen, type RenderResult } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { NotePanelDivider } from '../../components/NotePanelDivider'

type Setup = RenderResult & {
  onPreview: ReturnType<typeof vi.fn>
  onCommit: ReturnType<typeof vi.fn>
  separator: HTMLElement
}

function setup(fraction = 0.5): Setup {
  const onPreview = vi.fn()
  const onCommit = vi.fn()
  const view = render(
    <NotePanelDivider
      fraction={fraction}
      getArea={() => ({ left: 100, width: 1000 })}
      onPreview={onPreview}
      onCommit={onCommit}
    />
  )
  const separator = screen.getByRole('separator', { name: 'Redimensionar o painel da nota' })
  return { onPreview, onCommit, separator, ...view }
}

describe('NotePanelDivider', () => {
  it('é um separador vertical focável, com os limites em porcentagem', () => {
    const { separator } = setup(0.45)
    expect(separator).toHaveAttribute('aria-orientation', 'vertical')
    expect(separator).toHaveAttribute('aria-valuenow', '45')
    expect(separator).toHaveAttribute('aria-valuemin', '30')
    expect(separator).toHaveAttribute('aria-valuemax', '50')
    expect(separator).toHaveAttribute('tabindex', '0')
  })

  it('arrastar mostra a prévia durante o movimento e só confirma uma vez, ao soltar', () => {
    const { separator, onPreview, onCommit } = setup()

    fireEvent.mouseDown(separator, { button: 0, clientX: 600 })
    fireEvent.mouseMove(window, { clientX: 650 })
    expect(onPreview).toHaveBeenLastCalledWith(0.45)
    fireEvent.mouseMove(window, { clientX: 200 })
    expect(onPreview).toHaveBeenLastCalledWith(0.5)
    fireEvent.mouseMove(window, { clientX: 1050 })
    expect(onPreview).toHaveBeenLastCalledWith(0.3)
    expect(onCommit).not.toHaveBeenCalled()

    fireEvent.mouseUp(window)
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith(0.3)
  })

  it('depois de soltar, mover o mouse não muda mais nada', () => {
    const { separator, onPreview, onCommit } = setup()
    fireEvent.mouseDown(separator, { button: 0, clientX: 600 })
    fireEvent.mouseMove(window, { clientX: 500 })
    fireEvent.mouseUp(window)
    onPreview.mockClear()

    fireEvent.mouseMove(window, { clientX: 450 })
    fireEvent.mouseUp(window)
    expect(onPreview).not.toHaveBeenCalled()
    expect(onCommit).toHaveBeenCalledTimes(1)
  })

  it('um clique sem mover não grava nada', () => {
    const { separator, onCommit } = setup()
    fireEvent.mouseDown(separator, { button: 0, clientX: 600 })
    fireEvent.mouseUp(window)
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('só o botão esquerdo arrasta', () => {
    const { separator, onPreview } = setup()
    fireEvent.mouseDown(separator, { button: 2, clientX: 600 })
    fireEvent.mouseMove(window, { clientX: 500 })
    expect(onPreview).not.toHaveBeenCalled()
  })

  it('as setas mudam 0,05 por vez e confirmam na hora', () => {
    const { separator, onCommit } = setup(0.4)

    fireEvent.keyDown(separator, { key: 'ArrowLeft' })
    expect(onCommit).toHaveBeenLastCalledWith(0.45)
    fireEvent.keyDown(separator, { key: 'ArrowRight' })
    expect(onCommit).toHaveBeenLastCalledWith(0.35)
    expect(onCommit).toHaveBeenCalledTimes(2)
  })

  it('nos limites as setas não confirmam valores fora de 0,3–0,5', () => {
    const maximo = setup(0.5)
    fireEvent.keyDown(maximo.separator, { key: 'ArrowLeft' })
    expect(maximo.onCommit).not.toHaveBeenCalled()
    maximo.unmount()

    const minimo = setup(0.3)
    fireEvent.keyDown(minimo.separator, { key: 'ArrowRight' })
    expect(minimo.onCommit).not.toHaveBeenCalled()
  })

  it('desmontar no meio do arrasto remove os ouvintes', () => {
    const { separator, onPreview, unmount } = setup()
    fireEvent.mouseDown(separator, { button: 0, clientX: 600 })
    unmount()
    fireEvent.mouseMove(window, { clientX: 500 })
    expect(onPreview).not.toHaveBeenCalled()
  })
})
