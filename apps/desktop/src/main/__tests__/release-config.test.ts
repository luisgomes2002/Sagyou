// @vitest-environment node
import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

// The updater reads what these files publish; a release that ships without its
// manifests would leave every installed copy unable to find the next version.
const desktop = join(__dirname, '..', '..', '..')
const repo = join(desktop, '..', '..')
const read = (file: string): string => readFileSync(join(desktop, file), 'utf8')
const readRepo = (file: string): string => readFileSync(join(repo, file), 'utf8')

describe('configuração de release do atualizador', () => {
  const builder = read('electron-builder.yml')
  const workflow = readRepo('.github/workflows/release.yml')
  const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> }

  it('publica no GitHub do projeto, não na URL de exemplo', () => {
    expect(builder).toMatch(/provider:\s*github/)
    expect(builder).toMatch(/owner:\s*luisgomes2002/)
    expect(builder).toMatch(/repo:\s*Sagyou/)
    expect(builder).not.toContain('example.com')
  })

  it('mantém appId e productName, que definem a pasta de dados do usuário', () => {
    expect(builder).toMatch(/^appId: com\.sagyou\.app$/m)
    expect(builder).toMatch(/^productName: Sagyou$/m)
    expect(builder).not.toMatch(/deleteAppDataOnUninstall:\s*true/)
  })

  it('o .deb do Linux instala ícones nos tamanhos do tema hicolor', () => {
    // A single 1254x1254 icon went to hicolor/1254x1254/apps, a size the theme does
    // not know, so no menu, dock or tray found it. electron-builder installs one
    // file per <n>x<n>.png of the folder, under that size.
    expect(builder).toMatch(/^linux:[\s\S]*?^ {2}icon: build\/icons\s*$/m)
    for (const size of [16, 32, 48, 64, 128, 256, 512]) {
      const png = readFileSync(join(desktop, 'build', 'icons', `${size}x${size}.png`))
      expect(png.subarray(1, 4).toString('latin1'), `${size}x${size}.png`).toBe('PNG')
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], `${size}x${size}.png`).toEqual([
        size,
        size
      ])
    }
  })

  it('gera o zip do macOS com nome que o workflow encontra', () => {
    expect(builder).toMatch(/-\s*zip/)
    expect(builder).toContain('artifactName: ${name}-${version}-mac.${ext}')
  })

  it('anexa instaladores e manifestos e falha se faltar algum', () => {
    for (const file of [
      'latest.yml',
      'latest-mac.yml',
      'latest-linux.yml',
      '*.blockmap',
      'sagyou-*-mac.zip'
    ]) {
      expect(workflow).toContain(file)
    }
    expect(workflow).toContain('if-no-files-found: error')
    expect(workflow).toContain('fail_on_unmatched_files: true')
  })

  // Native modules and the MarkItDown runtime link against the build machine's
  // glibc: built on 26.04 they need 2.42 and the app does not start on older distros.
  it('compila o Linux na imagem mais antiga e barra binário que exija glibc acima de 2.35', () => {
    const start = workflow.indexOf('\n  build-linux:')
    const linux = workflow.slice(start, workflow.indexOf('\n  notes:'))
    expect(linux).toMatch(/runs-on: ubuntu-22\.04\r?$/m)
    expect(linux).toContain('max=2.35')
    expect(linux).toContain('find dist/linux-unpacked -type f')
  })

  it('confere que a tag e o package.json têm a mesma versão', () => {
    expect(workflow).toContain('TAG: ${{ inputs.tag || github.ref_name }}')
    expect(workflow).toContain('tag="${TAG#v}"')
    expect(workflow).toMatch(/require\('\.\/apps\/desktop\/package\.json'\)\.version/)
  })

  it('a versão do desktop é a mesma no package.json e no package-lock', () => {
    const version = (JSON.parse(read('package.json')) as { version: string }).version
    const lock = JSON.parse(readRepo('package-lock.json')) as {
      packages: Record<string, { version?: string }>
    }
    expect(lock.packages['apps/desktop'].version).toBe(version)
  })

  it('não deixa o electron-builder publicar sozinho', () => {
    for (const script of ['build:win', 'build:mac', 'build:linux']) {
      expect(pkg.scripts[script]).toContain('--publish never')
    }
    expect(workflow).toMatch(/electron-builder --linux AppImage deb --publish never/)
  })

  it('confere cada instalador e manifesto pelo nome, não só um glob', () => {
    for (const file of [
      'dist/sagyou-$v-setup.exe',
      'dist/sagyou-$v-setup.exe.blockmap',
      'dist/latest.yml',
      'dist/sagyou-$v-mac.zip',
      'dist/latest-mac.yml',
      'dist/sagyou-$v.AppImage',
      'dist/sagyou-$v.deb',
      'dist/latest-linux.yml'
    ]) {
      expect(workflow).toContain(file)
    }
    expect(workflow.match(/test -f "\$f"/g)?.length).toBe(3)
    const deb = builder.slice(builder.indexOf('\ndeb:'))
    expect(deb.split('\n').slice(0, 4).join('\n')).toContain(
      'artifactName: ${name}-${version}.${ext}'
    )
  })

  it('só o job de release escreve, sem token salvo no checkout e como rascunho', () => {
    expect(workflow).toMatch(/^permissions:\r?\n {2}contents: read\r?$/m)
    expect(workflow.match(/contents: write/g)?.length).toBe(1)
    const checkouts = workflow.match(/uses: actions\/checkout@/g)?.length ?? 0
    expect(workflow.match(/persist-credentials: false/g)?.length).toBe(checkouts)
    expect(workflow).toContain('draft: true')
  })

  it('fixa toda action por SHA', () => {
    for (const file of [
      'release.yml',
      'mobile-apk.yml',
      'auto-release.yml',
      'quality.yml',
      'rust.yml'
    ]) {
      // A local reusable workflow (uses: ./…) has no SHA: it is this commit.
      const uses = readRepo(`.github/workflows/${file}`).match(/uses: [^.\s]\S*/g) ?? []
      expect(uses.length).toBeGreaterThan(0)
      for (const use of uses) expect(use).toMatch(/@[0-9a-f]{40}$/)
    }
  })

  it('roda os builds à mão sem criar Release', () => {
    expect(workflow).toMatch(/^on:[\s\S]*workflow_dispatch:/m)
    const release = workflow.slice(workflow.indexOf('\n  release:'))
    expect(release.length).toBeGreaterThan(0)
    expect(release).toContain("if: inputs.tag != '' || startsWith(github.ref, 'refs/tags/')")
  })

  // @sagyou/core is TypeScript source: left external, the packaged app would
  // require() a .ts file that is not even in the package.
  it('empacota o @sagyou/core dentro do bundle do main e do preload', () => {
    const config = read('electron.vite.config.ts')
    const main = config.slice(config.indexOf('main:'), config.indexOf('preload:'))
    const preload = config.slice(config.indexOf('preload:'), config.indexOf('renderer:'))
    for (const section of [main, preload])
      expect(section).toMatch(/externalizeDeps:\s*\{\s*exclude:\s*\['@sagyou\/core'\]\s*\}/)
  })

  // The core is bundled but its own imports stay external, so the installer
  // must carry them as dependencies of the desktop or the app breaks on launch.
  it('leva no instalador cada dependência do @sagyou/core', () => {
    const core = JSON.parse(readRepo('packages/core/package.json')) as {
      dependencies: Record<string, string>
    }
    const desktop = JSON.parse(read('package.json')) as {
      dependencies: Record<string, string>
      devDependencies: Record<string, string>
    }
    for (const dep of Object.keys(core.dependencies))
      expect(desktop.dependencies[dep]).toBeDefined()
    expect(desktop.dependencies['@sagyou/core']).toBeUndefined()
    expect(desktop.devDependencies['@sagyou/core']).toBeDefined()
  })

  // The APK workflow handles the signing key: it must not be able to write to
  // the repository, keep a token in the checkout, or read any other secret.
  it('o workflow do APK só lê o repositório, os quatro secrets da assinatura e o do Firebase', () => {
    const apk = readRepo('.github/workflows/mobile-apk.yml')
    expect(apk).toMatch(/^permissions:\r?\n {2}contents: read\r?$/m)
    expect(apk.slice(0, apk.indexOf('\n  release:'))).not.toContain('contents: write')
    const checkouts = apk.match(/uses: actions\/checkout@/g)?.length ?? 0
    expect(checkouts).toBeGreaterThan(0)
    expect(apk.match(/persist-credentials: false/g)?.length).toBe(checkouts)
    const secrets = [...new Set((apk.match(/secrets\.[A-Z0-9_]+/g) ?? []).sort())]
    expect(secrets).toEqual([
      'secrets.ANDROID_KEYSTORE_BASE64',
      'secrets.ANDROID_KEYSTORE_PASSWORD',
      'secrets.ANDROID_KEY_ALIAS',
      'secrets.ANDROID_KEY_PASSWORD',
      'secrets.GOOGLE_SERVICES_JSON'
    ])
    for (const use of apk.match(/uses: \S+/g) ?? []) expect(use).toMatch(/@[0-9a-f]{40}$/)
  })

  // Push (Task 17 of controle-remoto-app): the Firebase file exists before
  // prebuild copies it, lives outside the repository, is never printed and is
  // removed with the keystore.
  it('o google-services.json sai do secret para um arquivo fora do repositório antes do prebuild', () => {
    const apk = readRepo('.github/workflows/mobile-apk.yml')
    const write = apk.indexOf('> "$RUNNER_TEMP/google-services.json"')
    const prebuild = apk.indexOf('expo prebuild')
    expect(write).toBeGreaterThan(0)
    expect(write).toBeLessThan(prebuild)
    expect(apk).toContain('GOOGLE_SERVICES_JSON=$RUNNER_TEMP/google-services.json')
    expect(apk).not.toMatch(/echo "\$GOOGLE_SERVICES_JSON_CONTENT"/)
    expect(apk).not.toMatch(/cat "?\$RUNNER_TEMP\/google-services\.json/)
    expect(apk).toMatch(/rm -f "\$RUNNER_TEMP\/sagyou\.jks" "\$RUNNER_TEMP\/google-services\.json"/)
  })

  // Security review: secrets in a protected environment, a pinned native
  // template, a validated Gradle wrapper, and the key decoded last.
  it('o APK usa ambiente protegido, template fixado e wrapper validado antes da chave', () => {
    const apk = readRepo('.github/workflows/mobile-apk.yml')
    expect(apk).toMatch(/^ {4}environment: mobile-release\r?$/m)
    expect(apk).toMatch(/--template expo-template-bare-minimum@\d+\.\d+\.\d+/)
    const validation = apk.indexOf('gradle/actions/wrapper-validation@')
    const prebuild = apk.indexOf('expo prebuild')
    const keystore = apk.indexOf('base64 -d')
    const gradle = apk.indexOf('./gradlew')
    expect(prebuild).toBeGreaterThan(0)
    expect(validation).toBeGreaterThan(prebuild)
    expect(keystore).toBeGreaterThan(validation)
    expect(gradle).toBeGreaterThan(keystore)
  })

  // The release job is the only one that can write, so it must not see the
  // signing key, the protected environment or a checkout of the code.
  it('o APK vira release rascunho só pela tag mobile-v*, num job separado que escreve', () => {
    const apk = readRepo('.github/workflows/mobile-apk.yml')
    expect(apk).toMatch(/^permissions:\r?\n {2}contents: read\r?$/m)
    expect(apk.match(/contents: write/g)?.length).toBe(1)
    const start = apk.indexOf('\n  release:')
    expect(start).toBeGreaterThan(0)
    const release = apk.slice(start)
    expect(release).toContain('contents: write')
    expect(release).toContain('needs: [apk, notes]')
    // Run by hand from a tag, github.ref is that tag too: only the push may release.
    expect(release).toContain(
      "if: inputs.tag != '' || (github.event_name == 'push' && startsWith(github.ref, 'refs/tags/mobile-v'))"
    )
    expect(release).toContain('gh release create "$TAG"')
    expect(release).toContain('--target "$GITHUB_SHA"')
    expect(release).toContain('--draft')
    expect(release).toContain('--latest=false')
    expect(release).toContain('--title "Sagyou Android $v"')
    expect(release).not.toContain('secrets.')
    expect(release).not.toContain('environment:')
    expect(release).not.toContain('actions/checkout')
  })

  // One repository, two apps: each release lists only its own app's pull requests.
  it('as notas de cada release vêm do script, só com as PRs do próprio app', () => {
    const desktopNotes = workflow.slice(
      workflow.indexOf('\n  notes:'),
      workflow.indexOf('\n  release:')
    )
    expect(desktopNotes).toContain(
      'node apps/desktop/scripts/release-notes.mjs "$TAG" "$GITHUB_REPOSITORY" "$GITHUB_SHA"'
    )
    expect(desktopNotes).toContain('fetch-depth: 0')
    expect(desktopNotes).not.toContain('contents: write')
    const desktopRelease = workflow.slice(workflow.indexOf('\n  release:'))
    expect(desktopRelease).toContain('needs: [build-windows, build-mac, build-linux, notes]')
    expect(desktopRelease).toContain('body_path: artifacts/release-notes/release-notes.md')
    expect(workflow).not.toContain('generate_release_notes')
    // The notes are the body, never an uploaded asset.
    expect(desktopRelease).not.toContain('artifacts/**/*')

    const apk = readRepo('.github/workflows/mobile-apk.yml')
    const apkNotes = apk.slice(apk.indexOf('\n  notes:'), apk.indexOf('\n  release:'))
    expect(apkNotes).toContain(
      'node apps/desktop/scripts/release-notes.mjs "$TAG" "$GITHUB_REPOSITORY" "$GITHUB_SHA"'
    )
    expect(apkNotes).toContain('fetch-depth: 0')
    expect(apkNotes).not.toContain('secrets.')
    expect(apkNotes).not.toContain('environment:')
    expect(apk.slice(apk.indexOf('\n  release:'))).toContain('--notes-file notes/release-notes.md')
  })

  it('a tag mobile-v* e a do desktop não disparam o workflow uma da outra', () => {
    const apk = readRepo('.github/workflows/mobile-apk.yml')
    const apkOn = apk.slice(apk.indexOf('\non:'), apk.indexOf('\npermissions:'))
    expect(apkOn).toContain('workflow_dispatch:')
    expect(apkOn.match(/^ {6}- '.*'\r?$/gm)?.map((t) => t.trim())).toEqual(["- 'mobile-v*'"])
    const deskOn = workflow.slice(workflow.indexOf('\non:'), workflow.indexOf('\npermissions:'))
    expect(deskOn).toContain('workflow_dispatch:')
    expect(deskOn.match(/^ {6}- '.*'\r?$/gm)?.map((t) => t.trim())).toEqual(["- 'v*.*.*'"])
  })

  it('o APK confere a tag contra o app.json antes de instalar dependências', () => {
    const apk = readRepo('.github/workflows/mobile-apk.yml')
    const check = apk.indexOf('não bate com a versão do app.json')
    expect(check).toBeGreaterThan(0)
    expect(check).toBeLessThan(apk.indexOf('npm ci'))
    const step = apk.slice(apk.lastIndexOf('- name: Tag matches app.json', check), check)
    expect(step).toContain("if: inputs.tag != '' || startsWith(github.ref, 'refs/tags/mobile-v')")
  })

  it('os builds do desktop não instalam o app do celular', () => {
    const builds = workflow.slice(workflow.indexOf('\n  build-windows:'))
    expect(builds).not.toMatch(/- run: npm ci\r?$/m)
    expect(
      builds.match(/npm ci -w sagyou -w @sagyou\/core --include-workspace-root/g)
    ).toHaveLength(3)
  })

  it('o Quality confere o tipo do Worker', () => {
    expect(readRepo('.github/workflows/quality.yml')).toContain(
      'npm run typecheck -w sagyou-sync-server'
    )
  })

  it('o Quality roda no push da main e da develop', () => {
    const quality = readRepo('.github/workflows/quality.yml')
    const push = quality.slice(quality.indexOf('\n  push:'), quality.indexOf('\npermissions:'))
    expect(push).toMatch(/^ {6}- main\r?$/m)
    expect(push).toMatch(/^ {6}- develop\r?$/m)
  })
})

// A tag created by GITHUB_TOKEN never starts another workflow, so the push to
// main calls the release workflows directly. The tag is created only by the
// release job, after every build passed.
describe('release automático quando a versão nova chega na main', () => {
  const auto = readRepo('.github/workflows/auto-release.yml')
  const desktopWf = readRepo('.github/workflows/release.yml')
  const apk = readRepo('.github/workflows/mobile-apk.yml')
  const job = (text: string, name: string): string => {
    const start = text.indexOf(`\n  ${name}:`)
    expect(start).toBeGreaterThan(0)
    const next = text.slice(start + 1).search(/\n {2}[a-z][\w-]*:/)
    return next < 0 ? text.slice(start) : text.slice(start, start + 1 + next)
  }

  it('dispara só pelo push na main', () => {
    const on = auto.slice(auto.indexOf('\non:'), auto.indexOf('\npermissions:'))
    expect(on).toMatch(/^ {2}push:\r?\n {4}branches:\r?\n {6}- main\r?$/m)
    expect(on.match(/^ {6}- /gm)).toHaveLength(1)
    expect(auto).not.toContain('pull_request')
    expect(auto).not.toContain('workflow_dispatch')
    expect(auto).toMatch(/^permissions:\r?\n {2}contents: read\r?$/m)
  })

  it('detecta com o histórico e as tags, lendo só os Releases publicados', () => {
    const detect = job(auto, 'detect')
    expect(detect).toContain('fetch-depth: 0')
    expect(detect).toContain('persist-credentials: false')
    expect(detect).toContain('--exclude-drafts')
    expect(detect).toContain('GH_TOKEN: ${{ github.token }}')
    expect(detect).toContain('node apps/desktop/scripts/release-detect.mjs')
    expect(detect).not.toContain('contents: write')
  })

  it('chama cada workflow de release só quando o app tem versão nova, com fila por app', () => {
    for (const [app, file] of [
      ['desktop', 'release.yml'],
      ['mobile', 'mobile-apk.yml']
    ]) {
      const call = job(auto, app)
      expect(call).toContain(`uses: ./.github/workflows/${file}`)
      expect(call).toContain(`if: needs.detect.outputs.${app} != ''`)
      expect(call).toContain(`tag: \${{ needs.detect.outputs.${app} }}`)
      expect(call).toContain(`group: auto-release-${app}`)
      expect(call).toContain('cancel-in-progress: false')
      expect(call).toContain('contents: write')
    }
    // The signing secrets live in the mobile-release environment: nothing is passed on.
    expect(auto).not.toContain('secrets:')
  })

  it('os workflows de release aceitam ser chamados com a tag', () => {
    for (const text of [desktopWf, apk]) {
      const on = text.slice(text.indexOf('\non:'), text.indexOf('\npermissions:'))
      expect(on).toMatch(/workflow_call:\r?\n {4}inputs:\r?\n {6}tag:/)
      expect(text).toContain('TAG: ${{ inputs.tag || github.ref_name }}')
    }
  })

  it('cria a tag só no job de release, depois dos builds, e não repete um Release que existe', () => {
    for (const text of [desktopWf, apk]) {
      const release = job(text, 'release')
      const step = release.indexOf('- name: Tag at the merged commit')
      expect(step).toBeGreaterThan(0)
      const tagStep = release.slice(step, release.indexOf('\n      - ', step + 1))
      expect(tagStep).toContain("if: inputs.tag != ''")
      expect(tagStep).toContain('gh release view "$TAG"')
      expect(tagStep).toContain('outro run já lançou esta versão.')
      // A tag on another commit with no Release was not made by a run of ours:
      // fail instead of drafting this build over someone else's code.
      expect(tagStep).toContain('if [ "$sha" != "$GITHUB_SHA" ]')
      expect(tagStep).toContain('aponta para outro commit')
      // An annotated tag points at a tag object: compare the commit behind it.
      expect(tagStep).toContain('git/tags/')
      // A re-run of the same merge redoes an unfinished draft, never a published Release.
      expect(tagStep).toContain('gh release delete "$TAG"')
      expect(tagStep).toContain('--json isDraft')
      expect(tagStep).toContain('git/refs" -f ref="refs/tags/$TAG" -f sha="$GITHUB_SHA"')
      expect(tagStep).toContain('$GITHUB_STEP_SUMMARY')
      const publish = release.search(/softprops\/action-gh-release@|gh release create "\$TAG"/)
      expect(publish).toBeGreaterThan(step)
      const publishStep = release.slice(release.lastIndexOf('\n      - ', publish), publish)
      expect(publishStep).toContain("if: steps.tag.outputs.skip != 'true'")
    }
    expect(job(desktopWf, 'release')).toContain('target_commitish: ${{ github.sha }}')
    expect(job(desktopWf, 'release')).toContain('tag_name: ${{ env.TAG }}')
  })
})
