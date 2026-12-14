import { useEffect, useRef } from 'react'
import type { DesignObject, Page } from '../types'
import { drawObject } from '../engine/draw'
import { boxOf, unionBox } from '../engine/geometry'
import { startDnd } from '../engine/StageView'
import { fontKeys } from '../engine/textLayout'
import { readable } from '../lib/contrast'
import { ensureFont } from '../lib/fonts'
import { addObjects } from '../stores/actions'

/** Ubin yang bisa diklik (ke tengah halaman) atau diseret ke canvas. */
export function DragTile({ make, label, children }: { make: (el: HTMLElement) => DesignObject[]; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button" className="tile" title={label} aria-label={label} draggable
      onClick={(e) => addObjects(make(e.currentTarget))}
      onDragStart={(e) => startDnd(e, { kind: 'objects', objects: make(e.currentTarget) })}
    >{children}</button>
  )
}

/** Kanvas kecil dengan tepi 6 px; `draw` menggambar di bidang (w - 12) × (h - 12). */
export function Preview({ draw, w = 56, h = 56, fonts = [] }: { draw: (ctx: CanvasRenderingContext2D) => void; w?: number; h?: number; fonts?: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, ctx = c.getContext('2d')!
    let live = true
    const paint = () => {
      if (!live) return
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, c.width, c.height)
      ctx.setTransform(2, 0, 0, 2, 12, 12)
      ctx.fillStyle = ctx.strokeStyle = getComputedStyle(c).color
      draw(ctx)
    }
    paint()
    if (fonts.length) void Promise.all(fonts.map(ensureFont)).then(paint)
    const mo = new MutationObserver(paint)
    mo.observe(document.documentElement, { attributeFilter: ['data-theme'] })
    return () => { live = false; mo.disconnect() }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- gambarnya statis
  }, [])
  return <canvas ref={ref} width={w * 2} height={h * 2} className="mini" />
}

const WHITE = '#FFFFFF'
/** Elemen putih di halaman polos yang terang tidak terlihat: pakai warna yang terbaca. Halaman yang sudah berfoto dibiarkan putih. */
export function inkOf({ background: bg, objects }: Page): string {
  return bg?.kind === 'solid' && !objects.some((o) => o.type === 'image') ? readable(bg.color, [WHITE]) : WHITE
}
const inside = (o: DesignObject, s: DesignObject) => { const a = boxOf(o), b = boxOf(s), x = a.x + a.w / 2, y = a.y + a.h / 2; return x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h }
/** Yang sudah punya alas sendiri (teks di dalam balon biru, ikon di tombol) tidak diubah. */
const inked = (objs: DesignObject[], ink: string) => (ink === WHITE ? objs : objs.map((o, i) =>
  (o.type === 'text' || o.type === 'icon') && o.color === WHITE && !objs.slice(0, i).some((s) => s.type === 'shape' && !(s.fill.kind === 'solid' && s.fill.color.endsWith('00') && s.fill.color.length === 9) && inside(o, s))
    ? { ...o, color: ink } : o.type === 'shape' && o.stroke === WHITE && o.fill.kind === 'solid' && o.fill.color === '#FFFFFF00' ? { ...o, stroke: ink } : o))
/** Ubin untuk sekelompok objek; `make(u)` membuatnya dengan ukuran dasar `u`. Letakkan di dalam `.dim` supaya elemen putih terlihat di tema terang. */
export function ObjectsTile({ label, make, u, ink = WHITE, w = 56, h = 56 }: { label: string; make: (u: number) => DesignObject[]; u: number; ink?: string; w?: number; h?: number }) {
  const objs = make(100)
  const draw = (c: CanvasRenderingContext2D) => {
    const b = unionBox(objs.map(boxOf)), iw = w - 12, ih = h - 12, k = Math.min(iw / b.w, ih / b.h)
    c.translate((iw - b.w * k) / 2, (ih - b.h * k) / 2)
    c.scale(k, k)
    for (const o of objs) {
      c.save()
      c.translate(o.x - b.x, o.y - b.y)
      drawObject(c, o, null)
      c.restore()
    }
  }
  return <DragTile label={label} make={() => inked(make(u), ink)}><Preview draw={draw} w={w} h={h} fonts={[...new Set(objs.flatMap((o) => (o.type === 'text' ? fontKeys(o) : [])))]} /></DragTile>
}
