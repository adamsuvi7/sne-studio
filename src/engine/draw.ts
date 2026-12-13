import type { DesignObject, DrawObj, Fill, IconObj, ImageObj, LineObj, Page, ShapeObj, TextObj } from '../types'
import { cssFamily } from '../lib/fonts'
import { slotLabel } from './factory'
import { tracePath } from './paths'
import { curveGeometry, layoutText, setFont } from './textLayout'

// Renderer Canvas 2D murni: dipakai sama persis oleh editor (Konva), thumbnail, pratinjau, dan ekspor.
type Ctx = CanvasRenderingContext2D
export type Drawable = HTMLImageElement | ImageBitmap | HTMLCanvasElement

function makeFill(ctx: Ctx, f: Fill, w: number, h: number): string | CanvasGradient {
  if (f.kind === 'solid') return f.color
  const a = ((f.angle - 90) * Math.PI) / 180
  const len = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2
  const g = ctx.createLinearGradient(w / 2 - Math.cos(a) * len, h / 2 - Math.sin(a) * len, w / 2 + Math.cos(a) * len, h / 2 + Math.sin(a) * len)
  g.addColorStop(0, f.from)
  g.addColorStop(1, f.to)
  return g
}

// Shadow canvas mengabaikan transformasi, jadi skala zoom/ekspor diterapkan manual
const scaleOf = (ctx: Ctx) => { const m = ctx.getTransform(); return Math.hypot(m.a, m.b) }
function setShadow(ctx: Ctx, color: string, blur: number, x: number, y: number) {
  const k = scaleOf(ctx)
  ctx.shadowColor = color; ctx.shadowBlur = blur * k; ctx.shadowOffsetX = x * k; ctx.shadowOffsetY = y * k
}
const noShadow = (ctx: Ctx) => { ctx.shadowColor = 'transparent' }
const alpha = (hex: string, a: number) => hex.slice(0, 7) + Math.round(a * 255).toString(16).padStart(2, '0')

export function drawObject(ctx: Ctx, o: DesignObject, img: Drawable | null, placeholders = true) {
  ctx.save()
  ctx.globalAlpha *= o.opacity
  if (o.shadow && o.type !== 'image') setShadow(ctx, o.shadow.color, o.shadow.blur, o.shadow.x, o.shadow.y)
  switch (o.type) {
    case 'shape': {
      if (o.blur) blurBehind(ctx, o)
      tracePath(ctx, o.shape, o.width, o.height, o.cornerRadius)
      ctx.fillStyle = makeFill(ctx, o.fill, o.width, o.height)
      ctx.fill()
      if (o.strokeWidth) { noShadow(ctx); ctx.strokeStyle = o.stroke; ctx.lineWidth = o.strokeWidth; ctx.lineJoin = 'round'; ctx.stroke() }
      break
    }
    case 'line': drawLine(ctx, o); break
    case 'icon': drawIcon(ctx, o); break
    case 'draw': drawStroke(ctx, o); break
    case 'text': (o.effect === 'hollow' ? drawHollow : drawText)(ctx, o); break
    case 'image': drawImageObj(ctx, o, img, placeholders); break
  }
  ctx.restore()
}

/**
 * Efek kaca: salin yang sudah tergambar di kanvas ini, lalu gambar ulang dalam keadaan buram di dalam bentuknya.
 * shortcut: browser tanpa ctx.filter (Safari) hanya melihat warna kacanya, ganti dengan blur sendiri bila perlu sama persis.
 */
function blurBehind(ctx: Ctx, o: ShapeObj) {
  if (!('filter' in ctx)) return
  const m = ctx.getTransform(), r = o.blur! * scaleOf(ctx), pad = Math.ceil(r * 3), { width: W, height: H } = ctx.canvas
  const xs = [0, m.a * o.width, m.c * o.height, m.a * o.width + m.c * o.height], ys = [0, m.b * o.width, m.d * o.height, m.b * o.width + m.d * o.height]
  const x0 = Math.max(0, Math.floor(m.e + Math.min(...xs)) - pad), x1 = Math.min(W, Math.ceil(m.e + Math.max(...xs)) + pad)
  const y0 = Math.max(0, Math.floor(m.f + Math.min(...ys)) - pad), y1 = Math.min(H, Math.ceil(m.f + Math.max(...ys)) + pad)
  if (x1 <= x0 || y1 <= y0) return
  const c = document.createElement('canvas')
  c.width = x1 - x0; c.height = y1 - y0
  c.getContext('2d')!.drawImage(ctx.canvas, -x0, -y0)
  ctx.save()
  noShadow(ctx)
  tracePath(ctx, o.shape, o.width, o.height, o.cornerRadius)
  ctx.clip()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.filter = `blur(${r}px)`
  ctx.drawImage(c, x0, y0)
  ctx.restore()
}

function drawLine(ctx: Ctx, o: LineObj) {
  const y = o.height / 2, s = o.strokeWidth, head = Math.max(s * 3.2, 12)
  ctx.strokeStyle = ctx.fillStyle = o.stroke
  ctx.lineWidth = s
  ctx.lineCap = o.dash === 'dotted' ? 'round' : 'butt'
  ctx.setLineDash(o.dash === 'dashed' ? [s * 3, s * 2] : o.dash === 'dotted' ? [0.01, s * 2] : [])
  ctx.beginPath()
  ctx.moveTo(o.startArrow ? head * 0.8 : 0, y)
  ctx.lineTo(o.width - (o.endArrow ? head * 0.8 : 0), y)
  ctx.stroke()
  const tip = (x: number, dir: number) => {
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - dir * head, y - head * 0.6); ctx.lineTo(x - dir * head, y + head * 0.6); ctx.closePath(); ctx.fill()
  }
  if (o.startArrow) tip(0, -1)
  if (o.endArrow) tip(o.width, 1)
}

const iconPaths = new Map<string, Path2D>()
function drawIcon(ctx: Ctx, o: IconObj) {
  let p = iconPaths.get(o.d)
  if (!p) iconPaths.set(o.d, (p = new Path2D(o.d)))
  ctx.scale(o.width / 24, o.height / 24)
  ctx.lineCap = ctx.lineJoin = 'round'
  if (o.filled) { ctx.fillStyle = o.color; ctx.fill(p) }
  ctx.strokeStyle = o.color
  ctx.lineWidth = o.strokeWidth
  ctx.stroke(p)
}

function drawStroke(ctx: Ctx, o: DrawObj) {
  const kx = o.width / o.baseW, ky = o.height / o.baseH, p = o.points
  ctx.strokeStyle = o.stroke
  ctx.lineWidth = o.strokeWidth * Math.sqrt(Math.abs(kx * ky))
  ctx.lineCap = ctx.lineJoin = 'round'
  strokePath(ctx, p, kx, ky)
  ctx.stroke()
}

/** Kurva halus lewat titik tengah antar sampel. */
export function strokePath(ctx: Ctx, p: number[], kx = 1, ky = 1) {
  ctx.beginPath()
  ctx.moveTo(p[0] * kx, p[1] * ky)
  if (p.length < 6) { ctx.lineTo((p[2] ?? p[0] + 0.01) * kx, (p[3] ?? p[1]) * ky); return }
  let i = 2
  for (; i < p.length - 4; i += 2) ctx.quadraticCurveTo(p[i] * kx, p[i + 1] * ky, ((p[i] + p[i + 2]) / 2) * kx, ((p[i + 1] + p[i + 3]) / 2) * ky)
  ctx.quadraticCurveTo(p[i] * kx, p[i + 1] * ky, p[i + 2] * kx, p[i + 3] * ky)
}

/**
 * Teks hollow digambar di lapisan terpisah: garis tepi dulu, lalu isi hurufnya dilubangi.
 * Font variabel punya kontur yang saling tumpang, jadi strokeText saja menyisakan garis di dalam huruf.
 */
function drawHollow(ctx: Ctx, o: TextObj) {
  const m = ctx.getTransform(), k = Math.hypot(m.a, m.b) || 1, pad = o.fontSize
  const w = o.width + pad * 2, h = layoutText(o).height + pad * 2
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.ceil(w * k)); c.height = Math.max(1, Math.ceil(h * k))
  const x = c.getContext('2d')!
  x.scale(c.width / w, c.height / h)
  x.translate(pad, pad)
  drawText(x, o)
  ctx.drawImage(c, -pad, -pad, w, h)
}

function drawText(ctx: Ctx, o: TextObj) {
  const lay = layoutText(o)
  setFont(ctx, o)
  const amt = o.effectAmount / 100, fs = o.fontSize
  const put = (fn: (mode: 'fill' | 'stroke') => void) => {
    ctx.fillStyle = o.color
    ctx.lineJoin = 'round'
    if (o.effect === 'shadow') setShadow(ctx, o.effectColor, fs * 0.12 * amt, fs * 0.1 * amt, fs * 0.1 * amt)
    if (o.effect === 'lift') setShadow(ctx, alpha('#000000', 0.25 + amt * 0.5), fs * (0.15 + amt * 0.35), 0, fs * 0.08)
    if (o.effect === 'hollow') {
      ctx.strokeStyle = o.color; ctx.lineWidth = fs * (0.02 + amt * 0.1); fn('stroke')
      ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; fn('fill')
      return
    }
    if (o.effect === 'outline') { ctx.strokeStyle = o.effectColor; ctx.lineWidth = fs * (0.02 + amt * 0.28); fn('stroke'); noShadow(ctx) }
    fn('fill')
  }
  if (o.curve) {
    const { text, width } = lay.lines[0]
    const { theta, R } = curveGeometry(o, width)
    const up = o.curve > 0
    put((mode) => {
      let pos = 0
      for (const ch of text) {
        const w = ctx.measureText(ch).width
        const a = ((pos + w / 2) / width - 0.5) * theta
        ctx.save()
        const drop = R * (1 - Math.cos(a))
        ctx.translate(o.width / 2 + R * Math.sin(a), up ? lay.lineH * 0.78 + drop : lay.height - lay.lineH * 0.22 - drop)
        ctx.rotate(up ? a : -a)
        if (mode === 'fill') ctx.fillText(ch, -w / 2, 0)
        else ctx.strokeText(ch, -w / 2, 0)
        ctx.restore()
        pos += w
      }
    })
    return
  }
  // Baseline: teks berada di tengah kotak baris, seperti line-height CSS
  const m = ctx.measureText('Hg')
  const asc = m.fontBoundingBoxAscent, desc = m.fontBoundingBoxDescent
  const base = (lay.lineH - (asc + desc)) / 2 + asc
  if (o.effect === 'background') {
    const pad = fs * (0.1 + amt * 0.35)
    ctx.fillStyle = o.effectColor
    ctx.beginPath()
    lay.lines.forEach((l, i) => { if (l.text) ctx.roundRect(l.x - pad, i * lay.lineH + base - fs * 0.78 - pad * 0.6, l.width + pad * 2, fs + pad * 1.2, Math.min(pad * 0.6, fs * 0.3)) })
    ctx.fill()
    noShadow(ctx)
  }
  put((mode) => lay.lines.forEach((l, i) => {
    const y = i * lay.lineH + base
    const draw = (s: string, x: number) => (mode === 'fill' ? ctx.fillText(s, x, y) : ctx.strokeText(s, x, y))
    if (l.marker) draw(l.marker, l.x - fs * (o.list === 'number' ? 1.5 : 0.9))
    draw(l.text, l.x)
    if (mode === (o.effect === 'hollow' ? 'stroke' : 'fill')) {
      ctx.fillStyle = o.color
      if (o.underline) ctx.fillRect(l.x, y + fs * 0.1, l.width, Math.max(1, fs * 0.06))
      if (o.strike) ctx.fillRect(l.x, y - fs * 0.3, l.width, Math.max(1, fs * 0.06))
    }
  }))
}

/** Jendela foto di dalam objek (polaroid punya tepi kertas). */
export function photoWindow(o: ImageObj) {
  if (o.mask !== 'polaroid') return { x: 0, y: 0, w: o.width, h: o.height }
  const p = Math.min(o.width, o.height) * 0.06
  return { x: p, y: p, w: o.width - p * 2, h: o.height - p * 4.2 }
}

function drawImageObj(ctx: Ctx, o: ImageObj, img: Drawable | null, placeholders: boolean) {
  const win = photoWindow(o)
  const masked = o.mask !== 'none' || o.cornerRadius > 0
  const outer = () => tracePath(ctx, o.mask === 'none' || o.mask === 'polaroid' ? 'rect' : o.mask, o.width, o.height, o.cornerRadius)
  const cropped = () => {
    if (!img) return
    const c = o.crop
    ctx.save()
    ctx.translate(win.x + (o.flipX ? win.w : 0), win.y + (o.flipY ? win.h : 0))
    ctx.scale(o.flipX ? -1 : 1, o.flipY ? -1 : 1)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, c.x * img.width, c.y * img.height, c.w * img.width, c.h * img.height, 0, 0, win.w, win.h)
    ctx.restore()
  }
  if (!img && !placeholders && o.mask !== 'polaroid') return
  if (o.shadow) {
    const s = o.shadow
    if (!masked && img) { setShadow(ctx, s.color, s.blur, s.x, s.y); cropped(); noShadow(ctx) }
    else {
      // Gambar bentuk di luar layar; hanya bayangannya yang jatuh di sini, jadi PNG tembus pandang tetap bersih
      const far = 20000, k = scaleOf(ctx), m = ctx.getTransform()
      ctx.save()
      setShadow(ctx, s.color, s.blur, s.x, s.y)
      ctx.shadowOffsetX += far * k
      ctx.setTransform(m.a, m.b, m.c, m.d, m.e - far * k, m.f)
      outer(); ctx.fillStyle = '#000'; ctx.fill()
      ctx.restore()
    }
  }
  if (o.mask === 'polaroid') { outer(); ctx.fillStyle = '#FFFFFF'; ctx.fill() }
  ctx.save()
  if (o.mask === 'polaroid') { ctx.beginPath(); ctx.rect(win.x, win.y, win.w, win.h); ctx.clip() }
  else if (masked) { outer(); ctx.clip() }
  if (img) cropped()
  else if (placeholders) drawPlaceholder(ctx, win, o.slot)
  ctx.restore()
  if (o.strokeWidth) { outer(); ctx.strokeStyle = o.stroke; ctx.lineWidth = o.strokeWidth; ctx.lineJoin = 'round'; ctx.stroke() }
}

/** Frame kosong: arsiran tipis, ikon foto, dan nomor slot. Hanya di editor dan pratinjau kecil, tidak pernah ikut ekspor. */
function drawPlaceholder(ctx: Ctx, r: { x: number; y: number; w: number; h: number }, slot: ImageObj['slot']) {
  const odd = (slot?.n ?? 0) % 2, m = Math.min(r.w, r.h), [ax, ay] = slot?.at ?? [0.5, 0.5], cx = r.x + r.w * ax, cy = r.y + r.h * ay
  const [bg, line, ink] = slot?.dark ? [odd ? '#36363C' : '#45454C', '#FFFFFF12', '#E4E4E7'] : [odd ? '#DEDEE2' : '#D2D2D7', '#0A0A0A0F', '#52525B']
  ctx.save()
  ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip()
  ctx.fillStyle = bg
  ctx.fillRect(r.x, r.y, r.w, r.h)
  ctx.strokeStyle = line
  ctx.lineWidth = m * 0.012
  ctx.beginPath()
  for (let d = 0; d < r.w + r.h; d += m * 0.07) { ctx.moveTo(r.x + d, r.y); ctx.lineTo(r.x + d - r.h, r.y + r.h) }
  ctx.stroke()
  const s = Math.min(m * 0.24, 150), fs = Math.min(m * 0.07, 38), y = cy - (slot ? fs * 0.9 : 0)
  ctx.strokeStyle = ctx.fillStyle = ink
  ctx.lineWidth = s * 0.045
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.roundRect(cx - s / 2, y - s * 0.39, s, s * 0.78, s * 0.1)
  ctx.moveTo(cx - s * 0.12, y - s * 0.14); ctx.arc(cx - s * 0.21, y - s * 0.14, s * 0.09, 0, Math.PI * 2)
  ctx.moveTo(cx - s * 0.5, y + s * 0.25); ctx.lineTo(cx - s * 0.2, y + s * 0.02); ctx.lineTo(cx, y + s * 0.2); ctx.lineTo(cx + s * 0.22, y - s * 0.06); ctx.lineTo(cx + s * 0.5, y + s * 0.2)
  ctx.stroke()
  if (slot) {
    ctx.font = `500 ${fs}px ${cssFamily('Inter')}`
    ctx.letterSpacing = '0px'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'
    ctx.fillText(slotLabel(slot.n), cx, y + s * 0.39 + fs * 0.6)
  }
  ctx.restore()
}

export function drawBackground(ctx: Ctx, bg: Fill | null, w: number, h: number) {
  if (!bg) return
  ctx.fillStyle = makeFill(ctx, bg, w, h)
  ctx.fillRect(0, 0, w, h)
}

export function drawPage(ctx: Ctx, page: Page, w: number, h: number, images: Map<string, Drawable>, opt: { transparent?: boolean; placeholders?: boolean } = {}) {
  if (!opt.transparent) drawBackground(ctx, page.background, w, h)
  for (const o of page.objects) {
    if (o.hidden) continue
    ctx.save()
    ctx.translate(o.x, o.y)
    ctx.rotate((o.rotation * Math.PI) / 180)
    drawObject(ctx, o, images.get(o.id) ?? null, opt.placeholders ?? true)
    ctx.restore()
  }
}
