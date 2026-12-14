import { cssFamily } from '../lib/fonts'
import type { TextObj, TextSpan } from '../types'

/** Potongan teks bergaya sama dalam satu baris; x terhadap kotak teks. */
export interface TextRun { text: string; x: number; width: number; font: string; color?: string; dy: number }
export interface TextLine { text: string; width: number; x: number; marker?: string; runs: TextRun[] }
export interface TextLayout { lines: TextLine[]; lineH: number; height: number }

type Ctx = CanvasRenderingContext2D
let shared: Ctx | null = null
const measureCtx = () => (shared ??= document.createElement('canvas').getContext('2d')!)

export const weightOf = (o: TextObj) => o.weight ?? (o.bold ? 700 : 400)
type Style = Pick<TextSpan, 'fontFamily' | 'weight' | 'italic' | 'color' | 'scale' | 'dy'>
export const fontString = (o: TextObj, s: Style = {}) => `${s.italic ?? o.italic ? 'italic ' : ''}${s.weight ?? weightOf(o)} ${o.fontSize * (s.scale ?? 1)}px ${cssFamily(s.fontFamily ?? o.fontFamily)}`

export function setFont(ctx: Ctx, o: TextObj) {
  ctx.font = fontString(o)
  ctx.letterSpacing = `${o.letterSpacing}px`
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
}

/** Pecah potongan [at, at + s.length) menurut gaya per hurufnya; gaya yang lebih belakang menang. */
export function pieces(o: TextObj, s: string, at: number): { text: string; style: Style }[] {
  const spans = o.spans?.filter((p) => p.from < at + s.length && p.to > at)
  if (!spans?.length) return s ? [{ text: s, style: {} }] : []
  const cuts = [...new Set([at, at + s.length, ...spans.flatMap((p) => [p.from, p.to])])].filter((c) => c >= at && c <= at + s.length).sort((a, b) => a - b)
  return cuts.slice(1).map((end, i) => {
    const style: Style = {}
    for (const p of spans) if (p.from <= cuts[i] && p.to >= end) {
      Object.assign(style, Object.fromEntries(Object.entries(p).filter(([k, v]) => k !== 'from' && k !== 'to' && v !== undefined)))
    }
    return { text: s.slice(cuts[i] - at, end - at), style }
  })
}

/** Setelah teks diketik ulang, gaya per huruf tetap menempel di kata yang sama. */
export function shiftSpans(spans: TextSpan[] | undefined, before: string, after: string): TextSpan[] | undefined {
  if (!spans?.length) return spans
  let a = 0, b = 0
  const max = Math.min(before.length, after.length)
  while (a < max && before[a] === after[a]) a++
  while (b < max - a && before[before.length - 1 - b] === after[after.length - 1 - b]) b++
  const end = before.length - b, d = after.length - before.length
  const from = (i: number) => (i <= a ? i : i >= end ? i + d : end + d)
  const to = (i: number) => (i < a ? i : i >= end ? i + d : a)
  return spans.map((s) => ({ ...s, from: from(s.from), to: to(s.to) })).filter((s) => s.to > s.from)
}

/** Ubah gaya huruf [from, to); nilai undefined menghapus gaya itu. Gaya yang sama di potongan bersebelahan disatukan. */
export function styleRange(o: TextObj, from: number, to: number, patch: Style): TextSpan[] {
  const out: TextSpan[] = []
  let at = 0
  for (const p of pieces({ ...o, spans: [...(o.spans ?? []), { from, to }] }, o.text, 0)) {
    const end = at + p.text.length
    const style = Object.fromEntries(Object.entries(at >= from && end <= to ? { ...p.style, ...patch } : p.style).filter(([, v]) => v !== undefined))
    const last = out.at(-1)
    if (Object.keys(style).length) {
      const key = (s: object) => JSON.stringify(Object.entries(s).filter(([k]) => k !== 'from' && k !== 'to').sort())
      if (last?.to === at && key(last) === key(style)) last.to = end
      else out.push({ from: at, to: end, ...style })
    }
    at = end
  }
  return out
}

/** Pecah satu paragraf menjadi baris selebar maks; kata yang kepanjangan dipotong per huruf. `at` = posisi awal baris di paragraf. */
export function wrapLines(text: string, max: number, measure: (s: string, at: number) => number): { text: string; at: number }[] {
  const out: { text: string; at: number }[] = []
  let line = '', at = 0
  const flush = () => { out.push({ text: line.trimEnd(), at }); at += line.length; line = '' }
  for (const word of text.split(/(?<=\s)/)) {
    if (measure((line + word).trimEnd(), at) <= max) { line += word; continue }
    if (line) flush()
    if (measure(word.trimEnd(), at) <= max) { line = word; continue }
    for (const ch of word) {
      if (line && measure(line + ch, at) > max) flush()
      line += ch
    }
  }
  flush()
  return out
}
export const wrapText = (text: string, max: number, measure: (s: string) => number) => wrapLines(text, max, measure).map((l) => l.text)

/** Sudut busur (radian) dan radius untuk teks melengkung. */
export function curveGeometry(o: TextObj, textWidth: number) {
  const theta = (Math.abs(o.curve) / 100) * Math.PI * 1.7
  const R = textWidth / theta
  return { theta, R, sag: R * (1 - Math.cos(Math.min(theta / 2, Math.PI))) }
}

export const curveText = (o: TextObj) => o.text.replace(/\n/g, ' ')

export function layoutText(o: TextObj): TextLayout {
  const ctx = measureCtx()
  setFont(ctx, o)
  const base = ctx.font
  const runsOf = (s: string, at: number, gap = 0): TextRun[] => {
    let x = 0
    // Rata kiri-kanan: tiap kata menjadi potongan sendiri dengan jarak tambahan setelah spasinya
    const list = pieces(o, s, at).flatMap((p) => (gap ? p.text.split(/(?<=\s)/).map((text) => ({ text, style: p.style })) : [p]))
    return list.map(({ text, style }) => {
      const plain = !Object.keys(style).length, font = plain ? base : fontString(o, style)
      ctx.font = font
      const run = { text, x, width: ctx.measureText(text).width, font, color: style.color, dy: (style.dy ?? 0) * o.fontSize }
      x += run.width + (gap && /\s$/.test(text) ? gap : 0)
      return run
    })
  }
  const measure = (s: string, at: number) => {
    if (!o.spans?.length) { ctx.font = base; return ctx.measureText(s).width }
    return runsOf(s, at).reduce((w, r) => w + r.width, 0)
  }
  const lineH = o.fontSize * o.lineHeight
  if (o.curve) {
    const text = curveText(o), width = measure(text, 0) || 1
    return { lines: [{ text, width, x: 0, runs: runsOf(text, 0) }], lineH, height: lineH + curveGeometry(o, width).sag }
  }
  const lines: TextLine[] = []
  let start = 0
  o.text.split('\n').forEach((para, i) => {
    const marker = o.list === 'bullet' ? '•' : o.list === 'number' ? `${i + 1}.` : undefined
    const indent = marker ? o.fontSize * (o.list === 'number' ? 1.5 : 0.9) : 0
    const rows = wrapLines(para, Math.max(1, o.width - indent) + 0.5, (s, at) => measure(s, start + at))
    rows.forEach(({ text, at }, j) => {
      const width = measure(text, start + at), free = o.width - indent - width, spaces = text.split(/\s/).length - 1
      const gap = o.align === 'justify' && j < rows.length - 1 && spaces ? Math.max(0, free / spaces) : 0
      const x = indent + (o.align === 'center' ? free / 2 : o.align === 'right' ? free : 0)
      lines.push({ text, width: gap ? width + free : width, x, marker: j === 0 ? marker : undefined, runs: runsOf(text, start + at, gap).map((r) => ({ ...r, x: r.x + x })) })
    })
    start += para.length + 1
  })
  return { lines, lineH, height: lines.length * lineH }
}

/** Lebar alami teks tanpa dibungkus, untuk teks yang baru ditambahkan. */
export const naturalWidth = (o: TextObj): number => Math.max(...layoutText({ ...o, width: 1e6, curve: 0, align: 'left', list: 'none' }).lines.map((l) => l.width))

/** Kecilkan huruf sampai teks muat di tinggi `maxH` dan tidak ada kata yang terpotong. Tidak pernah membesarkan. */
export function fitFont(o: TextObj, maxH: number, height = (t: TextObj) => layoutText(t).height, word = longestWord): number {
  const fits = (fontSize: number) => { const t = { ...o, fontSize }; return height(t) <= maxH * 1.01 && word(t) <= o.width + 0.5 }
  if (fits(o.fontSize)) return o.fontSize
  let lo = o.fontSize * 0.2, hi = o.fontSize
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m }
  return Math.floor(lo * 10) / 10
}
const longestWord = (o: TextObj) => naturalWidth({ ...o, text: o.text.replace(/\s/g, '\n') })

/** Teks yang bentuk hurufnya diolah: hanya bisa diekspor ke PPTX dan PDF sebagai gambar. */
export const isWarped = (o: TextObj) => !!(o.curve || o.jitter || o.rough || o.skew || o.warp?.amount || (o.fill && o.fill.kind !== 'solid') || ['glow', 'neon', 'splice', 'extrude', 'echo', 'glitch'].includes(o.effect))

/** Semua font yang dipakai satu teks, sebagai kunci untuk `ensureFont`. */
export const fontKeys = (o: TextObj): string[] => [...new Set([{}, ...(o.spans ?? [])].map((s: Style) => `${s.fontFamily ?? o.fontFamily}|${s.weight ?? weightOf(o)}|${s.italic ?? o.italic ? 'i' : ''}`))]
