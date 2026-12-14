import type { Crop, ImageObj } from '../types'
import { clamp } from '../lib/util'
import { photoWindow } from './draw'

/** Potongan terbesar di tengah foto dengan rasio tertentu ("cover"). */
export function coverCrop(natW: number, natH: number, w: number, h: number): Crop {
  const k = Math.min(natW / w, natH / h)
  const cw = (w * k) / natW, ch = (h * k) / natH
  return { x: (1 - cw) / 2, y: (1 - ch) / 2, w: cw, h: ch }
}

/** Sesuaikan potongan ke ukuran kotak baru tanpa mengubah skala foto bila masih muat. */
export function refitCrop(o: ImageObj, w: number, h: number): Crop {
  const old = photoWindow(o), win = photoWindow({ ...o, width: w, height: h })
  const natW = o.naturalW || 1, natH = o.naturalH || 1
  let cw = (o.crop.w * win.w) / old.w, ch = (o.crop.h * win.h) / old.h
  const over = Math.max(cw, ch, 1)
  cw /= over; ch /= over
  // Rasio piksel harus sama dengan rasio jendela supaya foto tidak gepeng
  const want = win.w / win.h, have = (cw * natW) / (ch * natH)
  if (have > want) cw *= want / have
  else ch *= have / want
  const cx = o.crop.x + o.crop.w / 2, cy = o.crop.y + o.crop.h / 2
  return { x: clamp(cx - cw / 2, 0, 1 - cw), y: clamp(cy - ch / 2, 0, 1 - ch), w: cw, h: ch }
}

/** Isi objek gambar/frame dengan foto lain, ukuran kotak tetap. */
export function fillImage(o: ImageObj, src: string, natW: number, natH: number): Partial<ImageObj> {
  const win = photoWindow(o)
  return { originalSrc: src, naturalW: natW, naturalH: natH, crop: coverCrop(natW, natH, win.w, win.h), flipX: false, flipY: false, maskSrc: undefined, depthSrc: undefined }
}
