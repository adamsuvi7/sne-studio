import type { Drawable } from './draw'

/** Potong foto dengan kanal alfa mask. Dipakai editor dan ekspor, jadi tepinya sama di keduanya. */
export function composeMask(photo: Drawable, mask: Drawable, maxSide = Infinity): HTMLCanvasElement {
  const k = Math.min(1, maxSide / Math.max(photo.width, photo.height))
  const c = document.createElement('canvas')
  c.width = Math.round(photo.width * k); c.height = Math.round(photo.height * k)
  const x = c.getContext('2d')!
  x.imageSmoothingQuality = 'high'
  x.drawImage(photo, 0, 0, c.width, c.height)
  x.globalCompositeOperation = 'destination-in'
  x.drawImage(mask, 0, 0, c.width, c.height)
  return c
}
