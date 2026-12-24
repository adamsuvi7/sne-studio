import { ExtrudeGeometry, ShapePath, type BufferGeometry } from 'three'
import type { Obj } from './scene'

interface Command { command: string; args: number[] }
interface Glyph { path: { commands: Command[] }; advanceWidth: number }
interface Font { unitsPerEm: number; ascent: number; capHeight: number; layout(s: string): { glyphs: Glyph[]; positions: { xAdvance: number }[] } }

const fonts = new Map<string, Promise<Font>>()
const url = (family: string, weight: number) => `https://cdn.jsdelivr.net/fontsource/fonts/${family.toLowerCase().replace(/[^a-z0-9]+/g, '-')}@latest/latin-${weight}-normal.ttf`

function load(family: string, weight: number): Promise<Font> {
  const key = `${family}|${weight}`
  let f = fonts.get(key)
  if (!f) {
    f = (async () => {
      // Tidak semua font punya semua ketebalan: pakai yang terdekat
      const near = [400, 700, 600, 500, 800, 900, 300, 200, 100].sort((a, b) => Math.abs(a - weight) - Math.abs(b - weight))
      for (const w of near) {
        const r = await fetch(url(family, w)).catch(() => null)
        if (!r) throw new Error('Font tidak bisa diunduh. Periksa koneksi internet.')
        if (r.ok) return open(await r.arrayBuffer())
      }
      throw new Error(`Font "${family}" tidak ditemukan. Pakai nama Google Font, misalnya Inter, Anton, atau Playfair Display.`)
    })()
    fonts.set(key, f)
    void f.catch(() => fonts.delete(key))
  }
  return f
}
async function open(data: ArrayBuffer): Promise<Font> {
  const kit = (await import('@pdf-lib/fontkit')).default as unknown as { create(b: Uint8Array): Font }
  return kit.create(new Uint8Array(data))
}

/** Satu potong teks (seluruhnya, per baris, per kata, atau per huruf) beserta titik tengahnya, supaya bisa bergerak sendiri. */
export interface Piece { geometry: BufferGeometry; x: number; y: number }

export async function textPieces(o: Obj): Promise<Piece[]> {
  const font = await load(o.font, o.weight), k = 1 / font.unitsPerEm
  const lines = o.text.split('\n').map((line) => {
    const run = font.layout(line)
    let x = 0
    const glyphs = run.glyphs.map((g, i) => { const at = x; x += run.positions[i].xAdvance * k + o.spacing; return { g, at, ch: [...line][i] ?? '' } })
    return { glyphs, width: Math.max(0, x - o.spacing) }
  })
  const full = Math.max(1e-6, ...lines.map((l) => l.width)), s = o.width ? o.width / full : 1
  const cap = (font.capHeight || font.unitsPerEm * 0.7) * k, height = (lines.length - 1) * o.lineHeight + cap
  const pieces: Piece[] = []
  let bucket: { path: ShapePath; n: number } | null = null
  const flush = () => {
    if (bucket?.n) {
      const shapes = bucket.path.toShapes()
      if (shapes.length) {
        const geometry = new ExtrudeGeometry(shapes, { depth: o.depth, bevelEnabled: o.bevel > 0, bevelThickness: o.bevel, bevelSize: o.bevel * 0.7, bevelOffset: -o.bevel * 0.7, bevelSegments: 4, curveSegments: 10 })
        geometry.translate(0, 0, -o.depth / 2)
        geometry.computeBoundingBox()
        const b = geometry.boundingBox!, x = (b.min.x + b.max.x) / 2, y = (b.min.y + b.max.y) / 2
        geometry.translate(-x, -y, 0)
        pieces.push({ geometry, x, y })
      }
    }
    bucket = null
  }
  lines.forEach((l, row) => {
    const x0 = (o.align === 'left' ? -full / 2 : o.align === 'right' ? full / 2 - l.width : -l.width / 2) * s, y0 = (height / 2 - cap - row * o.lineHeight) * s
    for (const { g, at, ch } of l.glyphs) {
      if (o.by === 'letter' || (o.by === 'word' && ch === ' ')) flush()
      const b = (bucket ??= { path: new ShapePath(), n: 0 }), p = b.path, X = (v: number) => x0 + (at + v * k) * s, Y = (v: number) => y0 + v * k * s
      for (const { command: c, args: a } of g.path.commands) {
        b.n++
        if (c === 'moveTo') p.moveTo(X(a[0]), Y(a[1]))
        else if (c === 'lineTo') p.lineTo(X(a[0]), Y(a[1]))
        else if (c === 'quadraticCurveTo') p.quadraticCurveTo(X(a[0]), Y(a[1]), X(a[2]), Y(a[3]))
        else if (c === 'bezierCurveTo') p.bezierCurveTo(X(a[0]), Y(a[1]), X(a[2]), Y(a[3]), X(a[4]), Y(a[5]))
      }
    }
    if (o.by !== 'all') flush()
  })
  flush()
  if (!pieces.length) throw new Error(`Teks "${o.text}" tidak punya huruf yang bisa digambar dengan font ${o.font}`)
  return pieces
}
