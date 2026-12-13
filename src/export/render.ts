import type { DesignDoc, Page } from '../types'
import { isNeutral } from '../color/types'
import { gradeImage } from '../color/gradeClient'
import { drawPage, type Drawable } from '../engine/draw'
import { ensureFont } from '../lib/fonts'
import { loadImage } from '../lib/images'

export interface RenderOptions {
  scale: number
  transparent?: boolean
  placeholders?: boolean
  /** Batas sisi terpanjang foto yang di-grading; tanpa nilai = resolusi asli */
  maxPhoto?: number
  /** Gagal memuat foto: lempar error (ekspor) atau lewati (thumbnail) */
  strict?: boolean
}

const MAX_SIDE = 16000, MAX_AREA = 200e6

export async function renderPage(doc: DesignDoc, page: Page, opt: RenderOptions): Promise<HTMLCanvasElement> {
  const w = Math.round(doc.width * opt.scale), h = Math.round(doc.height * opt.scale)
  if (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_AREA) throw new Error(`Ukuran ${w} × ${h} px terlalu besar untuk browser. Turunkan skala.`)
  const images = new Map<string, Drawable>()
  await Promise.all([...new Set(page.objects.flatMap((o) => (o.type === 'text' ? [o.fontFamily] : [])))].map(ensureFont))
  // Berurutan: grading resolusi penuh memakai banyak memori
  for (const o of page.objects) {
    if (o.type !== 'image' || !o.originalSrc || o.hidden) continue
    try {
      images.set(o.id, isNeutral(o.colorGradeConfig)
        ? await loadImage(o.originalSrc)
        : await gradeImage(o.originalSrc, o.colorGradeConfig!, o.crop, opt.maxPhoto ?? Infinity, !opt.maxPhoto))
    } catch (e) {
      if (opt.strict) throw new Error(`Foto "${o.name}" gagal diproses: ${e instanceof Error ? e.message : e}`, { cause: e })
    }
  }
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d')!
  ctx.scale(w / doc.width, h / doc.height)
  drawPage(ctx, page, doc.width, doc.height, images, opt)
  images.forEach((i) => { if (i instanceof ImageBitmap) i.close() })
  return c
}

export async function thumbnail(doc: DesignDoc, page: Page, max = 240): Promise<string> {
  const c = await renderPage(doc, page, { scale: Math.min(1, max / Math.max(doc.width, doc.height)), maxPhoto: 480 })
  return c.toDataURL('image/webp', 0.8)
}
