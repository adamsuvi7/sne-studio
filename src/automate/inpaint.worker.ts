// Penghapus objek: MI-GAN (MIT, 28 MB) mengisi bagian yang ditandai dengan tekstur di sekitarnya, seluruhnya di perangkat.
// Pustaka dan model diunduh saat pertama dipakai, lalu tersimpan di cache browser.
const LIB = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.wasm.min.mjs'
const MODEL = 'https://huggingface.co/andraniksargsyan/migan/resolve/406830d0fa60666da0071c342ad2fbc8f30c5c64/migan_pipeline_v2.onnx'

export interface EraseRequest { photo: ImageBitmap; /** Bagian berkanal alfa = yang dihapus */ mask: ImageBitmap }
export interface EraseReply { progress?: number; result?: Blob; error?: string }

interface Session { inputNames: string[]; outputNames: string[]; run(feeds: Record<string, unknown>): Promise<Record<string, { data: Uint8Array }>> }
interface Ort { Tensor: new (type: 'uint8', data: Uint8Array, dims: number[]) => unknown; InferenceSession: { create(b: ArrayBuffer): Promise<Session> } }

const scope = self as unknown as DedicatedWorkerGlobalScope
const post = (r: EraseReply) => scope.postMessage(r)

async function model(): Promise<ArrayBuffer> {
  const cache = await caches.open('cravto-models'), hit = await cache.match(MODEL)
  if (hit) return hit.arrayBuffer()
  const r = await fetch(MODEL)
  if (!r.ok || !r.body) throw new Error('Model tidak bisa diunduh')
  const total = Number(r.headers.get('content-length')) || 28e6, parts: Uint8Array<ArrayBuffer>[] = []
  let got = 0
  for (const reader = r.body.getReader(); ;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value); got += value.length
    post({ progress: Math.min(1, got / total) })
  }
  const blob = new Blob(parts)
  await cache.put(MODEL, new Response(blob)).catch(() => {}) // cache penuh: tetap jalan, hanya diunduh lagi nanti
  return blob.arrayBuffer()
}
let ready: Promise<{ ort: Ort; session: Session }> | null = null
const load = () => (ready ??= (async () => {
  const [ort, data] = await Promise.all([import(/* @vite-ignore */ LIB) as Promise<Ort>, model()])
  return { ort, session: await ort.InferenceSession.create(data) }
})())

scope.onmessage = async ({ data: { photo, mask } }: MessageEvent<EraseRequest>) => {
  try {
    const { ort, session } = await load(), { width: w, height: h } = photo, n = w * h
    const pixels = (b: ImageBitmap) => { const x = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!; x.drawImage(b, 0, 0, w, h); return x.getImageData(0, 0, w, h) }
    const px = pixels(photo), m = pixels(mask).data, rgb = new Uint8Array(n * 3), keep = new Uint8Array(n)
    for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) rgb[c * n + i] = px.data[i * 4 + c]; keep[i] = m[i * 4 + 3] > 40 ? 0 : 255 }
    const [img, msk] = session.inputNames
    const out = (await session.run({ [img]: new ort.Tensor('uint8', rgb, [1, 3, h, w]), [msk]: new ort.Tensor('uint8', keep, [1, 1, h, w]) }))[session.outputNames[0]].data
    // Di luar tanda, piksel aslinya dipertahankan persis
    for (let i = 0; i < n; i++) { const a = m[i * 4 + 3] / 255; if (a) for (let c = 0; c < 3; c++) px.data[i * 4 + c] = px.data[i * 4 + c] * (1 - a) + out[c * n + i] * a }
    const c = new OffscreenCanvas(w, h)
    c.getContext('2d')!.putImageData(px, 0, 0)
    post({ result: await c.convertToBlob({ type: 'image/jpeg', quality: 0.96 }) })
  } catch (e) { ready = null; post({ error: String(e) }) }
}
