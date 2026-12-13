import { highlightWeight, labToLinear, linearToLab, shadowWeight, toGamma, toLinear, type Triple } from './lab'
import type { ColorGradeConfig, GradeAdjust, LabStats } from './types'

// Semua operasi warna per-piksel dipanggang jadi satu LUT 3D, lalu diterapkan dengan interpolasi trilinear.
// Biaya per piksel jadi tetap, berapa pun banyaknya penyesuaian, dan hasil pratinjau = hasil ekspor.
export const LUT_SIZE = 33

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Tabel L sumber -> L referensi dengan distribusi kumulatif yang sama. */
export function matchTone(src: LabStats, ref: LabStats): number[] {
  const out: number[] = []
  let j = 0
  for (let L = 0; L <= 100; L++) {
    // Titik tengah bin, supaya bin yang padat tidak melompat ke ujungnya
    const p = ((L ? src.cdf[L - 1] : 0) + src.cdf[L]) / 2
    while (j < 100 && ref.cdf[j] < p) j++
    const lo = j ? ref.cdf[j - 1] : 0
    const span = ref.cdf[j] - lo
    out.push(clamp(j - 0.5 + (span > 0 ? (p - lo) / span : 0.5), 0, 100))
  }
  // Haluskan: histogram yang bolong membuat kurva bertangga (banding)
  for (let pass = 0; pass < 3; pass++) {
    const c = out.slice()
    for (let i = 0; i <= 100; i++) {
      let s = 0, n = 0
      for (let k = Math.max(0, i - 4); k <= Math.min(100, i + 4); k++) { s += c[k]; n++ }
      out[i] = s / n
    }
  }
  return out
}

/** Transfer warna di L*a*b*: Reinhard (mean/std), atau tonal = kurva histogram L* + tint gelap/terang. */
export function makeTransfer(src: LabStats, cfg: ColorGradeConfig): ((lab: Triple) => Triple) | null {
  const ref = cfg.reference?.stats
  const k = cfg.intensity / 100
  if (!ref || k === 0) return null
  // Rasio dibatasi agar foto datar tidak meledak jadi noise
  const ratio = ref.std.map((s, i) => clamp(s / Math.max(src.std[i], 1), 0.35, 2.5))
  const tone = cfg.method === 'tonal' ? matchTone(src, ref) : null
  const dev = (zone: 'shadow' | 'highlight', i: 0 | 1) =>
    (ref[zone][i] - ref.mean[i + 1]) - (src[zone][i] - src.mean[i + 1]) * ratio[i + 1]
  const sh = [dev('shadow', 0), dev('shadow', 1)], hi = [dev('highlight', 0), dev('highlight', 1)]

  return ([L, a, b]) => {
    let nL = (L - src.mean[0]) * ratio[0] + ref.mean[0]
    if (tone) {
      const i = clamp(L, 0, 99.999), fl = Math.floor(i)
      // Campur kurva histogram dengan Reinhard: kurva penuh terlalu keras pada foto yang isinya sangat berbeda
      nL = 0.65 * (tone[fl] + (tone[fl + 1] - tone[fl]) * (i - fl)) + 0.35 * nL
    }
    let na = (a - src.mean[1]) * ratio[1] + ref.mean[1]
    let nb = (b - src.mean[2]) * ratio[2] + ref.mean[2]
    if (tone) {
      const ws = shadowWeight(L), wh = highlightWeight(L)
      na += ws * sh[0] + wh * hi[0]
      nb += ws * sh[1] + wh * hi[1]
    }
    if (cfg.preserveLuminance) nL = L
    return [L + (clamp(nL, 0, 100) - L) * k, a + (na - a) * k, b + (nb - b) * k]
  }
}

/** Penyesuaian manual pada satu warna Lab. Nilai slider -100..100 (fade 0..100). */
export function adjustLab(lab: Triple, adj: GradeAdjust): Triple {
  let [L, a, b] = lab
  if (adj.exposure) {
    const m = 2 ** (adj.exposure / 50)
    const [r, g, bl] = labToLinear(L, a, b)
    ;[L, a, b] = linearToLab(Math.max(0, r * m), Math.max(0, g * m), Math.max(0, bl * m))
  }
  if (adj.contrast) {
    const c = adj.contrast / 100
    const t = clamp(L / 100, 0, 1)
    // Positif: kurva S; negatif: rapat ke abu-abu tengah
    L = c > 0 ? 100 * (t + c * (t * t * (3 - 2 * t) - t) * 1.4) : 50 + (L - 50) * (1 + c * 0.7)
  }
  if (adj.shadows) L += adj.shadows * 0.28 * shadowWeight(L) * Math.min(1, L / 12)
  if (adj.highlights) L += adj.highlights * 0.25 * highlightWeight(L)
  a += adj.tint * 0.25
  b += adj.temperature * 0.35
  a += adj.temperature * 0.06
  if (adj.saturation || adj.vibrance) {
    const chroma = Math.hypot(a, b)
    const s = Math.max(0, (1 + adj.saturation / 100) * (1 + (adj.vibrance / 100) * Math.exp(-chroma / 35)))
    a *= s; b *= s
  }
  if (adj.fade) {
    const fd = adj.fade / 100
    L = L * (1 - 0.24 * fd) + 17 * fd
    a *= 1 - 0.15 * fd; b *= 1 - 0.15 * fd
  }
  return [clamp(L, 0, 100), a, b]
}

/** LUT RGB (gamma sRGB, 0..255) dengan urutan r tercepat. */
export function bakeLut(src: LabStats, cfg: ColorGradeConfig): Float32Array {
  const N = LUT_SIZE
  const lut = new Float32Array(N * N * N * 3)
  const transfer = makeTransfer(src, cfg)
  const axis = Array.from({ length: N }, (_, i) => toLinear(i / (N - 1)))
  let p = 0
  for (let bi = 0; bi < N; bi++) for (let gi = 0; gi < N; gi++) for (let ri = 0; ri < N; ri++) {
    let lab = linearToLab(axis[ri], axis[gi], axis[bi])
    if (transfer) lab = transfer(lab)
    lab = adjustLab(lab, cfg.adjust)
    const rgb = labToLinear(lab[0], lab[1], lab[2])
    for (let c = 0; c < 3; c++) lut[p++] = clamp(toGamma(Math.max(0, rgb[c])), 0, 1) * 255
  }
  return lut
}

export interface SpatialOptions {
  vignette: number
  grain: number
  /** Area yang terlihat (pecahan 0..1): vignette berpusat di sini */
  crop: { x: number; y: number; w: number; h: number }
}

function hash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295 - 0.5
}

/** Terapkan LUT + efek spasial langsung pada buffer RGBA. */
export function applyGrade(data: Uint8ClampedArray, width: number, height: number, lut: Float32Array, opt: SpatialOptions): void {
  const N = LUT_SIZE, N2 = N * N, scale = (N - 1) / 255
  const { vignette, grain, crop } = opt
  const cx = (crop.x + crop.w / 2) * width, cy = (crop.y + crop.h / 2) * height
  const rx = 2 / (crop.w * width), ry = 2 / (crop.h * height)
  // Ukuran butir mengikuti lebar foto supaya pratinjau dan ekspor terlihat sama
  const cell = Math.max(1, width / 1100)
  const vg = vignette / 100, gr = grain * 0.55
  for (let y = 0, i = 0; y < height; y++) {
    const dy = (y - cy) * ry
    for (let x = 0; x < width; x++, i += 4) {
      const r = data[i] * scale, g = data[i + 1] * scale, b = data[i + 2] * scale
      const r0 = r | 0, g0 = g | 0, b0 = b | 0
      const fr = r - r0, fg = g - g0, fb = b - b0
      const o = (r0 + g0 * N + b0 * N2) * 3
      const dr = r0 < N - 1 ? 3 : 0, dg = g0 < N - 1 ? N * 3 : 0, db = b0 < N - 1 ? N2 * 3 : 0
      let mul = 1, add = 0
      if (vg) {
        const dx = (x - cx) * rx
        const d = Math.min(1, Math.max(0, (Math.sqrt(dx * dx + dy * dy) - 0.45) / 0.95))
        mul = 1 - vg * 0.85 * d * d * (3 - 2 * d)
      }
      if (gr) add = hash((x / cell) | 0, (y / cell) | 0) * gr
      for (let c = 0; c < 3; c++) {
        const q = o + c
        const c00 = lut[q] + (lut[q + dr] - lut[q]) * fr
        const c10 = lut[q + dg] + (lut[q + dg + dr] - lut[q + dg]) * fr
        const c01 = lut[q + db] + (lut[q + db + dr] - lut[q + db]) * fr
        const c11 = lut[q + db + dg] + (lut[q + db + dg + dr] - lut[q + db + dg]) * fr
        const c0 = c00 + (c10 - c00) * fg
        data[i + c] = (c0 + (c01 + (c11 - c01) * fg - c0) * fb) * mul + add
      }
    }
  }
}
