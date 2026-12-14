import type { DesignObject, Fill, IconObj, ImageObj, LineObj, ShapeObj, TextObj, TextSpan } from '../types'
import { makeFrame, makeIcon, makeLine, makeShape, makeText } from '../engine/factory'
import { uid } from '../lib/util'
import { GLYPHS, type Glyph } from './glyphs'

// Elemen siap pakai bergaya antarmuka ponsel: kartu kaca, pemutar musik, notifikasi, kolom pencarian, dan lain-lain.
// Semuanya objek biasa yang digabung, ukurannya mengikuti `w`. Dipakai oleh template Instagram dan panel Elemen.
export const W = '#FFFFFF', K = '#0A0A0A', OLIVE = '#A39A4A', LEMON = '#F3F3A0', RED = '#E5262B', SKY = '#4B9FE1'
export const solid = (color: string): Fill => ({ kind: 'solid', color })
export const fade = (from: string, to: string, angle = 180): Fill => ({ kind: 'linear', from, to, angle })
export const group = (...objs: (DesignObject | DesignObject[])[]): DesignObject[] => { const groupId = uid(); return objs.flat().map((o) => ({ ...o, groupId })) }

type Run = string | [string, Omit<TextSpan, 'from' | 'to'>]
export type Copy = string | Run[]
/** Satu teks bergaya campuran: potongan [kata, gaya] di antara kata biasa. */
export function mix(runs: Run[]): { text: string; spans: TextSpan[] } {
  let text = ''
  const spans: TextSpan[] = []
  for (const r of runs) {
    const s = typeof r === 'string' ? r : r[0], from = text.length
    text += s
    if (typeof r !== 'string') spans.push({ from, to: text.length, ...r[1] })
  }
  return { text, spans }
}
/** Teks dengan y = tepi atas huruf besar baris pertama, jadi letaknya bisa diukur langsung dari gambar. */
export function t(copy: Copy, x: number, y: number, width: number, fontSize: number, p: Partial<TextObj> = {}): TextObj {
  const c = typeof copy === 'string' ? { text: copy } : mix(copy), lineHeight = p.lineHeight ?? 1.15
  return makeText({ ...c, name: c.text.trim().split('\n')[0].slice(0, 24), x, y: y - (lineHeight / 2 - 0.36) * fontSize, width, fontSize, color: W, lineHeight, ...p })
}
/** Teks tegak yang dibaca dari bawah ke atas: `x` = tepi kiri huruf besar, `y` = ujung bawahnya. */
export const vert = (copy: Copy, x: number, y: number, length: number, fontSize: number, p: Partial<TextObj> = {}): TextObj => {
  const o = t(copy, 0, 0, length, fontSize, p)
  return { ...o, x: x + o.y, y, rotation: -90 }
}
export const box = (x: number, y: number, width: number, height: number, fill: string | Fill, cornerRadius = 0, p: Partial<ShapeObj> = {}) =>
  makeShape('rect', { name: 'Kotak', x, y, width, height, fill: typeof fill === 'string' ? solid(fill) : fill, cornerRadius, ...p })
export const oval = (x: number, y: number, width: number, fill: string, p: Partial<ShapeObj> = {}) => makeShape('ellipse', { name: 'Lingkaran', x, y, width, height: width, fill: solid(fill), ...p })
export const ring = (x: number, y: number, width: number, height: number, stroke: string, strokeWidth: number, r = height / 2) => box(x, y, width, height, '#FFFFFF00', r, { stroke, strokeWidth, name: 'Garis tepi' })
export const glass = (x: number, y: number, width: number, height: number, r: number, fill: string | Fill = '#FFFFFF2E', p: Partial<ShapeObj> = {}) => box(x, y, width, height, fill, r, { name: 'Kaca', blur: 12, stroke: '#FFFFFF59', strokeWidth: 0.6, ...p })
export const icon = (g: Glyph, x: number, y: number, size: number, color = W, strokeWidth = 2, p: Partial<IconObj> = {}) => makeIcon(GLYPHS[g], 'Ikon', { x, y, width: size, height: size, color, strokeWidth, ...p })
const shape = (d: string, name: string, x: number, y: number, size: number, color: string, p: Partial<IconObj> = {}) => makeIcon(d, name, { x, y, width: size, height: size, color, strokeWidth: 0.01, filled: true, ...p })
/** Garis lurus dari satu titik ke titik lain. */
export function seg(x1: number, y1: number, x2: number, y2: number, stroke = W, strokeWidth = 1, p: Partial<LineObj> = {}) {
  const height = Math.max(4, strokeWidth), a = Math.atan2(y2 - y1, x2 - x1)
  return makeLine({ x: x1 + (Math.sin(a) * height) / 2, y: y1 - (Math.cos(a) * height) / 2, width: Math.hypot(x2 - x1, y2 - y1), height, rotation: (a * 180) / Math.PI, stroke, strokeWidth, ...p })
}
/** Tombol bulat berikon; `d` garis tengahnya. */
export const button = (g: Glyph, x: number, y: number, d: number, bg = W, fg = K, p: Partial<ShapeObj> = {}) => group(oval(x, y, d, bg, p), icon(g, x + d * 0.22, y + d * 0.22, d * 0.56, fg, 2.8))
const slot = (photo: ImageObj | undefined, x: number, y: number, width: number, height: number, r: number): ImageObj =>
  photo ? { ...photo, x, y, width, height, cornerRadius: r } : makeFrame('none', width, height, { x, y, cornerRadius: r })

// Lambang
const SPARK = 'M12 0.5C12.7 8.3 15.7 11.3 23.5 12C15.7 12.7 12.7 15.7 12 23.5C11.3 15.7 8.3 12.7 0.5 12C8.3 11.3 11.3 8.3 12 0.5Z'
export const sparkle = (x: number, y: number, size: number, color = W) => shape(SPARK, 'Kilau', x, y, size, color)
const BURST = Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4, c = Math.cos(a), s = Math.sin(a), n = (v: number) => v.toFixed(2); return `M${n(12 + c * 3)} ${n(12 + s * 3)}L${n(12 + c * 10.4)} ${n(12 + s * 10.4)}` }).join('')
export const asterisk = (x: number, y: number, size: number, color = W) => makeIcon(BURST, 'Asterisk', { x, y, width: size, height: size, color, strokeWidth: 3.4 })
export const quoteMark = (x: number, y: number, size: number, color = W) => shape('M10.6 4.4C5 6 1.6 9.8 1.6 15.2C1.6 18.3 3.5 20.3 6.2 20.3C8.7 20.3 10.5 18.6 10.5 16.2C10.5 13.9 8.9 12.4 6.8 12.3C7 9.8 8.4 8 11.2 6.9ZM22.2 4.4C16.6 6 13.2 9.8 13.2 15.2C13.2 18.3 15.1 20.3 17.8 20.3C20.3 20.3 22.1 18.6 22.1 16.2C22.1 13.9 20.5 12.4 18.4 12.3C18.6 9.8 20 8 22.8 6.9Z', 'Tanda kutip', x, y, size, color)
/** Garis gunung sapuan kuas; lebarnya tiga kali tingginya. */
export const mountain = (x: number, y: number, w: number, color = W) => makeIcon('M0.3 20.5C2.6 19.6 3.9 17 5.4 14.6C6.3 13.2 7.3 12.6 8.2 10.2C9.4 7.2 10.6 5.2 11.8 4.2C12.5 5.4 13.3 6.2 14 8C14.9 10.3 16.1 11.6 17.4 13.8C18.9 16.4 20.8 18.6 23.7 19.8M11.8 4.4C11.3 7 12.2 8.6 11.4 10.6C10.9 11.8 10.2 12.6 9.7 14.4M11.9 4.6C12.4 7.2 13.3 8.4 13.5 10.8M6.2 20.2C8 18.6 8.5 16.2 10.1 15.9C11.6 15.6 12.2 18.6 14.2 18.4C15.6 18.2 15.8 16.4 17 16.6C18.2 16.8 18.8 18.8 20.4 19.4', 'Garis gunung', { x, y, width: w, height: w * 0.4, color, strokeWidth: 0.55 })
export const peaks = (x: number, y: number, w: number, color = W) => makeIcon('M0.6 21L6.2 10.4L8.6 13.6L13.2 3.4L17.4 11.2L19 9.2L23.4 21L17.2 14.4L15.8 17L12.8 10.4L10.2 17.2L7 13.2Z', 'Puncak gunung', { x, y, width: w, height: w * 0.42, color, strokeWidth: 0.3, filled: true })
const BADGE = Array.from({ length: 24 }, (_, i) => { const a = (i * Math.PI) / 12, r = i % 2 ? 9.6 : 11.4; return `${i ? 'L' : 'M'}${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}` }).join('') + 'Z'
export const verified = (x: number, y: number, size: number) => group(makeIcon(BADGE, 'Centang', { x, y, width: size, height: size, color: '#1D9BF0', strokeWidth: 1.6, filled: true }), icon('check', x + size * 0.2, y + size * 0.21, size * 0.6, W, 4))
const SKIP = 'M2 5V19L11.5 12ZM12 5V19L21.5 12Z', BACK = 'M22 5V19L12.5 12ZM12 5V19L2.5 12Z', PAUSE = 'M5.5 3.5H9.5V20.5H5.5ZM14.5 3.5H18.5V20.5H14.5Z'
const media = (d: string, x: number, y: number, s: number, c = W) => shape(d, 'Tombol musik', x, y, s, c)

// Navigasi dan tombol
export interface Nav { on?: number; gap?: number; look?: 'bold' | 'line' | 'pill'; color?: string; font?: string; italic?: boolean }
/** Lebar kira-kira: template dibuat tanpa kanvas pengukur, dan tiap kata ditaruh di tengah kotaknya. */
const wide = (s: string, fs: number) => s.length * fs * (s === s.toUpperCase() ? 0.78 : 0.56) + fs * 0.5
export function nav(items: string[], x: number, y: number, fs: number, { on = 0, gap = fs * 1.2, look = 'bold', color = W, font = 'Open Sans', italic = false }: Nav = {}): DesignObject[] {
  let at = x
  return group(items.map((s, i) => {
    const w = wide(s, fs), x0 = at
    at += w + gap
    return [
      ...(i === on && look === 'pill' ? [ring(x0 - fs * 0.6, y - fs * 0.62, w + fs * 1.2, fs * 1.95, color, fs * 0.07)] : []),
      t(s, x0, y, w, fs, { fontFamily: font, italic, color, align: 'center', weight: i === on && look !== 'line' ? 700 : 400 }),
      ...(i === on && look === 'line' ? [box(x0 + w * 0.3, y + fs * 1.45, w * 0.4, fs * 0.14, color, fs * 0.07)] : []),
    ]
  }).flat())
}
export const pill = (s: string, x: number, y: number, w: number, h: number, p: { fill?: string; color?: string; stroke?: string; line?: number; fs?: number; font?: string; weight?: number } = {}) =>
  group(box(x, y, w, h, p.fill ?? '#FFFFFF00', h / 2, { stroke: p.stroke ?? W, strokeWidth: p.fill && !p.stroke ? 0 : p.line ?? h * 0.06, name: 'Pil' }), t(s, x, y + h / 2 - (p.fs ?? h * 0.46) * 0.36, w, p.fs ?? h * 0.46, { fontFamily: p.font ?? 'Montserrat', weight: p.weight ?? 500, color: p.color ?? W, align: 'center' }))
export function search(s: string, x: number, y: number, w: number, h: number, p: { fill?: string | Fill; color?: string; stroke?: string; line?: number; fs?: number; font?: string; align?: 'left' | 'center'; icon?: 'left' | 'right'; mic?: boolean; blur?: number } = {}) {
  const fs = p.fs ?? h * 0.42, color = p.color ?? W, left = p.icon === 'left', s2 = h * 0.5
  return group(
    box(x, y, w, h, p.fill ?? '#FFFFFF00', h / 2, { name: 'Kolom pencarian', stroke: p.stroke ?? W, strokeWidth: p.line ?? (p.fill && !p.stroke ? 0 : h * 0.045), ...(p.blur ? { blur: p.blur } : {}) }),
    t(s, x + (left ? h * 0.95 : h * 0.5), y + h / 2 - fs * 0.36, w - h * 1.6, fs, { fontFamily: p.font ?? 'Open Sans', color, align: p.align ?? 'left' }),
    icon('search', left ? x + h * 0.3 : x + w - h * 0.85, y + (h - s2) / 2, s2, color, 2.6),
    ...(p.mic ? [icon('mic', x + w - h * 0.78, y + (h - s2) / 2, s2, color, 2)] : []),
  )
}
export const dateChip = (day: string, month: string, x: number, y: number, h: number) => group(oval(x, y, h, '#1F2A12'), t(day, x, y + h * 0.33, h, h * 0.46, { weight: 600, align: 'center' }), box(x + h * 1.02, y + h * 0.04, h * 1.7, h * 0.92, '#C9CFCCB3', h * 0.46, { blur: 4 }), t(month, x + h * 1.02, y + h * 0.33, h * 1.7, h * 0.46, { color: '#26301F', align: 'center' }))
/** Kaki halaman: keterangan, pil arsip, panah, tagar. */
export const footer = (x: number, y: number, w: number, o: { left?: string; name?: string; tag?: string; back?: boolean } = {}) => group(
  t(o.left ?? 'Capture moment', x, y + w * 0.018, w * 0.3, w * 0.036, { align: 'left', letterSpacing: -w * 0.0012 }),
  ring(x + w * 0.315, y, w * 0.345, w * 0.056, W, w * 0.0035),
  t(['ARCHIVE BY ', [o.name ?? 'NAMAKAMU', { weight: 700 }]], x + w * 0.315, y + w * 0.0185, w * 0.345, w * 0.0225, { align: 'center', letterSpacing: -w * 0.0005 }),
  button(o.back ? 'left' : 'right', x + w * 0.69, y - w * 0.002, w * 0.06),
  t(o.tag ?? '#selfhealing', x + w * 0.8, y + w * 0.014, w * 0.26, w * 0.04, { letterSpacing: -w * 0.0012 }),
)
/** Garis tegak berwarna dengan dua baris kecil di sampingnya. */
export const tagline = (a: string, b: string, x: number, y: number, fs: number, color = RED, font = 'Open Sans') => group(box(x, y, fs * 0.26, fs * 2.6, color), t([a + '\n', [b, { weight: 700, scale: 1.2 }]], x + fs * 0.7, y + fs * 0.2, fs * 18, fs, { fontFamily: font, lineHeight: 1.3 }))
export const credit = (a: string, b: string, x: number, y: number, w: number, fs: number, p: Partial<TextObj> = {}) => t([a + '\n', [b, { weight: 700 }]], x, y, w, fs, { fontFamily: 'Open Sans', lineHeight: 1.4, name: 'Kredit', ...p })

// Kartu
export function windowCard(x: number, y: number, w: number, h: number, copy: Copy = 'Judul cerita\nyang ingin\nkamu bagikan', fs = w * 0.072): DesignObject[] {
  const bar = w * 0.11, lines = (typeof copy === 'string' ? copy : mix(copy).text).split('\n').length
  return group(
    box(x, y, w, h, '#F4F4F4', w * 0.03, { name: 'Jendela', shadow: { color: '#00000059', blur: w * 0.08, x: 0, y: w * 0.03 } }), box(x, y, w, bar, '#DCDCDC', w * 0.03), box(x, y + bar * 0.5, w, bar * 0.5, '#DCDCDC'),
    ...['#FF5F57', '#FEBC2E', '#28C840'].map((c, i) => oval(x + w * 0.03 + i * w * 0.08, y + bar * 0.28, bar * 0.44, c)),
    t(copy, x + w * 0.04, y + bar + (h - bar) / 2 - (lines - 1) * fs * 0.6 - fs * 0.36, w * 0.92, fs, { color: K, align: 'center', weight: 600, lineHeight: 1.2, letterSpacing: -fs * 0.02 }),
  )
}
export function alertCard(x: number, y: number, w: number, o: { title?: string; body?: Copy; ok?: string; lines?: number } = {}): DesignObject[] {
  const fs = w * 0.0485, h = fs * (o.lines ?? 5) * 1.28 + w * 0.27
  return group(
    box(x, y, w, h, '#E9E9E9F2', w * 0.045, { name: 'Pengingat', shadow: { color: '#00000047', blur: w * 0.07, x: 0, y: w * 0.03 } }),
    t(o.title ?? 'Pengingat', x, y + w * 0.05, w, w * 0.064, { fontFamily: 'Roboto', color: '#3F3F46', align: 'center' }),
    t(o.body ?? ['Dari yang paling manis sampai yang\npaling rumit, semuanya pelajaran.\nTernyata yang sehat bukan yang selalu\nakur, ', ['tetapi dua orang yang\nsama-sama mau berusaha', { weight: 700 }], '.'], x + w * 0.02, y + w * 0.142, w * 0.96, fs, { color: K, align: 'center', lineHeight: 1.28, letterSpacing: -fs * 0.015 }),
    box(x, y + h - w * 0.13, w, w * 0.007, '#A1A1AA'),
    t(o.ok ?? 'Oke', x, y + h - w * 0.088, w, w * 0.06, { fontFamily: 'Roboto', color: SKY, align: 'center' }),
  )
}
/** Kartu berbagi foto; `between` digambar di atas fotonya, misalnya subjek yang keluar dari bingkai. */
export function shareCard(x: number, y: number, w: number, o: { photo?: ImageObj; title?: string; sub?: string; no?: string; yes?: string } = {}): DesignObject[] {
  const top = w * 0.375, ph = w * 0.93, bot = w * 0.195, b = { fontFamily: 'Open Sans', color: SKY, align: 'center' as const }
  return group(
    box(x, y, w, top + ph + bot, '#E4E4E4', w * 0.085, { name: 'Kartu bagikan', shadow: { color: '#00000059', blur: w * 0.09, x: 0, y: w * 0.03 } }),
    t(o.title ?? 'Kirim foto', x, y + w * 0.115, w, w * 0.066, { fontFamily: 'Open Sans', weight: 600, color: '#27272A', align: 'center' }), t(o.sub ?? 'Aku mau berbagi satu foto', x, y + w * 0.24, w, w * 0.053, { fontFamily: 'Open Sans', color: '#3F3F46', align: 'center' }),
    slot(o.photo, x + w * 0.008, y + top, w * 0.984, ph, 0),
    t(o.no ?? 'Tolak', x, y + top + ph + bot * 0.4, w / 2, w * 0.056, b), t(o.yes ?? 'Terima', x + w / 2, y + top + ph + bot * 0.4, w / 2, w * 0.056, { ...b, weight: 700 }), box(x + w / 2, y + top + ph + bot * 0.2, w * 0.006, bot * 0.6, SKY),
  )
}
export function player(x: number, y: number, w: number, o: { photo?: ImageObj; title?: string; by?: string } = {}): DesignObject[] {
  const m = w * 0.075, iw = w - m * 2, py = y + m + iw, f = (v: number) => py + w * v
  return group(
    box(x, y, w, w * 1.68, fade('#2A1A10F5', '#14100AF7'), w * 0.07, { name: 'Pemutar musik' }), slot(o.photo, x + m, y + m, iw, iw, w * 0.015),
    t('iPhone', x + m, f(0.055), iw, w * 0.042, { color: '#FFFFFF99' }), t(o.title ?? 'Judul lagu favoritmu', x + m, f(0.112), iw, w * 0.052, { weight: 600 }), t(o.by ?? 'Nama penyanyi', x + m, f(0.178), iw, w * 0.048, { color: '#FFFFFFB3' }),
    t('0:46', x + m, f(0.288), w * 0.1, w * 0.034, { color: '#FFFFFF99' }), box(x + w * 0.19, f(0.292), w * 0.6, w * 0.018, '#FFFFFF40', w), box(x + w * 0.19, f(0.292), w * 0.17, w * 0.018, '#FFFFFFB3', w), t('-2:03', x + w - m - w * 0.1, f(0.288), w * 0.1, w * 0.034, { color: '#FFFFFF99', align: 'right' }),
    media(BACK, x + w * 0.27, f(0.395), w * 0.105), media(PAUSE, x + w * 0.45, f(0.39), w * 0.115), media(SKIP, x + w * 0.63, f(0.395), w * 0.105), icon('headphones', x + w * 0.82, f(0.4), w * 0.09, '#FFFFFFB3', 1.8),
    box(x + w * 0.15, f(0.596), w * 0.67, w * 0.024, '#FFFFFF33', w), box(x + w * 0.15, f(0.596), w * 0.53, w * 0.024, '#FFFFFFE6', w), icon('plus', x + w * 0.85, f(0.575), w * 0.06, '#FFFFFF99', 2), box(x + w * 0.075, f(0.604), w * 0.045, w * 0.008, '#FFFFFF99'),
  )
}
/** Kartu kutipan berwarna seperti kartu berbagi di aplikasi musik, dengan kalimat sendiri. */
export function quoteCard(x: number, y: number, w: number, h: number, copy: Copy, o: { photo?: ImageObj; title?: string; by?: string; fs?: number; fill?: string; tag?: string } = {}): DesignObject[] {
  const m = w * 0.085, s = w * 0.12
  return group(
    box(x, y, w, h, o.fill ?? '#C08000', w * 0.055, { name: 'Kartu kutipan' }), slot(o.photo, x + m, y + m, s, s, w * 0.015),
    t(o.title ?? 'Catatan kecil', x + m + s * 1.3, y + m + s * 0.12, w * 0.65, w * 0.044, { color: K, weight: 700 }), t(o.by ?? 'Nama Kamu', x + m + s * 1.3, y + m + s * 0.66, w * 0.65, w * 0.038, { color: K }),
    t(copy, x + m, y + m + s + w * 0.135, w - m * 1.6, o.fs ?? w * 0.084, { color: K, weight: 700, lineHeight: 1.08, letterSpacing: -w * 0.0015 }),
    button('headphones', x + m, y + h - m - w * 0.085, w * 0.085, K, o.fill ?? '#C08000'), t(o.tag ?? 'playlist kita', x + m + w * 0.11, y + h - m - w * 0.062, w * 0.6, w * 0.056, { color: K, weight: 700 }),
  )
}
/** Balon kata krem dengan emoji di sudutnya. `flip` menaruh ekor di kiri. */
export function speech(x: number, y: number, w: number, h: number, copy: Copy, emoji = '🤭', o: { fs?: number; side?: 'L' | 'R'; lines?: number; up?: boolean } = {}): DesignObject[] {
  const fs = o.fs ?? h * 0.24, n = o.lines ?? (typeof copy === 'string' ? copy : mix(copy).text).split('\n').length, right = o.side === 'R', e = Math.min(h * 0.36, w * 0.13)
  return group(
    makeShape('speech', { name: 'Balon kata', x: o.up ? x + w : x, y: o.up ? y + h * 0.8 : y, width: w, height: h, rotation: o.up ? 180 : 0, fill: solid('#FAFBE8'), cornerRadius: h * 0.27 }),
    t(copy, x + w * 0.03, y + h * 0.4 - (n - 1) * fs * 0.575 - fs * 0.36, w * 0.94, fs, { color: K, align: 'center', letterSpacing: -fs * 0.025 }),
    makeText({ text: emoji, name: 'Emoji', x: right ? x + w - e : x - e * 0.5, y: y - e * 0.8, width: e * 1.5, fontSize: e, lineHeight: 1.2 }),
  )
}
export function notification(x: number, y: number, w: number, copy: Copy, o: { info?: string; time?: string; next?: string } = {}): DesignObject[] {
  const h = w * 0.415
  return group(
    glass(x, y, w, h, w * 0.085, '#8FA06BB3', { strokeWidth: 0, name: 'Notifikasi' }), button('close', x + w * 0.035, y + w * 0.033, w * 0.053, '#FFFFFF80', '#2B3320'),
    t(o.info ?? 'Info', x + w * 0.78, y + w * 0.048, w * 0.16, w * 0.026, { weight: 700, align: 'right' }), t(copy, x + w * 0.063, y + w * 0.145, w * 0.8, w * 0.0375, { lineHeight: 1.18 }),
    t(o.time ?? '3 menit yang lalu', x + w * 0.063, y + w * 0.35, w * 0.5, w * 0.024, { weight: 600, color: '#FFFFFFCC' }),
    box(x + w * 0.72, y + w * 0.297, w * 0.215, w * 0.062, '#FFFFFF4D', w * 0.016), t(o.next ?? 'Lanjut', x + w * 0.72, y + w * 0.316, w * 0.215, w * 0.033, { weight: 600, color: '#FFFFFFE6', align: 'center' }),
  )
}
export const clockCard = (x: number, y: number, w: number, o: { time?: string; place?: string } = {}) => group(
  box(x, y, w, w * 0.437, K, w * 0.11, { name: 'Widget jam' }), t([o.time ?? '20:56', ['WIB', { scale: 0.42, weight: 600, color: '#A1A1AA' }]], x + w * 0.065, y + w * 0.095, w * 0.62, w * 0.142, { weight: 700, letterSpacing: -w * 0.003 }),
  t(o.place ?? 'Lumajang, Jawa Timur', x + w * 0.075, y + w * 0.262, w * 0.6, w * 0.043, { weight: 600 }), button('plane', x + w * 0.69, y + w * 0.1, w * 0.2, '#C9C9C9'),
)
export function battery(x: number, y: number, w: number, pct = 60): DesignObject[] {
  const cells = 4, cw = w * 0.135, fill = (pct / 100) * cells
  return group(
    box(x, y, w, w * 0.8, K, w * 0.25, { name: 'Widget baterai' }), icon('bolt', x + w * 0.31, y + w * 0.085, w * 0.11, W, 2, { filled: true }), t(`${pct}%`, x + w * 0.42, y + w * 0.1, w * 0.3, w * 0.12, { weight: 600 }),
    ring(x + w * 0.19, y + w * 0.27, w * 0.62, w * 0.28, '#71717A', w * 0.02, w * 0.07),
    ...Array.from({ length: cells }, (_, i) => box(x + w * 0.215 + i * (cw + w * 0.006), y + w * (0.295 + (1 - Math.min(1, Math.max(0.15, fill - i))) * 0.23), cw, w * 0.23 * Math.min(1, Math.max(0.15, fill - i)), fill > i ? '#9DBA6A' : '#3F3F46', w * 0.02)),
    t('-2 jam', x, y + w * 0.65, w, w * 0.06, { align: 'center', weight: 600 }),
  )
}
/** Jam analog; jarum dihitung dari `h` dan `m`. */
export function analog(x: number, y: number, w: number, h = 9, m = 0, dark = false): DesignObject[] {
  const c = [x + w / 2, y + w / 2], ink = dark ? W : K, hand = (deg: number, r: number, sw: number, color = ink) => { const a = ((deg - 90) * Math.PI) / 180; return seg(c[0], c[1], c[0] + Math.cos(a) * r * w, c[1] + Math.sin(a) * r * w, color, w * sw) }
  return group(
    box(x, y, w, w, dark ? '#27272A' : W, w * 0.22, { name: 'Jam analog' }), oval(x + w * 0.05, y + w * 0.05, w * 0.9, dark ? '#3F3F46' : '#F4F4F5'),
    ...[12, 3, 6, 9].map((n, i) => t(String(n), x + w * [0.35, 0.72, 0.35, 0][i], y + w * [0.13, 0.45, 0.77, 0.45][i], w * 0.3, w * 0.13, { color: ink, weight: 600, align: 'center' })),
    hand(h * 30 + m / 2, 0.21, 0.045), hand(m * 6, 0.32, 0.03), hand(95, 0.36, 0.012, '#F97316'), oval(c[0] - w * 0.03, c[1] - w * 0.03, w * 0.06, ink),
  )
}
export const profileChip = (x: number, y: number, w: number, o: { photo?: ImageObj; name?: string; sub?: string } = {}) => {
  const h = w * 0.28, p = slot(o.photo, x + h * 0.32, y + h * 0.14, h * 0.72, h * 0.72, 0)
  return group(box(x, y, w, h, W, h / 2, { name: 'Chip profil' }), { ...p, mask: 'ellipse' as const }, t(o.name ?? 'namakamu', x + h * 1.2, y + h * 0.28, w - h * 1.4, h * 0.33, { color: K, weight: 700, letterSpacing: -h * 0.012 }), t(o.sub ?? 'ikuti yuk!', x + h * 1.2, y + h * 0.62, w - h * 1.4, h * 0.19, { color: K }))
}
export const avatar = (photo: ImageObj | undefined, x: number, y: number, d: number, stroke = W, line = d * 0.03): DesignObject => ({ ...slot(photo, x, y, d, d, 0), mask: 'ellipse', stroke, strokeWidth: line })
export function profileStats(x: number, y: number, w: number, o: { photo?: ImageObj; name?: string; stats?: [string, string][]; bio?: string; app?: string } = {}): DesignObject[] {
  const h = w * 0.94
  return group(
    box(x, y, w, h, '#F4F4F5', w * 0.06, { name: 'Kartu profil' }), box(x + w * 0.045, y + w * 0.19, w * 0.91, h - w * 0.24, K, w * 0.05),
    avatar(o.photo, x + w * 0.06, y + w * 0.045, w * 0.115, '#D4D4D8'), t([o.name ?? '_namakamu', [`\n${o.app ?? 'Di Instagram'}`, { scale: 0.5, weight: 400, color: '#71717A' }]], x + w * 0.2, y + w * 0.06, w * 0.6, w * 0.062, { color: K, weight: 700, lineHeight: 1 }), icon('dotsV', x + w * 0.88, y + w * 0.06, w * 0.075, K, 2.4),
    avatar(o.photo, x + w * 0.1, y + w * 0.27, w * 0.17), button('plus', x + w * 0.215, y + w * 0.39, w * 0.055),
    ...(o.stats ?? [['74', 'postingan'], ['2.833', 'pengikut'], ['746', 'teman']]).map(([n, s], i) => t([n, [`\n${s}`, { scale: 0.72, weight: 400 }]], x + w * (0.33 + i * 0.21), y + w * 0.31, w * 0.21, w * 0.05, { weight: 700, lineHeight: 1.1 })),
    t(o.bio ?? 'Kreator digital\n📍 Indonesia\n👕 Suka jalan dan memotret\n🎧 Selalu bawa lagu', x + w * 0.1, y + w * 0.52, w * 0.8, w * 0.045, { lineHeight: 1.35 }), icon('link', x + w * 0.1, y + w * 0.81, w * 0.045, SKY, 2.4), t('namakamu.id', x + w * 0.16, y + w * 0.818, w * 0.6, w * 0.045, { color: SKY }),
  )
}
export function postFrame(x: number, y: number, w: number, o: { photo?: ImageObj; likes?: string; caption?: string } = {}): DesignObject[] {
  const m = w * 0.065, py = y + w * 0.125, ph = w * 0.86
  return group(
    box(x, y, w, w * 1.23, W, w * 0.06, { name: 'Bingkai postingan' }), icon('dots', x + w * 0.82, y + w * 0.04, w * 0.09, '#3F3F46', 2.6), slot(o.photo, x + m, py, w - m * 2, ph, 0),
    icon('heart', x + m, py + ph + w * 0.022, w * 0.06, '#F43F5E', 1, { filled: true }), icon('comment', x + m + w * 0.09, py + ph + w * 0.022, w * 0.06, K, 1.8), icon('send', x + m + w * 0.18, py + ph + w * 0.022, w * 0.06, K, 1.8), icon('bookmark', x + w - m - w * 0.06, py + ph + w * 0.022, w * 0.06, K, 1.8),
    t(o.likes ?? '2.026 suka', x + m, py + ph + w * 0.115, w * 0.8, w * 0.034, { color: K, weight: 600 }), t(o.caption ?? 'Lihat semua 1.065 komentar', x + m, py + ph + w * 0.17, w * 0.8, w * 0.034, { color: '#A1A1AA' }),
  )
}
export const browserBar = (s: string, x: number, y: number, w: number) => { const h = w * 0.125; return group(glass(x, y, w, h, h / 2, '#FFFFFF26', { strokeWidth: 0, name: 'Bilah peramban' }), button('prev', x + h * 0.22, y + h * 0.18, h * 0.64, '#FFFFFF73', W), search(s, x + w * 0.19, y + h * 0.15, w * 0.62, h * 0.7, { fill: '#1C2413CC', icon: 'left', mic: true, align: 'center', fs: h * 0.18, font: 'Inter' }), button('copy', x + w - h * 0.86, y + h * 0.18, h * 0.64, '#FFFFFF73', W)) }
export const toolBar = (x: number, y: number, w: number, label = 'Style 01') => { const h = w * 0.18, d = h * 0.62, at = (i: number) => x + w * 0.3 + i * d * 1.32
  return group(box(x, y, w, h, '#F4F4F5', h / 2, { stroke: '#31517E', strokeWidth: h * 0.07, name: 'Bilah gaya' }), t(label, x + h * 0.48, y + h * 0.39, w * 0.2, h * 0.25, { color: '#A1A1AA' }), ...['corner', 'B', 'I', 'lines'].flatMap((g, i) => [oval(at(i), y + h * 0.19, d, '#D4D4D8'), g.length > 1 ? icon(g as Glyph, at(i) + d * 0.25, y + h * 0.19 + d * 0.25, d * 0.5, K, 2) : t(g, at(i), y + h * 0.4, d, d * 0.5, { color: K, weight: g === 'B' ? 700 : 400, italic: g === 'I', align: 'center', fontFamily: g === 'I' ? 'Playfair Display' : 'Inter' })]))
}
export const pager = (x: number, y: number, w: number, label = 'Mulai', on = 0) => { const h = w * 0.2, d = h * 0.58
  return group(box(x, y, w, h, W, h / 2, { name: 'Nomor halaman' }), box(x + h * 0.32, y + h * 0.3, w * 0.3, h * 0.4, '#FAFAFA', h * 0.2, { shadow: { color: '#00000059', blur: h * 0.1, x: 0, y: h * 0.04 } }), t(label, x + h * 0.32, y + h * 0.44, w * 0.3, h * 0.17, { color: K, weight: 500, align: 'center' }),
    ...[0, 1, 2].flatMap((i) => { const a = i === on, s = a ? d * 1.28 : d, cx = x + w * (0.485 + i * 0.16); return [box(cx - s / 2, y + (h - s) / 2, s, s, a ? '#18181B' : '#E4E4E7', s * 0.26, a ? { shadow: { color: '#00000073', blur: h * 0.15, x: 0, y: h * 0.06 } } : {}), t(String(i + 1), cx - s / 2, y + h * 0.5 - h * 0.1, s, h * 0.28, { color: a ? W : K, weight: 600, align: 'center' })] }),
    icon('next', x + w * 0.885, y + h * 0.33, h * 0.34, K, 2)) }
export const rangeCard = (x: number, y: number, w: number, o: { title?: string; date?: string; a?: [string, string]; b?: [string, string] } = {}) => { const a = o.a ?? ['Jarak', '1,5 km'], b = o.b ?? ['Rata-rata', '23m 22d'], s = (p: [string, string], px: number) => [t(p[0], px, y + w * 0.108, w * 0.2, w * 0.018), t(p[1], px, y + w * 0.138, w * 0.2, w * 0.035, { weight: 700, letterSpacing: -w * 0.001 })]
  return group(glass(x, y, w, w * 0.34, w * 0.08, fade('#B7CBB44D', '#7E9A5AB3'), { strokeWidth: 0, name: 'Kartu rentang' }), t(o.date ?? '11 Juli 2026', x + w * 0.075, y + w * 0.05, w * 0.4, w * 0.02), t(o.title ?? 'Rentang hari', x + w * 0.075, y + w * 0.125, w * 0.34, w * 0.05), ...s(a, x + w * 0.42), ...s(b, x + w * 0.57), button('plus', x + w * 0.79, y + w * 0.035, w * 0.075, '#FFFFFF59', W), button('corner', x + w * 0.88, y + w * 0.035, w * 0.075),
    t('07.00', x + w * 0.085, y + w * 0.222, w * 0.2, w * 0.022), t('14.54', x + w * 0.7, y + w * 0.222, w * 0.2, w * 0.022, { align: 'right' }), box(x + w * 0.085, y + w * 0.262, w * 0.82, w * 0.018, '#FFFFFF59', w), box(x + w * 0.36, y + w * 0.258, w * 0.15, w * 0.026, '#18181B', w * 0.006), box(x + w * 0.51, y + w * 0.258, w * 0.22, w * 0.026, '#D9DE3C', w * 0.006), makeShape('triangle', { name: 'Penunjuk', x: x + w * 0.5, y: y + w * 0.29, width: w * 0.026, height: w * 0.02, fill: solid('#18181B') })) }
export const swatches = (x: number, y: number, w: number, colors = ['#000000', '#1F4D43', '#3F9B86']) => group(colors.map((c, i) => box(x + (w / colors.length) * i, y, w / colors.length - w * 0.015, w / colors.length, c)))
export const weather = (x: number, y: number, w: number, deg = '20', color = '#1F4D43') => group(t([deg, ['°C', { scale: 0.7, dy: -0.45 }]], x, y, w, w * 0.17, { color }), icon('sun', x + w * 0.05, y + w * 0.14, w, color, 1.1))
export const swipeHand = (x: number, y: number, size: number, color = W) => group(icon('pointer', x + size * 0.2, y + size * 0.2, size * 0.8, color, 1.4), icon('right', x + size * 0.02, y - size * 0.2, size * 0.38, color, 2.4), icon('left', x - size * 0.22, y - size * 0.2, size * 0.38, color, 2.4))
/** Tab samping tegak: "Geser untuk lanjut". `x` = tepi kirinya; bentuknya menerus melewati tepi slide. */
export const sideTab = (s: string, x: number, y: number, w: number, h: number, color = OLIVE) => group(box(x, y, w * 1.6, h, W, w, { name: 'Tab samping' }), vert(s, x + w * 0.32, y + h * 0.63, h * 0.5, w * 0.52, { fontFamily: 'Montserrat', weight: 700, color }), button('next', x + w * 0.27, y + h * 0.647, w * 0.48, color, W))
/** Lambang judul: gunung, dua kata serif besar, tiga keterangan kecil. */
export function lockup(x: number, y: number, w: number, o: { a?: string; b?: string; top?: string; info?: [string, string][]; color?: string } = {}): DesignObject[] {
  const color = o.color ?? W, serif = { fontFamily: 'Playfair Display', italic: true, weight: 700, color, letterSpacing: -w * 0.006 }, a = o.a ?? 'GUNUNG', b = o.b ?? 'SINDORO'
  return group(
    mountain(x + w * 0.27, y, w * 0.46, color), t(o.top ?? 'CERITA\nPERJALANAN', x, y + w * 0.195, w * 0.315, w * 0.03, { fontFamily: 'Montserrat', italic: true, color, align: 'right', lineHeight: 1.25 }),
    t(a, x + w * 0.34, y + w * 0.205, w * 0.66, w * 0.145, serif), t([[b[0], { fontFamily: 'Elsie Swash Caps', scale: 1.75, weight: 900, dy: 0.06 }], b.slice(1)], x, y + w * 0.36, w, w * 0.155, { ...serif, align: 'center', lineHeight: 1 }), button('next', x + w * 0.945, y + w * 0.28, w * 0.06, color, color === W ? K : W),
    ...(o.info ?? [['ALAM', 'PEMULIH'], ['3.136', 'MDPL'], ['MENITI', 'LANGKAH']]).map(([m, n], i) => t([m, [`\n${n}`, { weight: 700 }]], x + w * (0.16 + i * 0.23), y + w * 0.555, w * 0.22, w * 0.027, { fontFamily: 'Montserrat', color, align: 'center', lineHeight: 1.3 })),
  )
}
export const ellipseTag = (s: string, x: number, y: number, w: number, color = W) => group(makeShape('ellipse', { name: 'Elips', x, y, width: w, height: w * 0.31, fill: solid('#FFFFFF00'), stroke: color, strokeWidth: w * 0.008 }), t(s, x, y + w * 0.125, w, w * 0.083, { color, align: 'center' }), sparkle(x + w * 0.06, y + w * 0.02, w * 0.08, color), sparkle(x + w * 0.84, y + w * 0.2, w * 0.08, color))
export const brandMark = (x: number, y: number, w: number, color = W, s = 'Make it\nSimple') => group(asterisk(x, y, w * 0.4, color), t(s, x + w * 0.46, y + w * 0.05, w * 0.6, w * 0.165, { color, weight: 700, lineHeight: 1.1, letterSpacing: -w * 0.004 }))
/** Panah sketsa melengkung ke bawah. */
export const curveArrow = (x: number, y: number, size: number, color = W) => makeIcon('M17.5 1.5C10 0.8 5 6 7.6 22M4.6 18.6L7.7 22.4L10 18', 'Panah lengkung', { x, y, width: size, height: size, color, strokeWidth: 0.8 })

// Judul siap pakai: campuran huruf seperti di template, dengan `u` kira-kira sepertiga lebar halaman
const brush = (s: string, scale = 1.25): Run => [s, { fontFamily: 'Mr Dafoe', scale, weight: 400 }]
const title = (copy: Copy, u: number, size: number, p: Partial<TextObj> = {}) => { const fs = u * size; return t(copy, 0, 0, u * 2.4, fs, { align: 'center', ...p, letterSpacing: (p.letterSpacing ?? 0) * fs }) }
const lone = (copy: Copy, size: number, p: Partial<TextObj> = {}) => (u: number) => [title(copy, u, size, p)]
export const TITLES: [string, (u: number) => DesignObject[]][] = [
  ['Lambang gunung', (u) => lockup(0, 0, u * 1.6)],
  ['Serif editorial', lone('Danau\nGunung', 0.42, { fontFamily: 'Newsreader', letterSpacing: -0.055, lineHeight: 0.8, effect: 'lift', effectAmount: 22 })],
  ['Serif dan kuas', lone([brush('S', 1.35), 'enang\n', ['yang', { fontFamily: 'Newsreader' }], ' kucari'], 0.34, { fontFamily: 'Inter Tight', letterSpacing: -0.05, lineHeight: 0.9 })],
  ['Huruf pembuka kuas', lone(['Gunung\n', brush('G', 1.2), 'ambir'], 0.4, { fontFamily: 'Inter Tight', weight: 600, letterSpacing: -0.06, lineHeight: 0.92 })],
  ['Romawi klasik', lone([['T', { fontFamily: 'Cinzel Decorative' }], 'ERIMA KASIH'], 0.24, { fontFamily: 'Cinzel', weight: 700 })],
  ['Kata menyala', lone(['KAMU LEBIH ', ['KUAT\n', { color: LEMON }], 'DARI YANG\nKAMU KIRA.'], 0.28, { fontFamily: 'Inter Tight', weight: 900, letterSpacing: -0.07, lineHeight: 0.9, effect: 'glow', effectColor: W, effectAmount: 26 })],
  ['Kapur tebal', lone('TIDAK ADA\nRESEP RAHASIA', 0.36, { fontFamily: 'Londrina Solid', weight: 900, jitter: 42, rough: 45, lineHeight: 0.95, rotation: -4 })],
  ['Miring berpita', lone([['H', { fontFamily: 'Pinyon Script', scale: 2.4, weight: 400, dy: 0.12 }], 'ening\n', ['& ', { fontFamily: 'Pinyon Script', weight: 400 }], 'hangat.'], 0.26, { fontFamily: 'DM Serif Display', italic: true, lineHeight: 0.95 })],
  ['Dua gaya', lone(['Karya ', ['terbaik\n', { fontFamily: 'Playfair Display', italic: true, weight: 400, scale: 1.1 }], 'karyamu sendiri'], 0.24, { fontFamily: 'Inter', weight: 700, letterSpacing: -0.045, lineHeight: 1 })],
  ['Tulisan tangan', lone('Terima kasih', 0.48, { fontFamily: 'Great Vibes' })],
  ['Kuas kasar', lone(['nikmati\n', ['sementara\n', { scale: 0.65 }], 'yang ada'], 0.2, { fontFamily: 'Rock Salt', rotation: -3, lineHeight: 1.1 })],
  ['Serif miring', lone(['Empat\nTahun\n', ['Bersama', { color: LEMON }]], 0.34, { fontFamily: 'Newsreader', italic: true, letterSpacing: -0.06, lineHeight: 0.86 })],
]
