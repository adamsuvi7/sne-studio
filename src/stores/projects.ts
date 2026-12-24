import type { DesignDoc } from '../types'
import { idb } from '../lib/idb'
import { isNarrow } from '../lib/util'
import { thumbnail } from '../export/render'
import { useDoc } from './documentStore'
import { useUI } from './uiStore'

export const listProjects = async () => (await idb.all<DesignDoc>('projects')).sort((a, b) => b.updatedAt - a.updatedAt)
export const projectThumb = (id: string) => idb.get<string>('kv', `thumb:${id}`)

export async function deleteProject(id: string) {
  await idb.del('projects', id)
  await idb.del('kv', `thumb:${id}`)
}

let timer = 0
export async function saveNow(): Promise<void> {
  clearTimeout(timer)
  const { doc, save, setSave } = useDoc.getState()
  if (!doc || save === 'saved') return
  setSave('saving')
  try {
    await idb.put('projects', { ...doc, updatedAt: Date.now() })
    // Ada perubahan baru selama menyimpan: simpan lagi
    if (useDoc.getState().doc === doc) setSave('saved')
    else if (useDoc.getState().doc?.id === doc.id) schedule()
    void thumbnail(doc, doc.pages[0], 480).then((t) => idb.put('kv', t, `thumb:${doc.id}`)).catch(() => {})
  } catch {
    setSave('error')
  }
}
function schedule() {
  clearTimeout(timer)
  timer = window.setTimeout(() => void saveNow(), 800)
  if (useDoc.getState().save !== 'dirty') useDoc.getState().setSave('dirty')
}

export function startAutosave() {
  const off = useDoc.subscribe((s, prev) => { if (s.doc && s.doc !== prev.doc && s.save === 'dirty') schedule() })
  const flush = () => { if (document.visibilityState === 'hidden') void saveNow() }
  const warn = (e: BeforeUnloadEvent) => { if (useDoc.getState().save !== 'saved') { void saveNow(); e.preventDefault() } }
  document.addEventListener('visibilitychange', flush)
  window.addEventListener('beforeunload', warn)
  return () => { off(); document.removeEventListener('visibilitychange', flush); window.removeEventListener('beforeunload', warn) }
}

export function openDoc(doc: DesignDoc, isNew = false) {
  // Panel dari proyek sebelumnya jangan menutupi proyek yang baru dibuka di HP.
  useUI.getState().set({ pageId: doc.pages[0].id, sel: [], editingText: null, cropping: null, modal: null, menu: null, split: null, pickRefFor: null, drawing: false, fitMode: true, ...(isNarrow() ? { panel: null } : {}) })
  useDoc.getState().open(doc)
  if (isNew) { useDoc.getState().setSave('dirty'); void saveNow() }
  history.replaceState(null, '', `#/p/${doc.id}`)
}

export async function closeDoc() {
  await saveNow()
  useDoc.getState().open(null)
  history.replaceState(null, '', location.pathname)
}
