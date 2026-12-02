/**
 * Closes a running copy of the app before packaging.
 *
 * The app lives in the tray, so closing its window leaves the process alive
 * holding a lock on dist\win-unpacked — electron-builder then fails with
 * "EBUSY: resource busy or locked, rmdir". Doing this automatically means one
 * less thing to remember.
 */
const { execFileSync } = require('child_process')

if (process.platform !== 'win32') process.exit(0)

const EXE = 'YC Image Editor.exe'

try {
  execFileSync('taskkill', ['/F', '/IM', EXE, '/T'], { stdio: 'pipe' })
  console.log(`closed a running "${EXE}" before packaging`)
} catch {
  // taskkill exits non-zero when nothing matched, which is the normal case.
}
