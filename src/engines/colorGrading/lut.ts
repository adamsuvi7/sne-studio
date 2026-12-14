import { highlightWeight, labToLinear, linearToLab, shadowWeight, toGamma, toLinear, type Triple } from './lab'
import { transportGrid } from './transport'
import { FLAT_CURVE, HUES, type FilmStock, type GradeAdjust, type GradeParams, type InputProfile, type LabStats } from './types'

// Semua operasi warna per-piksel dipanggang jadi satu LUT 3D. Shader (renderer.ts) tinggal membaca LUT itu,
// jadi biaya per piksel tetap, dan LUT yang sama bisa diekspor sebagai .cube untuk video.
export const LUT_SIZE = 33

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (e0: number, e1: number, v: number) => { const t = clamp((v - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t) }

// ---- Input Profile Prep ----
const REC2020 = [1.6605, -0.5876, -0.0728, -0.1246, 1.1329, -0.0083, -0.0182, -0.1006, 1.1187]
const SGAMUT3CINE = [1.6269, -0.5401, -0.0868, -0.1785, 1.4179, -0.2394, -0.0444, -0.1959, 1.2404]
const slog3 = (v: number) => (v * 1023 >= 171.2102946929 ? 10 ** ((v * 1023 - 420) / 261.5) * 0.19 - 0.01 : ((v * 1023 - 95) * 0.01125) / 76.2102946929)
const appleLog = (v: number) => {
  const r0 = -0.05641088, c = 47.28711236, pt = c * (0.01 - r0) ** 2
  return v >= pt ? 2 ** ((v - 0.69336945) / 0.08550479) - 0.00964052 : v >= 0 ? Math.sqrt(v / c) + r0 : r0
}
// DJI tidak menerbitkan rumus D-Log M; kurva D-Log dipakai sebagai perkiraan.
const dlog = (v: number) => (v <= 0.14 ? (v - 0.0929) / 6.025 : (10 ** (3.89616 * v - 2.27752) - 0.0108) / 0.9892)
/** Cahaya adegan di atas putih diredam halus, abu-abu tengah tidak berubah. */
const rolloff = (x: number) => (x < 0.5 ? x : 0.5 + 0.5 * (1 - Math.exp(-(x - 0.5) / 0.5)))

/** Nilai RGB file (0..1) menjadi RGB linear Rec.709 siap tampil. */
export function decodeInput(p: InputProfile, r: number, g: number, b: number): Triple {
  if (p === 'srgb') return [toLinear(r), toLinear(g), toLinear(b)]
  if (p === 'flat') {
    // Profil netral: kontras dan kejenuhan yang sengaja diratakan kamera dikembalikan
    const s = (v: number) => { const t = clamp((v - 0.04) / 0.92, 0, 1); return toLinear(mix(t, t * t * (3 - 2 * t), 0.55)) }
    const c = [s(r), s(g), s(b)], y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    return c.map((v) => Math.max(0, y + (v - y) * 1.25)) as Triple
  }
  const [curve, m] = p === 'slog3' ? [slog3, SGAMUT3CINE] : p === 'applelog' ? [appleLog, REC2020] : [dlog, REC2020]
  const l = [curve(r), curve(g), curve(b)]
  return [0, 3, 6].map((i) => rolloff(Math.max(0, m[i] * l[0] + m[i + 1] * l[1] + m[i + 2] * l[2]))) as Triple
}

// ---- CopyCat: L*a*b* transfer + kurva tonal + split tone tiga arah ----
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

export function makeTransfer(src: LabStats, cfg: GradeParams): ((lab: Triple) => Triple) | null {
  const ref = cfg.reference?.stats
  const color = cfg.match.color / 100, toneK = cfg.match.tone / 100, split = cfg.match.split / 100
  if (!ref || (!color && !toneK && !split)) return null
  // Rasio dibatasi agar foto datar tidak meledak jadi noise
  // Mood bawaan (tanpa sampel foto) lebih hati-hati: warna kecil yang sudah pekat tidak boleh jadi neon
  const mood = !ref.samples?.length
  const ratio = ref.std.map((s, i) => clamp(s / Math.max(src.std[i], 1), 0.35, mood && i ? 1.25 : 2.5))
  // Rata-rata yang sangat berwarna biasanya isi foto (rumput, laut), bukan salah white balance: kalau dibuang seluruhnya, langit putih jadi ungu
  const cast = Math.hypot(src.mean[1], src.mean[2]), keep = mood && cast > 7 ? 7 / cast : 1
  const tone = matchTone(src, ref)
  // Split tone = sisa tint tiap zona setelah tint rata-rata dipindahkan
  const dev = (zone: 'shadow' | 'mid' | 'highlight', i: 0 | 1) =>
    split * ((ref[zone][i] - ref.mean[i + 1]) - (src[zone][i] - src.mean[i + 1]) * ratio[i + 1])
  const tint = (['shadow', 'mid', 'highlight'] as const).map((z) => [dev(z, 0), dev(z, 1)])

  return ([L, a, b]) => {
    const i = clamp(L, 0, 99.999), fl = Math.floor(i)
    // Campur kurva histogram dengan Reinhard: kurva penuh terlalu keras pada foto yang isinya sangat berbeda
    const nL = 0.65 * (tone[fl] + (tone[fl + 1] - tone[fl]) * (i - fl)) + 0.35 * ((L - src.mean[0]) * ratio[0] + ref.mean[0])
    const ws = shadowWeight(L), wh = highlightWeight(L), wm = Math.max(0, 1 - ws - wh)
    return [
      mix(L, clamp(nL, 0, 100), toneK),
      mix(a, (a - src.mean[1] * keep) * ratio[1] + ref.mean[1], color) + ws * tint[0][0] + wm * tint[1][0] + wh * tint[2][0],
      mix(b, (b - src.mean[2] * keep) * ratio[2] + ref.mean[2], color) + ws * tint[0][1] + wm * tint[1][1] + wh * tint[2][1],
    ]
  }
}

// ---- Primary Controls ----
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
  if (adj.blacks) L += adj.blacks * 0.16 * (1 - smooth(0, 35, L))
  if (adj.whites) L += adj.whites * 0.18 * smooth(62, 100, L)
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

// ---- HSL Mixer, Color Wheels, Curve ----
const HUE_LIST = Object.entries(HUES) as [keyof typeof HUES, number][]
/** Kurva halus monoton lewat lima titik (Hermite, kemiringan dibatasi supaya tidak berbalik). */
export function curveAt(pts: number[], x: number): number {
  const t = clamp(x, 0, 100) / 25, i = Math.min(3, Math.floor(t)), f = t - i
  const d = (k: number) => pts[k + 1] - pts[k]
  const slope = (k: number) => (k === 0 ? d(0) : k === 4 ? d(3) : d(k - 1) * d(k) <= 0 ? 0 : (2 * d(k - 1) * d(k)) / (d(k - 1) + d(k)))
  const f2 = f * f, f3 = f2 * f
  return (2 * f3 - 3 * f2 + 1) * pts[i] + (f3 - 2 * f2 + f) * slope(i) + (3 * f2 - 2 * f3) * pts[i + 1] + (f3 - f2) * slope(i + 1)
}
export function mixLab(lab: Triple, cfg: Pick<GradeParams, 'hsl' | 'wheels' | 'curve'>): Triple {
  let [L, a, b] = lab
  if (cfg.hsl) {
    const c = Math.hypot(a, b), h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360, sure = smooth(3, 14, c) // abu-abu tidak punya rona
    let dh = 0, ds = 0, dl = 0
    for (const [i, [name, at]] of HUE_LIST.entries()) {
      const s = cfg.hsl[name]
      if (!s) continue
      // Segitiga halus ke rona tetangga: jumlah bobot semua rona selalu 1
      const d = ((h - at + 540) % 360) - 180, next = HUE_LIST[(i + (d > 0 ? 1 : 7)) % 8][1], span = Math.abs(((next - at + 540) % 360) - 180)
      const w = (1 - smooth(0, 1, Math.abs(d) / span)) * sure
      dh += w * s[0] * 0.45; ds += (w * s[1]) / 100; dl += w * s[2] * 0.28
    }
    const r = ((h + dh) * Math.PI) / 180, k = c * Math.max(0, 1 + ds)
    a = k * Math.cos(r); b = k * Math.sin(r)
    L += dl * smooth(0, 12, L)
  }
  if (cfg.curve && cfg.curve.some((v, i) => v !== FLAT_CURVE[i])) L = curveAt(cfg.curve, L)
  if (cfg.wheels) {
    const ws = shadowWeight(L), wh = highlightWeight(L), z = { shadow: ws, mid: Math.max(0, 1 - ws - wh), highlight: wh }
    for (const k of ['shadow', 'mid', 'highlight'] as const) {
      const w = cfg.wheels[k]
      if (!w) continue
      const r = (w.hue * Math.PI) / 180
      a += z[k] * w.amount * 0.32 * Math.cos(r); b += z[k] * w.amount * 0.32 * Math.sin(r); L += z[k] * w.light * 0.2
    }
  }
  return [clamp(L, 0, 100), a, b]
}

// ---- Film Stock: kurva dan tint khas, bukan salinan profil merek mana pun ----
const curve = (L: number, k: number) => { const t = clamp(L / 100, 0, 1); return 100 * (t + k * (t * t * (3 - 2 * t) - t)) }
const LOOKS: Record<Exclude<FilmStock, 'none'>, (l: Triple) => Triple> = {
  warm: ([L, a, b]) => { const s = shadowWeight(L), h = highlightWeight(L); return [curve(L, 0.45) * 0.97 + 2, a * 1.06 + 2.5 * h - 1.5 * s + 1, b * 1.08 + 8 * h + 3] },
  crisp: ([L, a, b]) => { const s = shadowWeight(L); return [curve(L, 0.75), (a < 0 ? a * 1.18 : a * 0.96) - 2 * s - 0.5, (b < 0 ? b * 1.2 : b * 0.94) - 4 * s - 1] },
  noir: ([L]) => [curve(L, 1.25), 0, 0],
  portra: ([L, a, b]) => { const s = shadowWeight(L), h = highlightWeight(L), t = skinWeight(L, a, b); return [curve(L, 0.18) * 0.93 + 5, a * (0.86 + 0.1 * t) + 1.2 * h + 0.8 * t, b * 0.88 + 4.5 * h + 2 - 1.5 * s] },
  ektar: ([L, a, b]) => { const s = shadowWeight(L); return [curve(L, 0.6), (a > 0 ? a * 1.28 : a * 1.12) + 1, b * 1.2 - 2.5 * s + 1.5] },
  velvia: ([L, a, b]) => { const c = Math.hypot(a, b), k = 1 + 0.5 * Math.exp(-c / 50); return [curve(L, 0.85) - 1, (a < 0 ? a * 1.08 : a) * k, b * k - (b < 0 ? 2 : 0)] },
  cine: ([L, a, b]) => { const s = shadowWeight(L), h = highlightWeight(L), t = skinWeight(L, a, b); return [curve(L, 0.5) * 0.94 + 3, a * 0.9 - 6 * s * (1 - t) + 3 * h + 2 * t, b * 0.92 - 8 * s * (1 - t) + 8 * h + 2 * t] },
  instant: ([L, a, b]) => { const s = shadowWeight(L), h = highlightWeight(L); return [curve(L, 0.1) * 0.84 + 10, a * 0.84 - 2.5 * s + 1.5 * h, b * 0.82 + 5 * h + 4 * s] },
  silver: ([L, a, b]) => [clamp(curve(L, 0.7) + a * 0.12 + b * 0.06, 0, 100) * 0.97 + 2, 0.4, 1.6],
  matte: ([L, a, b]) => { const s = shadowWeight(L); return [10 + L * 0.82, a * 0.78 + 0.5, b * 0.8 - 3 * s + 2 * highlightWeight(L)] },
}

/** Seberapa mirip warna ini dengan kulit manusia, 0..1 (rentang hue Lab kulit terang sampai gelap). */
export function skinWeight(L: number, a: number, b: number): number {
  const c = Math.hypot(a, b), h = (Math.atan2(b, a) * 180) / Math.PI
  return smooth(8, 24, h) * (1 - smooth(68, 84, h)) * smooth(7, 15, c) * (1 - smooth(48, 66, c)) * smooth(12, 28, L) * (1 - smooth(90, 98, L))
}

// Titik kisi LUT dalam Lab per profil input; hanya dihitung sekali
const grids = new Map<InputProfile, Float32Array>()
function labGrid(p: InputProfile): Float32Array {
  let g = grids.get(p)
  if (g) return g
  const N = LUT_SIZE
  grids.set(p, (g = new Float32Array(N ** 3 * 3)))
  for (let bi = 0, i = 0; bi < N; bi++) for (let gi = 0; gi < N; gi++) for (let ri = 0; ri < N; ri++, i += 3)
    g.set(linearToLab(...decodeInput(p, ri / (N - 1), gi / (N - 1), bi / (N - 1))), i)
  return g
}

// Peniruan 3D cukup dihitung sekali per pasangan foto; menggeser slider lain memakai hasil yang sama
let exactKey = '', exactGrid: Float32Array
function exactFor(grid: Float32Array, input: InputProfile, src: LabStats, ref: LabStats): Float32Array | null {
  if (!src.samples?.length || src.samples.length !== ref.samples?.length) return null
  const key = `${input}|${src.samples.join()}|${ref.samples.join()}`
  if (key !== exactKey) { exactGrid = transportGrid(grid, src.samples, ref.samples); exactKey = key }
  return exactGrid
}

/** LUT RGB (gamma sRGB, 0..1) dengan urutan r tercepat. `src` = statistik foto setelah Input Profile Prep. */
export function bakeLut(src: LabStats, cfg: GradeParams): Float32Array {
  const grid = labGrid(cfg.input), lut = new Float32Array(grid.length)
  const transfer = makeTransfer(src, cfg), ex = cfg.match.exact / 100, mC = cfg.match.color / 100, mT = cfg.match.tone / 100
  const exact = cfg.reference && ex ? exactFor(grid, cfg.input, src, cfg.reference.stats) : null, mixer = cfg.hsl || cfg.wheels || cfg.curve
  const look = cfg.film.stock === 'none' ? null : LOOKS[cfg.film.stock], lookK = cfg.film.stockAmount / 100, skin = cfg.skin / 100
  for (let p = 0; p < grid.length; p += 3) {
    const from: Triple = [grid[p], grid[p + 1], grid[p + 2]]
    let lab = transfer ? transfer(from) : from
    if (exact) lab = [mix(lab[0], mix(from[0], clamp(exact[p], 0, 100), mT), ex), mix(lab[1], mix(from[1], exact[p + 1], mC), ex), mix(lab[2], mix(from[2], exact[p + 2], mC), ex)]
    lab = adjustLab(lab, cfg.adjust)
    if (mixer) lab = mixLab(lab, cfg)
    if (look) { const f = look(lab); lab = [mix(lab[0], f[0], lookK), mix(lab[1], f[1], lookK), mix(lab[2], f[2], lookK)] }
    if (skin) {
      const w = skinWeight(...from) * skin
      if (w > 0) lab = [mix(lab[0], from[0], w * 0.4), mix(lab[1], from[1], w * 0.9), mix(lab[2], from[2], w * 0.9)]
    }
    const rgb = labToLinear(lab[0], lab[1], lab[2])
    for (let c = 0; c < 3; c++) lut[p + c] = clamp(toGamma(Math.max(0, rgb[c])), 0, 1)
  }
  return lut
}

/** File .cube standar (DaVinci, Premiere, CapCut). Master Blend ikut dipanggang; grain, glow, dan vignette tidak bisa. */
export function toCube(lut: Float32Array, title: string, blend = 1): string {
  const N = LUT_SIZE, out = [`TITLE "${title.replace(/["\r\n]/g, '')}"`, `LUT_3D_SIZE ${N}`, 'DOMAIN_MIN 0.0 0.0 0.0', 'DOMAIN_MAX 1.0 1.0 1.0']
  for (let i = 0; i < N ** 3; i++) {
    const id = [i % N, Math.floor(i / N) % N, Math.floor(i / N / N)]
    out.push(id.map((v, c) => mix(v / (N - 1), lut[i * 3 + c], blend).toFixed(6)).join(' '))
  }
  return out.join('\n') + '\n'
}

export interface Area { x: number; y: number; w: number; h: number }

function hash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295 - 0.5
}

/**
 * Cadangan CPU bila WebGL2 tidak ada atau foto melebihi batas tekstur GPU.
 * shortcut: tanpa halation, bloom, dan simulasi kamera, tambahkan bila ada pengguna yang benar-benar jatuh ke jalur ini.
 */
export function applyGradeCpu(data: Uint8ClampedArray, width: number, height: number, lut: Float32Array, cfg: GradeParams, crop: Area): void {
  const N = LUT_SIZE, N2 = N * N, scale = (N - 1) / 255, k = cfg.intensity / 100
  const cx = (crop.x + crop.w / 2) * width, cy = (crop.y + crop.h / 2) * height
  const rx = 2 / (crop.w * width), ry = 2 / (crop.h * height)
  const cell = Math.max(1, (width / 1100) * (0.6 + cfg.film.grainSize / 50)), vg = cfg.film.vignette / 100, gr = cfg.film.grain * 0.55
  for (let y = 0, i = 0; y < height; y++) {
    const dy = (y - cy) * ry
    for (let x = 0; x < width; x++, i += 4) {
      const r = data[i] * scale, g = data[i + 1] * scale, b = data[i + 2] * scale
      const r0 = r | 0, g0 = g | 0, b0 = b | 0, fr = r - r0, fg = g - g0, fb = b - b0
      const o = (r0 + g0 * N + b0 * N2) * 3
      const dr = r0 < N - 1 ? 3 : 0, dg = g0 < N - 1 ? N * 3 : 0, db = b0 < N - 1 ? N2 * 3 : 0
      let mul = 255, add = 0
      if (vg) { const dx = (x - cx) * rx, d = smooth(0.45, 1.4, Math.sqrt(dx * dx + dy * dy)); mul *= 1 - vg * 0.85 * d }
      if (gr) add = hash((x / cell) | 0, (y / cell) | 0) * gr
      for (let c = 0; c < 3; c++) {
        const q = o + c
        const c0 = mix(mix(lut[q], lut[q + dr], fr), mix(lut[q + dg], lut[q + dg + dr], fr), fg)
        const c1 = mix(mix(lut[q + db], lut[q + db + dr], fr), mix(lut[q + db + dg], lut[q + db + dg + dr], fr), fg)
        data[i + c] = mix(data[i + c], mix(c0, c1, fb) * mul + add, k)
      }
    }
  }
}
