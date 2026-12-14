import type { DesignObject, Fill } from '../../types'
import { boxOf, intersects } from '../../engine/geometry'
import { strokePath } from '../../engine/draw'
import { tracePath } from '../../engine/paths'
import { textPad } from '../../engine/textDraw'
import type { Region } from '../../export/render'

export type Seg = ['M' | 'L', number, number] | ['C', number, number, number, number, number, number] | ['Z']

/** Pengganti CanvasRenderingContext2D yang mencatat jalur: bentuk di PPTX dan PDF memakai kode gambar yang sama dengan kanvas. */
class PathRecorder {
  segs: Seg[] = []
  private x = 0
  private y = 0
  beginPath() { this.segs = [] }
  moveTo(x: number, y: number) { this.segs.push(['M', x, y]); this.x = x; this.y = y }
  lineTo(x: number, y: number) { this.segs.push([this.segs.length ? 'L' : 'M', x, y]); this.x = x; this.y = y }
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number) { this.segs.push(['C', a, b, c, d, x, y]); this.x = x; this.y = y }
  quadraticCurveTo(a: number, b: number, x: number, y: number) {
    const { x: x0, y: y0 } = this
    this.bezierCurveTo(x0 + ((a - x0) * 2) / 3, y0 + ((b - y0) * 2) / 3, x + ((a - x) * 2) / 3, y + ((b - y) * 2) / 3, x, y)
  }
  closePath() { this.segs.push(['Z']) }
  ellipse(cx: number, cy: number, rx: number, ry: number, _rot: number, a0: number, a1: number) {
    if (a1 < a0) a1 += Math.PI * 2 // kanvas selalu searah jarum jam
    const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2) - 1e-9)), d = (a1 - a0) / n, k = (4 / 3) * Math.tan(d / 4)
    const at = (a: number): [number, number] => [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]
    this.lineTo(...at(a0))
    for (let i = 0; i < n; i++) {
      const a = a0 + i * d, b = a + d, [x1, y1] = at(a), [x2, y2] = at(b)
      this.bezierCurveTo(x1 - k * rx * Math.sin(a), y1 + k * ry * Math.cos(a), x2 + k * rx * Math.sin(b), y2 - k * ry * Math.cos(b), x2, y2)
    }
  }
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number) {
    const ax = this.x - x1, ay = this.y - y1, bx = x2 - x1, by = y2 - y1, la = Math.hypot(ax, ay), lb = Math.hypot(bx, by)
    const ang = Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb || 1)))), t = r / Math.tan(ang / 2)
    if (!la || !lb || !Number.isFinite(t) || Math.PI - ang < 1e-4) return this.lineTo(x1, y1)
    const s: [number, number] = [x1 + (ax / la) * t, y1 + (ay / la) * t], e: [number, number] = [x1 + (bx / lb) * t, y1 + (by / lb) * t]
    const k = ((4 / 3) * Math.tan((Math.PI - ang) / 4) * r) / t
    this.lineTo(...s)
    this.bezierCurveTo(s[0] + (x1 - s[0]) * k, s[1] + (y1 - s[1]) * k, e[0] + (x1 - e[0]) * k, e[1] + (y1 - e[1]) * k, ...e)
  }
  roundRect(x: number, y: number, w: number, h: number, r: number) {
    this.moveTo(x + r, y)
    if (!r) { this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); return this.closePath() }
    this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r)
    this.closePath()
  }
}
const record = (fn: (c: CanvasRenderingContext2D) => void): Seg[] => { const r = new PathRecorder(); fn(r as unknown as CanvasRenderingContext2D); return r.segs }

/** Garis luar bentuk atau goresan dalam koordinat lokal objek. */
export function outline(o: DesignObject): Seg[] {
  if (o.type === 'shape') return record((c) => tracePath(c, o.shape, o.width, o.height, o.cornerRadius))
  if (o.type === 'draw') return record((c) => strokePath(c, o.points, o.width / o.baseW, o.height / o.baseH))
  return []
}
export const roundedBox = (w: number, h: number, r: number) => record((c) => c.roundRect(0, 0, w, h, r))
export const svgPath = (s: Seg[]) => s.map((g) => g.map((v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)).join(' ')).join(' ')

/** Objek yang terlihat di satu slide. Elemen yang melewati batas slide ikut di kedua slide. */
export const visibleIn = (objects: DesignObject[], r: Region) =>
  objects.filter((o) => !o.hidden && o.opacity > 0 && !(o.type === 'image' && !o.originalSrc && o.mask !== 'polaroid') && intersects(boxOf(o), r))

/** '#RRGGBB[AA]' -> warna dan alfa 0..1 */
export const splitColor = (c: string) => ({ hex: c.slice(1, 7).toUpperCase(), alpha: c.length === 9 ? parseInt(c.slice(7), 16) / 255 : 1 })
export const solidOf = (f: Fill) => (f.kind === 'solid' ? splitColor(f.color) : null)

/** Ruang di sekeliling objek untuk garis tepi, bayangan, dan ekor huruf. */
export const padOf = (o: DesignObject) => o.type === 'image' && !o.shadow && !o.strokeWidth && !o.tilt ? 0
  : ('strokeWidth' in o ? o.strokeWidth : 0) + (o.shadow ? o.shadow.blur * 1.5 + Math.max(Math.abs(o.shadow.x), Math.abs(o.shadow.y)) : 0) + (o.type === 'text' ? textPad(o) : 0) + Math.abs(Math.tan(((o.tilt ?? 0) * Math.PI) / 180)) * o.width / 2 + 1
/** Skala supaya foto dipanggang pada resolusi aslinya, dibatasi agar berkas tetap wajar. */
export function bakeScale(o: DesignObject): number {
  const native = o.type === 'image' ? Math.max((o.crop.w * o.naturalW) / o.width, (o.crop.h * o.naturalH) / o.height) : 3
  return Math.min(Math.max(native, 1), 4, 5000 / Math.max(o.width, o.height))
}
export function opaque(c: HTMLCanvasElement): boolean {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return false
  return true
}
