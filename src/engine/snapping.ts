import type { Box } from './geometry'

export interface Guide { axis: 'x' | 'y'; pos: number; from: number; to: number; gap?: boolean }
export interface SnapResult { dx: number; dy: number; guides: Guide[] }

interface Span { a: number; b: number; c0: number; c1: number } // a..b pada sumbu ini, c0..c1 pada sumbu silang

const spanX = (b: Box): Span => ({ a: b.x, b: b.x + b.w, c0: b.y, c1: b.y + b.h })
const spanY = (b: Box): Span => ({ a: b.y, b: b.y + b.h, c0: b.x, c1: b.x + b.w })

/** Garis yang bisa ditempeli: tepi & tengah tiap slide (halaman biasa = satu slide), tengah panorama, tepi & tengah objek lain. */
function lines(others: Span[], pageLen: number, pageCross: number, slide = pageLen) {
  const at = new Set([pageLen / 2, pageLen])
  for (let p = 0; p < pageLen - 1; p += slide) { at.add(p); at.add(p + slide / 2) }
  const out = [...at].map((pos) => ({ pos, c0: 0, c1: pageCross }))
  for (const o of others) for (const pos of [o.a, (o.a + o.b) / 2, o.b]) out.push({ pos, c0: o.c0, c1: o.c1 })
  return out
}

function snapAxis(me: Span, others: Span[], pageLen: number, pageCross: number, tol: number, axis: 'x' | 'y', slide?: number) {
  let best: { d: number; guides: Guide[] } | null = null
  const consider = (d: number, guides: () => Guide[]) => {
    if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d) - 0.01)) best = { d, guides: guides() }
  }
  for (const l of lines(others, pageLen, pageCross, slide)) for (const p of [me.a, (me.a + me.b) / 2, me.b])
    consider(l.pos - p, () => [{ axis, pos: l.pos, from: Math.min(l.c0, me.c0), to: Math.max(l.c1, me.c1) }])

  // Jarak simetris dengan tetangga sebaris
  const row = others.filter((o) => o.c0 < me.c1 && o.c1 > me.c0).sort((p, q) => p.a - q.a)
  const cross = (me.c0 + me.c1) / 2, cross2 = axis === 'x' ? 'y' : 'x'
  const gapG = (from: number, to: number): Guide => ({ axis: cross2, pos: cross, from, to, gap: true })
  const size = me.b - me.a
  const left = row.filter((o) => o.b <= me.a + tol).pop()
  const right = row.find((o) => o.a >= me.b - tol)
  if (left && right && right.a - left.b > size) {
    const a = (left.b + right.a - size) / 2
    consider(a - me.a, () => [gapG(left.b, a), gapG(a + size, right.a)])
  }
  for (let i = 0; i + 1 < row.length; i++) {
    const p = row[i], q = row[i + 1], g = q.a - p.b
    if (g <= 0) continue
    if (q === left) consider(q.b + g - me.a, () => [gapG(p.b, q.a), gapG(q.b, q.b + g)])
    if (p === right) consider(p.a - g - me.b, () => [gapG(p.a - g, p.a), gapG(p.b, q.a)])
  }
  return best as { d: number; guides: Guide[] } | null
}

export function snapMove(box: Box, others: Box[], pageW: number, pageH: number, tol: number, slideW?: number): SnapResult {
  const sx = snapAxis(spanX(box), others.map(spanX), pageW, pageH, tol, 'x', slideW)
  const sy = snapAxis(spanY(box), others.map(spanY), pageH, pageW, tol, 'y')
  return { dx: sx?.d ?? 0, dy: sy?.d ?? 0, guides: [...(sx?.guides ?? []), ...(sy?.guides ?? [])] }
}

/** Tempelkan satu tepi (saat resize). */
export function snapEdge(pos: number, axis: 'x' | 'y', others: Box[], pageW: number, pageH: number, tol: number, slideW?: number): { pos: number; guide: Guide } | null {
  const ls = lines(others.map(axis === 'x' ? spanX : spanY), axis === 'x' ? pageW : pageH, axis === 'x' ? pageH : pageW, axis === 'x' ? slideW : undefined)
  let best: (typeof ls)[number] | null = null
  for (const l of ls) if (Math.abs(l.pos - pos) <= tol && (!best || Math.abs(l.pos - pos) < Math.abs(best.pos - pos))) best = l
  return best && { pos: best.pos, guide: { axis, pos: best.pos, from: best.c0, to: best.c1 } }
}
