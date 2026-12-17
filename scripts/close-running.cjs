/**
 * Closes a copy of the app that is running out of this project's dist folder
 * before packaging.
 *
 * The app lives in the tray, so closing its window leaves the process alive
 * holding a lock on dist\win-unpacked — electron-builder then fails with
 * "EBUSY: resource busy or locked, rmdir".
 *
 * Only processes whose executable sits inside dist\ are touched. A copy that
 * was installed (Program Files, AppData\Local\Programs) does not lock the
 * build folder, and killing it would throw away whatever is being edited in it.
 */
const { execFileSync } = require('child_process')
const path = require('path')

if (process.platform !== 'win32') process.exit(0)

const EXE = 'YC Image Editor.exe'
const distDir = path.resolve(__dirname, '..', 'dist').toLowerCase() + path.sep

function runningCopies() {
  const script =
    `Get-CimInstance Win32_Process -Filter "Name='${EXE}'" | ` +
    'Select-Object ProcessId, ExecutablePath | ConvertTo-Json -Compress'
  try {
    const out = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], {
      encoding: 'utf8'
    }).trim()
    if (!out) return []
    const parsed = JSON.parse(out)
    return Array.isArray(parsed) ? parsed : [parsed]
  } catch {
    return []
  }
}

const inDist = runningCopies().filter(
  (p) => p.ExecutablePath && p.ExecutablePath.toLowerCase().startsWith(distDir)
)

for (const proc of inDist) {
  try {
    execFileSync('taskkill', ['/F', '/T', '/PID', String(proc.ProcessId)], { stdio: 'pipe' })
  } catch {
    // Already gone (a child of a tree we just killed).
  }
}

if (inDist.length) {
  console.log(`closed ${inDist.length} "${EXE}" process(es) running from dist\\ before packaging`)
}
