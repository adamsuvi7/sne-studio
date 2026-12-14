import type { Mask, ShapeKind } from '../types'

type Ctx = CanvasRenderingContext2D
type Pt = [number, number]

/** Poligon dengan sudut membulat. */
function poly(ctx: Ctx, pts: Pt[], r: number) {
  if (r <= 0) {
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    return ctx.closePath()
  }
  const n = pts.length
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const start = mid(pts[n - 1], pts[0])
  ctx.moveTo(...start)
  for (let i = 0; i < n; i++) {
    const prev = pts[(i + n - 1) % n], p = pts[i], next = pts[(i + 1) % n]
    const la = Math.hypot(p[0] - prev[0], p[1] - prev[1]), lb = Math.hypot(next[0] - p[0], next[1] - p[1])
    // Batasi radius supaya busur tidak melewati tengah sisi
    const cos = ((prev[0] - p[0]) * (next[0] - p[0]) + (prev[1] - p[1]) * (next[1] - p[1])) / (la * lb || 1)
    const tan = Math.tan(Math.acos(Math.max(-1, Math.min(1, cos))) / 2)
    ctx.arcTo(...p, ...mid(p, next), Math.min(r, (Math.min(la, lb) / 2) * tan))
  }
  ctx.closePath()
}

const regular = (n: number, w: number, h: number, inner = 0): Pt[] => {
  const m = inner ? n * 2 : n
  return Array.from({ length: m }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / m
    const k = inner && i % 2 ? inner : 1
    return [w / 2 + (Math.cos(a) * k * w) / 2, h / 2 + (Math.sin(a) * k * h) / 2] as Pt
  })
}

export function tracePath(ctx: Ctx, kind: ShapeKind | Mask, w: number, h: number, r = 0) {
  ctx.beginPath()
  const R = Math.min(r, w / 2, h / 2)
  const P = (...a: number[]) => { const o: Pt[] = []; for (let i = 0; i < a.length; i += 2) o.push([a[i] * w, a[i + 1] * h]); return o }
  const B = (a: number, b: number, c: number, d: number, e: number, f: number) => ctx.bezierCurveTo(a * w, b * h, c * w, d * h, e * w, f * h)
  switch (kind) {
    case 'ellipse': ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); break
    case 'rounded': ctx.roundRect(0, 0, w, h, r || Math.min(w, h) * 0.12); break
    case 'arch': ctx.moveTo(0, h); ctx.lineTo(0, Math.min(w / 2, h)); ctx.ellipse(w / 2, Math.min(w / 2, h), w / 2, Math.min(w / 2, h), 0, Math.PI, 0); ctx.lineTo(w, h); ctx.closePath(); break
    case 'triangle': poly(ctx, P(0.5, 0, 1, 1, 0, 1), R); break
    case 'diamond': poly(ctx, P(0.5, 0, 1, 0.5, 0.5, 1, 0, 0.5), R); break
    case 'pentagon': poly(ctx, regular(5, w, h), R); break
    case 'hexagon': poly(ctx, P(0.25, 0, 0.75, 0, 1, 0.5, 0.75, 1, 0.25, 1, 0, 0.5), R); break
    case 'star': poly(ctx, regular(5, w, h, 0.45), R); break
    case 'burst': poly(ctx, regular(16, w, h, 0.82), R); break
    case 'arrow': poly(ctx, P(0, 0.28, 0.58, 0.28, 0.58, 0, 1, 0.5, 0.58, 1, 0.58, 0.72, 0, 0.72), R); break
    case 'plus': poly(ctx, P(0.33, 0, 0.67, 0, 0.67, 0.33, 1, 0.33, 1, 0.67, 0.67, 0.67, 0.67, 1, 0.33, 1, 0.33, 0.67, 0, 0.67, 0, 0.33, 0.33, 0.33), R); break
    case 'heart':
      ctx.moveTo(w / 2, h)
      B(0.15, 0.72, 0, 0.5, 0, 0.29); B(0, 0.1, 0.13, 0, 0.27, 0); B(0.37, 0, 0.46, 0.06, 0.5, 0.17)
      B(0.54, 0.06, 0.63, 0, 0.73, 0); B(0.87, 0, 1, 0.1, 1, 0.29); B(1, 0.5, 0.85, 0.72, 0.5, 1)
      ctx.closePath(); break
    case 'bubble': {
      const bh = h * 0.8, q = Math.min(r || Math.min(w, bh) * 0.25, w / 2, bh / 2)
      ctx.roundRect(0, 0, w, bh, q)
      ctx.moveTo(w * 0.2, bh - 1); ctx.lineTo(w * 0.2, h); ctx.lineTo(w * 0.42, bh - 1); ctx.closePath(); break
    }
    // Gelembung chat: ekor kecil di sudut bawah. Satu kontur utuh, karena PPTX melubangi jalur yang bertumpuk.
    case 'chatL': case 'chatR': {
      const t = Math.min(w, h) * 0.1, q = Math.min(r || h * 0.4, (w - t) / 2, h / 2), c = q * 0.448
      const X = (x: number) => (kind === 'chatL' ? x : w - x)
      ctx.moveTo(X(t + q), 0)
      ctx.lineTo(X(w - q), 0); ctx.bezierCurveTo(X(w - c), 0, X(w), c, X(w), q)
      ctx.lineTo(X(w), h - q); ctx.bezierCurveTo(X(w), h - c, X(w - c), h, X(w - q), h)
      ctx.lineTo(X(t + q), h); ctx.quadraticCurveTo(X(t + q * 0.65), h, X(t + q * 0.42), h - q * 0.14)
      ctx.quadraticCurveTo(X(t + q * 0.15), h, X(0), h); ctx.quadraticCurveTo(X(t), h - q * 0.25, X(t), h - q)
      ctx.lineTo(X(t), q); ctx.bezierCurveTo(X(t), c, X(t + c), 0, X(t + q), 0)
      ctx.closePath(); break
    }
    // Balon lonjong dengan ekor runcing di kanan bawah, satu kontur
    case 'speech': {
      const bh = h * 0.8, q = Math.min(r || bh / 2, bh / 2, w * 0.3), c = q * 0.448
      ctx.moveTo(q, 0); ctx.lineTo(w - q, 0); ctx.bezierCurveTo(w - c, 0, w, c, w, q)
      ctx.lineTo(w, bh - q); ctx.bezierCurveTo(w, bh - c, w - c, bh, w - q, bh)
      ctx.lineTo(Math.min(w * 0.84, w - q), bh); ctx.lineTo(w * 0.83, h); ctx.lineTo(Math.min(w * 0.84, w - q) - bh * 0.3, bh)
      ctx.lineTo(q, bh); ctx.bezierCurveTo(c, bh, 0, bh - c, 0, bh - q)
      ctx.lineTo(0, q); ctx.bezierCurveTo(0, c, c, 0, q, 0)
      ctx.closePath(); break
    }
    // Kursor panah seperti tombol geser
    case 'cursor': poly(ctx, P(0, 0, 1, 0.5, 0, 1, 0.28, 0.5), R); break
    case 'blob':
      ctx.moveTo(w * 0.5, 0.02 * h)
      B(0.78, -0.04, 1.02, 0.2, 0.98, 0.48); B(0.95, 0.74, 0.86, 0.98, 0.56, 0.98)
      B(0.3, 0.98, 0.02, 0.9, 0.02, 0.6); B(0.02, 0.32, 0.2, 0.08, 0.5, 0.02)
      ctx.closePath(); break
    default: ctx.roundRect(0, 0, w, h, R)
  }
}
