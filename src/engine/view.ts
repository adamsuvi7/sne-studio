import { useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'
import { clamp } from '../lib/util'

const MARGIN = 56
export const MIN_ZOOM = 0.05, MAX_ZOOM = 8

export function fitView() {
  const d = useDoc.getState().doc, { viewport: v, set } = useUI.getState()
  if (!d) return
  const zoom = clamp(Math.min((v.w - MARGIN * 2) / d.width, (v.h - MARGIN * 2) / d.height), MIN_ZOOM, MAX_ZOOM)
  set({ zoom, fitMode: true, pan: { x: (v.w - d.width * zoom) / 2, y: (v.h - d.height * zoom) / 2 } })
}

/** Zoom dengan titik jangkar layar tetap di tempat (default: tengah area kerja). */
export function zoomTo(next: number, anchor?: { x: number; y: number }) {
  const { zoom, pan, viewport: v, set } = useUI.getState()
  const z = clamp(next, MIN_ZOOM, MAX_ZOOM), a = anchor ?? { x: v.w / 2, y: v.h / 2 }
  set({ zoom: z, fitMode: false, pan: { x: a.x - ((a.x - pan.x) * z) / zoom, y: a.y - ((a.y - pan.y) * z) / zoom } })
}

export function screenToPage(x: number, y: number) {
  const { zoom, pan } = useUI.getState()
  return { x: (x - pan.x) / zoom, y: (y - pan.y) / zoom }
}
