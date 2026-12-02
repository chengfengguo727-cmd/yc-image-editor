import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { DEFAULT_PREFERENCES, type Preferences } from '../shared/prefs'

export type { Preferences }

const MAX_RECENT = 12

class PreferenceStore {
  private file: string
  private data: Preferences

  constructor() {
    this.file = join(app.getPath('userData'), 'preferences.json')
    this.data = { ...DEFAULT_PREFERENCES }
    this.load()
  }

  private load(): void {
    try {
      if (!existsSync(this.file)) return
      const parsed = JSON.parse(readFileSync(this.file, 'utf8')) as Partial<Preferences>
      // Merge rather than replace: a preferences file written by an older
      // version is missing keys the app now relies on.
      this.data = { ...DEFAULT_PREFERENCES, ...parsed }
    } catch (e) {
      console.warn('failed to read preferences, using defaults:', e)
    }
  }

  private persist(): void {
    try {
      mkdirSync(dirname(this.file), { recursive: true })
      writeFileSync(this.file, JSON.stringify(this.data, null, 2), 'utf8')
    } catch (e) {
      console.warn('failed to write preferences:', e)
    }
  }

  getAll(): Preferences {
    return { ...this.data }
  }

  patch(update: Partial<Preferences>): Preferences {
    this.data = { ...this.data, ...update }
    this.persist()
    return this.getAll()
  }

  pushRecent(file: string): string[] {
    const next = [file, ...this.data.recentFiles.filter((f) => f !== file)].slice(0, MAX_RECENT)
    this.patch({ recentFiles: next, lastDir: dirname(file) })
    return next
  }

  clearRecent(): void {
    this.patch({ recentFiles: [] })
  }
}

let store: PreferenceStore | null = null

export function getPreferences(): PreferenceStore {
  if (!store) store = new PreferenceStore()
  return store
}
