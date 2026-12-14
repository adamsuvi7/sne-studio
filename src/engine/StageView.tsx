import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Group, Layer, Line, Rect, Shape, Stage, Transformer } from 'react-konva'
import type Konva from 'konva'
import type { DesignObject, ImageObj, TextObj } from '../types'
import { ensureFont, onFontReady } from '../lib/fonts'
import { fontKeys } from './textLayout'
import { isImageFile } from '../lib/images'
import { clamp, isTyping, uid } from '../lib/util'
import { cloneObjects, makeDraw } from './factory'
import { fillImage, refitCrop } from './crop'
import { isBackdrop } from './frames'
import { tracePath } from './paths'
import { CropOverlay, useCrop } from './CropOverlay'
import { drawBackground, strokePath } from './draw'
import { boxOf, hitObject, intersects, toLocal, unionBox, type Box } from './geometry'
import { DropGhost, ObjectNode, nodes } from './ObjectNode'
import { scaleObject } from './resize'
import { snapEdge, snapMove, type Guide } from './snapping'
import { TextEditor } from './TextEditor'
import { fitView, screenToPage, zoomTo } from './view'
import { sizeOf } from './size'
import { Rulers, SliceChrome, SliceGuides } from './SliceOverlay'
import { addObjects, dropTarget, expandGroups, insertImage, numberSlots, patchObjects, select, setGrade, type ImageSource } from '../stores/actions'
import { useAssets } from '../stores/assetStore'
import { findPage, useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'
import { referenceFrom } from '../engines/colorGrading/gradeClient'
import { newGrade } from '../engines/colorGrading/types'
import { CropBar } from '../components/CropBar'

const SNAP_PX = 6
export const DND = 'application/x-cravto'
export type DragPayload = { kind: 'objects'; objects: DesignObject[] } | { kind: 'image'; image: ImageSource }

/** Isi seretan dari panel. Browser menyembunyikan dataTransfer selama dragover, padahal pratinjau di frame butuh fotonya. */
let dragged: DragPayload | null = null
export function startDnd(e: React.DragEvent, p: DragPayload) {
  dragged = p
  e.dataTransfer.setData(DND, JSON.stringify(p))
  e.dataTransfer.effectAllowed = 'copy'
}

const ui = () => useUI.getState()
/** Tandai frame tujuan; hanya menulis state saat tujuannya berganti. */
const aim = (f: ImageObj | undefined, image: ImageSource | null, from?: string) => {
  if (ui().drop?.frame !== f?.id) ui().set({ drop: f ? { frame: f.id, image: image && { src: image.src, w: image.w, h: image.h }, from } : null })
}
const page = () => findPage(useDoc.getState().doc!, ui().pageId)
const size = () => sizeOf(useDoc.getState().doc!, page())
const topAt = (x: number, y: number, ok: (o: DesignObject) => boolean = () => true) =>
  [...page().objects].reverse().find((o) => !o.hidden && !(o.type === 'image' && o.followId) && ok(o) && hitObject(o, x, y)) // potongan subjek tembus klik: teks di belakangnya tetap bisa diseret

/** Seperti klik ganda: frame terkunci tetap kena, karena yang terkunci posisinya, bukan fotonya. */
const openable = (o: DesignObject) => !o.locked || (o.type === 'image' && o.isFrame)
/** Objek yang terpilih saat diklik. Gradasi terkunci di atas frame latar tembus klik ke framenya; gradasinya sendiri dipilih dari panel Lapisan. */
const pickAt = (x: number, y: number) => {
  const hit = topAt(x, y), below = hit && !openable(hit) ? topAt(x, y, openable) : undefined
  return below?.locked ? below : hit
}

/** Jadikan foto di canvas sebagai referensi warna untuk foto-foto target. */
async function applyCanvasReference(ref: ImageObj, targets: string[]) {
  ui().set({ pickRefFor: null })
  const ids = targets.filter((id) => id !== ref.id)
  if (!ref.originalSrc || !ids.length) return ui().notify('Pilih foto lain sebagai referensi', true)
  try {
    const reference = await referenceFrom(ref.originalSrc, ref.name)
    ui().set({ lastReference: reference, sel: ids })
    setGrade(ids, (c) => ({ ...(c ?? newGrade()), reference }))
  } catch { ui().notify('Foto referensi tidak bisa dibaca', true) }
}

export function StageView() {
  const doc = useDoc((s) => s.doc)!
  const { pageId, sel, zoom, pan, viewport, editingText, cropping, drawing, draw, pickRefFor, split, fitMode, rulers, safe, drop } = useUI()
  const cur = findPage(doc, pageId)
  const { width: W, height: H, slideW } = useMemo(() => sizeOf(doc, cur), [doc, cur])
  const showRulers = rulers ?? !!slideW
  const host = useRef<HTMLDivElement>(null)
  const content = useRef<Konva.Layer>(null)
  const tr = useRef<Konva.Transformer>(null)
  const [guides, setGuides] = useState<Guide[]>([])
  const [marquee, setMarquee] = useState<Box | null>(null)
  const [stroke, setStroke] = useState<number[] | null>(null)
  const [badge, setBadge] = useState<{ x: number; y: number; text: string } | null>(null)
  const [space, setSpace] = useState(false)
  const [panning, setPanning] = useState(false)
  const [hover, setHover] = useState<string | null>(null)
  const cropApi = useRef<ReturnType<typeof useCrop> | null>(null)

  const picked = cur.objects.filter((o) => sel.includes(o.id) && !o.hidden)
  const crop = picked.find((o): o is ImageObj => o.id === cropping && o.type === 'image' && !!o.originalSrc)
  const editing = cur.objects.find((o): o is TextObj => o.id === editingText && o.type === 'text')
  const locked = picked.some((o) => o.locked)

  // ---- ukuran area kerja ----
  useLayoutEffect(() => {
    const el = host.current!
    const ro = new ResizeObserver(() => ui().set({ viewport: { w: el.clientWidth, h: el.clientHeight } }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useLayoutEffect(() => { if (fitMode) fitView() }, [fitMode, viewport, W, H, cur.id])

  // ---- font: ukur & gambar ulang begitu siap ----
  const fonts = [...new Set(cur.objects.flatMap((o) => (o.type === 'text' ? fontKeys(o) : [])))].join('\n')
  useEffect(() => { fonts.split('\n').filter(Boolean).forEach((f) => void ensureFont(f)) }, [fonts])
  useEffect(() => onFontReady(() => { useDoc.getState().remeasure(); content.current?.batchDraw() }), [])

  // ---- transformer mengikuti seleksi ----
  useLayoutEffect(() => {
    const t = tr.current
    if (!t) return
    t.nodes(crop || editing ? [] : picked.flatMap((o) => nodes.get(o.id) ?? []))
    t.forceUpdate()
  })

  // ---- spasi = geser kanvas ----
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || isTyping(e.target)) return
      // Tombol yang difokuskan lewat keyboard tetap bisa ditekan dengan Spasi; yang baru diklik mouse tidak boleh mengganggu geser kanvas
      if (e.type === 'keydown' && e.target instanceof Element && e.target.closest('button, select, input')?.matches(':focus-visible')) return
      e.preventDefault()
      setSpace(e.type === 'keydown')
    }
    const off = () => setSpace(false)
    window.addEventListener('keydown', on); window.addEventListener('keyup', on); window.addEventListener('blur', off)
    return () => { window.removeEventListener('keydown', on); window.removeEventListener('keyup', on); window.removeEventListener('blur', off) }
  }, [])

  // ---- roda mouse: harus non-passive supaya Ctrl+scroll tidak memperbesar browser ----
  useEffect(() => {
    const el = host.current!
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) return zoomTo(ui().zoom * Math.exp(-clamp(e.deltaY, -22, 22) * 0.01), { x: e.clientX - r.left, y: e.clientY - r.top })
      const c = ui().cropping && cropApi.current
      if (c) return c.setZoom(clamp(c.zoom * Math.exp(-clamp(e.deltaY, -60, 60) * 0.004), 1, 5))
      const { pan: p, set } = ui()
      const [dx, dy] = e.shiftKey && !e.deltaX ? [e.deltaY, 0] : [e.deltaX, e.deltaY]
      set({ pan: { x: p.x - dx, y: p.y - dy }, fitMode: false })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  const local = useCallback((e: { clientX: number; clientY: number }) => {
    const r = host.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }, [])

  /** Lacak pointer sampai dilepas, di mana pun kursornya. */
  const track = (e: PointerEvent, move: (e: PointerEvent) => void, end: (cancelled: boolean) => void) => {
    const id = e.pointerId
    const mv = (ev: PointerEvent) => { if (ev.pointerId === id) move(ev) }
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      end(ev.type === 'pointercancel')
    }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }

  const startPan = (e: PointerEvent) => {
    const s = { x: e.clientX, y: e.clientY }, p0 = ui().pan
    setPanning(true)
    track(e, (m) => ui().set({ pan: { x: p0.x + m.clientX - s.x, y: p0.y + m.clientY - s.y }, fitMode: false }), () => setPanning(false))
  }

  const startStroke = (e: PointerEvent) => {
    const p = screenToPage(...xy(local(e)))
    const pts = [p.x, p.y]
    const { tool, color, size, smooth } = ui().draw
    setStroke([...pts])
    track(e, (m) => {
      for (const ev of m.getCoalescedEvents?.() ?? [m]) {
        const q = screenToPage(...xy(local(ev)))
        if (Math.hypot(q.x - pts[pts.length - 2], q.y - pts[pts.length - 1]) > 1.5 / ui().zoom) pts.push(q.x, q.y)
      }
      setStroke([...pts])
    }, () => {
      setStroke(null)
      const k = STROKE[tool]
      const obj = makeDraw(smoothPoints(pts.length < 4 ? [...pts, pts[0] + 0.1, pts[1] + 0.1] : pts, smooth), color, size * k.width, k.opacity, 'Goresan')
      useDoc.getState().edit((d) => { findPage(d, ui().pageId).objects.push(obj) })
    })
  }

  const startMarquee = (e: PointerEvent, additive: string[]) => {
    const a = screenToPage(...xy(local(e)))
    track(e, (m) => {
      const b = screenToPage(...xy(local(m)))
      const box = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
      setMarquee(box)
      select([...additive, ...page().objects.filter((o) => !o.hidden && !o.locked && intersects(boxOf(o), box)).map((o) => o.id)])
    }, () => setMarquee(null))
  }

  const startDrag = (e: PointerEvent, hit: DesignObject, narrow: boolean) => {
    const s = { x: e.clientX, y: e.clientY }
    const tag = `g:drag${uid()}`
    let ids: string[] = [], start = new Map<string, DesignObject>(), box: Box = { x: 0, y: 0, w: 0, h: 0 }, others: Box[] = []
    let moving = false
    const begin = (alt: boolean) => {
      moving = true
      const movable = page().objects.filter((o) => ui().sel.includes(o.id) && !o.locked)
      if (alt) {
        // Alt+drag: salinan yang digeser, aslinya tetap
        const copies = numberSlots(cloneObjects(movable))
        ids = copies.map((o) => o.id)
        useDoc.getState().edit((d) => { findPage(d, ui().pageId).objects.push(...copies) }, `${tag}:${ids.join()}`)
        ui().set({ sel: ids })
      } else ids = movable.map((o) => o.id)
      const set = new Set(ids)
      start = new Map(page().objects.filter((o) => set.has(o.id)).map((o) => [o.id, o]))
      box = unionBox([...start.values()].map(boxOf))
      others = page().objects.filter((o) => !set.has(o.id) && !o.hidden).map(boxOf)
    }
    track(e, (m) => {
      if (!moving) {
        if (Math.hypot(m.clientX - s.x, m.clientY - s.y) < 4) return
        begin(m.altKey)
      }
      if (!ids.length) return
      let dx = (m.clientX - s.x) / ui().zoom, dy = (m.clientY - s.y) / ui().zoom
      if (m.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0 }
      const { width, height, slideW: sw } = size()
      const snap = m.ctrlKey || m.metaKey ? { dx: 0, dy: 0, guides: [] } : snapMove({ ...box, x: box.x + dx, y: box.y + dy }, others, width, height, SNAP_PX / ui().zoom, sw)
      if (!(m.shiftKey && dx === 0)) dx += snap.dx
      if (!(m.shiftKey && dy === 0)) dy += snap.dy
      setGuides(snap.guides)
      patchObjects(ids, (o) => ({ x: start.get(o.id)!.x + dx, y: start.get(o.id)!.y + dy }), tag)
      const photo = ids.length === 1 ? start.get(ids[0]) : undefined
      if (photo?.type !== 'image' || photo.isFrame || !photo.originalSrc) return
      // Latar yang sudah terisi dilewati: kalau tidak, foto tidak pernah bisa ditaruh di atasnya. Ctrl = geser bebas.
      const ok = (f: ImageObj) => !f.originalSrc || !isBackdrop(f, size()), p = screenToPage(...xy(local(m)))
      const target = m.ctrlKey || m.metaKey ? undefined : dropTarget(p.x, p.y, ok) ?? dropTarget(box.x + dx + box.w / 2, box.y + dy + box.h / 2, ok)
      aim(target, { src: photo.originalSrc, w: photo.naturalW, h: photo.naturalH, name: photo.name }, photo.id)
    }, (cancelled) => {
      setGuides([])
      if (!moving) { if (narrow) select([hit.id]); return }
      // Foto yang dilepas di atas frame masuk ke frame itu
      const frame = ui().drop && page().objects.find((x) => x.id === ui().drop!.frame), o = page().objects.find((x) => x.id === ids[0])
      ui().set({ drop: null })
      if (cancelled || !frame || o?.type !== 'image') return
      useDoc.getState().edit((d) => {
        const pg = findPage(d, ui().pageId), f = pg.objects.find((x) => x.id === frame.id) as ImageObj
        Object.assign(f, fillImage(f, o.originalSrc!, o.naturalW, o.naturalH), { name: o.name, gradeParams: o.gradeParams, flipX: o.flipX, flipY: o.flipY })
        pg.objects = pg.objects.filter((x) => x.id !== o.id)
      }, `${tag}:${ids.join()}`)
      select([frame.id])
    })
  }

  const touches = useRef(new Map<number, { x: number; y: number }>())
  const onDown = (k: Konva.KonvaEventObject<PointerEvent>) => {
    const e = k.evt
    const t = touches.current
    if (e.pointerType === 'touch') {
      t.set(e.pointerId, local(e))
      track(e, (m) => {
        const before = [...t.values()]
        t.set(m.pointerId, local(m))
        if (t.size !== 2) return
        // Cubit dua jari: zoom + geser kanvas
        const now = [...t.values()], mid = (a: { x: number; y: number }[]) => ({ x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 })
        const len = (a: { x: number; y: number }[]) => Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1
        const c0 = mid(before), c1 = mid(now)
        zoomTo((ui().zoom * len(now)) / len(before), c0)
        const p = ui().pan
        ui().set({ pan: { x: p.x + c1.x - c0.x, y: p.y + c1.y - c0.y } })
      }, () => t.delete(e.pointerId))
      if (t.size > 1) return
    }
    if (e.button === 1 || space) { e.preventDefault(); return startPan(e) }
    if (ui().menu) ui().set({ menu: null })
    if (k.target.getParent() === tr.current || k.target !== k.target.getStage()) return // pegangan transformer / crop / pembagi
    if (ui().cropping) return crop ? cropApi.current?.commit() : ui().set({ cropping: null })
    const p = screenToPage(...xy(local(e)))
    if (ui().editingText) (document.activeElement as HTMLElement | null)?.blur()
    if (ui().pickRefFor) {
      const ref = topAt(p.x, p.y, (o) => o.type === 'image' && !!o.originalSrc)
      if (ref) void applyCanvasReference(ref as ImageObj, ui().pickRefFor!)
      else ui().set({ pickRefFor: null })
      return
    }
    if (ui().drawing && e.button === 0) return startStroke(e)

    const hit = pickAt(p.x, p.y)
    const add = e.shiftKey
    if (e.button === 2) { if (hit ? !ui().sel.includes(hit.id) : true) select(hit ? [hit.id] : []); return }
    if (!hit) { if (!add) select([]); return startMarquee(e, add ? ui().sel : []) }
    const already = ui().sel.includes(hit.id)
    if (add) {
      const unit = expandGroups([hit.id])
      select(already ? ui().sel.filter((id) => !unit.includes(id)) : [...ui().sel, hit.id])
    } else if (!already) select([hit.id])
    if (hit.locked) return add ? undefined : startMarquee(e, [])
    startDrag(e, hit, already && !add && ui().sel.length > 1)
  }

  const onDouble = (e: MouseEvent | TouchEvent) => {
    const at = 'changedTouches' in e ? e.changedTouches[0] : e
    const p = screenToPage(...xy(local(at)))
    const hit = topAt(p.x, p.y, openable)
    if (!hit || ui().drawing || ui().cropping) return
    // Klik ganda menembus grup: pilih anggotanya langsung
    ui().set({ sel: [hit.id] })
    if (hit.type === 'text') ui().set({ editingText: hit.id })
    if (hit.type === 'image') ui().set(hit.originalSrc ? { cropping: hit.id } : { panel: 'uploads' })
  }

  // ---- resize & rotate ----
  const gesture = useRef<{ tag: string; anchor: string; moved: Box[] } | null>(null)
  const onTransformStart = () => {
    const ids = new Set(sel)
    gesture.current = { tag: `g:tf${uid()}`, anchor: tr.current?.getActiveAnchor() ?? '', moved: cur.objects.filter((o) => !ids.has(o.id) && !o.hidden).map(boxOf) }
  }
  const onTransform = () => {
    const g = gesture.current!, ids = ui().sel
    const corner = /^(top|bottom)-(left|right)$/.test(g.anchor)
    patchObjects(ids, (o) => {
      const n = nodes.get(o.id)
      if (!n) return {}
      const kx = Math.abs(n.scaleX()), ky = Math.abs(n.scaleY())
      n.scale({ x: 1, y: 1 })
      const pos = { x: n.x(), y: n.y(), rotation: normalizeAngle(n.rotation()) }
      if (g.anchor === 'rotater') return pos
      let next: Partial<DesignObject>
      if (ids.length > 1 || (o.type === 'text' && corner)) next = scaleObject(o, kx)
      else {
        next = { width: Math.max(4, o.width * kx), height: Math.max(4, o.height * ky) }
        if (o.type === 'image' && !corner) (next as Partial<ImageObj>).crop = refitCrop(o, next.width!, next.height!)
      }
      n.size({ width: next.width!, height: next.height! })
      return { ...next, ...pos }
    }, g.tag)
    if (g.anchor === 'rotater') {
      const p = tr.current!.getStage()!.getPointerPosition()
      const o = page().objects.find((x) => x.id === ids[0])
      if (p && o) setBadge({ x: p.x + 18, y: p.y + 18, text: `${Math.round(ids.length > 1 ? normalizeAngle(tr.current!.rotation()) : o.rotation)}°` })
    } else {
      const b = unionBox(page().objects.filter((o) => ids.includes(o.id)).map((o) => (ids.length > 1 ? boxOf(o) : { x: 0, y: 0, w: o.width, h: o.height })))
      const p = tr.current!.getStage()!.getPointerPosition()
      if (p) setBadge({ x: p.x + 18, y: p.y + 18, text: `${Math.round(b.w)} × ${Math.round(b.h)}` })
    }
  }
  const onTransformEnd = () => { gesture.current = null; setGuides([]); setBadge(null) }

  /** Snap tepi yang ditarik ke garis bantu (hanya saat tidak dirotasi). Kotak dalam koordinat layar. */
  const boundBox = (old: BBox, box: BBox): BBox => {
    if (Math.abs(box.width) < 6 || Math.abs(box.height) < 6) return old
    const g = gesture.current
    if (!g || g.anchor === 'rotater' || Math.abs(box.rotation) > 0.001) return box
    const { zoom: z, pan: p } = ui(), tol = SNAP_PX / z, { width, height, slideW: sw } = size()
    const L = (box.x - p.x) / z, T = (box.y - p.y) / z, R = L + box.width / z, B = T + box.height / z
    const a = g.anchor, ratio = old.width / old.height, corner = a.includes('-') && !/middle|center/.test(a)
    const sx = /left|right/.test(a) ? snapEdge(a.includes('left') ? L : R, 'x', g.moved, width, height, tol, sw) : null
    const sy = /top|bottom/.test(a) ? snapEdge(a.includes('top') ? T : B, 'y', g.moved, width, height, tol, sw) : null
    let l = L, t = T, r = R, b = B
    const found: Guide[] = []
    const setX = (v: number) => { if (a.includes('left')) l = v; else r = v }
    const setY = (v: number) => { if (a.includes('top')) t = v; else b = v }
    if (sx) { setX(sx.pos); found.push(sx.guide); if (corner) setY(a.includes('top') ? b - (r - l) / ratio : t + (r - l) / ratio) }
    else if (sy) { setY(sy.pos); found.push(sy.guide); if (corner) setX(a.includes('left') ? r - (b - t) * ratio : l + (b - t) * ratio) }
    setGuides(found)
    return { x: l * z + p.x, y: t * z + p.y, width: (r - l) * z, height: (b - t) * z, rotation: box.rotation }
  }

  // ---- drop dari panel atau dari komputer ----
  useEffect(() => {
    const end = () => { dragged = null; ui().set({ drop: null }) }
    window.addEventListener('dragend', end)
    return () => window.removeEventListener('dragend', end)
  }, [])
  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    const files = e.dataTransfer.types.includes('Files'), p = screenToPage(...xy(local(e)))
    const image = !files && dragged?.kind === 'image' ? dragged.image : null
    aim((files || image) && !e.ctrlKey && !e.metaKey ? dropTarget(p.x, p.y) : undefined, image)
  }
  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    ui().set({ drop: null })
    const at = screenToPage(...xy(local(e))), into = e.ctrlKey || e.metaKey ? null : dropTarget(at.x, at.y) ?? null
    const raw = e.dataTransfer.getData(DND)
    if (raw) {
      const d = JSON.parse(raw) as DragPayload
      if (d.kind === 'image') insertImage(d.image, at, into)
      else addObjects(cloneObjects(d.objects), at)
      return
    }
    const files = [...e.dataTransfer.files].filter(isImageFile)
    // Beberapa file sekaligus: yang pertama ke frame yang dituju, sisanya ke slot kosong berikutnya
    for (const [i, a] of (await useAssets.getState().upload(files)).entries()) {
      const all = page().objects, at0 = all.findIndex((o) => o.id === into?.id)
      const empty = into && i ? [...all.slice(at0), ...all.slice(0, at0)].find((o): o is ImageObj => o.type === 'image' && o.isFrame && !o.originalSrc && !o.hidden) ?? null : into
      insertImage({ src: `asset:${a.id}`, w: a.width, h: a.height, name: a.name }, at, empty)
    }
  }

  const one = picked.length === 1 ? picked[0] : null
  const anchors = locked ? [] : anchorsFor(picked)
  const splitObj = one?.type === 'image' && split != null && !crop ? one : null
  const target = drop && cur.objects.find((o): o is ImageObj => o.id === drop.frame && o.type === 'image')
  const hovered = hover && !sel.includes(hover) ? cur.objects.find((o) => o.id === hover) : undefined
  const cursor = panning ? 'grabbing' : space ? 'grab' : drawing || pickRefFor ? 'crosshair' : hovered ? 'move' : undefined

  return (
    <div
      ref={host} className="stage" style={{ cursor }} data-testid="stage"
      onDragOver={onDragOver}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) ui().set({ drop: null }) }}
      onDrop={(e) => void onDrop(e)}
      onContextMenu={(e) => { e.preventDefault(); ui().set({ menu: { x: e.clientX, y: e.clientY } }) }}
    >
      <Stage
        width={viewport.w} height={viewport.h} onPointerDown={onDown}
        onDblClick={(k) => onDouble(k.evt)} onDblTap={(k) => onDouble(k.evt)}
        onPointerMove={(k) => {
          if (k.evt.buttons || k.evt.pointerType === 'touch') return
          const p = screenToPage(...xy(local(k.evt)))
          const id = pickAt(p.x, p.y)?.id ?? null
          if (id !== hover) setHover(id)
        }}
        onPointerLeave={() => setHover(null)}
      >
        <Layer ref={content} listening={false}>
          <Group x={pan.x} y={pan.y} scaleX={zoom} scaleY={zoom} clipX={0} clipY={0} clipWidth={W} clipHeight={H}>
            {!cur.background && <Shape sceneFunc={(c) => checker(c._context as CanvasRenderingContext2D, W, H, 10 / zoom)} />}
            <Shape sceneFunc={(c) => drawBackground(c._context as CanvasRenderingContext2D, cur.background, W, H)} />
            {cur.objects.map((o) => o.hidden || o.id === editingText || o.id === crop?.id ? null : (
              <Fragment key={o.id}>
                <ObjectNode o={o} dim={o.id === drop?.from} />
                {drop?.frame === o.id && drop.image && o.type === 'image' && <DropGhost o={o} image={drop.image} />}
              </Fragment>
            ))}
            {stroke && (
              <Shape sceneFunc={(c) => {
                const x = c._context as CanvasRenderingContext2D, k = STROKE[draw.tool]
                x.globalAlpha = k.opacity; x.strokeStyle = draw.color; x.lineWidth = draw.size * k.width; x.lineCap = x.lineJoin = 'round'
                strokePath(x, stroke); x.stroke()
              }} />
            )}
          </Group>
        </Layer>
        <Layer>
          <Group x={pan.x} y={pan.y} scaleX={zoom} scaleY={zoom}>
            <SliceGuides w={W} h={H} slideW={slideW} zoom={zoom} safe={safe} />
            {hovered && !drawing && !crop && <Outline o={hovered} zoom={zoom} />}
            {picked.length > 1 && !crop && picked.map((o) => <Outline key={o.id} o={o} zoom={zoom} thin />)}
            {one && !crop && !editing && <Outline o={one} zoom={zoom} dash={one.locked} />}
            {target && <FrameGlow o={target} zoom={zoom} />}
            {crop && <CropHost key={crop.id} o={crop} zoom={zoom} apiRef={cropApi} />}
            {splitObj && <SplitHandle o={splitObj} zoom={zoom} at={split!} />}
            {marquee && <Rect listening={false} {...{ x: marquee.x, y: marquee.y, width: marquee.w, height: marquee.h }} fill="rgba(161,161,170,0.18)" stroke="#A1A1AA" strokeWidth={1 / zoom} />}
            {guides.map((g, i) => {
              const pts = g.axis === 'x' ? [g.pos, g.from, g.pos, g.to] : [g.from, g.pos, g.to, g.pos]
              const tick = 5 / zoom
              return (
                <Group key={i} listening={false}>
                  <Line points={pts} stroke="#FFFFFF" strokeWidth={3 / zoom} opacity={0.85} />
                  <Line points={pts} stroke="#0A0A0A" strokeWidth={1.25 / zoom} dash={g.gap ? undefined : [4 / zoom, 3 / zoom]} />
                  {g.gap && [g.from, g.to].map((v, j) => <Line key={j} points={g.axis === 'x' ? [g.pos - tick, v, g.pos + tick, v] : [v, g.pos - tick, v, g.pos + tick]} stroke="#0A0A0A" strokeWidth={1.25 / zoom} />)}
                </Group>
              )
            })}
          </Group>
          <Transformer
            ref={tr} enabledAnchors={anchors} rotateEnabled={!locked} keepRatio shiftBehavior="inverted" flipEnabled={false} ignoreStroke
            rotationSnaps={SNAPS} rotationSnapTolerance={4} rotateAnchorOffset={26} rotateAnchorCursor="grab"
            anchorSize={11} anchorCornerRadius={6} anchorFill="#FFFFFF" anchorStroke="#0A0A0A" anchorStrokeWidth={1} borderStroke="#FFFFFF" borderStrokeWidth={1.25}
            anchorStyleFunc={(a: Konva.Rect) => {
              if (a.hasName('middle-left') || a.hasName('middle-right')) { a.width(7); a.offsetX(3.5); a.height(20); a.offsetY(10); a.cornerRadius(4) }
              if (a.hasName('top-center') || a.hasName('bottom-center')) { a.height(7); a.offsetY(3.5); a.width(20); a.offsetX(10); a.cornerRadius(4) }
              a.hitStrokeWidth(14)
            }}
            boundBoxFunc={boundBox} onTransformStart={onTransformStart} onTransform={onTransform} onTransformEnd={onTransformEnd}
          />
        </Layer>
      </Stage>
      {slideW && !crop && <SliceChrome w={W} h={H} slideW={slideW} zoom={zoom} pan={pan} />}
      {showRulers && <Rulers zoom={zoom} pan={pan} viewport={viewport} slideW={slideW} sel={picked.length ? unionBox(picked.map(boxOf)) : null} />}
      {editing && <TextEditor key={editing.id} o={editing} />}
      {badge && <div className="badge" style={{ left: badge.x, top: badge.y }}>{badge.text}</div>}
      {pickRefFor && <div className="hint">Klik foto lain di canvas sebagai referensi warna<button onClick={() => ui().set({ pickRefFor: null })}>Batal</button></div>}
      {crop && <CropBar api={cropApi} id={crop.id} />}
    </div>
  )
}

type BBox = { x: number; y: number; width: number; height: number; rotation: number }
const xy = (p: { x: number; y: number }): [number, number] => [p.x, p.y]
const SNAPS = Array.from({ length: 24 }, (_, i) => i * 15)
const normalizeAngle = (a: number) => { const r = ((((a + 180) % 360) + 360) % 360) - 180; return Math.abs(r) < 0.01 ? 0 : Math.round(r * 10) / 10 }
const STROKE = { pen: { width: 1, opacity: 1 }, marker: { width: 2, opacity: 0.9 }, highlighter: { width: 3.5, opacity: 0.4 } }

const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const SIDES = ['middle-left', 'middle-right']
function anchorsFor(objs: DesignObject[]): string[] {
  if (objs.length !== 1) return CORNERS
  const t = objs[0].type
  if (t === 'line') return SIDES
  if (t === 'text') return [...CORNERS, ...SIDES]
  if (t === 'icon' || t === 'draw') return CORNERS
  return [...CORNERS, ...SIDES, 'top-center', 'bottom-center']
}

/** Rata-rata bergerak; smooth 0..100 menentukan lebar jendelanya. */
function smoothPoints(p: number[], smooth: number): number[] {
  const r = Math.round(smooth / 12), n = p.length / 2
  if (!r || n < 5) return p
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const w = Math.min(r, i, n - 1 - i) // ujung tetap di tempat
    let x = 0, y = 0
    for (let k = i - w; k <= i + w; k++) { x += p[k * 2]; y += p[k * 2 + 1] }
    out.push(x / (2 * w + 1), y / (2 * w + 1))
  }
  return out
}

function checker(ctx: CanvasRenderingContext2D, w: number, h: number, s: number) {
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#E4E4E7'
  for (let y = 0, j = 0; y < h; y += s, j++) for (let x = (j % 2) * s; x < w; x += s * 2) ctx.fillRect(x, y, Math.min(s, w - x), Math.min(s, h - y))
}

/** Garis tepi dua warna: terbaca di atas desain gelap maupun terang. */
function Outline({ o, zoom, thin, dash }: { o: DesignObject; zoom: number; thin?: boolean; dash?: boolean }) {
  const p = { x: o.x, y: o.y, width: o.width, height: o.height, rotation: o.rotation, listening: false, dash: dash ? [6 / zoom, 4 / zoom] : undefined }
  return <><Rect {...p} stroke="#0A0A0A" opacity={0.55} strokeWidth={(thin ? 2 : 3.25) / zoom} /><Rect {...p} stroke="#FFFFFF" strokeWidth={(thin ? 0.75 : 1.25) / zoom} /></>
}

/** Tepi frame tujuan menyala mengikuti bentuknya. */
function FrameGlow({ o, zoom }: { o: ImageObj; zoom: number }) {
  return (
    <Shape listening={false} x={o.x} y={o.y} rotation={o.rotation} sceneFunc={(c) => {
      const x = c._context as CanvasRenderingContext2D
      tracePath(x, o.mask === 'none' || o.mask === 'polaroid' ? 'rect' : o.mask, o.width, o.height, o.cornerRadius)
      x.lineJoin = 'round'
      x.strokeStyle = '#0A0A0A'; x.lineWidth = 7 / zoom; x.globalAlpha = 0.45; x.stroke()
      x.globalAlpha = 1; x.shadowColor = '#FFFFFF'; x.shadowBlur = 22; x.strokeStyle = '#FFFFFF'; x.lineWidth = 4 / zoom; x.stroke()
    }} />
  )
}

function CropHost({ o, zoom, apiRef }: { o: ImageObj; zoom: number; apiRef: React.RefObject<ReturnType<typeof useCrop> | null> }) {
  const crop = useCrop(o)
  useEffect(() => { apiRef.current = crop; window.dispatchEvent(new Event('cravto-crop')) })
  return <CropOverlay o={o} crop={crop} zoom={zoom} />
}

function SplitHandle({ o, zoom, at }: { o: ImageObj; zoom: number; at: number }) {
  return (
    <Group
      x={o.x} y={o.y} rotation={o.rotation}
      onPointerDown={(k) => {
        const stage = k.target.getStage()!
        const move = () => {
          stage.setPointersPositions(window.event)
          const s = stage.getPointerPosition()
          if (!s) return
          const p = screenToPage(s.x, s.y)
          ui().set({ split: clamp(toLocal(o, p.x, p.y).x / o.width, 0, 1) })
        }
        const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
      }}
    >
      <Line points={[o.width * at, 0, o.width * at, o.height]} stroke="#0A0A0A" strokeWidth={4 / zoom} opacity={0.4} hitStrokeWidth={24 / zoom} />
      <Line points={[o.width * at, 0, o.width * at, o.height]} stroke="#FFFFFF" strokeWidth={2 / zoom} listening={false} />
      <Rect x={o.width * at - 14 / zoom} y={o.height / 2 - 14 / zoom} width={28 / zoom} height={28 / zoom} cornerRadius={14 / zoom} fill="#FFFFFF" stroke="#0A0A0A" strokeWidth={1 / zoom} />
      {[-1, 1].map((d) => <Line key={d} listening={false} points={[o.width * at + (d * 4) / zoom, o.height / 2 - 4 / zoom, o.width * at + (d * 8) / zoom, o.height / 2, o.width * at + (d * 4) / zoom, o.height / 2 + 4 / zoom]} stroke="#0A0A0A" strokeWidth={1.5 / zoom} />)}
    </Group>
  )
}
