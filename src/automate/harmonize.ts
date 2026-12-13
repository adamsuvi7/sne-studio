import type { DesignObject, Page } from '../types'
import { boxOf, unionBox, type Box } from '../engine/geometry'
import type { PageSize } from '../engine/size'
import { contrast, readable } from '../lib/contrast'

interface Unit { ids: string[]; box: Box; text: boolean }
const median = (v: number[]) => v.toSorted((a, b) => a - b)[v.length >> 1]

/** Ratakan posisi yang hampir sama. Nilai sekelompok = median anggotanya. */
function cluster(values: number[], tol: number): number[] {
  const order = values.map((_, i) => i).sort((a, b) => values[a] - values[b]), out = values.slice()
  for (let i = 0; i < order.length;) {
    let j = i + 1
    while (j < order.length && values[order[j]] - values[order[i]] <= tol) j++
    const m = median(order.slice(i, j).map((k) => values[k]))
    for (; i < j; i++) out[order[i]] = m
  }
  return out
}

/**
 * Rapikan halaman: elemen yang hampir sejajar disejajarkan, jarak susunan yang hampir sama disamakan, teks yang terlalu
 * mepet tepi digeser ke margin, dan teks yang sulit dibaca diganti warnanya. Elemen terkunci dan latar penuh tetap.
 * `behind` = warna rata-rata di belakang tiap teks.
 */
export function harmonize(page: Page, size: PageSize, behind: Map<string, string>): { page: Page; moved: number; recolored: number } {
  const sw = size.slideW ?? size.width, H = size.height, tol = sw * 0.014, margin = sw * 0.05
  const groups = new Map<string, DesignObject[]>()
  for (const o of page.objects) if (!o.hidden) { const k = o.groupId ?? o.id; groups.set(k, [...(groups.get(k) ?? []), o]) }
  const units: Unit[] = []
  for (const g of groups.values()) {
    const box = unionBox(g.map(boxOf))
    const bleeds = box.x <= sw * 0.01 || box.y <= H * 0.01 || box.x + box.w >= size.width - sw * 0.01 || box.y + box.h >= H * 0.99
    const text = g.every((o) => o.type === 'text')
    if (g.some((o) => o.locked || o.rotation || o.type === 'draw') || (bleeds && !text) || box.w > sw * 1.02) continue
    units.push({ ids: g.map((o) => o.id), box: { ...box }, text })
  }
  // Teks di dalam kartu ikut kartunya, bukan ditata sendiri
  const free = units.filter((u) => !units.some((c) => c !== u && !c.text && c.box.w * c.box.h > u.box.w * u.box.h && u.box.x >= c.box.x && u.box.y >= c.box.y && u.box.x + u.box.w <= c.box.x + c.box.w && u.box.y + u.box.h <= c.box.y + c.box.h))
  const start = new Map(free.map((u) => [u, { ...u.box }]))

  for (const u of free) if (u.text) {
    const slide = Math.floor((u.box.x + u.box.w / 2) / sw), l = slide * sw + margin, r = (slide + 1) * sw - margin
    if (u.box.w <= r - l) u.box.x = Math.min(Math.max(u.box.x, l), r - u.box.w)
    if (u.box.h <= H - margin * 2) u.box.y = Math.min(Math.max(u.box.y, margin), H - margin - u.box.h)
  }
  for (const [pos, len] of [['x', 'w'], ['y', 'h']] as const) {
    const lead = cluster(free.map((u) => u.box[pos]), tol), mid = cluster(free.map((u) => u.box[pos] + u.box[len] / 2), tol)
    free.forEach((u, i) => {
      const a = lead[i] - u.box[pos], b = mid[i] - u.box[pos] - u.box[len] / 2
      const near = (v: number[], k: number) => v.filter((x) => Math.abs(x - v[k]) < 0.01).length
      if (near(lead, i) > 1) u.box[pos] += a
      else if (near(mid, i) > 1) u.box[pos] += b
    })
  }
  // Susunan vertikal berjarak hampir sama: samakan, ujung atas dan bawah tetap
  const columns = new Map<number, Unit[]>()
  for (const u of free) { const k = Math.round(u.box.x / (tol * 2)); columns.set(k, [...(columns.get(k) ?? []), u]) }
  for (const col of columns.values()) {
    const c = col.toSorted((a, b) => a.box.y - b.box.y), gaps = c.slice(1).map((u, i) => u.box.y - c[i].box.y - c[i].box.h)
    if (c.length < 3 || Math.min(...gaps) < 0 || Math.max(...gaps) > Math.max(H * 0.02, Math.min(...gaps) * 2)) continue
    const gap = gaps.reduce((a, v) => a + v, 0) / gaps.length
    for (let i = 1; i < c.length - 1; i++) c[i].box.y = c[i - 1].box.y + c[i - 1].box.h + gap
  }

  const shift = new Map<string, [number, number]>()
  let moved = 0, recolored = 0
  for (const u of free) {
    const s = start.get(u)!, dx = u.box.x - s.x, dy = u.box.y - s.y
    if (Math.hypot(dx, dy) < 0.5) continue
    moved++
    const inside = u.text ? [] : units.filter((v) => !free.includes(v) && v.box.x >= s.x && v.box.y >= s.y && v.box.x + v.box.w <= s.x + s.w && v.box.y + v.box.h <= s.y + s.h).flatMap((v) => v.ids)
    for (const id of [...u.ids, ...inside]) if (!shift.has(id)) shift.set(id, [dx, dy])
  }
  const used = [...new Set(page.objects.flatMap((o) => (o.type === 'text' ? [o.color.slice(0, 7)] : [])))]
  const objects = page.objects.map((o): DesignObject => {
    const d = shift.get(o.id), bg = behind.get(o.id)
    const n = d ? { ...o, x: o.x + d[0], y: o.y + d[1] } : { ...o }
    const min = o.type === 'text' && o.fontSize >= sw * 0.045 ? 3 : 4.5
    if (n.type === 'text' && bg && !o.locked && n.effect !== 'background' && n.effect !== 'outline' && contrast(n.color.slice(0, 7), bg) < min) { n.color = readable(bg, used, min); recolored++ }
    return n
  })
  return { page: { ...page, objects }, moved, recolored }
}
