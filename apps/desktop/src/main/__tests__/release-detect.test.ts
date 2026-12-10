// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { decideRelease } from '../../../scripts/release-detect.mjs'

const DESKTOP = 'apps/desktop/package.json'
const MOBILE = 'apps/mobile/app.json'

// A push to main releases each app whose version has no tag yet. Old
// experiment tags (v2.0.0…v3.4.1) have no Release and must not count.
describe('o que lançar quando a versão chega na main', () => {
  it('lança a versão nova do desktop, ignorando tags de experimento sem Release', () => {
    expect(
      decideRelease({
        app: 'desktop',
        version: '1.19.0',
        file: DESKTOP,
        tags: ['v1.18.0', 'v3.4.1', 'mobile-v0.10.1'],
        releasedTags: ['v1.18.0', 'mobile-v0.10.1']
      })
    ).toEqual({
      action: 'release',
      tag: 'v1.19.0',
      message: 'Desktop 1.19.0: lançando v1.19.0.'
    })
  })

  it('não lança o que já tem tag', () => {
    expect(
      decideRelease({
        app: 'desktop',
        version: '1.18.0',
        file: DESKTOP,
        tags: ['v1.18.0'],
        releasedTags: ['v1.18.0']
      })
    ).toEqual({ action: 'none', message: 'Desktop 1.18.0 já tem a tag v1.18.0: nada a lançar.' })
  })

  it('falha com versão menor que a última publicada, mesmo que ela tenha tag', () => {
    expect(
      decideRelease({
        app: 'desktop',
        version: '1.17.0',
        file: DESKTOP,
        tags: ['v1.17.0', 'v1.18.0'],
        releasedTags: ['v1.17.0', 'v1.18.0']
      })
    ).toEqual({
      action: 'error',
      message:
        'A versão do desktop (1.17.0) é menor que a última publicada (v1.18.0). Suba a versão no PR de release.'
    })
  })

  it('lança a primeira versão de um app sem nada publicado', () => {
    expect(
      decideRelease({
        app: 'desktop',
        version: '1.19.0',
        file: DESKTOP,
        tags: [],
        releasedTags: []
      })
    ).toMatchObject({ action: 'release', tag: 'v1.19.0' })
  })

  it('o celular só se compara às próprias tags', () => {
    expect(
      decideRelease({
        app: 'mobile',
        version: '0.11.0',
        file: MOBILE,
        tags: ['mobile-v0.10.1', 'v9.0.0'],
        releasedTags: ['mobile-v0.10.1', 'v9.0.0']
      })
    ).toEqual({
      action: 'release',
      tag: 'mobile-v0.11.0',
      message: 'Celular 0.11.0: lançando mobile-v0.11.0.'
    })
    expect(
      decideRelease({
        app: 'mobile',
        version: '0.10.1',
        file: MOBILE,
        tags: ['mobile-v0.10.1'],
        releasedTags: ['mobile-v0.10.1']
      })
    ).toEqual({
      action: 'none',
      message: 'Celular 0.10.1 já tem a tag mobile-v0.10.1: nada a lançar.'
    })
    expect(
      decideRelease({
        app: 'mobile',
        version: '0.9.0',
        file: MOBILE,
        tags: ['mobile-v0.9.0', 'mobile-v0.10.1'],
        releasedTags: ['mobile-v0.9.0', 'mobile-v0.10.1']
      })
    ).toEqual({
      action: 'error',
      message:
        'A versão do celular (0.9.0) é menor que a última publicada (mobile-v0.10.1). Suba a versão no PR de release.'
    })
  })

  it('recusa versão fora do padrão X.Y.Z', () => {
    expect(
      decideRelease({ app: 'desktop', version: '1.2', file: DESKTOP, tags: [], releasedTags: [] })
    ).toEqual({
      action: 'error',
      message: 'Versão fora do padrão X.Y.Z em apps/desktop/package.json: 1.2.'
    })
    expect(
      decideRelease({ app: 'mobile', version: '01.2.3', file: MOBILE, tags: [], releasedTags: [] })
    ).toEqual({
      action: 'error',
      message: 'Versão fora do padrão X.Y.Z em apps/mobile/app.json: 01.2.3.'
    })
  })

  it('uma versão igual a uma tag de experimento só avisa que já tem a tag', () => {
    expect(
      decideRelease({
        app: 'desktop',
        version: '2.0.1',
        file: DESKTOP,
        tags: ['v1.18.0', 'v2.0.1'],
        releasedTags: ['v1.18.0']
      })
    ).toEqual({ action: 'none', message: 'Desktop 2.0.1 já tem a tag v2.0.1: nada a lançar.' })
  })
})
