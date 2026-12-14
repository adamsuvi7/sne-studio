import { loadImage } from '../../lib/images'
import { computeStats, extractPalette } from './lab'
import type { GradeRequest } from './grade.worker'
import { bakeLut, decodeInput, toCube, type Area } from './lut'
import type { GradeParams, GradeReference, InputProfile, LabStats } from './types'

let worker: Worker | null = null
let seq = 0
const jobs = new Map<number, { resolve: (r: ImageBitmap | null) => void; reject: (e: Error) => void }>()
const sent = new Set<string>()

function getWorker() {
  if (worker) return worker
  worker = new Worker(new URL('./grade.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent<{ id: number; result?: ImageBitmap; missing?: boolean; error?: string }>) => {
    const j = jobs.get(e.data.id)
    jobs.delete(e.data.id)
    if (e.data.error) j?.reject(new Error(e.data.error))
    else j?.resolve(e.data.result ?? null)
  }
  worker.onerror = () => {
    jobs.forEach((j) => j.reject(new Error('Mesin warna berhenti')))
    jobs.clear(); sent.clear(); worker?.terminate(); worker = null
  }
  return worker
}

function call(req: Omit<GradeRequest, 'id'>): Promise<ImageBitmap | null> {
  const id = ++seq
  return new Promise((resolve, reject) => {
    jobs.set(id, { resolve, reject })
    getWorker().postMessage({ ...req, id }, [req.bitmap, req.depth].filter((b) => !!b))
  })
}

function sample(img: HTMLImageElement, max: number): Uint8ClampedArray {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.naturalWidth * k))
  c.height = Math.max(1, Math.round(img.naturalHeight * k))
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, c.width, c.height)
  return ctx.getImageData(0, 0, c.width, c.height).data
}

const statsCache = new Map<string, LabStats>()
export async function statsFor(src: string, input: InputProfile = 'srgb'): Promise<LabStats> {
  const key = `${input}|${src}`
  let s = statsCache.get(key)
  if (!s) statsCache.set(key, (s = computeStats(sample(await loadImage(src), 256), input === 'srgb' ? undefined : (r, g, b) => decodeInput(input, r, g, b))))
  return s
}

export async function referenceFrom(src: string, name: string): Promise<GradeReference> {
  return { name, stats: await statsFor(src), palette: extractPalette(sample(await loadImage(src), 160)) }
}

const FULL: Area = { x: 0, y: 0, w: 1, h: 1 }

/** Foto hasil grading dari gambar ORIGINAL. maxSide = Infinity untuk resolusi penuh. */
export async function gradeImage(src: string, config: GradeParams, crop: Area, maxSide: number, once = false, depthSrc?: string): Promise<ImageBitmap> {
  const img = await loadImage(src)
  const stats = await statsFor(src, config.input)
  const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k))
  const depthImg = depthSrc && config.camera?.bokeh ? await loadImage(depthSrc).catch(() => null) : null // peta terhapus: foto tetap tampil tanpa bokeh
  const key = `${src}@${w}${depthImg ? depthSrc : ''}${once ? ':once' : ''}`
  const base = { key, stats, config, crop: config.film.vignette ? crop : FULL, once }
  const bitmap = () => createImageBitmap(img, { premultiplyAlpha: 'none', ...(k < 1 ? { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' } : {}) })
  if (!once && sent.has(key)) {
    const r = await call(base)
    if (r) return r // null = sudah tergusur dari cache worker
  }
  if (!once) sent.add(key)
  const r = await call({ ...base, bitmap: await bitmap(), depth: depthImg ? await createImageBitmap(depthImg) : undefined })
  if (!r) throw new Error('Mesin warna gagal memproses foto')
  return r
}

/** LUT .cube dari grading sebuah foto, untuk DaVinci atau Cravto Video. */
export const cubeFor = async (src: string, g: GradeParams, title: string) => toCube(bakeLut(await statsFor(src, g.input), g), title, g.intensity / 100)
