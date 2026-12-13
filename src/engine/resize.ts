import type { DesignDoc, DesignObject } from '../types'
import { boxOf, unionBox } from './geometry'
import { refitCrop } from './crop'

/** Skala seragam satu objek, termasuk ukuran huruf, garis, dan bayangan. */
export function scaleObject(o: DesignObject, k: number): DesignObject {
  const n = { ...o, width: o.width * k, height: o.height * k } as DesignObject
  if (n.shadow) n.shadow = { ...n.shadow, blur: n.shadow.blur * k, x: n.shadow.x * k, y: n.shadow.y * k }
  if (n.type === 'text') { n.fontSize *= k; n.letterSpacing *= k }
  if (n.type === 'shape' || n.type === 'image') { n.cornerRadius *= k; n.strokeWidth *= k }
  if (n.type === 'line') n.strokeWidth *= k // tebal goresan bebas & ikon mengikuti ukuran kotaknya
  return n
}

/** Magic Resize: skala seragam, pusat tiap elemen/grup dipetakan proporsional, latar penuh tetap menutup halaman. */
export function magicResize(doc: DesignDoc, W: number, H: number): DesignDoc {
  const k = Math.min(W / doc.width, H / doc.height)
  return {
    ...doc, width: W, height: H,
    pages: doc.pages.map((p) => {
      const units = new Map<string, DesignObject[]>()
      for (const o of p.objects) { const key = o.groupId ?? o.id; units.set(key, [...(units.get(key) ?? []), o]) }
      const moved = new Map<string, DesignObject>()
      for (const unit of units.values()) {
        const u = unionBox(unit.map(boxOf))
        const only = unit.length === 1 && !unit[0].rotation ? unit[0] : null
        const spanW = only && u.x <= doc.width * 0.01 && u.x + u.w >= doc.width * 0.99
        const spanH = only && u.y <= doc.height * 0.01 && u.y + u.h >= doc.height * 0.99
        if (only && (spanW || spanH) && (only.type === 'shape' || only.type === 'image')) {
          const s = scaleObject(only, k)
          const x = spanW ? (only.x / doc.width) * W : ((u.x + u.w / 2) / doc.width) * W - s.width / 2
          const y = spanH ? (only.y / doc.height) * H : ((u.y + u.h / 2) / doc.height) * H - s.height / 2
          const width = spanW ? (only.width / doc.width) * W : s.width
          const height = spanH ? (only.height / doc.height) * H : s.height
          const n = { ...s, x, y, width, height } as DesignObject
          if (n.type === 'image' && only.type === 'image') n.crop = refitCrop(only, width, height)
          moved.set(only.id, n)
          continue
        }
        const cx = u.x + u.w / 2, cy = u.y + u.h / 2
        for (const o of unit) moved.set(o.id, { ...scaleObject(o, k), x: (cx / doc.width) * W + (o.x - cx) * k, y: (cy / doc.height) * H + (o.y - cy) * k } as DesignObject)
      }
      return { ...p, objects: p.objects.map((o) => moved.get(o.id)!) }
    }),
  }
}
