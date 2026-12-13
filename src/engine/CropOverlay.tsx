import { useState } from 'react'
import { Circle, Group, Image as KImage, Rect } from 'react-konva'
import type Konva from 'konva'
import type { ImageObj } from '../types'
import { clamp } from '../lib/util'
import { patchObjects } from '../stores/actions'
import { useUI } from '../stores/uiStore'
import { coverCrop } from './crop'
import { photoWindow } from './draw'
import { toPage, type Box } from './geometry'
import { tracePath } from './paths'
import { useGraded } from './useObjectImage'

// Semua koordinat di sini lokal terhadap objek (sebelum rotasi), dalam satuan halaman.
export interface CropState { frame: Box; img: Box }

const flip = (c: ImageObj['crop'], o: ImageObj) => ({ ...c, x: o.flipX ? 1 - c.x - c.w : c.x, y: o.flipY ? 1 - c.y - c.h : c.y })

function initial(o: ImageObj): CropState {
  const win = photoWindow(o), c = flip(o.crop, o), w = win.w / c.w, h = win.h / c.h
  return { frame: win, img: { x: win.x - c.x * w, y: win.y - c.y * h, w, h } }
}
/** Foto harus selalu menutupi bingkai. */
const cover = (img: Box, f: Box): Box => ({ ...img, x: clamp(img.x, f.x + f.w - img.w, f.x), y: clamp(img.y, f.y + f.h - img.h, f.y) })

export function useCrop(o: ImageObj) {
  const [s, setS] = useState(() => initial(o))
  const min = Math.max(s.frame.w / o.naturalW, s.frame.h / o.naturalH) // skala terkecil yang masih menutup bingkai
  const zoom = s.img.w / o.naturalW / min
  const setZoom = (z: number) => setS(({ frame: f, img }) => {
    const w = o.naturalW * min * z, h = o.naturalH * min * z, k = w / img.w
    const cx = f.x + f.w / 2, cy = f.y + f.h / 2
    return { frame: f, img: cover({ x: cx - (cx - img.x) * k, y: cy - (cy - img.y) * k, w, h }, f) }
  })
  const commit = () => {
    const { frame: f, img } = s, win = photoWindow(o)
    const p = toPage(o, f.x - win.x, f.y - win.y)
    const crop = flip({ x: (f.x - img.x) / img.w, y: (f.y - img.y) / img.h, w: f.w / img.w, h: f.h / img.h }, o)
    patchObjects([o.id], { crop, x: p.x, y: p.y, width: o.width + f.w - win.w, height: o.height + f.h - win.h })
    useUI.getState().set({ cropping: null })
  }
  const reset = () => setS({ ...initial({ ...o, crop: coverCrop(o.naturalW, o.naturalH, photoWindow(o).w, photoWindow(o).h) }) })
  return { s, setS, zoom, setZoom, commit, reset }
}

export function CropOverlay({ o, crop, zoom }: { o: ImageObj; crop: ReturnType<typeof useCrop>; zoom: number }) {
  const { s, setS } = crop, { frame: f, img } = s
  const photo = useGraded(o)
  const r = 7 / zoom
  const picture = (opacity: number) => photo && (
    <KImage image={photo} listening={false} opacity={opacity} x={o.flipX ? img.x + img.w : img.x} y={o.flipY ? img.y + img.h : img.y} width={img.w} height={img.h} scaleX={o.flipX ? -1 : 1} scaleY={o.flipY ? -1 : 1} />
  )
  // Frame tidak punya pegangan: di sini hanya fotonya yang bergerak, ukuran bingkainya tetap
  const handles = o.isFrame || o.mask === 'polaroid' ? [] : [[0, 0], [0.5, 0], [1, 0], [0, 0.5], [1, 0.5], [0, 1], [0.5, 1], [1, 1]]
  const moveHandle = (hx: number, hy: number) => (e: Konva.KonvaEventObject<DragEvent>) => {
    const n = e.target, m = 16
    let { x, y, w, h } = f
    const r2 = x + w, b = y + h
    if (hx === 0) { x = clamp(n.x(), img.x, r2 - m); w = r2 - x }
    if (hx === 1) w = clamp(n.x(), x + m, img.x + img.w) - x
    if (hy === 0) { y = clamp(n.y(), img.y, b - m); h = b - y }
    if (hy === 1) h = clamp(n.y(), y + m, img.y + img.h) - y
    n.position({ x: x + w * hx, y: y + h * hy })
    setS({ img, frame: { x, y, w, h } })
  }
  return (
    <Group x={o.x} y={o.y} rotation={o.rotation}>
      {picture(0.35)}
      {o.isFrame && o.mask !== 'polaroid'
        ? <Group clipFunc={(c) => tracePath((c as unknown as { _context: CanvasRenderingContext2D })._context, o.mask === 'none' ? 'rect' : o.mask, o.width, o.height, o.cornerRadius)}>{picture(1)}</Group>
        : <Group clipX={f.x} clipY={f.y} clipWidth={f.w} clipHeight={f.h}>{picture(1)}</Group>}
      <Rect
        x={img.x} y={img.y} width={img.w} height={img.h} fill="transparent" draggable
        // Klik (bukan seret) di luar bingkai = selesai
        onClick={(e) => { const p = e.target.getRelativePointerPosition(); if (p && (p.x < f.x - img.x || p.y < f.y - img.y || p.x > f.x - img.x + f.w || p.y > f.y - img.y + f.h)) crop.commit() }}
        onDragMove={(e) => { const next = cover({ ...img, x: e.target.x(), y: e.target.y() }, f); e.target.position(next); setS({ frame: f, img: next }) }}
      />
      <Rect listening={false} x={f.x} y={f.y} width={f.w} height={f.h} stroke="#0A0A0A" strokeWidth={3 / zoom} opacity={0.5} />
      <Rect listening={false} x={f.x} y={f.y} width={f.w} height={f.h} stroke="#FFFFFF" strokeWidth={1.5 / zoom} />
      {[1 / 3, 2 / 3].flatMap((t) => [
        <Rect key={`v${t}`} listening={false} x={f.x + f.w * t} y={f.y} width={0.75 / zoom} height={f.h} fill="#FFFFFF" opacity={0.6} />,
        <Rect key={`h${t}`} listening={false} x={f.x} y={f.y + f.h * t} width={f.w} height={0.75 / zoom} fill="#FFFFFF" opacity={0.6} />,
      ])}
      {handles.map(([hx, hy]) => (
        <Circle key={`${hx}${hy}`} x={f.x + f.w * hx} y={f.y + f.h * hy} radius={r} hitStrokeWidth={12 / zoom} fill="#FFFFFF" stroke="#0A0A0A" strokeWidth={1 / zoom} draggable onDragMove={moveHandle(hx, hy)} />
      ))}
    </Group>
  )
}
