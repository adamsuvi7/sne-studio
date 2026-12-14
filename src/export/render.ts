import type { DesignDoc, DesignObject, ImageObj, Page } from '../types'
import { isNeutral } from '../engines/colorGrading/types'
import { gradeImage } from '../engines/colorGrading/gradeClient'
import { drawObject, drawPage, type Drawable } from '../engine/draw'
import { composeMask } from '../engine/mask'
import { sizeOf } from '../engine/size'
import { fontKeys } from '../engine/textLayout'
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
export interface Region { x: number; y: number; w: number; h: number }

const MAX_SIDE = 32000, MAX_AREA = 260e6

const newCanvas = (w: number, h: number) => {
  if (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_AREA) throw new Error(`Ukuran ${w} × ${h} px terlalu besar untuk browser. Turunkan skala.`)
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  return c
}

/** Foto objek dengan grading dan mask-nya, dari file asli. */
async function photoOf(o: ImageObj, opt: Pick<RenderOptions, 'maxPhoto'>): Promise<Drawable> {
  const img = isNeutral(o.gradeParams) ? await loadImage(o.originalSrc!) : await gradeImage(o.originalSrc!, o.gradeParams!, o.crop, opt.maxPhoto ?? Infinity, !opt.maxPhoto, o.depthSrc)
  if (!o.maskSrc) return img
  const cut = composeMask(img, await loadImage(o.maskSrc), opt.maxPhoto)
  if (img instanceof ImageBitmap) img.close()
  return cut
}

async function load(page: Page, opt: RenderOptions): Promise<Map<string, Drawable>> {
  const images = new Map<string, Drawable>()
  await Promise.all([...new Set(page.objects.flatMap((o) => (o.type === 'text' ? fontKeys(o) : [])))].map(ensureFont))
  // Berurutan: grading resolusi penuh memakai banyak memori
  for (const o of page.objects) {
    if (o.type !== 'image' || !o.originalSrc || o.hidden) continue
    try { images.set(o.id, await photoOf(o, opt)) } catch (e) {
      if (opt.strict) throw new Error(`Foto "${o.name}" gagal diproses: ${e instanceof Error ? e.message : e}`, { cause: e })
    }
  }
  return images
}
const release = (images: Map<string, Drawable>) => images.forEach((i) => { if (i instanceof ImageBitmap) i.close() })

/**
 * Gambar beberapa potongan satu halaman; foto hanya diproses sekali.
 * Tepi potongan dibulatkan ke piksel utuh, dan tepi kanan satu potongan = tepi kiri berikutnya, jadi tidak ada celah.
 */
export async function renderRegions(doc: DesignDoc, page: Page, regions: Region[], opt: RenderOptions, each: (c: HTMLCanvasElement, i: number) => Promise<void> | void): Promise<void> {
  const { width, height } = sizeOf(doc, page), s = opt.scale
  const images = await load(page, opt)
  // Kaca yang melintasi batas slide butuh isi slide sebelahnya, supaya buramnya menyambung
  const bleed = Math.ceil(Math.max(0, ...page.objects.map((o) => (o.type === 'shape' && !o.hidden && o.blur) || 0)) * 3 * s)
  try {
    for (const [i, r] of regions.entries()) {
      const x0 = Math.round(r.x * s), y0 = Math.round(r.y * s)
      const c = newCanvas(Math.round((r.x + r.w) * s) - x0, Math.round((r.y + r.h) * s) - y0)
      const wide = bleed ? newCanvas(c.width + bleed * 2, c.height) : c, ctx = wide.getContext('2d')!
      ctx.setTransform(s, 0, 0, s, bleed - x0, -y0)
      drawPage(ctx, page, width, height, images, opt)
      if (bleed) { c.getContext('2d')!.drawImage(wide, -bleed, 0); wide.width = 0 }
      await each(c, i)
    }
  } finally { release(images) }
}

export async function renderPage(doc: DesignDoc, page: Page, opt: RenderOptions): Promise<HTMLCanvasElement> {
  const { width: w, height: h } = sizeOf(doc, page)
  let out!: HTMLCanvasElement
  await renderRegions(doc, page, [{ x: 0, y: 0, w, h }], opt, (c) => { out = c })
  return out
}

/** Satu objek tanpa rotasi, latar transparan, dengan ruang `pad` untuk garis tepi dan bayangan. */
export async function renderObject(o: DesignObject, scale: number, pad: number): Promise<HTMLCanvasElement> {
  if (o.type === 'text') await Promise.all(fontKeys(o).map(ensureFont))
  const img = o.type === 'image' && o.originalSrc ? await photoOf(o, {}) : null
  const c = newCanvas(Math.max(1, Math.round((o.width + pad * 2) * scale)), Math.max(1, Math.round((o.height + pad * 2) * scale)))
  const ctx = c.getContext('2d')!
  ctx.scale(c.width / (o.width + pad * 2), c.height / (o.height + pad * 2))
  ctx.translate(pad, pad)
  drawObject(ctx, o, img, false)
  if (img instanceof ImageBitmap) img.close()
  return c
}

/** Pratinjau kecil sebagai data URL (halaman, template, proyek). */
export async function thumbnail(doc: Pick<DesignDoc, 'width' | 'height'>, page: Page, max: number): Promise<string> {
  const { width, height } = sizeOf(doc, page)
  const c = await renderPage(doc as DesignDoc, page, { scale: Math.min(1, max / Math.max(width, height)), maxPhoto: 480 })
  return c.toDataURL('image/webp', 0.85)
}
