import type { Drawable } from './draw'

/**
 * Potong foto dengan kanal alfa mask. Dipakai editor dan ekspor, jadi tepinya sama di keduanya.
 * Warna latar yang menempel di tepi (rambut, bulu) ditimpa warna subjek terdekat lebih dulu.
 */
export function composeMask(photo: Drawable, mask: Drawable, maxSide = Infinity): HTMLCanvasElement {
  const k = Math.min(1, maxSide / Math.max(photo.width, photo.height)), w = Math.max(1, Math.round(photo.width * k)), h = Math.max(1, Math.round(photo.height * k))
  const layer = (W = w, H = h) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; return [c, x] as const }
  const cut = (x: CanvasRenderingContext2D, how: GlobalCompositeOperation) => { x.globalCompositeOperation = how; x.drawImage(mask, 0, 0, x.canvas.width, x.canvas.height); x.globalCompositeOperation = 'source-over' }
  const [c, x] = layer()
  x.drawImage(photo, 0, 0, w, h)
  // Inti subjek (alfa pangkat empat) dikecilkan lalu dibesarkan lagi: warnanya melebar keluar melewati tepi
  const s = Math.min(1, 220 / Math.max(w, h)), [core, y] = layer(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)))
  y.drawImage(photo, 0, 0, core.width, core.height)
  for (let i = 0; i < 4; i++) cut(y, 'destination-in')
  const [glow, z] = layer(core.width, core.height)
  for (const d of [2, 1, 0]) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]]) for (let i = 0; i < 2; i++) z.drawImage(core, dx * d, dy * d)
  const [edge, e] = layer()
  for (let i = 0; i < 3; i++) e.drawImage(glow, 0, 0, w, h)
  cut(e, 'destination-out') // hanya di bagian tembus pandang, makin tipis makin kuat
  x.drawImage(edge, 0, 0)
  x.drawImage(edge, 0, 0)
  cut(x, 'destination-in')
  return c
}
