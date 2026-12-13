import type { DesignDoc, DesignObject, Page } from '../types'
import { boxOf, unionBox, type Box } from './geometry'
import { refitCrop } from './crop'
import { sizeOf, slideCount, type PageSize } from './size'

/** Skala seragam satu objek, termasuk ukuran huruf, garis, dan bayangan. */
export function scaleObject(o: DesignObject, k: number): DesignObject {
  const n = { ...o, width: o.width * k, height: o.height * k } as DesignObject
  if (n.shadow) n.shadow = { ...n.shadow, blur: n.shadow.blur * k, x: n.shadow.x * k, y: n.shadow.y * k }
  if (n.type === 'text') { n.fontSize *= k; n.letterSpacing *= k }
  if (n.type === 'shape' || n.type === 'image') { n.cornerRadius *= k; n.strokeWidth *= k }
  if (n.type === 'shape' && n.blur) n.blur *= k
  if (n.type === 'line') n.strokeWidth *= k // tebal goresan bebas & ikon mengikuti ukuran kotaknya
  return n
}

const inside = (a: Box, b: Box, e: number) => a.x >= b.x - e && a.y >= b.y - e && a.x + a.w <= b.x + b.w + e && a.y + a.h <= b.y + b.h + e

/**
 * Jangkar satu sumbu: elemen yang lebih dekat ke salah satu tepi mempertahankan jaraknya ke tepi itu,
 * sisanya tetap di tengah. Mengembalikan posisi pusat yang baru.
 */
function anchor(pos: number, len: number, L: number, L2: number, k: number): number {
  const before = pos, after = L - pos - len, half = (len * k) / 2
  if (Math.abs(before - after) < L * 0.1) return ((pos + len / 2) / L) * L2
  return before < after ? before * k + half : L2 - after * k - half
}

/** Cascade Resize: skala seragam, posisi mengikuti jangkar tepi/tengah di slide-nya, latar penuh tetap menutup. */
export function resizePage(p: Page, from: PageSize, to: PageSize): Page {
  const n = slideCount(from), sw = from.width / n, sw2 = to.width / n
  const k = Math.min(sw2 / sw, to.height / from.height), eps = from.height * 0.01
  // w: menutup sedikitnya satu slide penuh dari tepi ke tepi
  const spans = (u: Box) => ({ w: Math.floor((u.x + u.w) / sw + 0.01) > Math.ceil(u.x / sw - 0.01), h: u.y <= eps && u.y + u.h >= from.height - eps })
  const units = new Map<string, DesignObject[]>()
  for (const o of p.objects) { const key = o.groupId ?? o.id; units.set(key, [...(units.get(key) ?? []), o]) }
  // Teks di dalam kartu berpindah bersama kartunya
  const list = [...units.values()]
  for (let i = list.length - 1; i > 0; i--) {
    const box = unionBox(list[i].map(boxOf))
    const host = list.findLast((u, j) => {
      if (j >= i || u.length > 1 || (u[0].type !== 'shape' && u[0].type !== 'image') || u[0].rotation) return false
      const b = boxOf(u[0]), s = spans(b)
      return !s.w && !s.h && inside(box, b, eps)
    })
    if (host) { host.push(...list[i]); list.splice(i, 1) }
  }
  const moved = new Map<string, DesignObject>()
  for (const unit of list) {
    const u = unionBox(unit.map(boxOf)), s = spans(u)
    const only = unit.length === 1 && !unit[0].rotation ? unit[0] : null
    const slide = u.w <= sw * 1.01 ? Math.min(n - 1, Math.max(0, Math.floor((u.x + u.w / 2) / sw))) : -1
    const cx = slide < 0 || s.w ? ((u.x + u.w / 2) / from.width) * to.width : slide * sw2 + anchor(u.x - slide * sw, u.w, sw, sw2, k)
    const cy = s.h ? to.height / 2 : anchor(u.y, u.h, from.height, to.height, k)
    if (only && (s.w || s.h) && (only.type === 'image' || (only.type === 'shape' && only.shape === 'rect'))) {
      const width = s.w ? (only.width / from.width) * to.width : only.width * k, height = s.h ? (only.height / from.height) * to.height : only.height * k
      const o = { ...scaleObject(only, k), x: cx - width / 2, y: cy - height / 2, width, height } as DesignObject
      if (o.type === 'image' && only.type === 'image') o.crop = refitCrop(only, width, height)
      moved.set(only.id, o)
      continue
    }
    const ox = u.x + u.w / 2, oy = u.y + u.h / 2
    for (const o of unit) moved.set(o.id, { ...scaleObject(o, k), x: cx + (o.x - ox) * k, y: cy + (o.y - oy) * k } as DesignObject)
  }
  return { ...p, objects: p.objects.map((o) => moved.get(o.id)!) }
}

/** Ubah ukuran seluruh dokumen; halaman berukuran sendiri tidak ikut. */
export function magicResize(doc: DesignDoc, W: number, H: number): DesignDoc {
  return { ...doc, width: W, height: H, pages: doc.pages.map((p) => (p.width ? p : resizePage(p, sizeOf(doc, p), { width: W, height: H }))) }
}

/** Salinan halaman dalam rasio lain; w x h adalah ukuran satu slide untuk panorama. */
export function pageInSize(doc: DesignDoc, p: Page, w: number, h: number): Page {
  const from = sizeOf(doc, p), to: PageSize = { width: w * slideCount(from), height: h, slideW: from.slideW && w }
  return { ...resizePage(p, from, to), width: to.width, height: to.height, slideW: to.slideW }
}
