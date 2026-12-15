import { labToHex, type Triple } from './lab'
import { NO_FILM, newGrade, ZERO_ADJUST, type FilmParams, type GradeAdjust, type GradePreset, type LabStats } from './types'

type AB = [number, number]
/** Statistik sintetis untuk mood bawaan: distribusi L* normal + tint per zona. */
export function mood(mean: Triple, std: Triple, shadow: AB, highlight: AB): LabStats {
  const cdf = Array.from({ length: 101 }, (_, L) => 1 / (1 + Math.exp((-1.7 * (L - mean[0])) / std[0])))
  const lo = cdf[0], span = cdf[100] - lo
  return { mean, std, cdf: cdf.map((v) => (v - lo) / span), shadow, mid: [mean[1], mean[2]], highlight }
}
export function preset(id: string, name: string, stats: LabStats, adjust: Partial<GradeAdjust> = {}, film: Partial<FilmParams> = {}, match = 85): GradePreset {
  const [a, b] = [stats.mean[1], stats.mean[2]]
  const palette = [
    labToHex([14, ...stats.shadow]), labToHex([32, (stats.shadow[0] + a) / 2 - stats.std[1], (stats.shadow[1] + b) / 2 - stats.std[2]]),
    labToHex([stats.mean[0], a, b]), labToHex([70, (stats.highlight[0] + a) / 2 + stats.std[1], (stats.highlight[1] + b) / 2 + stats.std[2]]), labToHex([91, ...stats.highlight]),
  ]
  return { id, name, config: { ...newGrade(), reference: { name, stats, palette }, match: { color: match, tone: match, split: match, exact: 100 }, adjust: { ...ZERO_ADJUST, ...adjust }, film: { ...NO_FILM, ...film } } }
}

/** Mood berikut kelompoknya di panel. */
export type Mood = GradePreset & { group: string }
const group = (name: string, list: GradePreset[]): Mood[] => list.map((p) => ({ ...p, group: name }))

export const MOODS: Mood[] = [
  ...group('Sinema', [
    preset('teal-orange', 'Teal & Orange', mood([46, 3, 6], [24, 11, 18], [-9, -12], [7, 19])),
    preset('golden', 'Golden Hour', mood([58, 9, 27], [22, 9, 14], [7, 12], [6, 32])),
    preset('neon', 'Malam Neon', mood([32, 14, -22], [23, 18, 20], [10, -28], [18, -4]), {}, { halation: 45, bloom: 20 }),
    preset('blockbuster', 'Blockbuster', mood([40, 2, 4], [26, 12, 20], [-11, -16], [9, 24]), { contrast: 12 }, { halation: 15 }),
    preset('bleach', 'Bleach Bypass', mood([46, 1, 3], [29, 4, 7], [-2, -2], [1, 5]), { saturation: -30, contrast: 22 }, { grain: 15 }),
    preset('thriller', 'Thriller Hijau', mood([35, -8, 6], [24, 6, 11], [-9, 1], [-6, 14])),
    preset('moonlight', 'Cahaya Bulan', mood([30, -1, -16], [22, 7, 11], [2, -20], [-4, -8])),
    preset('desert', 'Gurun', mood([56, 11, 30], [22, 10, 13], [9, 16], [8, 30])),
    preset('noir', 'Noir', mood([40, 0, 0], [28, 2, 2], [0, 0], [0, 0]), { saturation: -100, contrast: 25 }, { grain: 18, vignette: 25 }, 100),
  ]),
  ...group('Alam', [
    preset('savana', 'Savana Hangat', mood([44, -1, 16], [25, 8, 14], [-5, 7], [-1, 17])),
    preset('kabut-emas', 'Kabut Emas', mood([47, 0, 6], [25, 5, 11], [-1, 3], [2, 4])),
    preset('puncak', 'Puncak Gelap', mood([31, 0, 8], [25, 6, 12], [0, 1], [3, 15]), { contrast: 6 }),
    preset('danau', 'Danau Toska', mood([47, -7, 2], [27, 7, 12], [-2, 2], [-7, -7])),
    preset('kebun-teh', 'Kebun Teh', mood([48, 0, 20], [23, 6, 13], [0, 14], [1, 10]), { fade: 10 }),
    preset('forest', 'Rimba', mood([38, -8, 9], [19, 7, 11], [-7, 2], [-3, 15])),
    preset('air-terjun', 'Air Terjun', mood([57, -6, 5], [21, 7, 10], [-7, 4], [-2, 0])),
    preset('lumut', 'Lumut', mood([41, -9, 13], [22, 7, 11], [-7, 5], [-4, 9])),
    preset('nordic', 'Nordic Dingin', mood([60, -2, -6], [21, 5, 8], [-1, -12], [-2, -2])),
    preset('tropis', 'Tropis', mood([60, -5, 0], [23, 12, 20], [-5, -6], [2, 12]), { vibrance: 18 }),
  ]),
  ...group('Film', [
    preset('film', 'Film Pudar', mood([55, 2, 8], [17, 8, 11], [-3, 1], [3, 13]), { fade: 35 }, { grain: 22 }),
    preset('portra', 'Portra Lembut', mood([58, 5, 12], [20, 8, 11], [1, 3], [4, 15]), {}, { stock: 'portra', stockAmount: 60, grain: 12 }),
    preset('gold', 'Gold 90-an', mood([55, 6, 22], [21, 10, 14], [2, 8], [4, 27]), { fade: 8 }, { stock: 'warm', stockAmount: 50, grain: 20 }),
    preset('superia', 'Superia Hijau', mood([54, -4, 7], [22, 10, 13], [-6, 0], [1, 10]), {}, { stock: 'crisp', stockAmount: 60, grain: 18 }),
    preset('cine800', 'Tungsten 800', mood([38, 2, -6], [24, 13, 18], [-5, -18], [12, 12]), {}, { stock: 'cine', stockAmount: 70, halation: 55, grain: 24 }),
    preset('instan', 'Foto Instan', mood([60, 3, 12], [17, 8, 11], [-4, 4], [4, 14]), {}, { stock: 'instant', stockAmount: 80, vignette: 22, grain: 12 }),
    preset('sepia', 'Sepia Tua', mood([48, 8, 20], [20, 3, 5], [8, 13], [5, 22]), { saturation: -35, fade: 18 }, { vignette: 30 }, 100),
    preset('perak', 'Perak Klasik', mood([48, 0, 1], [26, 2, 2], [0, 1], [0, 2]), { saturation: -100 }, { stock: 'silver', stockAmount: 100, grain: 26 }, 90),
  ]),
  ...group('Potret', [
    preset('kulit-madu', 'Kulit Madu', mood([56, 10, 18], [21, 8, 10], [5, 6], [6, 18]), {}, { bloom: 8 }),
    preset('pastel', 'Pastel Terang', mood([75, 6, 5], [14, 8, 9], [7, -4], [3, 7]), { fade: 12 }),
    preset('editorial', 'Editorial Matte', mood([52, 2, 5], [20, 6, 8], [0, -1], [2, 7]), { fade: 16 }),
    preset('peach', 'Peach Senja', mood([64, 13, 18], [18, 8, 10], [11, 4], [8, 18]), { fade: 8 }),
    preset('romantis', 'Cerita Berdua', mood([51, 2, 10], [26, 8, 17], [0, 5], [1, 8])),
    preset('studio', 'Studio Gelap', mood([30, 4, 8], [23, 8, 11], [1, 0], [6, 14]), { contrast: 8 }, { vignette: 18 }),
  ]),
  ...group('Modern', [
    preset('clean', 'Putih Bersih', mood([72, 1, 3], [20, 9, 10], [0, -2], [0, 2]), { vibrance: 10 }, {}, 75),
    preset('kuning-mentega', 'Kuning Mentega', mood([38, -6, 18], [29, 7, 18], [-1, 2], [-7, 24])),
    preset('kopi', 'Kopi Susu', mood([50, 7, 17], [22, 6, 8], [6, 10], [5, 17]), { fade: 10 }),
    preset('urban', 'Urban Abu', mood([45, 0, -1], [24, 6, 9], [-1, -5], [2, 5]), { saturation: -18, contrast: 10 }),
    preset('y2k', 'Y2K Flash', mood([62, 3, -4], [26, 13, 17], [6, -16], [-2, 3]), { contrast: 14, vibrance: 14 }, { bloom: 16 }),
    preset('lavender', 'Lavender', mood([58, 10, -12], [21, 9, 11], [12, -20], [7, -5]), { fade: 10 }),
  ]),
]
export const MOOD_GROUPS = [...new Set(MOODS.map((m) => m.group))]
