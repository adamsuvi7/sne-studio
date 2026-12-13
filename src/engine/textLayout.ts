import { cssFamily } from '../lib/fonts'
import type { TextObj } from '../types'

export interface TextLine { text: string; width: number; x: number; marker?: string }
export interface TextLayout { lines: TextLine[]; lineH: number; height: number }

type Ctx = CanvasRenderingContext2D
let shared: Ctx | null = null
const measureCtx = () => (shared ??= document.createElement('canvas').getContext('2d')!)

export const fontString = (o: TextObj) => `${o.italic ? 'italic ' : ''}${o.bold ? 700 : 400} ${o.fontSize}px ${cssFamily(o.fontFamily)}`

export function setFont(ctx: Ctx, o: TextObj) {
  ctx.font = fontString(o)
  ctx.letterSpacing = `${o.letterSpacing}px`
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
}

/** Pecah satu paragraf menjadi baris selebar maks; kata yang kepanjangan dipotong per huruf. */
export function wrapText(text: string, max: number, measure: (s: string) => number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.split(/(?<=\s)/)) {
    if (measure((line + word).trimEnd()) <= max) { line += word; continue }
    if (line) { out.push(line.trimEnd()); line = '' }
    if (measure(word.trimEnd()) <= max) { line = word; continue }
    for (const ch of word) {
      if (line && measure(line + ch) > max) { out.push(line); line = '' }
      line += ch
    }
  }
  out.push(line.trimEnd())
  return out
}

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
  const measure = (s: string) => ctx.measureText(s).width
  const lineH = o.fontSize * o.lineHeight
  if (o.curve) {
    const w = measure(curveText(o)) || 1
    return { lines: [{ text: curveText(o), width: w, x: 0 }], lineH, height: lineH + curveGeometry(o, w).sag }
  }
  const lines: TextLine[] = []
  o.text.split('\n').forEach((para, i) => {
    const marker = o.list === 'bullet' ? '•' : o.list === 'number' ? `${i + 1}.` : undefined
    const indent = marker ? o.fontSize * (o.list === 'number' ? 1.5 : 0.9) : 0
    wrapText(para, Math.max(1, o.width - indent) + 0.5, measure).forEach((text, j) => {
      const width = measure(text)
      const free = o.width - indent - width
      const x = indent + (o.align === 'center' ? free / 2 : o.align === 'right' ? free : 0)
      lines.push({ text, width, x, marker: j === 0 ? marker : undefined })
    })
  })
  return { lines, lineH, height: lines.length * lineH }
}

/** Lebar alami teks tanpa dibungkus, untuk teks yang baru ditambahkan. */
export function naturalWidth(o: TextObj): number {
  const ctx = measureCtx()
  setFont(ctx, o)
  return Math.max(...o.text.split('\n').map((l) => ctx.measureText(l).width))
}

/** Kecilkan huruf sampai teks muat di tinggi `maxH` dan tidak ada kata yang terpotong. Tidak pernah membesarkan. */
export function fitFont(o: TextObj, maxH: number, height = (t: TextObj) => layoutText(t).height, word = longestWord): number {
  const fits = (fontSize: number) => { const t = { ...o, fontSize }; return height(t) <= maxH * 1.01 && word(t) <= o.width + 0.5 }
  if (fits(o.fontSize)) return o.fontSize
  let lo = o.fontSize * 0.2, hi = o.fontSize
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m }
  return Math.floor(lo * 10) / 10
}
const longestWord = (o: TextObj) => naturalWidth({ ...o, text: o.text.split(/\s+/).join('\n') })
