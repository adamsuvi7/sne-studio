import { loadImage } from '../lib/images'
import { uid } from '../lib/util'
import { useAssets } from '../stores/assetStore'
import { useUI } from '../stores/uiStore'
import type { VisionReply, VisionRequest } from './vision.worker'

const WORDS = { cutout: ['penghapus background', 'Memisahkan subjek dari latar'], depth: ['pengukur jarak', 'Mengukur jarak tiap benda di foto'] } as const
let worker: Worker | null = null
let lite = false // model GPU pernah gagal di perangkat ini

function run(task: VisionRequest['task'], bitmap: ImageBitmap): Promise<{ result: Blob; coverage: number }> {
  worker ??= new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module' })
  const w = worker, [model, doing] = WORDS[task], busy = (t: string) => useUI.getState().set({ busy: t })
  return new Promise((res, rej) => {
    const fail = (m: string) => { w.terminate(); worker = null; rej(new Error(m)) }
    w.onerror = () => fail(`Mesin ${model} gagal dimuat`)
    w.onmessage = ({ data: d }: MessageEvent<VisionReply>) => {
      if (d.error) { console.error(d.error); fail(`Mesin ${model} gagal. Periksa koneksi internet, lalu coba lagi.`) }
      else if (d.result) res({ result: d.result, coverage: d.coverage! })
      else if (d.working) busy(doing)
      else busy(`Mengunduh model ${model}, sekali saja: ${Math.round(d.progress! * 100)}% dari ${d.mb} MB`)
    }
    w.postMessage({ task, bitmap, lite } satisfies VisionRequest, [bitmap])
  })
}

// Worker menjawab satu per satu tanpa nomor, jadi permintaan diantrekan
let queue: Promise<unknown> = Promise.resolve()
/** Hasil disimpan per foto, jadi foto yang sama tidak diproses dua kali. */
async function mapFor(task: VisionRequest['task'], src: string, kind: 'mask' | 'depth', max: number): Promise<string> {
  const { assets, addRecord } = useAssets.getState()
  const old = assets.find((a) => a.kind === kind && a.name === src)
  if (old) return `asset:${old.id}`
  const img = await loadImage(src), k = Math.min(1, max / Math.max(img.width, img.height))
  const width = Math.max(1, Math.round(img.width * k)), height = Math.max(1, Math.round(img.height * k))
  const bitmap = () => createImageBitmap(img, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' })
  const job = queue.then(async () => {
    try { return await run(task, await bitmap()) } catch (e) {
      if (task !== 'cutout' || lite) throw e
      lite = true // sesi ONNX yang gagal tidak bisa dipakai lagi, jadi diulang di worker baru dengan model ringan
      return run(task, await bitmap())
    }
  })
  queue = job.catch(() => {})
  const { result, coverage } = await job
  if (task === 'cutout' && (coverage < 0.005 || coverage > 0.985)) throw new Error('Subjek foto tidak ditemukan. Coba foto dengan orang atau benda yang jelas terpisah dari latar.')
  const id = uid()
  await addRecord({ id, name: src, kind, width, height, blob: result, addedAt: Date.now() })
  return `asset:${id}`
}

/** Alfa = subjek */
export const maskFor = (src: string) => mapFor('cutout', src, 'mask', 2560)
/** Terang = dekat */
export const depthFor = (src: string) => mapFor('depth', src, 'depth', 1280)

/** Jalankan pekerjaan berat dengan status di layar; gagal = pesan, bukan error. */
export async function withBusy(text: string, fn: () => Promise<void>) {
  const { set, notify } = useUI.getState()
  set({ busy: text })
  try { await fn() } catch (e) { notify(e instanceof Error ? e.message : 'Foto gagal diproses', true) } finally { set({ busy: null }) }
}
