import { useEffect, useRef } from 'react'
import {
  Anchor, Award, Bike, Bookmark, Cake, Calendar, Camera, Car, Clock, Cloud, Coffee, Crown, Diamond, Feather, Flame, Flower2, Gift, Globe, Heart, House, Leaf, Lightbulb, Mail, MapPin, Megaphone, Moon, Mountain, Music,
  Phone, Plane, Quote, Rocket, ShoppingBag, Smile, Sparkles, Star, Sun, ThumbsUp, Ticket, Trees, Trophy, Umbrella, Utensils, Wifi, Zap, type LucideIcon,
} from 'lucide-react'
import { SHAPES, type DesignObject, type LineObj, type Mask, type ShapeKind } from '../../types'
import { makeFrame, makeIcon, makeLine, makeShape } from '../../engine/factory'
import { tracePath } from '../../engine/paths'
import { drawObject } from '../../engine/draw'
import { startDnd } from '../../engine/StageView'
import { addObjects } from '../../stores/actions'
import { findPage, useDoc } from '../../stores/documentStore'
import { useUI } from '../../stores/uiStore'
import { boxOf, unionBox } from '../../engine/geometry'
import { BLUE, calendar, chatBubble, cup, dashedArrow, loopArrow, markerOval, markerUnderline, noInternet, pin, RED, runner, smiley, WHITE, YELLOW } from '../../templates/stickers'
import { frameOf, sizeOf } from '../../engine/size'
import { uid } from '../../lib/util'

const ICONS: [string, LucideIcon][] = Object.entries({
  Hati: Heart, Bintang: Star, Kilau: Sparkles, Matahari: Sun, Bulan: Moon, Awan: Cloud, Petir: Zap, Api: Flame, Daun: Leaf, Bunga: Flower2, Pohon: Trees, Gunung: Mountain,
  Kopi: Coffee, Makan: Utensils, Kue: Cake, Kado: Gift, Belanja: ShoppingBag, Tiket: Ticket, Kamera: Camera, Musik: Music, Pesawat: Plane, Mobil: Car, Sepeda: Bike, Jangkar: Anchor,
  Rumah: House, Lokasi: MapPin, Telepon: Phone, Surat: Mail, Bumi: Globe, 'Wi-Fi': Wifi, Kalender: Calendar, Jam: Clock, Megafon: Megaphone, Roket: Rocket, Ide: Lightbulb, Piala: Trophy,
  Medali: Award, Mahkota: Crown, Berlian: Diamond, Bulu: Feather, Payung: Umbrella, Jempol: ThumbsUp, Senyum: Smile, Kutipan: Quote, Penanda: Bookmark,
})
const SHAPE_NAMES: Record<ShapeKind, string> = {
  rect: 'Persegi', ellipse: 'Lingkaran', triangle: 'Segitiga', diamond: 'Belah ketupat', pentagon: 'Segi lima', hexagon: 'Segi enam', star: 'Bintang', burst: 'Stempel',
  heart: 'Hati', arch: 'Lengkung', bubble: 'Balon percakapan', chatL: 'Chat masuk', chatR: 'Chat keluar', arrow: 'Panah blok', plus: 'Plus', blob: 'Organik',
}

/** Ubah isi <svg> ikon menjadi satu path, supaya warna dan tebalnya bisa diubah di canvas. */
function svgToPath(svg: SVGSVGElement): string {
  return [...svg.children].map((el) => {
    const n = (k: string) => Number(el.getAttribute(k) ?? 0)
    const oval = (cx: number, cy: number, rx: number, ry: number) => `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0`
    switch (el.tagName) {
      // Path berawalan "m" relatif terhadap path sebelumnya bila digabung: mulai lagi dari titik nol
      case 'path': return (el.getAttribute('d') ?? '').replace(/^\s*m/, 'M0 0m')
      case 'circle': return oval(n('cx'), n('cy'), n('r'), n('r'))
      case 'ellipse': return oval(n('cx'), n('cy'), n('rx'), n('ry'))
      case 'line': return `M${n('x1')} ${n('y1')}L${n('x2')} ${n('y2')}`
      case 'polyline': return `M${el.getAttribute('points')}`
      case 'polygon': return `M${el.getAttribute('points')}Z`
      case 'rect': {
        const [x, y, w, h] = [n('x'), n('y'), n('width'), n('height')], r = n('rx') || n('ry')
        return `M${x + r} ${y}H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h - r}a${r} ${r} 0 0 1 ${-r} ${r}H${x + r}a${r} ${r} 0 0 1 ${-r} ${-r}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}Z`
      }
      default: return ''
    }
  }).join('')
}

/** Ubin yang bisa diklik (ke tengah halaman) atau diseret ke canvas. */
function DragTile({ make, label, children }: { make: (el: HTMLElement) => DesignObject[]; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button" className="tile" title={label} aria-label={label} draggable
      onClick={(e) => addObjects(make(e.currentTarget))}
      onDragStart={(e) => startDnd(e, { kind: 'objects', objects: make(e.currentTarget) })}
    >{children}</button>
  )
}

function Preview({ draw }: { draw: (ctx: CanvasRenderingContext2D) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, ctx = c.getContext('2d')!
    const paint = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, c.width, c.height)
      ctx.setTransform(2, 0, 0, 2, 12, 12)
      ctx.fillStyle = ctx.strokeStyle = getComputedStyle(c).color
      draw(ctx)
    }
    paint()
    const mo = new MutationObserver(paint)
    mo.observe(document.documentElement, { attributeFilter: ['data-theme'] })
    return () => mo.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- gambarnya statis
  }, [])
  return <canvas ref={ref} width={112} height={112} className="mini" />
}

const LINES: [string, Partial<LineObj>][] = [['Garis', {}], ['Putus-putus', { dash: 'dashed' }], ['Titik', { dash: 'dotted' }], ['Panah', { endArrow: true }], ['Panah dua arah', { startArrow: true, endArrow: true }]]
const FRAMES: [string, Mask, number, number][] = [
  ['lingkaran', 'ellipse', 1, 1], ['membulat', 'rounded', 1, 1], ['lengkung', 'arch', 0.75, 1], ['polaroid', 'polaroid', 0.84, 1],
  ['hati', 'heart', 1, 0.92], ['segi enam', 'hexagon', 1, 0.87], ['bintang', 'star', 1, 1], ['persegi', 'none', 1, 1],
]
const INK = '#A1A1AA'
/** Stiker seukuran u; warnanya putih seperti di template, kecuali yang memang berwarna. */
const STICKERS: [string, (u: number) => DesignObject[]][] = [
  ['Gelembung chat putih', (u) => chatBubble('Tulis pesan', 0, 0, u * 1.5, u * 0.16, 'L', WHITE, '#0A0A0A')], ['Gelembung chat biru', (u) => chatBubble('Tulis balasan', 0, 0, u * 1.5, u * 0.16, 'R', BLUE, WHITE)],
  ['Kalender kaca', (u) => { const d = new Date(); return calendar(0, 0, u * 1.5, d.getFullYear(), d.getMonth(), d.getDate()) }], ['Dino No Internet', (u) => noInternet(0, 0, u * 0.8)],
  ['Oval sorotan', (u) => [markerOval(0, 0, u * 1.4, u * 0.6, YELLOW, u * 0.035)]], ['Garis bawah coretan', (u) => [markerUnderline(0, 0, u * 1.4, RED, u * 0.035)]],
  ['Panah putus-putus', (u) => [dashedArrow(0, 0, u)]], ['Panah melingkar', (u) => [loopArrow(0, 0, u)]], ['Figur berlari', (u) => [runner(0, 0, u)]], ['Wajah tersenyum', (u) => [smiley(0, 0, u * 0.8)]], ['Sketsa cangkir', (u) => [cup(0, 0, u)]], ['Pin lokasi', (u) => [pin(0, 0, u * 0.5)]],
]
/** Pratinjau ubin: muat di 44 px, dan doodle putih dibuat abu supaya terlihat di tema terang. */
function drawFit(c: CanvasRenderingContext2D, objs: DesignObject[]) {
  const b = unionBox(objs.map(boxOf)), k = 44 / Math.max(b.w, b.h)
  c.translate(22 - (b.w * k) / 2, 22 - (b.h * k) / 2)
  c.scale(k, k)
  for (const o of objs) {
    c.save()
    c.translate(o.x - b.x, o.y - b.y)
    drawObject(c, o.type === 'icon' && o.color === WHITE ? { ...o, color: INK, strokeWidth: o.strokeWidth * 1.4 } : o, null)
    c.restore()
  }
}
type Cell = [number, number, number, number] // x, y, w, h sebagai pecahan halaman
const T = 1 / 3
const GRIDS: [string, Cell[]][] = [
  ['Dua kolom', [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]]],
  ['Dua baris', [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]]],
  ['Tiga kolom', [[0, 0, T, 1], [T, 0, T, 1], [2 * T, 0, T, 1]]],
  ['Empat sel', [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]]],
  ['Satu besar, dua kecil', [[0, 0, 0.62, 1], [0.62, 0, 0.38, 0.5], [0.62, 0.5, 0.38, 0.5]]],
  ['Satu lebar, dua bawah', [[0, 0, 1, 0.6], [0, 0.6, 0.5, 0.4], [0.5, 0.6, 0.5, 0.4]]],
]

export function ElementsPanel() {
  const doc = useDoc((s) => s.doc)!, pageId = useUI((s) => s.pageId)
  const { width: PW, height: PH } = frameOf(sizeOf(doc, findPage(doc, pageId)))
  const u = Math.min(PW, PH) * 0.3
  const collage = (cells: Cell[]) => {
    const g = Math.min(PW, PH) * 0.015, groupId = uid(), W = PW - g, H = PH - g
    return cells.map(([x, y, w, h]) => makeFrame('none', W * w - g, H * h - g, { x: g + W * x, y: g + H * y, groupId, name: 'Sel kolase' }))
  }
  return (
    <div className="stack">
      <section><h4>Bentuk</h4><div className="grid4">
        {SHAPES.map((s) => <DragTile key={s} label={SHAPE_NAMES[s]} make={() => [makeShape(s, { width: u, height: u, name: SHAPE_NAMES[s] })]}><Preview draw={(c) => { tracePath(c, s, 44, 44); c.fill() }} /></DragTile>)}
      </div></section>
      <section><h4>Garis dan panah</h4><div className="grid3">
        {LINES.map(([n, p]) => (
          <DragTile key={n} label={n} make={() => [makeLine({ ...p, name: n, width: u * 1.6, strokeWidth: Math.max(2, u / 50) })]}>
            <Preview draw={(c) => { const stroke = c.strokeStyle as string; c.translate(0, 10); drawObject(c, makeLine({ ...p, width: 44, strokeWidth: 2, stroke }), null) }} />
          </DragTile>
        ))}
      </div></section>
      <section><h4>Doodle dan stiker</h4><div className="grid4">
        {STICKERS.map(([n, make]) => <DragTile key={n} label={n} make={() => make(u)}><Preview draw={(c) => drawFit(c, make(100))} /></DragTile>)}
      </div></section>
      <section><h4>Frame foto</h4><p className="muted">Seret foto ke dalamnya. Klik ganda untuk menggeser isinya.</p><div className="grid4">
        {FRAMES.map(([n, m, w, h]) => (
          <DragTile key={n} label={`Frame ${n}`} make={() => [makeFrame(m, u * 1.4 * w, u * 1.4 * h, { name: `Frame ${n}` })]}>
            <Preview draw={(c) => { c.translate(22 - 22 * w, 22 - 22 * h); drawObject(c, makeFrame(m, 44 * w, 44 * h), null) }} />
          </DragTile>
        ))}
      </div></section>
      <section><h4>Grid kolase</h4><div className="grid3">
        {GRIDS.map(([n, cells]) => <DragTile key={n} label={n} make={() => collage(cells)}><Preview draw={(c) => cells.forEach(([x, y, w, h]) => c.fillRect(x * 44 + 1, y * 44 + 1, w * 44 - 2, h * 44 - 2))} /></DragTile>)}
      </div></section>
      <section><h4>Ikon</h4><div className="grid5">
        {ICONS.map(([n, I]) => <DragTile key={n} label={n} make={(el) => [makeIcon(svgToPath(el.querySelector('svg')!), n, { width: u * 0.7, height: u * 0.7 })]}><I size={22} strokeWidth={1.75} /></DragTile>)}
      </div></section>
    </div>
  )
}
