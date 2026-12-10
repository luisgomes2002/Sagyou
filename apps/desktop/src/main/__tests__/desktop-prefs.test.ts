// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  defaultDesktopPrefs,
  desktopPrefsFileName,
  loadDesktopPrefs,
  saveDesktopPrefs,
  terminalBackgrounds,
  usableBackground
} from '../modules/desktop/desktop-prefs'

const NEW_DEFAULTS = {
  fleetHidden: { sidebar: false, tabs: false, details: false },
  terminalBackground: 'solid',
  terminalOpacity: 100
}

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sagyou-prefs-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const write = (value: string): void =>
  writeFileSync(join(dir, 'desktop-prefs.json'), value, 'utf-8')

describe('desktop prefs', () => {
  it('names the file per build', () => {
    expect(desktopPrefsFileName(false)).toBe('desktop-prefs.json')
    expect(desktopPrefsFileName(true)).toBe('desktop-prefs-dev.json')
  })

  it('defaults to hiding on close only on Windows', () => {
    expect(defaultDesktopPrefs('win32')).toEqual({
      closeToTray: true,
      idleLockMinutes: 15,
      lockOnSystemLock: true,
      trayNoticeShown: false,
      ...NEW_DEFAULTS
    })
    expect(defaultDesktopPrefs('linux').closeToTray).toBe(false)
    expect(defaultDesktopPrefs('darwin').closeToTray).toBe(false)
  })

  it('reads a missing or broken file as the defaults', () => {
    expect(loadDesktopPrefs(dir, false, 'win32')).toEqual(defaultDesktopPrefs('win32'))
    write('{ not json')
    expect(loadDesktopPrefs(dir, false, 'linux')).toEqual(defaultDesktopPrefs('linux'))
    write('[1,2]')
    expect(loadDesktopPrefs(dir, false, 'win32')).toEqual(defaultDesktopPrefs('win32'))
  })

  it('replaces unexpected values with the default and drops unknown keys', () => {
    write(
      JSON.stringify({ idleLockMinutes: 7, closeToTray: 'sim', foo: 1, lockOnSystemLock: false })
    )
    const prefs = loadDesktopPrefs(dir, false, 'win32')
    expect(prefs).toEqual({
      closeToTray: true,
      idleLockMinutes: 15,
      lockOnSystemLock: false,
      trayNoticeShown: false,
      ...NEW_DEFAULTS
    })
    expect(prefs).not.toHaveProperty('foo')
  })

  it('merges a patch, keeps the other fields and leaves no temp file', () => {
    saveDesktopPrefs(dir, false, 'win32', { closeToTray: false, trayNoticeShown: true })
    const saved = saveDesktopPrefs(dir, false, 'win32', { idleLockMinutes: 5 })
    expect(saved).toEqual({
      closeToTray: false,
      idleLockMinutes: 5,
      lockOnSystemLock: true,
      trayNoticeShown: true,
      ...NEW_DEFAULTS
    })
    expect(JSON.parse(readFileSync(join(dir, 'desktop-prefs.json'), 'utf-8'))).toEqual(saved)
    expect(readdirSync(dir)).toEqual(['desktop-prefs.json'])
  })

  it('keeps the four old keys of a file written before the terminal options', () => {
    write(
      JSON.stringify({
        closeToTray: false,
        idleLockMinutes: 30,
        lockOnSystemLock: false,
        trayNoticeShown: true
      })
    )
    expect(loadDesktopPrefs(dir, false, 'win32')).toEqual({
      closeToTray: false,
      idleLockMinutes: 30,
      lockOnSystemLock: false,
      trayNoticeShown: true,
      ...NEW_DEFAULTS
    })
  })

  it.each([49, 101, '80', 70.5, null])('reads the opacity %s as 100', (value) => {
    write(JSON.stringify({ terminalOpacity: value }))
    expect(loadDesktopPrefs(dir, false, 'win32').terminalOpacity).toBe(100)
  })

  it.each([50, 75, 100])('keeps the opacity %s', (value) => {
    write(JSON.stringify({ terminalOpacity: value }))
    expect(loadDesktopPrefs(dir, false, 'win32').terminalOpacity).toBe(value)
  })

  it('reads a partial or broken fleetHidden as visible where it says nothing', () => {
    write(JSON.stringify({ fleetHidden: { tabs: true, details: 'sim' } }))
    expect(loadDesktopPrefs(dir, false, 'win32').fleetHidden).toEqual({
      sidebar: false,
      tabs: true,
      details: false
    })
    write(JSON.stringify({ fleetHidden: 'tudo' }))
    expect(loadDesktopPrefs(dir, false, 'win32').fleetHidden).toEqual(NEW_DEFAULTS.fleetHidden)
  })

  it('saving one terminal option leaves the others', () => {
    saveDesktopPrefs(dir, false, 'win32', { terminalBackground: 'acrylic' })
    saveDesktopPrefs(dir, false, 'win32', { terminalOpacity: 60 })
    const saved = saveDesktopPrefs(dir, false, 'win32', {
      fleetHidden: { sidebar: true, tabs: false, details: false }
    })
    expect(saved).toMatchObject({
      terminalBackground: 'acrylic',
      terminalOpacity: 60,
      fleetHidden: { sidebar: true },
      closeToTray: true
    })
  })

  it.each(['mica', true, null, 3])('reads the background %s as solid', (value) => {
    write(JSON.stringify({ terminalBackground: value }))
    expect(loadDesktopPrefs(dir, false, 'win32').terminalBackground).toBe('solid')
  })

  it('offers what each system can draw', () => {
    expect(terminalBackgrounds('win32', '10.0.26300')).toEqual(['solid', 'transparent', 'acrylic'])
    // Acrylic needs Windows 11 22H2 (build 22621).
    expect(terminalBackgrounds('win32', '10.0.19045')).toEqual(['solid', 'transparent'])
    expect(terminalBackgrounds('linux', '6.8.0')).toEqual(['solid', 'transparent'])
    expect(terminalBackgrounds('darwin', '23.0.0')).toEqual(['solid'])
  })

  it('draws a choice this system cannot as solid', () => {
    expect(usableBackground('acrylic', 'linux', '6.8.0')).toBe('solid')
    expect(usableBackground('transparent', 'darwin', '23.0.0')).toBe('solid')
    expect(usableBackground('transparent', 'win32', '10.0.26300')).toBe('transparent')
  })

  it('writes the dev file in dev', () => {
    saveDesktopPrefs(dir, true, 'linux', { idleLockMinutes: 30 })
    expect(existsSync(join(dir, 'desktop-prefs-dev.json'))).toBe(true)
    expect(existsSync(join(dir, 'desktop-prefs.json'))).toBe(false)
  })
})
