import type { DesignObject, ImageObj } from '../types'
import { makeImage } from '../engine/factory'
import { coverCrop } from '../engine/crop'
import { MOODS } from '../engines/colorGrading/presets'

// Foto contoh di public/samples: semuanya CC0 dari StockSnap, jadi boleh dipakai dan diganti bebas.
const SIZE: Record<string, [number, number]> = { cafe: [595, 1066], night: [595, 1066], latte: [500, 500], gym: [500, 500], pines: [960, 1200], boots: [960, 1200], cascade: [960, 1242], coat: [960, 1280], beanie: [960, 1438], dusk: [960, 1438], seaside: [960, 1444], turquoise: [960, 1444], moss: [960, 1438], trail: [960, 1438] }
const sizeOf = (s: string) => SIZE[s] ?? [960, 1440]
/** Kotak subjek (kiri, atas, kanan, bawah) sebagai pecahan foto, untuk yang punya berkas `-mask.webp`. */
const BOX = {
  beanie: [0.166, 0.437, 0.802, 1], climber: [0.314, 0.04, 0.834, 1], coat: [0.117, 0.18, 0.753, 1], couple: [0, 0, 1, 1], cuddle: [0.235, 0.322, 1, 0.942],
  denim: [0.268, 0.257, 0.84, 1], hat: [0.12, 0.084, 1, 1], lakeman: [0.393, 0.387, 0.652, 0.971], ridge: [0.408, 0.382, 0.598, 0.705],
  seaside: [0.442, 0.434, 0.777, 0.961],
} as const

const mood = (id: string) => structuredClone(MOODS.find((m) => m.id === id)!.config)
export interface PhotoStyle extends Partial<ImageObj> {
  /** Titik foto yang ditaruh di tengah bingkai, pecahan 0..1 */
  at?: [number, number]
  zoom?: number
  mood?: string
  /** Subjek dipotong di sini, pecahan tinggi kotaknya */
  until?: number
}
const styled = ({ mood: m, ...p }: PhotoStyle): Partial<ImageObj> => { delete p.at; delete p.zoom; delete p.until; return { ...p, ...(m ? { gradeParams: mood(m) } : {}) } }
const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v))

export function pic(s: string, x: number, y: number, width: number, height: number, p: PhotoStyle = {}): ImageObj {
  const [w, h] = sizeOf(s), c = coverCrop(w, h, width, height), [ax, ay] = p.at ?? [0.5, 0.5], cw = c.w / (p.zoom ?? 1), ch = c.h / (p.zoom ?? 1)
  return makeImage(`/samples/${s}.jpg`, w, h, {
    name: 'Foto', x, y, width, height, isFrame: true, crop: { x: clamp(ax - cw / 2, 1 - cw), y: clamp(ay - ch / 2, 1 - ch), w: cw, h: ch }, ...styled(p),
  })
}
/** Foto latar: terkunci supaya tidak ikut tergeser, tetapi tetap menerima foto baru. */
export const back = (s: string, x: number, y: number, w: number, h: number, p: PhotoStyle = {}) => pic(s, x, y, w, h, { name: 'Foto latar', locked: true, ...p })

/** Subjek tanpa latar setinggi `h`. */
export function cut(s: keyof typeof BOX, x: number, y: number, h: number, p: PhotoStyle = {}): ImageObj {
  const [w0, h0] = sizeOf(s), [l, t, r, full] = BOX[s], b = t + (full - t) * (p.until ?? 1)
  return makeImage(`/samples/${s}.jpg`, w0, h0, { name: 'Subjek tanpa latar', x, y, width: (h * (r - l) * w0) / ((b - t) * h0), height: h, crop: { x: l, y: t, w: r - l, h: b - t }, maskSrc: `/samples/${s}-mask.webp`, ...styled(p) })
}
/** Foto, lalu isinya, lalu subjek foto itu di depan isinya. Potongannya mengikuti foto (engine/follow.ts). */
export function behind(photo: ImageObj, ...content: DesignObject[]): DesignObject[] {
  const { width, height, crop, mask, cornerRadius, gradeParams, x, y } = photo
  const front = makeImage(photo.originalSrc, photo.naturalW, photo.naturalH, {
    name: 'Subjek di depan teks', x, y, width, height, crop: { ...crop }, mask, cornerRadius, gradeParams, maskSrc: photo.originalSrc!.replace('.jpg', '-mask.webp'), followId: photo.id, locked: true,
  })
  return [photo, ...content, front]
}
