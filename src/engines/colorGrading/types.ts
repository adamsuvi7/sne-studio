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
}

export interface GradeReference {
  name: string
  stats: LabStats
  palette: string[]
}

export const INPUTS = ['srgb', 'flat', 'slog3', 'applelog', 'dlogm'] as const
export type InputProfile = (typeof INPUTS)[number]
export const STOCKS = ['none', 'warm', 'crisp', 'noir', 'matte'] as const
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

export interface GradeParams {
  input: InputProfile
  reference: GradeReference | null
  /** Seberapa jauh tiap komponen referensi dijiplak, 0..100 */
  match: { color: number; tone: number; split: number }
  /** Master Blend 0..100: campuran hasil akhir dengan foto asli */
  intensity: number
  skin: number
  adjust: GradeAdjust
  film: FilmParams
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
  input: 'srgb', reference: null, match: { color: 100, tone: 100, split: 100 }, intensity: 100, skin: 0, adjust: { ...ZERO_ADJUST }, film: { ...NO_FILM },
})

const filmOff = (f: FilmParams) => (f.stock === 'none' || !f.stockAmount) && !f.grain && !f.halation && !f.bloom && !f.vignette
export const isNeutral = (c: GradeParams | null): boolean =>
  !c || c.intensity === 0 || (!c.reference && c.input === 'srgb' && filmOff(c.film) && Object.values(c.adjust).every((v) => v === 0))

/** Grading dari versi sebelumnya (field colorGradeConfig) diubah ke bentuk sekarang tanpa kehilangan nilainya. */
export function upgradeGrade(raw: unknown): GradeParams | null {
  if (!raw || typeof raw !== 'object') return null
  const g = raw as Partial<GradeParams> & { method?: string; preserveLuminance?: boolean; adjust?: Partial<GradeAdjust> & { vignette?: number; grain?: number } }
  const base = newGrade()
  const reference = g.reference ? { ...g.reference, stats: { ...g.reference.stats, mid: g.reference.stats.mid ?? [g.reference.stats.mean[1], g.reference.stats.mean[2]] } } : null
  if (g.match) return { ...base, ...g, reference, adjust: { ...base.adjust, ...g.adjust }, film: { ...base.film, ...g.film } } as GradeParams
  // Intensity lama hanya mengatur referensi; sekarang itu tugas `match`
  const k = g.intensity ?? 100, { vignette = 0, grain = 0, ...adjust } = g.adjust ?? {}
  return {
    ...base, reference, adjust: { ...base.adjust, ...adjust }, film: { ...base.film, vignette, grain },
    match: { color: k, tone: g.preserveLuminance ? 0 : k, split: g.method === 'reinhard' ? 0 : k },
  }
}
