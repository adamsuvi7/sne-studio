import { uid } from '../lib/util'
import type { DesignDoc, DrawObj, IconObj, ImageObj, LineObj, Mask, Page, ShapeKind, ShapeObj, TextObj } from '../types'

const base = (name: string, width: number, height: number) => ({ id: uid(), name, x: 0, y: 0, width, height, rotation: 0, opacity: 1, locked: false, hidden: false })

export const makeText = (p: Partial<TextObj> = {}): TextObj => ({
  ...base('Teks', 400, 60), type: 'text', text: 'Teks baru', fontFamily: 'Inter', fontSize: 48, bold: false, italic: false, underline: false, strike: false,
  color: '#0A0A0A', align: 'left', list: 'none', letterSpacing: 0, lineHeight: 1.2, effect: 'none', effectColor: '#A1A1AA', effectAmount: 50, curve: 0, ...p,
})
export const makeShape = (shape: ShapeKind, p: Partial<ShapeObj> = {}): ShapeObj => ({
  ...base('Bentuk', 300, 300), type: 'shape', shape, fill: { kind: 'solid', color: '#0A0A0A' }, stroke: '#0A0A0A', strokeWidth: 0, cornerRadius: 0, ...p,
})
export const makeLine = (p: Partial<LineObj> = {}): LineObj => ({
  ...base('Garis', 400, 24), type: 'line', stroke: '#0A0A0A', strokeWidth: 6, dash: 'solid', startArrow: false, endArrow: false, ...p,
})
export const makeIcon = (d: string, name: string, p: Partial<IconObj> = {}): IconObj => ({
  ...base(name, 200, 200), type: 'icon', d, color: '#0A0A0A', strokeWidth: 1.75, filled: false, ...p,
})
export const makeImage = (src: string | null, natW: number, natH: number, p: Partial<ImageObj> = {}): ImageObj => ({
  ...base('Foto', natW, natH), type: 'image', originalSrc: src, naturalW: natW, naturalH: natH, crop: { x: 0, y: 0, w: 1, h: 1 },
  flipX: false, flipY: false, mask: 'none', isFrame: false, cornerRadius: 0, stroke: '#0A0A0A', strokeWidth: 0, gradeParams: null, ...p,
})
export const makeFrame = (mask: Mask, width: number, height: number, p: Partial<ImageObj> = {}): ImageObj =>
  makeImage(null, 1, 1, { name: 'Frame', width, height, mask, isFrame: true, ...p })

export const slotLabel = (n: number) => `Slot Foto ${String(n).padStart(2, '0')}`

export function makeDraw(pts: number[], stroke: string, strokeWidth: number, opacity: number, name: string): DrawObj {
  const xs = pts.filter((_, i) => i % 2 === 0), ys = pts.filter((_, i) => i % 2 === 1)
  const x = Math.min(...xs), y = Math.min(...ys)
  const w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...ys) - y)
  return { ...base(name, w, h), type: 'draw', x, y, opacity, baseW: w, baseH: h, points: pts.map((v, i) => Math.round((v - (i % 2 ? y : x)) * 10) / 10), stroke, strokeWidth }
}

export const makePage = (p: Partial<Page> = {}): Page => ({ id: uid(), name: '', background: { kind: 'solid', color: '#FFFFFF' }, objects: [], ...p })
export const makeDoc = (name: string, width: number, height: number, pages: Page[] = [makePage()]): DesignDoc => ({
  version: 1, id: uid(), name, width, height, pages, updatedAt: Date.now(),
})

/** Salinan dengan id baru; keanggotaan grup tetap terjaga. */
export function cloneObjects<T extends { id: string; groupId?: string }>(objs: T[], dx = 0, dy = 0): T[] {
  const groups = new Map<string, string>(), ids = new Map(objs.map((o) => [o.id, uid()]))
  return structuredClone(objs).map((o) => {
    o.id = ids.get(o.id)!
    const f = o as T & { followId?: string }
    if (f.followId) f.followId = ids.get(f.followId) ?? f.followId
    if (o.groupId) { if (!groups.has(o.groupId)) groups.set(o.groupId, uid()); o.groupId = groups.get(o.groupId) }
    const m = o as T & { x: number; y: number }
    m.x += dx; m.y += dy
    return o
  })
}
export const clonePage = (p: Page): Page => ({ ...structuredClone(p), id: uid(), objects: cloneObjects(p.objects) })
