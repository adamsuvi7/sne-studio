import { useEffect, useState } from 'react'
import { Check, RotateCcw, X } from 'lucide-react'
import type { useCrop } from '../engine/CropOverlay'
import { useUI } from '../stores/uiStore'

/** Bilah mode crop. Keadaannya hidup di dalam stage Konva, jadi disinkronkan lewat event. */
export function CropBar({ api, id }: { api: React.RefObject<ReturnType<typeof useCrop> | null>; id: string }) {
  const [zoom, setZoom] = useState(1)
  useEffect(() => {
    const sync = () => setZoom(api.current?.zoom ?? 1)
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Enter') api.current?.commit()
      if (e.key === 'Escape') useUI.getState().set({ cropping: null })
    }
    window.addEventListener('cravto-crop', sync); window.addEventListener('keydown', key)
    return () => { window.removeEventListener('cravto-crop', sync); window.removeEventListener('keydown', key) }
  }, [api, id])
  return (
    <div className="float-bar" onPointerDown={(e) => e.stopPropagation()}>
      <span className="muted">Zoom</span>
      <input type="range" aria-label="Zoom foto" min={1} max={5} step={0.01} value={zoom} onChange={(e) => api.current?.setZoom(Number(e.target.value))} />
      <button className="btn ghost" onClick={() => api.current?.reset()}><RotateCcw size={14} />Reset</button>
      <button className="btn ghost" onClick={() => useUI.getState().set({ cropping: null })}><X size={14} />Batal</button>
      <button className="btn primary" onClick={() => api.current?.commit()}><Check size={14} />Selesai</button>
    </div>
  )
}
