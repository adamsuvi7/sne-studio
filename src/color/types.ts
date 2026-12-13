/** Statistik CIE L*a*b* sebuah foto: cukup untuk memindahkan warnanya tanpa menyimpan fotonya. */
export interface LabStats {
  mean: [number, number, number]
  std: [number, number, number]
  /** Distribusi kumulatif L*, 101 titik (L = 0..100), nilai 0..1 */
  cdf: number[]
  /** Rata-rata [a, b] area gelap dan terang */
  shadow: [number, number]
  highlight: [number, number]
}

export interface GradeReference {
  name: string
  stats: LabStats
  palette: string[]
}

export interface GradeAdjust {
  exposure: number
  contrast: number
  highlights: number
  shadows: number
  temperature: number
  tint: number
  saturation: number
  vibrance: number
  fade: number
  vignette: number
  grain: number
}

export interface ColorGradeConfig {
  reference: GradeReference | null
  method: 'reinhard' | 'tonal'
  /** 0..100 */
  intensity: number
  preserveLuminance: boolean
  adjust: GradeAdjust
}

export interface GradePreset {
  id: string
  name: string
  config: ColorGradeConfig
  custom?: boolean
}

export const ZERO_ADJUST: GradeAdjust = {
  exposure: 0, contrast: 0, highlights: 0, shadows: 0, temperature: 0, tint: 0,
  saturation: 0, vibrance: 0, fade: 0, vignette: 0, grain: 0,
}

export const newGrade = (): ColorGradeConfig => ({
  reference: null, method: 'tonal', intensity: 100, preserveLuminance: false, adjust: { ...ZERO_ADJUST },
})

export const isNeutral = (c: ColorGradeConfig | null): boolean =>
  !c || ((!c.reference || c.intensity === 0) && Object.values(c.adjust).every((v) => v === 0))
