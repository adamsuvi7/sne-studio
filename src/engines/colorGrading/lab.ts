import { sampleLab } from './transport'
import type { LabStats } from './types'

// sRGB (D65) <-> CIE L*a*b*
const LIN = Float32Array.from({ length: 256 }, (_, i) => toLinear(i / 255))

export function toLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
export function toGamma(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055
}

const f = (t: number) => (t > 0.008856451679 ? Math.cbrt(t) : 7.787037037 * t + 16 / 116)
const fInv = (t: number) => (t > 0.2068965517 ? t * t * t : (t - 16 / 116) / 7.787037037)

export type Triple = [number, number, number]

export function linearToLab(r: number, g: number, b: number): Triple {
  const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047)
  const y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b)
  const z = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

export function labToLinear(L: number, a: number, b: number): Triple {
  const fy = (L + 16) / 116
  const x = 0.95047 * fInv(fy + a / 500)
  const y = fInv(fy)
  const z = 1.08883 * fInv(fy - b / 200)
  return [
    3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
    -0.969266 * x + 1.8760108 * y + 0.041556 * z,
    0.0556434 * x - 0.2040259 * y + 1.0572252 * z,
  ]
}

export const rgb8ToLab = (r: number, g: number, b: number): Triple => linearToLab(LIN[r], LIN[g], LIN[b])

export function hexToLab(hex: string): Triple {
  const n = parseInt(hex.slice(1), 16)
  return rgb8ToLab((n >> 16) & 255, (n >> 8) & 255, n & 255)
}

export function labToHex([L, a, b]: Triple): string {
  return '#' + labToLinear(L, a, b)
    .map((c) => Math.round(Math.min(1, Math.max(0, toGamma(Math.max(0, c)))) * 255).toString(16).padStart(2, '0'))
    .join('').toUpperCase()
}

/** Bobot zona gelap/terang yang halus, dipakai untuk membaca dan memindahkan tint. */
export const shadowWeight = (L: number) => smooth(55, 15, L)
export const highlightWeight = (L: number) => smooth(50, 88, L)
function smooth(e0: number, e1: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** `decode`: piksel 0..255 -> RGB linear, untuk foto log/flat (Input Profile). */
export function computeStats(data: ArrayLike<number>, decode?: (r: number, g: number, b: number) => Triple): LabStats {
  const sum = [0, 0, 0], sq = [0, 0, 0]
  const hist = new Array<number>(101).fill(0)
  const zone = { sa: 0, sb: 0, sw: 0, ma: 0, mb: 0, mw: 0, ha: 0, hb: 0, hw: 0 }
  const all: Triple[] = []
  let n = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue // piksel transparan bukan bagian foto
    const lab = decode ? linearToLab(...decode(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255)) : rgb8ToLab(data[i], data[i + 1], data[i + 2])
    all.push(lab)
    for (let k = 0; k < 3; k++) { sum[k] += lab[k]; sq[k] += lab[k] * lab[k] }
    hist[Math.min(100, Math.max(0, Math.round(lab[0])))]++
    const s = shadowWeight(lab[0]), h = highlightWeight(lab[0]), m = Math.max(0, 1 - s - h)
    zone.sa += s * lab[1]; zone.sb += s * lab[2]; zone.sw += s
    zone.ma += m * lab[1]; zone.mb += m * lab[2]; zone.mw += m
    zone.ha += h * lab[1]; zone.hb += h * lab[2]; zone.hw += h
    n++
  }
  if (!n) return { mean: [50, 0, 0], std: [20, 5, 5], cdf: hist.map((_, i) => i / 100), shadow: [0, 0], mid: [0, 0], highlight: [0, 0] }
  const mean = sum.map((v) => v / n) as Triple
  const std = sq.map((v, k) => Math.sqrt(Math.max(0, v / n - mean[k] ** 2))) as Triple
  let acc = 0
  const cdf = hist.map((v) => (acc += v) / n)
  // Zona yang nyaris kosong tidak punya tint sendiri: pakai rata-rata foto
  const enough = n * 0.004
  return {
    mean, std, cdf, samples: sampleLab(all),
    shadow: zone.sw > enough ? [zone.sa / zone.sw, zone.sb / zone.sw] : [mean[1], mean[2]],
    mid: zone.mw > enough ? [zone.ma / zone.mw, zone.mb / zone.mw] : [mean[1], mean[2]],
    highlight: zone.hw > enough ? [zone.ha / zone.hw, zone.hb / zone.hw] : [mean[1], mean[2]],
  }
}

/** Warna dominan dengan k-means di ruang Lab (deterministik), diurutkan dari yang terbanyak. */
export function extractPalette(data: ArrayLike<number>, k = 5): string[] {
  const px: Triple[] = []
  const step = Math.max(1, Math.floor(data.length / 4 / 4000)) * 4
  for (let i = 0; i < data.length; i += step) if (data[i + 3] >= 128) px.push(rgb8ToLab(data[i], data[i + 1], data[i + 2]))
  if (!px.length) return []
  const d2 = (p: Triple, q: Triple) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2
  // Benih titik-terjauh: aksen kecil tetap kebagian klaster
  const seeds: Triple[] = [px[Math.floor(px.length / 2)]]
  while (seeds.length < k) {
    let best = px[0], bestD = -1
    for (const p of px) {
      const d = Math.min(...seeds.map((s) => d2(p, s)))
      if (d > bestD) { bestD = d; best = p }
    }
    seeds.push(best)
  }
  let centers = seeds
  let counts = new Array<number>(k).fill(0)
  for (let it = 0; it < 12; it++) {
    const acc = centers.map(() => [0, 0, 0, 0])
    for (const p of px) {
      let bi = 0, bd = Infinity
      for (let c = 0; c < k; c++) { const d = d2(p, centers[c]); if (d < bd) { bd = d; bi = c } }
      const s = acc[bi]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++
    }
    centers = acc.map((s, i) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : centers[i]) as Triple)
    counts = acc.map((s) => s[3])
  }
  return centers.map((c, i) => ({ hex: labToHex(c), n: counts[i] })).sort((a, b) => b.n - a.n).map((c) => c.hex)
}
