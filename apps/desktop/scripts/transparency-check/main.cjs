/* eslint-disable @typescript-eslint/no-require-imports -- plain CommonJS run by electron directly */
// Prototype of the see-through window (spec docs/specs/2026-12-09-terminal-fleet.md).
// Same window options as src/main/handlers/window.ts plus `transparent`, with a
// pure red window behind it so one screen pixel says whether it is see-through.
//   electron main.cjs            automated checks, one JSON line, then quits
//   electron main.cjs --manual   only the window, to try with the mouse
//   --opaque                     the same window without transparency
//   --acrylic                    Windows 11 blurred backdrop instead of transparency
const { app, BrowserWindow, screen, ipcMain } = require('electron')
const { execFile, execFileSync } = require('child_process')
const { join } = require('path')
const { promisify } = require('util')

const manual = process.argv.includes('--manual')
const acrylic = process.argv.includes('--acrylic')
const transparent = !acrylic && !process.argv.includes('--opaque')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

if (process.platform === 'linux' && transparent) {
  app.commandLine.appendSwitch('enable-transparent-visuals')
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    title: 'Sagyou transparency check',
    frame: false,
    ...(transparent ? { transparent: true, backgroundColor: '#00000000' } : {}),
    ...(acrylic ? { backgroundMaterial: 'acrylic', backgroundColor: '#00000000' } : {}),
    webPreferences: { nodeIntegration: true, contextIsolation: false }
  })
  return window
}

/** Windows only: window styles, hit tests and one screen pixel, without moving the mouse. */
async function probeWindows(window) {
  const handle = window.getNativeWindowHandle()
  const hwnd = String(handle.length === 8 ? handle.readBigUInt64LE() : handle.readUInt32LE())
  const rect = screen.dipToScreenRect(window, window.getBounds())
  const args = [rect.x, rect.y, rect.width, rect.height].map(String)
  // Asynchronous on purpose: the probe sends messages to this window, which only
  // answers while this process keeps pumping them.
  const out = await promisify(execFile)(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      join(__dirname, 'probe.ps1'),
      hwnd,
      ...args
    ],
    { encoding: 'utf-8', timeout: 30000 }
  )
  return JSON.parse(out.stdout.trim())
}

/** Linux (X11) only: one screen pixel and a real drag of the right edge. */
async function probeLinux(window) {
  const pixel = (x, y) =>
    execFileSync('bash', ['-c', `import -window root -crop 1x1+${x}+${y} txt:- | tail -1`], {
      encoding: 'utf-8'
    }).trim()
  const xdo = (...args) => execFileSync('xdotool', args.map(String))
  const before = window.getBounds()
  const centre = { x: before.x + before.width / 2, y: before.y + before.height / 2 }
  const seen = pixel(Math.round(centre.x), Math.round(centre.y))
  const edge = { x: before.x + before.width - 2, y: Math.round(centre.y) }
  xdo('mousemove', edge.x, edge.y)
  await sleep(300)
  xdo('mousedown', 1)
  for (let step = 1; step <= 10; step++) {
    xdo('mousemove', edge.x - step * 20, edge.y)
    await sleep(60)
  }
  xdo('mouseup', 1)
  await sleep(800)
  const dragged = window.getBounds()
  const area = screen.getPrimaryDisplay().workArea
  execFileSync('wmctrl', [
    '-r',
    'Sagyou transparency check',
    '-e',
    `0,0,0,${Math.floor(area.width / 2)},${area.height}`
  ])
  await sleep(800)
  return {
    pixel: seen,
    edgeDragChangedWidth: dragged.width !== before.width,
    widthBefore: before.width,
    widthAfterDrag: dragged.width,
    halfScreenBounds: window.getBounds()
  }
}

async function check() {
  const backdrop = new BrowserWindow({
    x: 0,
    y: 0,
    width: 1600,
    height: 1000,
    frame: false,
    show: false,
    backgroundColor: '#ff0000',
    title: 'backdrop'
  })
  await backdrop.loadURL('data:text/html,<body style="background:%23ff0000">')
  backdrop.show()
  backdrop.setAlwaysOnTop(true)

  const window = createWindow()
  await window.loadFile(join(__dirname, 'index.html'))
  window.setBounds({ x: 100, y: 80, width: 1200, height: 760 })
  window.show()
  window.setAlwaysOnTop(true)
  window.moveTop()
  window.focus()
  await sleep(1500)

  const result = {
    platform: process.platform,
    transparent,
    acrylic,
    electron: process.versions.electron
  }
  try {
    if (process.platform === 'win32') result.native = await probeWindows(window)
    if (process.platform === 'linux') result.native = await probeLinux(window)
  } catch (error) {
    result.nativeError = String(error.message || error)
  }

  window.setBounds({ x: 100, y: 80, width: 1000, height: 700 })
  await sleep(500)
  result.setBounds = window.getBounds()
  window.maximize()
  await sleep(800)
  result.maximize = { isMaximized: window.isMaximized(), bounds: window.getBounds() }
  window.unmaximize()
  await sleep(800)
  result.unmaximize = { isMaximized: window.isMaximized(), bounds: window.getBounds() }
  window.minimize()
  await sleep(800)
  result.minimized = window.isMinimized()
  window.restore()
  await sleep(800)
  result.restored = !window.isMinimized()

  console.log(`RESULT ${JSON.stringify(result)}`)
  app.exit(0)
}

app.whenReady().then(async () => {
  if (!manual) return check()
  const window = createWindow()
  ipcMain.on('proto', (_, action) => {
    if (action === 'minimize') window.minimize()
    else if (action === 'close') app.quit()
    else if (window.isMaximized()) window.unmaximize()
    else window.maximize()
  })
  // Side by side when both kinds are open: see-through on the left, acrylic on the right.
  window.setBounds({ x: acrylic ? 960 : 10, y: 80, width: 940, height: 700 })
  const kind = acrylic ? 'FOSCO (acrílico)' : transparent ? 'TRANSPARENTE' : 'OPACA'
  await window.loadFile(join(__dirname, 'index.html'), { query: { kind } })
  window.show()
})
app.on('window-all-closed', () => app.quit())
