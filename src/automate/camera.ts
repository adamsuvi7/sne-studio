import type { ImageObj } from '../types'
import { withLens, type Lens } from '../engines/colorGrading/camera'
import { statsFor } from '../engines/colorGrading/gradeClient'
import { loadImage } from '../lib/images'
import { useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'
import { depthFor, withBusy } from './vision'

async function pixels(src: string, max: number) {
  const img = await loadImage(src), k = max / Math.max(img.width, img.height), c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k))
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(img, 0, 0, c.width, c.height)
  return { data: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }
}

/** Jarak di titik foto (0..1) sebagai nilai fokus 0..100. */
export async function focusAt(depthSrc: string, x: number, y: number): Promise<number> {
  const { data, w, h } = await pixels(depthSrc, 256), cx = Math.round(x * (w - 1)), cy = Math.round(y * (h - 1)), v: number[] = []
  for (let j = Math.max(0, cy - 3); j <= Math.min(h - 1, cy + 3); j++) for (let i = Math.max(0, cx - 3); i <= Math.min(w - 1, cx + 3); i++) v.push(data[(j * w + i) * 4])
  return Math.round((v.sort((a, b) => a - b)[v.length >> 1] / 255) * 100)
}
/** Autofokus: benda terdekat yang cukup besar di sekitar tengah foto, seperti kamera. */
async function autoFocus(depthSrc: string): Promise<number> {
  const { data, w, h } = await pixels(depthSrc, 128), v: number[] = []
  for (let y = Math.round(h * 0.2); y < h * 0.85; y++) for (let x = Math.round(w * 0.2); x < w * 0.8; x++) v.push(data[(y * w + x) * 4])
  v.sort((a, b) => a - b)
  return Math.round((v[Math.floor(v.length * 0.82)] / 255) * 100)
}

/** Peta jarak dan grading untuk satu foto dengan lensa ini. `at` = titik fokus (0..1); kosong = autofokus. */
export async function lensFor(photo: Pick<ImageObj, 'originalSrc' | 'depthSrc' | 'gradeParams'>, lens: Lens, at?: [number, number]): Promise<Pick<ImageObj, 'depthSrc' | 'gradeParams'>> {
  const src = photo.originalSrc!, depthSrc = lens.camera.bokeh ? await depthFor(src) : photo.depthSrc
  const focus = depthSrc ? await (at ? focusAt(depthSrc, ...at) : autoFocus(depthSrc)) : 80
  return { depthSrc, gradeParams: withLens(photo.gradeParams, lens, focus, await statsFor(src, photo.gradeParams?.input)) }
}

/** Ubah foto biasa menjadi hasil lensa pilihan. Foto yang sama di halaman lain tidak ikut berubah. */
export const shootWith = (photos: ImageObj[], lens: Lens) => withBusy('Menyiapkan kamera', async () => {
  for (const photo of photos) {
    const patch = await lensFor(photo, lens)
    useDoc.getState().edit((d) => {
      for (const p of d.pages) for (const o of p.objects) if (o.id === photo.id && o.type === 'image' && o.originalSrc === photo.originalSrc) Object.assign(o, patch)
    })
  }
  useUI.getState().notify(`${lens.name} dipasang. Ketuk foto kecil di panel untuk memindahkan fokus.`)
})

/** Pastikan peta jaraknya ada sebelum slider bokeh dipakai sendiri. */
export const needDepth = (photo: ImageObj) => withBusy('Menyiapkan kamera', async () => {
  const depthSrc = await depthFor(photo.originalSrc!)
  useDoc.getState().edit((d) => { for (const p of d.pages) for (const o of p.objects) if (o.id === photo.id && o.type === 'image' && o.originalSrc === photo.originalSrc) o.depthSrc = depthSrc })
})
