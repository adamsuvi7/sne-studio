import type { Fill, TextObj, WarpKind } from '../types'
import { curveGeometry, layoutText, setFont, type TextRun } from './textLayout'

// Semua gambar teks: gaya per huruf, efek, huruf acak, tepi kasar, dan bentuk melengkung.
type Ctx = CanvasRenderingContext2D

export function makeFill(ctx: Ctx, f: Fill, w: number, h: number): string | CanvasGradient {
  if (f.kind === 'solid') return f.color
  const a = ((f.angle - 90) * Math.PI) / 180
  const len = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2
  const g = ctx.createLinearGradient(w / 2 - Math.cos(a) * len, h / 2 - Math.sin(a) * len, w / 2 + Math.cos(a) * len, h / 2 + Math.sin(a) * len)
  g.addColorStop(0, f.from)
  g.addColorStop(1, f.to)
  return g
}

// Shadow canvas mengabaikan transformasi, jadi skala zoom/ekspor diterapkan manual
export const scaleOf = (ctx: Ctx) => { const m = ctx.getTransform(); return Math.hypot(m.a, m.b) }
export function setShadow(ctx: Ctx, color: string, blur: number, x: number, y: number) {
  const k = scaleOf(ctx)
  ctx.shadowColor = color; ctx.shadowBlur = blur * k; ctx.shadowOffsetX = x * k; ctx.shadowOffsetY = y * k
}
export const noShadow = (ctx: Ctx) => { ctx.shadowColor = 'transparent' }
const alpha = (hex: string, a: number) => hex.slice(0, 7) + Math.round(a * 255).toString(16).padStart(2, '0')

/** Acak yang selalu sama untuk huruf ke-i: -1..1 */
const rnd = (i: number, salt: number) => { const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1 }

/** Gambar teks beserta efeknya. Yang butuh olahan piksel digambar di lapisan sendiri lebih dulu. */
export function drawText(ctx: Ctx, o: TextObj) {
  if (o.skew) ctx.transform(1, 0, Math.tan((-o.skew * Math.PI) / 180), 1, (Math.tan((o.skew * Math.PI) / 180) * o.height) / 2, 0)
  const warp = o.warp?.amount ? o.warp : null
  if (o.effect !== 'hollow' && o.effect !== 'splice' && !o.rough && !warp) return paintText(ctx, o)
  const k = scaleOf(ctx) || 1, pad = textPad(o), w = o.width + pad * 2, h = layoutText(o).height + pad * 2
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.ceil(w * k)); c.height = Math.max(1, Math.ceil(h * k))
  const x = c.getContext('2d')!
  x.scale(c.width / w, c.height / h)
  x.translate(pad, pad)
  paintText(x, o)
  if (o.rough) {
    x.globalCompositeOperation = 'destination-out'
    const p = x.createPattern(roughTile(Math.ceil(o.rough / 10)), 'repeat')!
    p.setTransform(new DOMMatrix().scale(o.fontSize / 190))
    x.fillStyle = p
    noShadow(x)
    x.fillRect(-pad, -pad, w, h)
  }
  if (!warp) return ctx.drawImage(c, -pad, -pad, w, h)
  // Satu kolom piksel per langkah: huruf ikut melengkung, bukan hanya posisinya
  const bent = document.createElement('canvas')
  bent.width = c.width; bent.height = c.height
  const b = bent.getContext('2d')!, H = ((h - pad * 2) / h) * c.height, mid = c.height / 2
  for (let i = 0; i < c.width; i++) {
    const [s, dy] = warpAt(warp.kind, warp.amount / 100, Math.min(1.2, Math.max(-0.2, ((i / c.width) * w - pad) / o.width)))
    b.drawImage(c, i, 0, 1, c.height, i, mid - mid * s + dy * H, 1, c.height * s)
  }
  ctx.drawImage(bent, -pad, -pad, w, h)
}

/** Skala tegak dan geseran (dalam tinggi teks) untuk kolom di posisi t = 0..1. */
export function warpAt(kind: WarpKind, a: number, t: number): [number, number] {
  switch (kind) {
    case 'arch': return [1, -a * 0.7 * (Math.sin(Math.PI * t) - 0.5)]
    case 'wave': return [1, a * 0.4 * Math.sin(Math.PI * 2 * t)]
    case 'flag': return [1 + a * 0.25 * Math.cos(Math.PI * 3 * t), a * 0.22 * Math.sin(Math.PI * 3 * t)]
    case 'bulge': return [Math.max(0.1, 1 + a * 0.9 * Math.sin(Math.PI * t) - Math.max(0, a) * 0.35), 0]
    case 'rise': return [1, -a * 0.8 * (t - 0.5)]
    default: return [Math.max(0.15, 1 - Math.abs(a) * 0.75 * (a > 0 ? t : 1 - t)), 0]
  }
}

/** Ruang di sekeliling kotak teks yang mungkin terisi efek. */
export const textPad = (o: TextObj) => o.fontSize * (0.6 + (['glow', 'neon', 'extrude', 'echo'].includes(o.effect) ? 1 : 0) + (o.jitter ? 0.3 : 0)) + (o.warp?.amount ? o.height * 0.75 : 0) + (o.skew ? o.height * 0.5 : 0)
  + Math.max(0, ...(o.spans ?? []).map((s) => ((s.scale ?? 1) - 1 + Math.abs(s.dy ?? 0)) * o.fontSize))

const tiles = new Map<number, HTMLCanvasElement>()
/** Ubin noda tinta 512 px yang tepinya menyambung; makin tinggi levelnya, makin banyak yang terkikis. */
function roughTile(level: number): HTMLCanvasElement {
  const old = tiles.get(level)
  if (old) return old
  const N = 512, c = document.createElement('canvas')
  c.width = c.height = N
  const x = c.getContext('2d')!, px = x.createImageData(N, N)
  const cell = (ix: number, iy: number, s: number) => { const n = N / s; const v = Math.sin((((ix % n) + n) % n) * 12.9898 + (((iy % n) + n) % n) * 78.233 + s) * 43758.5453; return v - Math.floor(v) }
  const noise = (X: number, Y: number, s: number) => {
    const ix = Math.floor(X / s), iy = Math.floor(Y / s), sm = (t: number) => t * t * (3 - 2 * t), fx = sm(X / s - ix), fy = sm(Y / s - iy)
    return (cell(ix, iy, s) * (1 - fx) + cell(ix + 1, iy, s) * fx) * (1 - fy) + (cell(ix, iy + 1, s) * (1 - fx) + cell(ix + 1, iy + 1, s) * fx) * fy
  }
  const cut = 0.78 - level * 0.028
  for (let i = 0, Y = 0; Y < N; Y++) for (let X = 0; X < N; X++, i += 4) {
    const v = noise(X, Y, 4) * 0.42 + noise(X, Y, 16) * 0.33 + noise(X, Y, 2) * 0.25
    px.data[i + 3] = Math.max(0, Math.min(1, (v - cut) * 14)) * 255
  }
  x.putImageData(px, 0, 0)
  tiles.set(level, c)
  return c
}

function paintText(ctx: Ctx, o: TextObj) {
  const lay = layoutText(o), fs = o.fontSize, amt = o.effectAmount / 100
  setFont(ctx, o)
  // Baseline: teks berada di tengah kotak baris, seperti line-height CSS
  const m = ctx.measureText('Hg'), asc = m.fontBoundingBoxAscent, base = (lay.lineH - (asc + m.fontBoundingBoxDescent)) / 2 + asc
  const main = o.fill ? makeFill(ctx, o.fill, o.width, lay.height) : o.color
  ctx.lineJoin = 'round'

  /** Semua huruf sekali jalan. `paint` kosong = warna asli tiap potongan. */
  const put = (mode: 'fill' | 'stroke', paint?: string | CanvasGradient) => {
    const glyph = (r: TextRun, s: string, x: number, y: number) => {
      ctx.font = r.font
      ctx.fillStyle = ctx.strokeStyle = paint ?? r.color ?? main
      if (mode === 'fill') ctx.fillText(s, x, y); else ctx.strokeText(s, x, y)
    }
    if (o.curve) {
      const { width, runs } = lay.lines[0], { theta, R } = curveGeometry(o, width), up = o.curve > 0
      let pos = 0
      for (const r of runs) for (const ch of r.text) {
        ctx.font = r.font
        const w = ctx.measureText(ch).width, a = ((pos + w / 2) / width - 0.5) * theta, drop = R * (1 - Math.cos(a))
        ctx.save()
        ctx.translate(o.width / 2 + R * Math.sin(a), up ? lay.lineH * 0.78 + drop : lay.height - lay.lineH * 0.22 - drop)
        ctx.rotate(up ? a : -a)
        glyph(r, ch, -w / 2, r.dy)
        ctx.restore()
        pos += w
      }
      return
    }
    let n = 0
    lay.lines.forEach((l, i) => {
      const y = i * lay.lineH + base, j = (o.jitter ?? 0) / 100
      if (l.marker) glyph({ text: '', x: 0, width: 0, font: l.runs[0]?.font ?? ctx.font, dy: 0 }, l.marker, l.x - fs * (o.list === 'number' ? 1.5 : 0.9), y)
      for (const r of l.runs) {
        if (!j) { glyph(r, r.text, r.x, y + r.dy); continue }
        let x = r.x
        for (const ch of r.text) {
          ctx.font = r.font
          const w = ctx.measureText(ch).width, s = 1 + rnd(++n, 1) * 0.28 * j
          ctx.save()
          ctx.translate(x + w / 2, y + r.dy - fs * 0.35 + rnd(n, 2) * fs * 0.13 * j)
          ctx.rotate(rnd(n, 3) * 0.3 * j)
          ctx.scale(s, s)
          glyph(r, ch, -w / 2, fs * 0.35)
          ctx.restore()
          x += w
        }
      }
      if (mode === 'fill' || o.effect === 'hollow') {
        ctx.fillStyle = paint ?? main
        if (o.underline) ctx.fillRect(l.x, y + fs * 0.1, l.width, Math.max(1, fs * 0.06))
        if (o.strike) ctx.fillRect(l.x, y - fs * 0.3, l.width, Math.max(1, fs * 0.06))
      }
    })
  }
  const shifted = (dx: number, dy: number, paint: string, a = 1) => { ctx.save(); ctx.globalAlpha *= a; ctx.translate(dx, dy); put('fill', paint); ctx.restore() }
  /**
   * Garis tepi lalu isi hurufnya dilubangi. Font variabel punya kontur yang saling tumpang, jadi strokeText saja
   * menyisakan garis di dalam huruf. Selalu dipanggil di lapisan sendiri.
   */
  const hollow = (width: number) => { ctx.lineWidth = width; put('stroke'); ctx.globalCompositeOperation = 'destination-out'; noShadow(ctx); put('fill', '#000'); ctx.globalCompositeOperation = 'source-over' }

  switch (o.effect) {
    case 'shadow': setShadow(ctx, o.effectColor, fs * 0.12 * amt, fs * 0.1 * amt, fs * 0.1 * amt); break
    case 'lift': setShadow(ctx, alpha('#000000', 0.25 + amt * 0.5), fs * (0.15 + amt * 0.35), 0, fs * 0.08); break
    case 'glow':
      setShadow(ctx, alpha(o.effectColor, 0.35 + amt * 0.4), fs * (0.1 + amt * 0.35), 0, 0); put('fill')
      setShadow(ctx, alpha(o.effectColor, 0.25 + amt * 0.35), fs * (0.4 + amt * 0.9), 0, 0); put('fill')
      noShadow(ctx); break
    case 'neon':
      ctx.lineWidth = fs * 0.05
      for (const r of [1.1, 0.55, 0.22]) { setShadow(ctx, o.effectColor, fs * r * (0.4 + amt), 0, 0); put('stroke', o.effectColor) }
      noShadow(ctx); break
    case 'outline': ctx.lineWidth = fs * (0.02 + amt * 0.28); put('stroke', o.effectColor); noShadow(ctx); break
    case 'extrude': {
      const n = Math.max(2, Math.round(fs * 0.3 * amt * Math.min(1.5, scaleOf(ctx)))), d = (fs * 0.3 * amt) / n
      for (let i = n; i > 0; i--) { shifted(d * i, d * i, o.effectColor); noShadow(ctx) }
      break
    }
    case 'echo': for (let i = 4; i > 0; i--) { shifted(0, fs * 0.28 * (0.2 + amt) * i, o.effectColor, 0.62 - i * 0.13); noShadow(ctx) } break
    case 'glitch': { const d = fs * (0.015 + amt * 0.07); shifted(-d, d * 0.25, '#00E5FF', 0.85); noShadow(ctx); shifted(d, -d * 0.25, '#FF2D6F', 0.85); break }
    case 'splice': {
      // Isi berwarna digeser di bawah garis tepinya
      const d = fs * (0.02 + amt * 0.09)
      hollow(fs * 0.035)
      ctx.globalCompositeOperation = 'destination-over'; shifted(d, d, o.effectColor); ctx.globalCompositeOperation = 'source-over'
      return
    }
    case 'hollow': hollow(fs * (0.02 + amt * 0.1)); return
    case 'background': {
      const pad = fs * (0.1 + amt * 0.35)
      ctx.fillStyle = o.effectColor
      ctx.beginPath()
      lay.lines.forEach((l, i) => { if (l.text) ctx.roundRect(l.x - pad, i * lay.lineH + base - fs * 0.78 - pad * 0.6, l.width + pad * 2, fs + pad * 1.2, Math.min(pad * 0.6, fs * 0.3)) })
      ctx.fill()
      noShadow(ctx)
    }
  }
  put('fill')
}
