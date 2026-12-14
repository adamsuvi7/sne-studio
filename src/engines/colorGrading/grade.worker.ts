/// <reference lib="webworker" />
import { applyGradeCpu, bakeLut, type Area } from './lut'
import { GradeRenderer } from './renderer'
import type { GradeParams, LabStats } from './types'

export interface GradeRequest {
  id: number
  key: string
  bitmap?: ImageBitmap
  /** Peta jarak untuk bokeh, selalu dikirim bersama fotonya */
  depth?: ImageBitmap
  stats: LabStats
  config: GradeParams
  crop: Area
  /** Ekspor resolusi penuh: jangan simpan pikselnya di cache */
  once?: boolean
}

const scope = self as unknown as DedicatedWorkerGlobalScope
// Foto yang sudah di-decode, agar menggeser slider tidak mengirim ulang foto
const sources = new Map<string, { photo: ImageBitmap; depth?: ImageBitmap }>()
const close = (s?: { photo: ImageBitmap; depth?: ImageBitmap }) => { s?.photo.close(); s?.depth?.close() }
const MAX_SOURCES = 8

let gpu: GradeRenderer | null | undefined
let bound = '' // kunci foto yang sedang ada di tekstur GPU
let lutKey = '', lut: Float32Array

function renderer(): GradeRenderer | null {
  if (gpu?.gl.isContextLost()) gpu = undefined
  if (gpu === undefined) {
    bound = ''
    try { gpu = new GradeRenderer(new OffscreenCanvas(1, 1)) } catch { gpu = null }
    if (gpu && lut) gpu.setLut(lut)
  }
  return gpu
}

scope.onmessage = (e: MessageEvent<GradeRequest>) => {
  const { id, key, bitmap, depth, stats, config, crop, once } = e.data
  try {
    if (bitmap && !once) {
      close(sources.get(key))
      sources.set(key, { photo: bitmap, depth })
      if (sources.size > MAX_SOURCES) { const [k, b] = sources.entries().next().value!; close(b); sources.delete(k) }
    }
    const from = bitmap ? { photo: bitmap, depth } : sources.get(key), src = from?.photo
    if (!src) { scope.postMessage({ id, missing: true }); return }
    if (!bitmap) { sources.delete(key); sources.set(key, from) } // segarkan urutan LRU

    const g = renderer()
    // Slider film tidak mengubah LUT, jadi LUT hanya dipanggang saat bagian warnanya berubah
    const k = JSON.stringify([stats, config.input, config.reference?.stats, config.match, config.skin, config.adjust, config.film.stock, config.film.stockAmount, config.hsl, config.wheels, config.curve])
    if (k !== lutKey) { lut = bakeLut(stats, config); lutKey = k; g?.setLut(lut) }

    let result: ImageBitmap
    if (g && Math.max(src.width, src.height) <= g.maxSize) {
      if (bound !== key || bitmap) { g.setSource(src, from.depth); bound = once ? '' : key }
      g.render(src.width, src.height, config, { crop })
      result = (g.canvas as OffscreenCanvas).transferToImageBitmap()
    } else {
      const c = new OffscreenCanvas(src.width, src.height), ctx = c.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(src, 0, 0)
      const px = ctx.getImageData(0, 0, c.width, c.height)
      applyGradeCpu(px.data, px.width, px.height, lut, config, crop)
      ctx.putImageData(px, 0, 0)
      result = c.transferToImageBitmap()
    }
    if (once) close(from)
    scope.postMessage({ id, result }, [result])
  } catch (err) {
    scope.postMessage({ id, error: String(err) })
  }
}
