// What a push to main releases (spec docs/specs/2026-12-10-develop-e-release-automatico.md).
// Each app whose version has no tag yet gets one: vX.Y.Z for the desktop
// (apps/desktop/package.json), mobile-vX.Y.Z for the Android app
// (apps/mobile/app.json). A version below the last PUBLISHED one fails: old
// experiment tags (v2.0.0…v2.0.5, v3.4.1) have no Release and do not count,
// as the updaters ignore them too.
//
//   node apps/desktop/scripts/release-detect.mjs <file with published tags, one per line>
//
// Writes desktop=<tag or empty> and mobile=<tag or empty> to $GITHUB_OUTPUT,
// one line per app to $GITHUB_STEP_SUMMARY and stdout, and exits 1 when an
// app's version is wrong (after writing both lines: nothing is released).
import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { tagInfo } from './release-notes.mjs'

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

const LABEL = { desktop: 'Desktop', mobile: 'Celular' }
const NAME = { desktop: 'do desktop', mobile: 'do celular' }
const PREFIX = { desktop: 'v', mobile: 'mobile-v' }

function compare(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]
  return 0
}

/** The highest published tag of this app, or null. */
function lastPublished(app, releasedTags) {
  let best = null
  for (const tag of releasedTags) {
    const info = tagInfo(tag)
    if (!info || info.app !== app) continue
    if (!best || compare(info.version, best.version) > 0) best = { tag, version: info.version }
  }
  return best
}

/**
 * Order: format, then below the last published (an old version that has a
 * tag must fail loudly, not pass quietly), then an existing tag, then release.
 */
export function decideRelease({ app, version, file, tags, releasedTags }) {
  const match = SEMVER.exec(version)
  if (!match) {
    return { action: 'error', message: `Versão fora do padrão X.Y.Z em ${file}: ${version}.` }
  }
  const parts = [Number(match[1]), Number(match[2]), Number(match[3])]
  const last = lastPublished(app, releasedTags)
  if (last && compare(parts, last.version) < 0) {
    return {
      action: 'error',
      message: `A versão ${NAME[app]} (${version}) é menor que a última publicada (${last.tag}). Suba a versão no PR de release.`
    }
  }
  const tag = `${PREFIX[app]}${version}`
  if (tags.includes(tag)) {
    return {
      action: 'none',
      message: `${LABEL[app]} ${version} já tem a tag ${tag}: nada a lançar.`
    }
  }
  return { action: 'release', tag, message: `${LABEL[app]} ${version}: lançando ${tag}.` }
}

const lines = (text) =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [releasedFile] = process.argv.slice(2)
  if (!releasedFile) {
    console.error('Uso: node release-detect.mjs <arquivo com as tags publicadas>')
    process.exit(1)
  }
  const tags = lines(execFileSync('git', ['tag', '--list'], { encoding: 'utf8' }))
  const releasedTags = lines(readFileSync(releasedFile, 'utf8'))
  const apps = [
    {
      app: 'desktop',
      file: 'apps/desktop/package.json',
      version: JSON.parse(readFileSync('apps/desktop/package.json', 'utf8')).version
    },
    {
      app: 'mobile',
      file: 'apps/mobile/app.json',
      version: JSON.parse(readFileSync('apps/mobile/app.json', 'utf8')).expo.version
    }
  ]
  let failed = false
  for (const { app, file, version } of apps) {
    const result = decideRelease({ app, version: String(version), file, tags, releasedTags })
    if (result.action === 'error') failed = true
    console.log(result.message)
    if (process.env.GITHUB_STEP_SUMMARY)
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ${result.message}\n`)
    if (process.env.GITHUB_OUTPUT) {
      const tag = result.action === 'release' ? result.tag : ''
      appendFileSync(process.env.GITHUB_OUTPUT, `${app}=${tag}\n`)
    }
  }
  if (failed) {
    // Both apps come in the same release PR: fix them together, release nothing now.
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'desktop=\nmobile=\n')
    process.exit(1)
  }
}
