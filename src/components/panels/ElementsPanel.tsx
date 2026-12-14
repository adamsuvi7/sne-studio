import {
  Anchor, Award, Bike, Bookmark, Cake, Calendar, Camera, Car, Clock, Cloud, Coffee, Crown, Diamond, Feather, Flame, Flower2, Gift, Globe, Heart, House, Leaf, Lightbulb, Mail, MapPin, Megaphone, Moon, Mountain, Music,
  Phone, Plane, Quote, Rocket, ShoppingBag, Smile, Sparkles, Star, Sun, ThumbsUp, Ticket, Trees, Trophy, Umbrella, Utensils, Wifi, Zap, type LucideIcon,
} from 'lucide-react'
import { SHAPES, type DesignObject, type LineObj, type Mask, type ShapeKind } from '../../types'
import { makeFrame, makeIcon, makeLine, makeShape } from '../../engine/factory'
import { tracePath } from '../../engine/paths'
import { drawObject } from '../../engine/draw'
import { findPage, useDoc } from '../../stores/documentStore'
import { useUI } from '../../stores/uiStore'
import { BLUE, calendar, chatBubble, cup, dashedArrow, loopArrow, markerOval, markerUnderline, noInternet, pin, RED, runner, smiley, WHITE, YELLOW } from '../../templates/stickers'
import * as k from '../../templates/kit'
import { DragTile, inkOf, ObjectsTile, Preview } from '../Tiles'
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
  heart: 'Hati', arch: 'Lengkung', bubble: 'Balon percakapan', chatL: 'Chat masuk', chatR: 'Chat keluar', arrow: 'Panah blok', plus: 'Plus', blob: 'Organik', speech: 'Balon lonjong', cursor: 'Panah geser',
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

const LINES: [string, Partial<LineObj>][] = [['Garis', {}], ['Putus-putus', { dash: 'dashed' }], ['Titik', { dash: 'dotted' }], ['Panah', { endArrow: true }], ['Panah dua arah', { startArrow: true, endArrow: true }]]
const FRAMES: [string, Mask, number, number][] = [
  ['lingkaran', 'ellipse', 1, 1], ['membulat', 'rounded', 1, 1], ['lengkung', 'arch', 0.75, 1], ['polaroid', 'polaroid', 0.84, 1],
  ['hati', 'heart', 1, 0.92], ['segi enam', 'hexagon', 1, 0.87], ['bintang', 'star', 1, 1], ['persegi', 'none', 1, 1],
]
/** Stiker seukuran u; warnanya putih seperti di template, kecuali yang memang berwarna. */
const STICKERS: [string, (u: number) => DesignObject[]][] = [
  ['Gelembung chat putih', (u) => chatBubble('Tulis pesan', 0, 0, u * 1.5, u * 0.16, 'L', WHITE, '#0A0A0A')], ['Gelembung chat biru', (u) => chatBubble('Tulis balasan', 0, 0, u * 1.5, u * 0.16, 'R', BLUE, WHITE)],
  ['Kalender kaca', (u) => { const d = new Date(); return calendar(0, 0, u * 1.5, d.getFullYear(), d.getMonth(), d.getDate()) }], ['Dino No Internet', (u) => noInternet(0, 0, u * 0.8)],
  ['Oval sorotan', (u) => [markerOval(0, 0, u * 1.4, u * 0.6, YELLOW, u * 0.035)]], ['Garis bawah coretan', (u) => [markerUnderline(0, 0, u * 1.4, RED, u * 0.035)]],
  ['Panah putus-putus', (u) => [dashedArrow(0, 0, u)]], ['Panah melingkar', (u) => [loopArrow(0, 0, u)]], ['Figur berlari', (u) => [runner(0, 0, u)]], ['Wajah tersenyum', (u) => [smiley(0, 0, u * 0.8)]], ['Sketsa cangkir', (u) => [cup(0, 0, u)]], ['Pin lokasi', (u) => [pin(0, 0, u * 0.5)]],
]
/** Kartu bergaya antarmuka ponsel dan peramban; foto di dalamnya frame kosong yang siap diisi. */
const CARDS: [string, (u: number) => DesignObject[]][] = [
  ['Jendela teks', (u) => k.windowCard(0, 0, u * 1.6, u * 0.95)], ['Kartu pengingat', (u) => k.alertCard(0, 0, u * 2)], ['Kartu bagikan foto', (u) => k.shareCard(0, 0, u * 1.2)], ['Pemutar musik', (u) => k.player(0, 0, u * 1.1)],
  ['Kartu kutipan', (u) => k.quoteCard(0, 0, u * 1.3, u * 1.3, 'Tulis kalimat\nyang paling\nkamu ingat.')], ['Balon kata', (u) => k.speech(0, 0, u * 1.9, u * 0.5, 'Tulis isi hatimu di sini')], ['Notifikasi kaca', (u) => k.notification(0, 0, u * 2.2, 'Waktu terbaik itu bukan soal momen,\ntapi soal keberanian memulai.')], ['Widget jam', (u) => k.clockCard(0, 0, u * 1.6)],
  ['Jam analog', (u) => k.analog(0, 0, u * 0.7, 10, 8)], ['Widget baterai', (u) => k.battery(0, 0, u * 0.8, 68)], ['Widget cuaca', (u) => k.weather(0, 0, u * 0.7, '20', k.SKY)], ['Kartu rentang', (u) => k.rangeCard(0, 0, u * 1.8)],
  ['Kartu profil', (u) => k.profileStats(0, 0, u * 1.8)], ['Chip profil', (u) => k.profileChip(0, 0, u * 1.2)], ['Bingkai postingan', (u) => k.postFrame(0, 0, u * 1.8)], ['Foto profil bulat', (u) => [k.avatar(undefined, 0, 0, u * 0.6)]],
  ['Kolom pencarian', (u) => k.search('Cari tempat', 0, 0, u * 1.6, u * 0.24, { fill: '#FFFFFF', color: k.K })], ['Bilah peramban', (u) => k.browserBar('Judul halaman', 0, 0, u * 2.2)], ['Bilah gaya', (u) => k.toolBar(0, 0, u * 1.6)], ['Nomor halaman', (u) => k.pager(0, 0, u * 1.5)],
]
/** Navigasi, label, dan lambang. */
const DECOR: [string, (u: number) => DesignObject[]][] = [
  ['Menu teks', (u) => k.nav(['Feed', 'Reels', 'Journey'], 0, 0, u * 0.1)], ['Menu dengan pil', (u) => k.nav(['Feed', 'Reels', 'Live'], 0, 0, u * 0.1, { look: 'pill' })], ['Menu bergaris', (u) => k.nav(['FEED', 'REELS', 'LIVE'], 0, 0, u * 0.09, { look: 'line', italic: true, font: 'Montserrat' })], ['Label pil', (u) => k.pill('JAWA TENGAH', 0, 0, u, u * 0.2)],
  ['Tanggal', (u) => k.dateChip('04', 'JULI', 0, 0, u * 0.26)], ['Label elips', (u) => k.ellipseTag('Sharing Inspiration', 0, 0, u * 1.2)], ['Garis keterangan', (u) => k.tagline('VISUAL JOURNEY', 'NAMA TEMPAT', 0, 0, u * 0.1)], ['Kaki halaman', (u) => k.footer(0, 0, u * 2)],
  ['Tombol panah', (u) => k.button('next', 0, 0, u * 0.25)], ['Geser dengan jari', (u) => k.swipeHand(0, 0, u * 0.4)], ['Panah lengkung', (u) => [k.curveArrow(0, 0, u * 0.6)]], ['Tab samping', (u) => k.sideTab('Geser lanjut', 0, 0, u * 0.25, u * 2)],
  ['Garis gunung', (u) => [k.mountain(0, 0, u)]], ['Puncak gunung', (u) => [k.peaks(0, 0, u * 0.6)]], ['Kilau', (u) => [k.sparkle(0, 0, u * 0.3)]], ['Asterisk', (u) => [k.asterisk(0, 0, u * 0.3)]],
  ['Tanda kutip', (u) => [k.quoteMark(0, 0, u * 0.3)]], ['Centang biru', (u) => k.verified(0, 0, u * 0.25)], ['Lambang nama', (u) => k.brandMark(0, 0, u * 0.6)], ['Contoh warna', (u) => k.swatches(0, 0, u)],
]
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
  const page = findPage(doc, pageId), { width: PW, height: PH } = frameOf(sizeOf(doc, page)), ink = inkOf(page)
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
      <section><h4>Doodle dan stiker</h4><div className="grid4 dim">
        {STICKERS.map(([n, make]) => <ObjectsTile key={n} label={n} make={make} u={u} ink={ink} />)}
      </div></section>
      <section><h4>Kartu antarmuka</h4><p className="muted">Teks di dalamnya bisa diganti, fotonya tinggal diseret ke frame.</p><div className="grid3 dim">
        {CARDS.map(([n, make]) => <ObjectsTile key={n} label={n} make={make} u={u} w={84} h={72} />)}
      </div></section>
      <section><h4>Menu, label, dan lambang</h4><div className="grid4 dim">
        {DECOR.map(([n, make]) => <ObjectsTile key={n} label={n} make={make} u={u} ink={ink} />)}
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
