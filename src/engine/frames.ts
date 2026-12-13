import type { DesignObject, ImageObj } from '../types'
import { boxOf, hitObject, intersects, toLocal } from './geometry'
import type { PageSize } from './size'
import { frameOf } from './size'

const gap = (o: DesignObject, x: number, y: number) => {
  const p = toLocal(o, x, y)
  return Math.hypot(Math.max(-p.x, 0, p.x - o.width), Math.max(-p.y, 0, p.y - o.height))
}

/**
 * Bingkai yang akan menerima foto di titik ini. Titik yang jatuh di dalam bingkai menang, kecuali ada bingkai lain
 * yang menumpang di atasnya dalam jarak `tol`: kartu di atas latar penuh tetap mudah dibidik.
 * Bingkai terkunci tetap menerima foto, karena kunci menahan posisi dan ukurannya, bukan isinya.
 */
export function frameNear(objects: DesignObject[], x: number, y: number, tol: number, ok: (f: ImageObj) => boolean = () => true): ImageObj | undefined {
  const top = objects.filter((o): o is ImageObj => o.type === 'image' && o.isFrame && !o.hidden && ok(o)).reverse()
  const hit = top.findIndex((f) => hitObject(f, x, y))
  const near = top.slice(0, hit < 0 ? undefined : hit).find((f) => gap(f, x, y) <= tol && (hit < 0 || intersects(boxOf(f), boxOf(top[hit]))))
  return near ?? top[hit]
}

/** Bingkai latar: menutup sedikitnya satu slide dari tepi ke tepi. */
export function isBackdrop(f: ImageObj, size: PageSize) {
  const { width, height } = frameOf(size)
  return f.height >= height * 0.98 && f.width >= width * 0.98
}
