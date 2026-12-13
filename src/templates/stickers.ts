import type { DesignObject, DrawObj, Fill } from '../types'
import { makeDraw, makeIcon, makeShape, makeText } from '../engine/factory'
import { uid } from '../lib/util'

// Doodle dan stiker siap pakai. Semuanya objek biasa, jadi teks, warna, dan tebalnya tetap bisa diubah.
const solid = (color: string): Fill => ({ kind: 'solid', color })
export const RED = '#E63946', YELLOW = '#FFD60A', WHITE = '#FFFFFF', GLASS = '#0F0F0FA6', BLUE = '#0A84FF', BUBBLE = '#E5E5EA'

/** Goresan dari fungsi titik, t = 0..1. */
const stroke = (name: string, n: number, at: (t: number) => [number, number], color: string, width: number): DrawObj =>
  makeDraw(Array.from({ length: n + 1 }, (_, i) => at(i / n)).flat(), color, width, 1, name)

/** Oval spidol yang melingkari sebuah kata: putarannya lebih dari satu, ujungnya tidak bertemu. */
export const markerOval = (x: number, y: number, w: number, h: number, color = YELLOW, width = 10) => stroke('Oval sorotan', 40, (t) => {
  const a = -2.2 + t * 7.1, k = 0.94 + t * 0.1
  return [x + w / 2 + (Math.cos(a) * k * w) / 2, y + h / 2 + (Math.sin(a + 0.08) * k * h) / 2]
}, color, width)

/** Garis bawah coretan tangan: ke kanan, lalu balik sedikit. */
export const markerUnderline = (x: number, y: number, w: number, color = WHITE, width = 10) => stroke('Garis bawah coretan', 28, (t) => {
  const u = t < 0.62 ? t / 0.62 : 1 - (t - 0.62) / 0.38 * 0.78
  return [x + u * w, y + Math.sin(t * 9) * w * 0.012 + (t < 0.62 ? -u * w * 0.03 : (1 - u) * w * 0.05)]
}, color, width)

const doodle = (name: string, d: string, color: string, strokeWidth: number) => (x: number, y: number, size: number, c = color) => makeIcon(d, name, { x, y, width: size, height: size, color: c, strokeWidth })

/** Panah putus-putus melengkung: tiap ruas dipotong dari satu kurva, jadi tetap satu ikon. */
const DASHED = (() => {
  const at = (t: number) => { const u = 1 - t; return [u * u * 4 + 2 * u * t * 25 + t * t * 14, u * u * 2 + 2 * u * t * 5 + t * t * 21].map((v) => v.toFixed(2)).join(' ') }
  const n = 8
  return Array.from({ length: n }, (_, i) => `M${at(i / n)}L${at((i + 0.28) / n)}L${at((i + 0.56) / n)}`).join('') + 'M13.6 15.6L14 21.4L19 18.4'
})()
export const dashedArrow = doodle('Panah putus-putus', DASHED, WHITE, 0.9)
export const loopArrow = doodle('Panah melingkar', 'M2 19C2.5 10 8.5 3.5 13.5 5.2C18 6.8 16.5 13.5 12 13.5C8 13.5 7.8 8.6 11.8 7.8C16.5 6.9 20.5 11 20.8 18.5M17.4 15.6L20.9 19.2L23 14.8', WHITE, 1)
export const runner = doodle('Figur berlari', 'M15.2 2.3a1.9 1.9 0 1 1-.1 3.8a1.9 1.9 0 0 1 .1-3.8M13.6 7.6C12.3 9.4 11.4 11.2 10.8 13.4M13.6 7.8L9.2 8.3L7.2 11.3M13.5 8.3L15.6 11.2L19.2 10.3M10.8 13.4L14.6 15.8L13.7 21.3M10.7 13.6L9 17.6L4.4 18.3M2 8.2H4.8M1.2 11.6H4M2.2 14.9H4.4', WHITE, 1.2)
export const smiley = doodle('Wajah tersenyum', 'M12.4 2.6C6.6 2.4 2.5 6.6 2.6 12C2.8 17.6 7 21.5 12.2 21.4C17.6 21.3 21.5 17.3 21.4 11.9C21.3 6.7 17.6 2.9 11.6 2.9M8.7 8.3V10.6M15.2 8.1V10.4M7 13.9C8.6 17.7 15.5 17.9 17.2 13.6', WHITE, 1)
export const pin = doodle('Pin lokasi', 'M12 21.6C8 17.6 4.8 14 4.8 9.8a7.2 7.2 0 0 1 14.4 0C19.2 14 16 17.6 12 21.6M12 7.2a2.7 2.7 0 1 1-.01 0', WHITE, 1.8)
export const cup = doodle('Sketsa cangkir', 'M4.5 9.2L16.6 9L15.5 18.6C15.4 19.7 14.7 20.3 13.7 20.3H7.6C6.5 20.3 5.9 19.7 5.7 18.7L4.5 9.2M16.4 11C20.4 10.3 20.6 15.8 15.9 15.7M8.4 6.6C7.5 5.4 9.3 4.5 8.4 3.1M12.4 6.6C11.5 5.4 13.3 4.5 12.4 3.1', WHITE, 1)

const DINO = [
  '............########.', '...........##########', '...........##.#######', '...........##########', '...........##########', '...........#####.....', '...........########..',
  '#.........######.....', '#........#######.....', '##.....##########....', '###...#########.#....', '##############.......', '##############.......', '.############........',
  '..##########.........', '...########..........', '....###.##...........', '....##...#...........', '....#....#...........', '....##...##..........',
]
/** Satu persegi per deret piksel yang menyambung; garis tipisnya menutup celah halus antarbaris. */
const DINO_PATH = DINO.flatMap((row, y) => [...row.matchAll(/#+/g)].map((m) => `M${m.index + 1.5} ${y + 2}h${m[0].length}v1h${-m[0].length}z`)).join('')
export const dino = (x: number, y: number, size: number, color = WHITE) => makeIcon(DINO_PATH, 'Dino piksel', { x, y, width: size, height: size, color, strokeWidth: 0.1, filled: true })

const group = (objs: DesignObject[]): DesignObject[] => { const groupId = uid(); return objs.map((o) => ({ ...o, groupId })) }

export const noInternet = (x: number, y: number, size: number): DesignObject[] => group([
  dino(x, y, size),
  makeText({ text: 'No Internet', name: 'No Internet', x, y: y + size * 1.02, width: size * 1.9, fontSize: size * 0.26, bold: true, color: WHITE, lineHeight: 1.2 }),
])

/** Satu gelembung chat; `lines` = jumlah baris yang disediakan. */
export const chatBubble = (text: string, x: number, y: number, w: number, fs: number, side: 'L' | 'R', fill: string, color: string, lines = 1): DesignObject[] => {
  const h = fs * (1.25 * lines + 1), tail = Math.min(w, h) * 0.1, pad = fs * 0.75
  return group([
    makeShape(side === 'L' ? 'chatL' : 'chatR', { name: 'Gelembung chat', x, y, width: w, height: h, fill: solid(fill), cornerRadius: fs * 1.1 }),
    makeText({ text, name: text.slice(0, 24), x: x + pad + (side === 'L' ? tail : 0), y: y + fs * 0.5, width: w - pad * 2 - tail, fontSize: fs, color, lineHeight: 1.25 }),
  ])
}

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
/** Widget kalender kaca gelap. Satu kolom hari = satu teks, jadi angkanya lurus dan tetap bisa diubah. `month` mulai 0. */
export function calendar(x: number, y: number, w: number, year: number, month: number, day: number): DesignObject[] {
  const first = (new Date(year, month, 1).getDay() + 6) % 7, days = new Date(year, month + 1, 0).getDate() // Senin = 0
  const pad = w * 0.075, cw = (w - pad * 2) / 7, fs = w * 0.046, row = fs * 1.95, top = y + w * 0.27, rows = Math.ceil((first + days) / 7)
  const r = fs * 1.75, at = first + day - 1
  const column = (c: number) => ['S', 'S', 'R', 'K', 'J', 'S', 'M'][c] + '\n' + Array.from({ length: rows }, (_, i) => { const d = i * 7 + c - first + 1; return d > 0 && d <= days ? d : '' }).join('\n')
  return group([
    makeShape('rect', { name: 'Kaca kalender', x, y, width: w, height: top - y + row * (rows + 1) + pad * 0.8, fill: solid(GLASS), cornerRadius: w * 0.085, stroke: '#FFFFFF33', strokeWidth: 2, blur: 26 }),
    makeText({ text: MONTHS[month], name: 'Bulan', x: x + pad, y: y + pad * 0.8, width: w * 0.6, fontSize: w * 0.085, bold: true, color: WHITE }),
    makeText({ text: String(year), name: 'Tahun', x: x + w - pad - w * 0.3, y: y + pad * 1.1, width: w * 0.3, fontSize: w * 0.055, color: '#D4D4D8', align: 'right' }),
    makeShape('ellipse', { name: 'Tanggal disorot', x: x + pad + cw * ((at % 7) + 0.5) - r / 2, y: top + row * (Math.floor(at / 7) + 1.5) - r / 2, width: r, height: r, fill: solid(RED) }),
    ...Array.from({ length: 7 }, (_, c) => makeText({ text: column(c), name: `Kolom ${c + 1}`, x: x + pad + cw * c, y: top, width: cw, fontSize: fs, color: WHITE, align: 'center', lineHeight: 1.95 })),
  ])
}
