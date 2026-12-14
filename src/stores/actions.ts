import type { DesignObject, Fill, ImageObj, Page } from '../types'
import type { GradeParams } from '../engines/colorGrading/types'
import { cloneObjects, clonePage, makeFrame, makeImage, makePage, slotLabel } from '../engine/factory'
import { frameNear } from '../engine/frames'
import { fillImage } from '../engine/crop'
import { boxOf, tilted, toPage, unionBox } from '../engine/geometry'
import { magicResize, pageInSize } from '../engine/resize'
import { frameOf, sizeOf, slideCount, type PageSize } from '../engine/size'
import { uid } from '../lib/util'
import { findPage, useDoc } from './documentStore'
import { useUI } from './uiStore'

const ui = () => useUI.getState()
export const currentPage = (): Page => findPage(useDoc.getState().doc!, ui().pageId)
export const pageSize = (): PageSize => sizeOf(useDoc.getState().doc!, currentPage())
export const selected = (): DesignObject[] => { const s = new Set(ui().sel); return currentPage().objects.filter((o) => s.has(o.id)) }

export type Patch = Record<string, unknown>
/** Ubah objek di halaman aktif. `p` boleh fungsi untuk nilai yang bergantung pada objeknya. */
export function patchObjects(ids: string[], p: Patch | ((o: DesignObject) => Patch), tag?: string) {
  const set = new Set(ids), pid = currentPage().id
  useDoc.getState().edit((d) => {
    for (const o of findPage(d, pid).objects) if (set.has(o.id)) Object.assign(o, typeof p === 'function' ? p(o as DesignObject) : p)
  }, tag && `${tag}:${ids.join()}`)
}
export const patchSelected = (p: Patch | ((o: DesignObject) => Patch), tag?: string) => patchObjects(ui().sel, p, tag)
/** Kemiringan ala panel 3D; pilihan ganda miring sebagai satu bidang. */
export function tiltSelected(deg: number) {
  const next = new Map(tilted(selected(), deg).map((o) => [o.id, o]))
  patchSelected((o) => ({ tilt: next.get(o.id)!.tilt, y: next.get(o.id)!.y }), 'tilt')
}
/** Ganti isi beberapa halaman sekaligus dalam satu langkah Undo. */
export const replacePages = (pages: Page[]) => useDoc.getState().edit((d) => { for (const p of pages) { const i = d.pages.findIndex((x) => x.id === p.id); if (i >= 0) d.pages[i] = p } })

export const editPage = (fn: (p: Page) => void, tag?: string) => { const id = currentPage().id; useDoc.getState().edit((d) => fn(findPage(d, id)), tag) }

/** Seleksi selalu mencakup seluruh anggota grup. */
export function expandGroups(ids: string[]): string[] {
  const objs = currentPage().objects
  const groups = new Set(objs.filter((o) => ids.includes(o.id) && o.groupId).map((o) => o.groupId))
  return objs.filter((o) => ids.includes(o.id) || (o.groupId && groups.has(o.groupId))).map((o) => o.id)
}
export const select = (ids: string[]) => ui().set({ sel: expandGroups(ids), editingText: null, menu: null })

/** Tempat elemen baru: tengah halaman, atau tengah slide yang sedang terlihat pada panorama. */
function viewCenter() {
  const { width, height, slideW } = pageSize(), { pan, zoom, viewport: v } = ui()
  if (!slideW) return { x: width / 2, y: height / 2 }
  const i = Math.min(width / slideW - 1, Math.max(0, Math.floor((v.w / 2 - pan.x) / zoom / slideW)))
  return { x: (i + 0.5) * slideW, y: height / 2 }
}

/** Frame baru mendapat nomor slot berikutnya di halaman ini. */
export function numberSlots(objs: DesignObject[]): DesignObject[] {
  let n = Math.max(0, ...currentPage().objects.map((o) => (o.type === 'image' && o.slot?.n) || 0))
  return objs.map((o) => (o.type === 'image' && o.isFrame ? { ...o, slot: { ...o.slot, n: ++n } } : o))
}

export function addObjects(objs: DesignObject[], at?: { x: number; y: number }) {
  const at0 = viewCenter()
  const b = unionBox(objs.map(boxOf))
  const dx = (at?.x ?? at0.x) - b.x - b.w / 2, dy = (at?.y ?? at0.y) - b.y - b.h / 2
  const placed = numberSlots(objs).map((o) => ({ ...o, x: o.x + dx, y: o.y + dy }))
  editPage((p) => { p.objects.push(...placed) })
  ui().set({ sel: placed.map((o) => o.id), drawing: false, editingText: null })
}

export interface ImageSource { src: string; w: number; h: number; name: string }

/** Frame yang akan menerima foto di titik halaman ini; jarak "mendekati" mengikuti ukuran di layar. */
export const dropTarget = (x: number, y: number, ok?: (f: ImageObj) => boolean) => frameNear(currentPage().objects, x, y, Math.min(16 / ui().zoom, 90), ok)

/** `into`: frame tujuan, atau null untuk menaruh foto bebas walau di atas frame. */
export function insertImage(s: ImageSource, at?: { x: number; y: number }, into?: ImageObj | null) {
  const sel = selected()
  const target = into !== undefined ? into : at ? dropTarget(at.x, at.y) : sel.length === 1 && sel[0].type === 'image' && sel[0].isFrame && !sel[0].originalSrc ? sel[0] : undefined
  if (target) {
    patchObjects([target.id], { ...fillImage(target, s.src, s.w, s.h), name: s.name })
    return select([target.id])
  }
  const { width, height } = frameOf(pageSize())
  const k = Math.min((width * 0.6) / s.w, (height * 0.6) / s.h)
  addObjects([makeImage(s.src, s.w, s.h, { name: s.name, width: s.w * k, height: s.h * k })], at)
}

/** Keluarkan foto dari frame: fotonya kembali utuh ke canvas, framenya kosong lagi. */
export function detachImage() {
  const f = selected()[0]
  if (f?.type !== 'image' || !f.isFrame || !f.originalSrc) return
  const k = Math.min((f.width * 0.8) / f.naturalW, (f.height * 0.8) / f.naturalH), width = f.naturalW * k, height = f.naturalH * k
  const c = toPage(f, (f.width - width) / 2, (f.height - height) / 2)
  const photo = makeImage(f.originalSrc, f.naturalW, f.naturalH, { name: f.name, x: c.x, y: c.y, width, height, rotation: f.rotation, flipX: f.flipX, flipY: f.flipY, gradeParams: f.gradeParams })
  editPage((p) => {
    const i = p.objects.findIndex((o) => o.id === f.id)
    const empty: ImageObj = { ...f, originalSrc: null, naturalW: 1, naturalH: 1, crop: { x: 0, y: 0, w: 1, h: 1 }, flipX: false, flipY: false, gradeParams: null, name: f.slot ? slotLabel(f.slot.n) : 'Frame' }
    p.objects.splice(i, 1, empty)
    p.objects.push(photo)
  })
  ui().set({ sel: [photo.id], cropping: null })
}

/** Batas slide yang dilewati frame kosong; dipakai untuk memecahnya menjadi satu foto per slide. */
export function slideCuts(o: DesignObject): number[] {
  const { width, slideW } = pageSize()
  if (!slideW || o.type !== 'image' || !o.isFrame || o.originalSrc || o.rotation || o.mask !== 'none' || o.cornerRadius) return []
  return Array.from({ length: Math.round(width / slideW) - 1 }, (_, i) => (i + 1) * slideW).filter((x) => x > o.x + 1 && x < o.x + o.width - 1)
}
/** Satu frame panorama menjadi beberapa frame bersambung, untuk diisi foto yang berbeda. */
export function splitFrame() {
  const f = selected()[0], cuts = f ? slideCuts(f) : []
  if (f?.type !== 'image' || !cuts.length) return
  const xs = [f.x, ...cuts, f.x + f.width], taken = currentPage().objects.filter((o) => o.id !== f.id)
  let n = Math.max(f.slot?.n ?? 0, ...taken.map((o) => (o.type === 'image' && o.slot?.n) || 0))
  const parts = xs.slice(1).map((x, i) => {
    const slot = { dark: f.slot?.dark, n: i || !f.slot ? ++n : f.slot.n }
    return makeFrame('none', x - xs[i], f.height, { x: xs[i], y: f.y, stroke: f.stroke, strokeWidth: f.strokeWidth, locked: f.locked, slot, name: slotLabel(slot.n) })
  })
  editPage((p) => { p.objects.splice(p.objects.findIndex((o) => o.id === f.id), 1, ...parts) })
  ui().set({ sel: [parts[0].id] })
}

export function removeSelected() {
  const ids = new Set(selected().filter((o) => !o.locked).map((o) => o.id))
  if (!ids.size) return
  editPage((p) => { p.objects = p.objects.filter((o) => !ids.has(o.id)) })
  ui().set({ sel: [], cropping: null })
}

export function duplicateSelected() {
  const objs = selected()
  if (!objs.length) return
  const d = Math.round(frameOf(pageSize()).width * 0.02)
  const copies = numberSlots(cloneObjects(objs, d, d)).map((o) => ({ ...o, locked: false }))
  editPage((p) => { p.objects.push(...copies) })
  ui().set({ sel: copies.map((o) => o.id) })
}

export function copySelected(): string | null {
  const objs = selected()
  if (!objs.length) return null
  const token = `cravto:${uid()}`
  ui().set({ clip: { objects: structuredClone(objs), token } })
  return token
}
export function pasteClip(at?: { x: number; y: number }) {
  const { clip } = ui()
  if (!clip) return
  if (at) return addObjects(cloneObjects(clip.objects), at)
  const copies = numberSlots(cloneObjects(clip.objects, 24, 24))
  editPage((p) => { p.objects.push(...copies) })
  ui().set({ sel: copies.map((o) => o.id), clip: { ...clip, objects: clip.objects.map((o) => ({ ...o, x: o.x + 24, y: o.y + 24 })) } })
}

export function groupSelected() {
  if (ui().sel.length < 2) return
  const ids = new Set(ui().sel), groupId = uid()
  editPage((p) => {
    // Anggota grup dirapatkan di posisi anggota teratas supaya urutan lapisan tetap masuk akal
    const top = p.objects.findLastIndex((o) => ids.has(o.id))
    const members = p.objects.filter((o) => ids.has(o.id)).map((o) => ({ ...o, groupId }))
    p.objects = [...p.objects.slice(0, top + 1).filter((o) => !ids.has(o.id)), ...members, ...p.objects.slice(top + 1)]
  })
}
export const ungroupSelected = () => patchSelected({ groupId: undefined })

export function toggleLock() { const on = !selected().every((o) => o.locked); patchSelected({ locked: on }) }

export function reorder(to: 'front' | 'back' | 'forward' | 'backward') {
  const ids = new Set(ui().sel)
  editPage((p) => {
    const a = p.objects, sel = a.filter((o) => ids.has(o.id)), rest = a.filter((o) => !ids.has(o.id))
    if (!sel.length) return
    if (to === 'front') p.objects = [...rest, ...sel]
    else if (to === 'back') p.objects = [...sel, ...rest]
    else {
      const below = a.findIndex((o) => ids.has(o.id))
      const at = to === 'forward' ? Math.min(rest.length, below + 1) : Math.max(0, below - 1)
      p.objects = [...rest.slice(0, at), ...sel, ...rest.slice(at)]
    }
  })
}

export type Edge = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'
/** Satu elemen/grup diratakan ke halaman; beberapa elemen diratakan satu sama lain. */
export function align(edge: Edge) {
  const { width, height, slideW } = pageSize()
  const objs = selected().filter((o) => !o.locked)
  if (!objs.length) return
  const units = new Map<string, DesignObject[]>()
  for (const o of objs) { const k = o.groupId ?? o.id; units.set(k, [...(units.get(k) ?? []), o]) }
  const all = unionBox(objs.map(boxOf))
  // Pada panorama, satu elemen diratakan ke slide tempat pusatnya berada
  const slide = slideW && all.w <= slideW ? Math.min(width / slideW - 1, Math.max(0, Math.floor((all.x + all.w / 2) / slideW))) : null
  const ref = units.size > 1 ? all : slide === null ? { x: 0, y: 0, w: width, h: height } : { x: slide * slideW!, y: 0, w: slideW!, h: height }
  const moved = new Map<string, Patch>()
  for (const u of units.values()) {
    const b = unionBox(u.map(boxOf))
    const dx = edge === 'left' ? ref.x - b.x : edge === 'right' ? ref.x + ref.w - b.x - b.w : edge === 'center' ? ref.x + ref.w / 2 - b.x - b.w / 2 : 0
    const dy = edge === 'top' ? ref.y - b.y : edge === 'bottom' ? ref.y + ref.h - b.y - b.h : edge === 'middle' ? ref.y + ref.h / 2 - b.y - b.h / 2 : 0
    for (const o of u) moved.set(o.id, { x: o.x + dx, y: o.y + dy })
  }
  patchObjects([...moved.keys()], (o) => moved.get(o.id)!)
}

export const nudge = (dx: number, dy: number) => {
  const ids = selected().filter((o) => !o.locked).map((o) => o.id)
  if (ids.length) patchObjects(ids, (o) => ({ x: o.x + dx, y: o.y + dy }), 'nudge')
}

const STYLE: Record<DesignObject['type'], string[]> = {
  text: ['fontFamily', 'fontSize', 'bold', 'italic', 'underline', 'strike', 'color', 'align', 'letterSpacing', 'lineHeight', 'effect', 'effectColor', 'effectAmount', 'weight', 'fill', 'jitter', 'rough', 'skew', 'warp'],
  shape: ['fill', 'stroke', 'strokeWidth', 'cornerRadius'],
  line: ['stroke', 'strokeWidth', 'dash', 'startArrow', 'endArrow'],
  icon: ['color', 'strokeWidth', 'filled'],
  draw: ['stroke', 'strokeWidth'],
  image: ['cornerRadius', 'stroke', 'strokeWidth', 'gradeParams'],
}
export const mainColor = (o: DesignObject): string | null =>
  o.type === 'text' || o.type === 'icon' ? o.color : o.type === 'shape' ? (o.fill.kind === 'solid' ? o.fill.color : o.fill.from) : o.type === 'image' ? null : o.stroke
export const colorPatch = (o: DesignObject, c: string): Patch =>
  o.type === 'text' ? { color: c, fill: undefined } : o.type === 'icon' ? { color: c } : o.type === 'shape' ? { fill: { kind: 'solid', color: c } } : o.type === 'image' ? {} : { stroke: c }

export function copyStyle() {
  const o = selected()[0]
  if (!o) return
  ui().set({ styleClip: structuredClone(o) })
  ui().notify('Gaya disalin. Pilih elemen lain, lalu klik Tempel gaya.')
}
export function pasteStyle() {
  const s = ui().styleClip
  if (!s) return
  patchSelected((o) => {
    const common = { opacity: s.opacity, shadow: s.shadow && { ...s.shadow } }
    if (o.type === s.type) return { ...common, ...Object.fromEntries(STYLE[o.type].map((k) => [k, structuredClone((s as unknown as Patch)[k])])) }
    const c = mainColor(s)
    return { ...common, ...(c ? colorPatch(o, c) : {}) }
  })
}

// ---- Halaman ----
export const goPage = (pageId: string) => ui().set({ pageId, sel: [], editingText: null, cropping: null, fitMode: true })
export function addPage() {
  const { id: cur, width, height, slideW } = currentPage(), page = makePage({ width, height, slideW })
  useDoc.getState().edit((d) => { d.pages.splice(d.pages.findIndex((p) => p.id === cur) + 1, 0, page) })
  goPage(page.id)
}
export function duplicatePage(id = currentPage().id) {
  const copy = clonePage(findPage(useDoc.getState().doc!, id))
  useDoc.getState().edit((d) => { d.pages.splice(d.pages.findIndex((p) => p.id === id) + 1, 0, copy) })
  goPage(copy.id)
}
export function deletePage(id = currentPage().id) {
  const { pages } = useDoc.getState().doc!
  if (pages.length < 2) return
  const i = pages.findIndex((p) => p.id === id), active = currentPage().id === id
  useDoc.getState().edit((d) => { d.pages.splice(i, 1) })
  if (active) goPage((pages[i + 1] ?? pages[i - 1]).id)
}
export function movePage(id: string, to: number) {
  useDoc.getState().edit((d) => { const i = d.pages.findIndex((p) => p.id === id); const [p] = d.pages.splice(i, 1); d.pages.splice(to, 0, p) })
}
export const setBackground = (bg: Fill | null, tag?: string) => editPage((p) => { p.background = bg }, tag)

/** Jadikan foto terpilih latar penuh halaman. */
export function imageToBackground() {
  const o = selected()[0]
  if (o?.type !== 'image' || !o.originalSrc) return
  const { width, height } = pageSize()
  const full: ImageObj = { ...o, x: 0, y: 0, width, height, rotation: 0, mask: 'none', cornerRadius: 0, strokeWidth: 0, shadow: undefined, groupId: undefined, isFrame: false, maskSrc: undefined, depthSrc: undefined, followId: undefined }
  const fit = fillImage(full, o.originalSrc, o.naturalW, o.naturalH)
  editPage((p) => { p.objects = [{ ...full, ...fit }, ...p.objects.filter((x) => x.id !== o.id)] })
}

// ---- Color grading ----
export const setGrade = (ids: string[], fn: (c: GradeParams | null) => GradeParams | null, tag?: string) =>
  patchObjects(ids, (o) => (o.type === 'image' ? { gradeParams: fn(o.gradeParams) } : {}), tag)

export function gradeAll(config: GradeParams, scope: 'page' | 'project'): number {
  const pid = currentPage().id
  let n = 0
  useDoc.getState().edit((d) => {
    for (const p of d.pages) if (scope === 'project' || p.id === pid) for (const o of p.objects) {
      if (o.type === 'image' && o.originalSrc) { o.gradeParams = structuredClone(config); n++ }
    }
  })
  return n
}

/** Ganti ukuran: halaman berukuran sendiri (panorama, hasil cascade) hanya mengubah dirinya. w x h = satu slide. */
export function resizeCurrent(w: number, h: number) {
  const doc = useDoc.getState().doc!, page = currentPage()
  useDoc.getState().edit((d) => {
    if (page.width) d.pages[d.pages.findIndex((p) => p.id === page.id)] = pageInSize(doc, page, w, h)
    else { const r = magicResize(doc, w, h); d.width = r.width; d.height = r.height; d.pages = r.pages }
  })
  ui().set({ fitMode: true, cropping: null, editingText: null })
}

/** Smart Cascade Resize: halaman aktif digandakan ke beberapa rasio sebagai halaman baru yang tetap bisa diedit. */
export function cascade(sizes: { name: string; w: number; h: number }[]) {
  const doc = useDoc.getState().doc!, page = currentPage()
  const copies = sizes.map((s) => ({ ...pageInSize(doc, clonePage(page), s.w, s.h), name: s.name }))
  if (!copies.length) return
  useDoc.getState().edit((d) => { d.pages.splice(d.pages.findIndex((p) => p.id === page.id) + 1, 0, ...copies) })
  goPage(copies[0].id)
}

// ---- Seamless Carousel ----
export const MAX_SLIDES = 20
export function addPanorama(w: number, h: number, slides: number) {
  const page = makePage({ width: w * slides, height: h, slideW: w })
  useDoc.getState().edit((d) => {
    // Proyek yang masih kosong langsung menjadi panorama
    if (d.pages.length === 1 && !d.pages[0].objects.length) { d.width = w; d.height = h; d.pages = [page]; return }
    d.pages.splice(d.pages.findIndex((p) => p.id === currentPage().id) + 1, 0, page)
  })
  goPage(page.id)
}

export function setSlides(n: number) {
  const { slideW, width } = pageSize(), have = slideCount(pageSize()), next = Math.min(MAX_SLIDES, Math.max(2, n))
  if (!slideW || next === have) return
  const limit = slideW * next
  editPage((p) => {
    p.width = limit
    // Latar yang membentang sampai ujung panorama ikut memanjang
    for (const o of p.objects) if (next > have && !o.rotation && !o.locked && (o.type === 'shape' && o.shape === 'rect') && o.x <= slideW * 0.01 && o.x + o.width >= width * 0.99) o.width += limit - width
    if (next < have) p.objects = p.objects.filter((o) => boxOf(o).x < limit - 1)
  })
  ui().set({ fitMode: true, sel: ui().sel.filter((id) => currentPage().objects.some((o) => o.id === id)) })
}

/** Pindah mode: ke halaman pertama jenis itu, atau buat baru bila belum ada. */
export function switchMode(mode: 'design' | 'carousel') {
  const d = useDoc.getState().doc!, now = currentPage().slideW ? 'carousel' : 'design'
  if (now === mode) return
  const found = d.pages.find((p) => !!p.slideW === (mode === 'carousel'))
  if (found) return goPage(found.id)
  if (mode === 'carousel') return ui().set({ modal: 'carousel' })
  const page = makePage()
  useDoc.getState().edit((x) => { x.pages.push(page) })
  goPage(page.id)
}
