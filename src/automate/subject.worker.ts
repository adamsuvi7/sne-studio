/// <reference lib="webworker" />
// Pustaka dan model diunduh dari CDN saat pertama dipakai (±45 MB, lalu tersimpan di cache browser).
// Fotonya sendiri tidak pernah keluar dari perangkat.
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js'
const MODEL = 'onnx-community/ormbg-ONNX' // Apache-2.0

interface Raw { data: Uint8ClampedArray; width: number; height: number }
interface Lib {
  env: { allowLocalModels: boolean }
  RawImage: new (data: Uint8ClampedArray, w: number, h: number, channels: number) => Raw
  pipeline: (task: string, model: string, opt: object) => Promise<(img: Raw) => Promise<Raw | Raw[]>>
}
const scope = self as unknown as DedicatedWorkerGlobalScope
let ready: Promise<{ lib: Lib; run: (img: Raw) => Promise<Raw | Raw[]> }> | null = null

const load = () => (ready ??= (async () => {
  const lib = (await import(/* @vite-ignore */ LIB)) as Lib
  lib.env.allowLocalModels = false
  const files = new Map<string, [number, number]>()
  const run = await lib.pipeline('background-removal', MODEL, {
    dtype: 'q8', device: 'wasm',
    progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (p.status !== 'progress' || !p.file || !p.total) return
      files.set(p.file, [p.loaded ?? 0, p.total])
      const s = [...files.values()].reduce((a, v) => [a[0] + v[0], a[1] + v[1]], [0, 0])
      scope.postMessage({ progress: s[0] / s[1], mb: Math.round(s[1] / 1e6) })
    },
  })
  return { lib, run }
})().catch((e) => { ready = null; throw e }))

scope.onmessage = async (e: MessageEvent<ImageBitmap>) => {
  try {
    const { lib, run } = await load()
    scope.postMessage({ working: true })
    const b = e.data, c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true })!
    x.drawImage(b, 0, 0)
    const px = x.getImageData(0, 0, c.width, c.height)
    const out = await run(new lib.RawImage(px.data, px.width, px.height, 4))
    const o = Array.isArray(out) ? out[0] : out
    let area = 0
    for (let i = 3; i < px.data.length; i += 4) { px.data[i - 1] = px.data[i - 2] = px.data[i - 3] = 0; px.data[i] = o.data[i]; area += o.data[i] }
    x.putImageData(px, 0, 0)
    scope.postMessage({ mask: await c.convertToBlob({ type: 'image/png' }), coverage: area / 255 / (c.width * c.height) })
  } catch (err) { scope.postMessage({ error: String(err) }) }
}
