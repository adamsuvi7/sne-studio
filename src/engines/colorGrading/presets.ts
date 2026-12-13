import { labToHex, type Triple } from './lab'
import { NO_FILM, newGrade, ZERO_ADJUST, type FilmParams, type GradeAdjust, type GradePreset, type LabStats } from './types'

type AB = [number, number]
/** Statistik sintetis untuk mood bawaan: distribusi L* normal + tint per zona. */
function mood(mean: Triple, std: Triple, shadow: AB, highlight: AB): LabStats {
  const cdf = Array.from({ length: 101 }, (_, L) => 1 / (1 + Math.exp((-1.7 * (L - mean[0])) / std[0])))
  const lo = cdf[0], span = cdf[100] - lo
  return { mean, std, cdf: cdf.map((v) => (v - lo) / span), shadow, mid: [mean[1], mean[2]], highlight }
}
function preset(id: string, name: string, stats: LabStats, adjust: Partial<GradeAdjust> = {}, film: Partial<FilmParams> = {}, match = 85): GradePreset {
  const [a, b] = [stats.mean[1], stats.mean[2]]
  const palette = [
    labToHex([14, ...stats.shadow]), labToHex([32, (stats.shadow[0] + a) / 2 - stats.std[1], (stats.shadow[1] + b) / 2 - stats.std[2]]),
    labToHex([stats.mean[0], a, b]), labToHex([70, (stats.highlight[0] + a) / 2 + stats.std[1], (stats.highlight[1] + b) / 2 + stats.std[2]]), labToHex([91, ...stats.highlight]),
  ]
  return { id, name, config: { ...newGrade(), reference: { name, stats, palette }, match: { color: match, tone: match, split: match }, adjust: { ...ZERO_ADJUST, ...adjust }, film: { ...NO_FILM, ...film } } }
}

export const MOODS: GradePreset[] = [
  preset('teal-orange', 'Teal & Orange', mood([46, 3, 6], [24, 11, 18], [-9, -12], [7, 19])),
  preset('golden', 'Golden Hour', mood([58, 9, 27], [22, 9, 14], [7, 12], [6, 32])),
  preset('film', 'Film Pudar', mood([55, 2, 8], [17, 8, 11], [-3, 1], [3, 13]), { fade: 35 }, { grain: 22 }),
  preset('nordic', 'Nordic Dingin', mood([60, -2, -6], [21, 5, 8], [-1, -12], [-2, -2])),
  preset('forest', 'Rimba', mood([38, -8, 9], [19, 7, 11], [-7, 2], [-3, 15])),
  preset('pastel', 'Pastel Terang', mood([75, 6, 5], [14, 8, 9], [7, -4], [3, 7]), { fade: 12 }),
  preset('sepia', 'Sepia Tua', mood([48, 8, 20], [20, 3, 5], [8, 13], [5, 22]), { saturation: -35, fade: 18 }, { vignette: 30 }, 100),
  preset('neon', 'Malam Neon', mood([32, 14, -22], [23, 18, 20], [10, -28], [18, -4]), {}, { halation: 45, bloom: 20 }),
  preset('noir', 'Noir', mood([40, 0, 0], [28, 2, 2], [0, 0], [0, 0]), { saturation: -100, contrast: 25 }, { grain: 18, vignette: 25 }, 100),
  preset('clean', 'Putih Bersih', mood([72, 1, 3], [20, 9, 10], [0, -2], [0, 2]), { vibrance: 10 }, {}, 75),
]
