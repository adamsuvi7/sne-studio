/// <reference lib="webworker" />
import { applyGrade, bakeLut } from './ColorGradingEngine'
import type { ColorGradeConfig, LabStats } from './types'

export interface GradeRequest {
  id: number
  key: string
  bitmap?: ImageBitmap
  stats: LabStats
  config: ColorGradeConfig
  crop: { x: number; y: number; w: number; h: number }
  /** Ekspor resolusi penuh: jangan simpan pikselnya di cache */
  once?: boolean
}

const ctxScope = self as unknown as DedicatedWorkerGlobalScope
// Piksel asli yang sudah di-decode, agar menggeser slider tidak mengirim ulang foto
const sources = new Map<string, ImageData>()
const MAX_SOURCES = 8

ctxScope.onmessage = (e: MessageEvent<GradeRequest>) => {
  const { id, key, bitmap, stats, config, crop, once } = e.data
  try {
    let src = sources.get(key)
    if (bitmap) {
      const c = new OffscreenCanvas(bitmap.width, bitmap.height)
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(bitmap, 0, 0)
      bitmap.close()
      src = ctx.getImageData(0, 0, c.width, c.height)
      if (!once) {
        sources.set(key, src)
        if (sources.size > MAX_SOURCES) sources.delete(sources.keys().next().value!)
      }
    }
    if (!src) { ctxScope.postMessage({ id, missing: true }); return }
    if (!bitmap) { sources.delete(key); sources.set(key, src) } // segarkan urutan LRU
    const out = new ImageData(once ? src.data : new Uint8ClampedArray(src.data), src.width, src.height)
    applyGrade(out.data, out.width, out.height, bakeLut(stats, config), { vignette: config.adjust.vignette, grain: config.adjust.grain, crop })
    const c = new OffscreenCanvas(out.width, out.height)
    c.getContext('2d')!.putImageData(out, 0, 0)
    const result = c.transferToImageBitmap()
    ctxScope.postMessage({ id, result }, [result])
  } catch (err) {
    ctxScope.postMessage({ id, error: String(err) })
  }
}
