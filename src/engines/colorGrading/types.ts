/** Statistik CIE L*a*b* sebuah foto: cukup untuk memindahkan warnanya tanpa menyimpan fotonya. */
export interface LabStats {
  mean: [number, number, number]
  std: [number, number, number]
  /** Distribusi kumulatif L*, 101 titik (L = 0..100), nilai 0..1 */
  cdf: number[]
  /** Rata-rata [a, b] per zona: bahan split tone tiga arah */
  shadow: [number, number]
  mid: [number, number]
  highlight: [number, number]
  /** Contoh warna foto untuk peniruan 3D (lihat transport.ts); mood bawaan tidak punya */
  samples?: number[]
}

export interface GradeReference {
  name: string
  stats: LabStats
  palette: string[]
}

export const INPUTS = ['srgb', 'flat', 'slog3', 'applelog', 'dlogm'] as const
export type InputProfile = (typeof INPUTS)[number]
export const STOCKS = ['none', 'warm', 'crisp', 'noir', 'matte', 'portra', 'ektar', 'velvia', 'cine', 'instant', 'silver'] as const
export type FilmStock = (typeof STOCKS)[number]

/** Semua -100..100 kecuali fade (0..100). */
export interface GradeAdjust {
  exposure: number
  contrast: number
  highlights: number
  shadows: number
  whites: number
  blacks: number
  temperature: number
  tint: number
  saturation: number
  vibrance: number
  fade: number
}

/** Tekstur film; semua 0..100. Dihitung per piksel di shader, jadi tidak ikut ke file .cube. */
export interface FilmParams {
  stock: FilmStock
  stockAmount: number
  grain: number
  grainSize: number
  halation: number
  bloom: number
  vignette: number
}

/** Delapan rona untuk HSL Mixer, dengan pusat rona Lab-nya dalam derajat. */
export const HUES = { red: 32, orange: 62, yellow: 98, green: 138, aqua: 196, blue: 268, purple: 308, magenta: 348 } as const
export type Hue = keyof typeof HUES
/** Geser rona, kejenuhan, terang; semua -100..100 */
export type HslShift = [number, number, number]
/** Roda warna satu zona: rona 0..360, kekuatan 0..100, terang -100..100 */
export interface Wheel { hue: number; amount: number; light: number }
export type Wheels = Record<'shadow' | 'mid' | 'highlight', Wheel>

/** Simulasi kamera dan lensa. Bokeh butuh peta jarak fotonya (`ImageObj.depthSrc`); tanpa itu sisanya tetap jalan. */
export interface CameraParams {
  /** Kuat buram latar 0..100 */
  bokeh: number
  /** Bidang fokus 0 (jauh) .. 100 (dekat) */
  focus: number
  /** Tebal bidang yang tetap tajam 0..100 */
  range: number
  /** Cahaya latar menjadi bulatan terang 0..100 */
  highlight: number
  /** Bokeh lonjong khas lensa film 0..100 */
  oval: number
  denoise: number
  /** Negatif = lembutkan penajaman berlebihan bawaan HP */
  sharpen: number
  clarity: number
  dehaze: number
  /** Seimbangkan bagian gelap dan terang per daerah 0..100 */
  hdr: number
}

export interface GradeParams {
  input: InputProfile
  reference: GradeReference | null
  /** Seberapa jauh tiap komponen referensi dijiplak, 0..100 */
  match: { color: number; tone: number; split: number; /** 100 = peniruan sebaran warna 3D, 0 = statistik saja */ exact: number }
  /** Master Blend 0..100: campuran hasil akhir dengan foto asli */
  intensity: number
  skin: number
  adjust: GradeAdjust
  film: FilmParams
  hsl?: Partial<Record<Hue, HslShift>>
  wheels?: Partial<Wheels>
  /** Kurva terang: nilai keluaran untuk masukan 0, 25, 50, 75, 100 */
  curve?: number[]
  camera?: CameraParams
}

export interface GradePreset {
  id: string
  name: string
  config: GradeParams
  custom?: boolean
}

export const ZERO_ADJUST: GradeAdjust = {
  exposure: 0, contrast: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0, temperature: 0, tint: 0, saturation: 0, vibrance: 0, fade: 0,
}
export const NO_FILM: FilmParams = { stock: 'none', stockAmount: 100, grain: 0, grainSize: 30, halation: 0, bloom: 0, vignette: 0 }

export const newGrade = (): GradeParams => ({
  input: 'srgb', reference: null, match: { color: 100, tone: 100, split: 100, exact: 100 }, intensity: 100, skin: 0, adjust: { ...ZERO_ADJUST }, film: { ...NO_FILM },
})

export const NO_CAMERA: CameraParams = { bokeh: 0, focus: 80, range: 25, highlight: 40, oval: 0, denoise: 0, sharpen: 0, clarity: 0, dehaze: 0, hdr: 0 }
export const NO_WHEEL: Wheel = { hue: 40, amount: 0, light: 0 }
export const FLAT_CURVE = [0, 25, 50, 75, 100]

const cameraOff = (c?: CameraParams) => !c || (!c.bokeh && !c.denoise && !c.sharpen && !c.clarity && !c.dehaze && !c.hdr)
const colorOff = (c: GradeParams) => !Object.values(c.hsl ?? {}).some((h) => h.some(Boolean)) && !Object.values(c.wheels ?? {}).some((w) => w.amount || w.light) && (c.curve ?? FLAT_CURVE).every((v, i) => v === FLAT_CURVE[i])
const filmOff = (f: FilmParams) => (f.stock === 'none' || !f.stockAmount) && !f.grain && !f.halation && !f.bloom && !f.vignette
export const isNeutral = (c: GradeParams | null): boolean =>
  !c || c.intensity === 0 || (!c.reference && c.input === 'srgb' && filmOff(c.film) && cameraOff(c.camera) && colorOff(c) && Object.values(c.adjust).every((v) => v === 0))

/** Grading dari versi sebelumnya (field colorGradeConfig) diubah ke bentuk sekarang tanpa kehilangan nilainya. */
export function upgradeGrade(raw: unknown): GradeParams | null {
  if (!raw || typeof raw !== 'object') return null
  const g = raw as Partial<GradeParams> & { method?: string; preserveLuminance?: boolean; adjust?: Partial<GradeAdjust> & { vignette?: number; grain?: number } }
  const base = newGrade()
  const reference = g.reference ? { ...g.reference, stats: { ...g.reference.stats, mid: g.reference.stats.mid ?? [g.reference.stats.mean[1], g.reference.stats.mean[2]] } } : null
  if (g.match) return { ...base, ...g, reference, match: { ...base.match, ...g.match }, adjust: { ...base.adjust, ...g.adjust }, film: { ...base.film, ...g.film } } as GradeParams
  // Intensity lama hanya mengatur referensi; sekarang itu tugas `match`
  const k = g.intensity ?? 100, { vignette = 0, grain = 0, ...adjust } = g.adjust ?? {}
  return {
    ...base, reference, adjust: { ...base.adjust, ...adjust }, film: { ...base.film, vignette, grain },
    match: { color: k, tone: g.preserveLuminance ? 0 : k, split: g.method === 'reinhard' ? 0 : k, exact: 100 },
  }
}
