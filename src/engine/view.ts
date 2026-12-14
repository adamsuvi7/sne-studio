import { sizeOf } from './size'
import { findPage, useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'
import { clamp, isNarrow } from '../lib/util'

const MARGIN = 56
export const MIN_ZOOM = 0.02, MAX_ZOOM = 8

export function fitView() {
  const doc = useDoc.getState().doc, { viewport: v, set, pageId } = useUI.getState()
  if (!doc) return
  const d = sizeOf(doc, findPage(doc, pageId))
  // Di HP seluruh panorama jadi sangat kecil (9 slide = zoom 4%), jadi pas-kan ke slide pertama saja.
  if (d.slideW && d.width > d.slideW && isNarrow()) {
    const zoom = clamp(Math.min((v.w - MARGIN * 2) / d.slideW, (v.h - MARGIN * 2) / d.height), MIN_ZOOM, MAX_ZOOM)
    return set({ zoom, fitMode: true, pan: { x: (v.w - d.slideW * zoom) / 2, y: (v.h - d.height * zoom) / 2 } })
  }
  const right = d.slideW && v.w > 700 ? MARGIN + 92 : MARGIN // ruang untuk tombol Tambah slide
  const zoom = clamp(Math.min((v.w - MARGIN - right) / d.width, (v.h - MARGIN * 2) / d.height), MIN_ZOOM, MAX_ZOOM)
  set({ zoom, fitMode: true, pan: { x: (v.w - right + MARGIN - d.width * zoom) / 2, y: (v.h - d.height * zoom) / 2 } })
}

/** Zoom dengan titik jangkar layar tetap di tempat (default: tengah area kerja). */
export function zoomTo(next: number, anchor?: { x: number; y: number }) {
  const { zoom, pan, viewport: v, set } = useUI.getState()
  const z = clamp(next, MIN_ZOOM, MAX_ZOOM), a = anchor ?? { x: v.w / 2, y: v.h / 2 }
  set({ zoom: z, fitMode: false, pan: { x: a.x - ((a.x - pan.x) * z) / zoom, y: a.y - ((a.y - pan.y) * z) / zoom } })
}

/** Dekatkan satu slide panorama. */
export function showSlide(i: number) {
  const doc = useDoc.getState().doc!, { viewport: v, set, pageId } = useUI.getState()
  const { slideW = 0, height } = sizeOf(doc, findPage(doc, pageId))
  const zoom = clamp(Math.min((v.w - MARGIN * 2) / slideW, (v.h - MARGIN * 2) / height), MIN_ZOOM, MAX_ZOOM)
  set({ zoom, fitMode: false, pan: { x: (v.w - slideW * zoom) / 2 - i * slideW * zoom, y: (v.h - height * zoom) / 2 } })
}

export function screenToPage(x: number, y: number) {
  const { zoom, pan } = useUI.getState()
  return { x: (x - pan.x) / zoom, y: (y - pan.y) / zoom }
}
