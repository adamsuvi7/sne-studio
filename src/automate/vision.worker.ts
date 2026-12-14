/// <reference lib="webworker" />
import { dropSpecks, guidedAlpha } from './guided'
// Pustaka dan model diunduh dari CDN saat pertama dipakai, lalu tersimpan di cache browser.
// Fotonya sendiri tidak pernah keluar dari perangkat.
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js'

export interface VisionRequest { task: 'cutout' | 'depth'; bitmap: ImageBitmap; /** Lewati model GPU */ lite?: boolean }
export interface VisionReply { progress?: number; mb?: number; working?: boolean; result?: Blob; coverage?: number; error?: string }

interface Raw { data: Uint8ClampedArray; width: number; height: number; channels: number }
interface Tensor { data: Float32Array; dims: number[]; sigmoid(): Tensor }
interface Lib {
  env: { allowLocalModels: boolean }
  RawImage: new (data: Uint8ClampedArray, w: number, h: number, channels: number) => Raw
  pipeline: (task: string, model: string, opt: object) => Promise<(img: Raw) => Promise<Raw | Raw[] | { depth: Raw }>>
  AutoModel: { from_pretrained: (m: string, opt: object) => Promise<(i: object) => Promise<Record<string, Tensor | Tensor[]>>> }
  AutoProcessor: { from_pretrained: (m: string, opt: object) => Promise<(i: Raw) => Promise<{ pixel_values: Tensor }>> }
}
/** Peta satu kanal 0..255 beserta ukurannya. */
interface Plane { data: ArrayLike<number>; w: number; h: number }
type Runner = (px: ImageData) => Promise<Plane>

const scope = self as unknown as DedicatedWorkerGlobalScope
const post = (r: VisionReply) => scope.postMessage(r)
const raw = (lib: Lib, px: ImageData) => new lib.RawImage(px.data, px.width, px.height, 4)

function progress() {
  const files = new Map<string, [number, number]>()
  return (p: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status !== 'progress' || !p.file || !p.total) return
    files.set(p.file, [p.loaded ?? 0, p.total])
    const s = [...files.values()].reduce((a, v) => [a[0] + v[0], a[1] + v[1]], [0, 0])
    post({ progress: s[0] / s[1], mb: Math.round(s[1] / 1e6) })
  }
}
const library = async () => { const lib = (await import(/* @vite-ignore */ LIB)) as Lib; lib.env.allowLocalModels = false; return lib }
async function halfFloatGpu(): Promise<boolean> {
  const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> } }).gpu
  return !!(await gpu?.requestAdapter().catch(() => null))?.features.has('shader-f16')
}

/** BiRefNet (MIT, 123 MB): helai rambut dan benda tipis ikut terbaca. Hanya di GPU.
 *  Ekspor onnx-community selalu gagal di browser: shadernya melebihi batas buffer WebGPU dan memorinya habis.
 *  Ekspor ini berbobot sama dengan graf yang sudah dirapikan. Berkasnya sudah fp16, jadi `dtype` cukup 'fp32'. */
async function fine(): Promise<Runner> {
  const lib = await library(), id = 'wonfy/BiRefNet_lite-ONNX-webgpu', revision = 'c40eaa22fb1af9edcf75c7b79d25ed8a8e901140', progress_callback = progress()
  const [model, prep] = await Promise.all([lib.AutoModel.from_pretrained(id, { revision, dtype: 'fp32', model_file_name: 'model_fp16', device: 'webgpu', progress_callback }), lib.AutoProcessor.from_pretrained(id, { revision })])
  return async (px) => {
    const { pixel_values } = await prep(raw(lib, px))
    const out = Object.values(await model({ input_image: pixel_values }))[0], t = (Array.isArray(out) ? out.at(-1)! : out).sigmoid()
    const [h, w] = t.dims.slice(-2)
    return { data: t.data.map((v) => v * 255), w, h }
  }
}
/** ORMBG (Apache-2.0, 45 MB): cadangan untuk perangkat tanpa WebGPU. */
async function light(): Promise<Runner> {
  const lib = await library(), run = await lib.pipeline('background-removal', 'onnx-community/ormbg-ONNX', { dtype: 'q8', device: 'wasm', progress_callback: progress() })
  return async (px) => {
    const r = (await run(raw(lib, px))) as Raw | Raw[], o = Array.isArray(r) ? r[0] : r
    return { data: Float32Array.from({ length: o.width * o.height }, (_, i) => o.data[i * o.channels + o.channels - 1]), w: o.width, h: o.height }
  }
}
/** Depth Anything V2 Small (Apache-2.0, 27 MB): terang = dekat. */
async function depth(): Promise<Runner> {
  const lib = await library(), gpu = await halfFloatGpu()
  const run = await lib.pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', { dtype: gpu ? 'fp16' : 'q8', device: gpu ? 'webgpu' : 'wasm', progress_callback: progress() })
  return async (px) => { const { depth: d } = (await run(raw(lib, px))) as { depth: Raw }; return { data: d.data, w: d.width, h: d.height } }
}
const runners: Partial<Record<VisionRequest['task'] | 'light', Promise<Runner>>> = {}

/** Perbesar peta ke ukuran foto dengan penghalusan bawaan kanvas. */
function upscale(p: Plane, w: number, h: number): Float32Array {
  const c = new OffscreenCanvas(p.w, p.h), x = c.getContext('2d')!, d = x.createImageData(p.w, p.h)
  for (let i = 0; i < p.w * p.h; i++) { d.data[i * 4] = p.data[i]; d.data[i * 4 + 3] = 255 }
  x.putImageData(d, 0, 0)
  const big = new OffscreenCanvas(w, h), y = big.getContext('2d', { willReadFrequently: true })!
  y.imageSmoothingQuality = 'high'
  y.drawImage(c, 0, 0, w, h)
  const px = y.getImageData(0, 0, w, h).data
  return Float32Array.from({ length: w * h }, (_, i) => px[i * 4] / 255)
}

async function infer(task: VisionRequest['task'], px: ImageData, lite?: boolean): Promise<Plane> {
  const kind = task === 'cutout' && (lite || !(await halfFloatGpu())) ? 'light' : task
  const run = await (runners[kind] ??= { depth, light, cutout: fine }[kind]())
  post({ working: true })
  return run(px)
}

scope.onmessage = async ({ data: { task, bitmap: b, lite } }: MessageEvent<VisionRequest>) => {
  try {
    const c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true })!
    x.drawImage(b, 0, 0)
    const px = x.getImageData(0, 0, c.width, c.height), small = upscale(await infer(task, px, lite), c.width, c.height)
    // Model bekerja di ±1024 px; tepinya dirapatkan lagi ke garis foto yang sebenarnya
    const map = task === 'depth' ? guidedAlpha(px.data, small, c.width, c.height, true) : dropSpecks(guidedAlpha(px.data, small, c.width, c.height), c.width, c.height)
    let area = 0
    for (let i = 0, j = 0; i < map.length; i++, j += 4) {
      const v = map[i] * 255
      area += map[i]
      if (task === 'depth') { px.data[j] = px.data[j + 1] = px.data[j + 2] = v; px.data[j + 3] = 255 } else { px.data[j] = px.data[j + 1] = px.data[j + 2] = 0; px.data[j + 3] = v }
    }
    x.putImageData(px, 0, 0)
    post({ result: await c.convertToBlob({ type: 'image/png' }), coverage: area / map.length })
  } catch (err) { post({ error: String(err) }) }
}
