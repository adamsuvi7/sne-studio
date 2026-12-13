import type { DesignDoc, Page } from '../types'
import { frameOf, sizeOf, slideCount } from '../engine/size'
import type { Region } from './render'

/** Satu berkas/halaman hasil ekspor: potongan dari sebuah halaman kanvas. */
export interface Frame { page: Page; region: Region; name: string }

/** `split` = panorama dipotong per slide; `slides` membatasi slide yang diambil (nomor mulai 0). */
export function framesOf(doc: DesignDoc, pages: Page[], opt: { split: boolean; slides?: number[] }): Frame[] {
  return pages.flatMap((page, i) => {
    const s = sizeOf(doc, page), n = slideCount(s), many = pages.length > 1 ? `halaman-${String(i + 1).padStart(2, '0')}` : ''
    if (!s.slideW || !opt.split) return [{ page, region: { x: 0, y: 0, w: s.width, h: s.height }, name: many || (s.slideW ? 'panorama' : 'halaman-01') }]
    const { width: w, height: h } = frameOf(s)
    return Array.from({ length: n }, (_, k) => k).filter((k) => !opt.slides || opt.slides.includes(k))
      .map((k) => ({ page, region: { x: k * w, y: 0, w, h }, name: [many, `slide-${String(k + 1).padStart(2, '0')}`].filter(Boolean).join('-') }))
  })
}
/** Bingkai berurutan dari halaman yang sama, supaya fotonya hanya diproses sekali. */
export function byPage(frames: Frame[]): Frame[][] {
  const out: Frame[][] = []
  for (const f of frames) if (out.at(-1)?.[0].page === f.page) out.at(-1)!.push(f); else out.push([f])
  return out
}
