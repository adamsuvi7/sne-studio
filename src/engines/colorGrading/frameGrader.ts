import { computeStats } from './lab'
import { bakeLut } from './lut'
import { GradeRenderer } from './renderer'
import type { GradeParams, LabStats } from './types'

/** CopyCat Grade untuk gambar bergerak (video dan animasi 3D): LUT dihitung sekali per setelan, lalu dipakai tiap bingkai. */
export class FrameGrader {
  readonly canvas = document.createElement('canvas')
  private readonly gpu = new GradeRenderer(this.canvas)
  // Dua klip yang sedang bertransisi bergantian memakai mesin ini, jadi LUT keduanya disimpan
  private readonly luts = new WeakMap<LabStats, WeakMap<GradeParams, Float32Array>>()
  private now: Float32Array | null = null

  apply(src: TexImageSource, w: number, h: number, stats: LabStats, config: GradeParams, seed = 0): HTMLCanvasElement {
    let own = this.luts.get(stats)
    if (!own) this.luts.set(stats, (own = new WeakMap()))
    let lut = own.get(config)
    if (!lut) own.set(config, (lut = bakeLut(stats, config)))
    if (this.now !== lut) { this.gpu.setLut(lut); this.now = lut }
    this.gpu.setSource(src)
    this.gpu.render(w, h, config, { seed: seed % 97 })
    return this.canvas
  }
}

/** Statistik warna gabungan beberapa bingkai. */
export function statsOf(frames: CanvasImageSource[], side = 128): LabStats {
  const c = document.createElement('canvas'), n = Math.max(1, frames.length)
  c.width = side; c.height = Math.max(1, side * n)
  const x = c.getContext('2d', { willReadFrequently: true })!
  frames.forEach((f, i) => x.drawImage(f, 0, i * side, side, side))
  return computeStats(x.getImageData(0, 0, c.width, c.height).data)
}
