import { useEffect } from 'react'
import { LoaderCircle } from 'lucide-react'
import type { DesignDoc } from './types'
import { Editor } from './components/Editor'
import { Home } from './components/Home'
import { idb } from './lib/idb'
import { viaMcp } from './mcp/bridge'
import { switchMode } from './stores/actions'
import { useAssets } from './stores/assetStore'
import { useDoc } from './stores/documentStore'
import { openDoc, startAutosave } from './stores/projects'
import { useUI } from './stores/uiStore'

function Toast() {
  const { toast, busy, set } = useUI()
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => set({ toast: null }), toast.error ? 6000 : 3500)
    return () => clearTimeout(t)
  }, [toast, set])
  return <div className="toast-host" aria-live="polite">{busy && <div className="toast busy"><LoaderCircle size={15} className="spin" />{busy}</div>}{toast && <div key={toast.n} className={`toast${toast.error ? ' err' : ''}`}>{toast.text}</div>}</div>
}

export function App() {
  const ready = useAssets((s) => s.ready), hasDoc = useDoc((s) => !!s.doc)
  useEffect(() => {
    void useAssets.getState().load().then(async () => {
      if (viaMcp()) void import('./mcp/studio').then((m) => m.start())
      const id = /^#\/p\/([\w-]+)$/.exec(location.hash)?.[1]
      if (!id || useDoc.getState().doc) return
      const doc = await idb.get<DesignDoc>('projects', id).catch(() => undefined)
      const mode = sessionStorage.getItem('cravto-mode') // dipilih dari halaman Cravto Video
      sessionStorage.removeItem('cravto-mode')
      if (doc) { openDoc(doc); if (mode === 'carousel' || mode === 'design') switchMode(mode) }
      else {
        history.replaceState(null, '', location.pathname)
        useUI.getState().notify('Proyek itu tidak ada di browser ini', true)
      }
    })
    return startAutosave()
  }, [])
  if (!ready) return null
  return <>{hasDoc ? <Editor /> : <Home />}<Toast /></>
}
