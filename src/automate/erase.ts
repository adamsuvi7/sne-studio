import type { ImageObj } from '../types'
import { loadImage } from '../lib/images'
import { uid } from '../lib/util'
import { useAssets } from '../stores/assetStore'
import { useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'
import type { EraseReply, EraseRequest } from './inpaint.worker'

/** Bagian foto yang ditandai, koordinat pecahan 0..1 */
export type Area =
  | { shape?: 'rect' | 'ellipse'; x: number; y: number; w: number; h: number }
  | { shape: 'polygon'; points: [number, number][] }

/** Sisi terpanjang yang diolah; lebih dari ini memori WebAssembly habis. */
const MAX = 2560

let worker: Worker | null = null
let queue: Promise<unknown> = Promise.resolve()

/** Hapus isi `mask` (alfa = dihapus) dari foto. Hasilnya foto baru; aslinya tetap tersimpan. */
export function erase(src: string, mask: CanvasImageSource, name: string): Promise<{ src: string; w: number; h: number }> {
  const job = queue.then(async () => {
    const img = await loadImage(src), k = Math.min(1, MAX / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k)
    const photo = await createImageBitmap(img, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }), m = await createImageBitmap(mask as ImageBitmapSource)
    worker ??= new Worker(new URL('./inpaint.worker.ts', import.meta.url), { type: 'module' })
    const at = worker, blob = await new Promise<Blob>((res, rej) => {
      const fail = () => { at.terminate(); worker = null; rej(new Error('Penghapus objek gagal. Periksa koneksi internet, lalu coba lagi.')) }
      at.onerror = fail
      at.onmessage = ({ data: d }: MessageEvent<EraseReply>) => {
        if (d.error) { console.error(d.error); fail() }
        else if (d.result) res(d.result)
        else useUI.getState().set({ busy: `Mengunduh model penghapus objek, sekali saja: ${Math.round(d.progress! * 100)}% dari 28 MB` })
      }
      at.postMessage({ photo, mask: m } satisfies EraseRequest, [photo, m])
    })
    const id = uid()
    await useAssets.getState().addRecord({ id, name, kind: 'image', width: w, height: h, blob, addedAt: Date.now() })
    return { src: `asset:${id}`, w, h }
  })
  queue = job.catch(() => {})
  return job
}

/** Kanvas mask dari daftar bidang; tepinya sedikit dilebihkan dan dilembutkan supaya bayangan halus ikut hilang. */
export function maskOf(areas: Area[], w: number, h: number): HTMLCanvasElement {
  const k = Math.min(1, MAX / Math.max(w, h)), c = document.createElement('canvas')
  c.width = Math.round(w * k); c.height = Math.round(h * k)
  const x = c.getContext('2d')!, pad = Math.max(c.width, c.height) * 0.004
  x.filter = `blur(${pad / 2}px)`
  x.lineWidth = pad * 2; x.lineJoin = 'round'
  for (const a of areas) {
    x.beginPath()
    if (a.shape === 'polygon') a.points.forEach(([px, py], i) => x[i ? 'lineTo' : 'moveTo'](px * c.width, py * c.height))
    else if (a.shape === 'ellipse') x.ellipse((a.x + a.w / 2) * c.width, (a.y + a.h / 2) * c.height, (a.w / 2) * c.width, (a.h / 2) * c.height, 0, 0, Math.PI * 2)
    else x.rect(a.x * c.width, a.y * c.height, a.w * c.width, a.h * c.height)
    x.closePath(); x.fill(); x.stroke()
  }
  return c
}

/** Pasang foto hasil hapus objek ke elemennya. Potongan subjek dan peta jaraknya tetap cocok: susunan fotonya sama. */
export const swapPhoto = (photo: ImageObj, next: { src: string; w: number; h: number }) => useDoc.getState().edit((d) => {
  for (const p of d.pages) for (const o of p.objects) if (o.type === 'image' && (o.id === photo.id || o.followId === photo.id) && o.originalSrc === photo.originalSrc) Object.assign(o, { originalSrc: next.src, naturalW: next.w, naturalH: next.h })
})
