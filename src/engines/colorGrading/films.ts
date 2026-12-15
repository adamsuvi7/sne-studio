import { mood, preset } from './presets'
import type { FilmParams, GradeAdjust, GradeParams, GradePreset, LabStats } from './types'

/**
 * Look Film: warna yang terinspirasi film terkenal, berikut judul, tahun, dan sinematografernya
 * (seperti tren "cinema look" di Reels). Semuanya racikan Cravto dari mood sintetis, bukan LUT resmi
 * filmnya, dan tidak memakai cuplikan film apa pun.
 */
export interface FilmLook extends GradePreset {
  title: string
  year: number
  /** Sinematografer (Director of Photography) */
  dop: string
  /** Ciri warnanya, satu kalimat */
  note: string
}

function look(
  id: string, title: string, year: number, dop: string, note: string,
  stats: LabStats, adjust: Partial<GradeAdjust>, film: Partial<FilmParams>, extra: Partial<GradeParams> = {}, match = 80,
): FilmLook {
  const p = preset(`film-${id}`, title, stats, adjust, film, match)
  return { ...p, title, year, dop, note, config: { ...p.config, ...extra } }
}

export const FILM_LOOKS: FilmLook[] = [
  look('joker', 'Joker', 2019, 'Lawrence Sher', 'Bayangan hijau kusam, sorot kuning tembaga, kontras berat.',
    mood([36, -3, 10], [25, 8, 14], [-8, 2], [6, 22]), { contrast: 14, saturation: -8 }, { grain: 22, halation: 20, vignette: 20 },
    { wheels: { shadow: { hue: 170, amount: 30, light: -6 }, highlight: { hue: 70, amount: 28, light: 0 } } }),
  look('assassins-creed', "Assassin's Creed", 2016, 'Adam Arkapaw', 'Kabut biru dingin, warna pudar, cahaya lembut menyebar.',
    mood([40, -4, -12], [22, 5, 9], [-3, -14], [-3, -6]), { saturation: -25, contrast: 6, fade: 12 }, { bloom: 25, grain: 12 },
    { wheels: { shadow: { hue: 240, amount: 28, light: 0 }, highlight: { hue: 220, amount: 14, light: 0 } } }),
  look('dunkirk', 'Dunkirk', 2017, 'Hoyte van Hoytema', 'Abu kebiruan yang dingin dan sepi, seperti langit mendung.',
    mood([48, -4, -4], [22, 5, 8], [-5, -6], [-1, 3]), { saturation: -30, contrast: 8 }, { stock: 'crisp', stockAmount: 40, grain: 18 },
    { wheels: { shadow: { hue: 210, amount: 20, light: 0 } } }),
  look('grand-budapest', 'The Grand Budapest Hotel', 2014, 'Robert Yeoman', 'Pastel merah muda dan toska, terang dan manis.',
    mood([68, 10, 6], [17, 12, 13], [2, -8], [10, 10]), { fade: 14, vibrance: 10, contrast: -6 }, {},
    { wheels: { shadow: { hue: 200, amount: 18, light: 6 }, highlight: { hue: 20, amount: 22, light: 4 } } }),
  look('blade-runner-2049', 'Blade Runner 2049', 2017, 'Roger Deakins', 'Kabut oranye pekat, hampir satu warna.',
    mood([50, 14, 34], [20, 8, 12], [10, 22], [8, 38]), { contrast: 8, saturation: -6 }, { bloom: 30, halation: 20 },
    { wheels: { mid: { hue: 60, amount: 30, light: 0 } } }),
  look('mad-max', 'Mad Max: Fury Road', 2015, 'John Seale', 'Pasir oranye menyala melawan langit toska, kontras tajam.',
    mood([46, 10, 24], [27, 14, 24], [-10, -14], [12, 34]), { contrast: 24, vibrance: 22, saturation: 10 }, { grain: 10 }),
  look('matrix', 'The Matrix', 1999, 'Bill Pope', 'Semua bernuansa hijau monitor, dingin dan keras.',
    mood([38, -14, 8], [24, 8, 12], [-12, 4], [-8, 12]), { contrast: 14, saturation: -12 }, { grain: 12 },
    { hsl: { green: [-10, 20, 0] } }),
  look('amelie', 'Amélie', 2001, 'Bruno Delbonnel', 'Hijau zaitun dan merah hangat, seperti dongeng Paris.',
    mood([50, 4, 26], [22, 14, 16], [-10, 12], [8, 30]), { saturation: 14, contrast: 10 }, { vignette: 22, grain: 10 },
    { hsl: { red: [0, 25, 0], green: [10, 20, 0] } }),
  look('moonlight', 'Moonlight', 2016, 'James Laxton', 'Toska pekat dan magenta, kulit tetap kaya warna.',
    mood([42, 0, -6], [24, 14, 16], [-10, -16], [12, 8]), { vibrance: 20, contrast: 10 }, {},
    { skin: 30, wheels: { shadow: { hue: 215, amount: 30, light: 0 }, highlight: { hue: 340, amount: 16, light: 0 } } }),
  look('her', 'Her', 2013, 'Hoyte van Hoytema', 'Merah persik pastel, lembut dan hangat.',
    mood([64, 14, 18], [17, 8, 10], [8, 6], [10, 20]), { fade: 16, contrast: -8 }, { bloom: 22 },
    { hsl: { red: [0, 15, 5] } }),
  look('drive', 'Drive', 2011, 'Newton Thomas Sigel', 'Malam neon merah muda dan toska, sorot lampu berpendar.',
    mood([32, 16, -12], [24, 18, 20], [-6, -22], [22, 8]), { contrast: 12, vibrance: 14 }, { halation: 40, bloom: 25, grain: 14 }),
  look('la-la-land', 'La La Land', 2016, 'Linus Sandgren', 'Ungu senja, biru, dan kuning cerah yang jenuh.',
    mood([50, 10, -4], [24, 16, 24], [8, -24], [8, 22]), { vibrance: 28, saturation: 8 }, { bloom: 18, halation: 15 }),
  look('revenant', 'The Revenant', 2015, 'Emmanuel Lubezki', 'Cahaya alami yang dingin, biru abu, tajam.',
    mood([50, -3, -8], [24, 4, 7], [-3, -12], [-1, -2]), { saturation: -20, contrast: 6 }, { stock: 'crisp', stockAmount: 30 }),
  look('sicario', 'Sicario', 2015, 'Roger Deakins', 'Pasir pucat dan bayangan dalam, tegang.',
    mood([44, 4, 16], [26, 5, 10], [0, 4], [4, 20]), { saturation: -22, contrast: 16 }, { grain: 12, vignette: 12 }),
  look('dune', 'Dune', 2021, 'Greig Fraser', 'Krem gurun yang pudar dan berkabut.',
    mood([54, 4, 14], [20, 4, 8], [2, 6], [3, 16]), { saturation: -30, fade: 10, contrast: -4 }, { bloom: 15, grain: 10 }),
  look('the-batman', 'The Batman', 2022, 'Greig Fraser', 'Gelap pekat dengan merah tembaga dan sorot berpendar.',
    mood([26, 12, 14], [22, 10, 12], [4, 2], [14, 26]), { contrast: 14, exposure: -10 }, { halation: 45, grain: 22, vignette: 28 }),
  look('mood-for-love', 'In the Mood for Love', 2000, 'Christopher Doyle', 'Merah tua dan hijau pekat, hangat dan sendu.',
    mood([36, 14, 16], [24, 14, 15], [-4, 4], [14, 24]), { contrast: 12, saturation: 10 }, { stock: 'cine', stockAmount: 40, grain: 16, vignette: 24 },
    { hsl: { red: [0, 30, -5] } }),
  look('parasite', 'Parasite', 2019, 'Hong Kyung-pyo', 'Hijau kekuningan yang bersih dan tenang.',
    mood([50, -4, 10], [22, 6, 10], [-5, 2], [-2, 14]), { saturation: -12, contrast: 6 }, {}),
  look('se7en', 'Se7en', 1995, 'Darius Khondji', 'Suram, hijau kuning pucat, bayangan pekat.',
    mood([32, -3, 10], [24, 4, 8], [-4, 4], [0, 14]), { saturation: -30, contrast: 22 }, { grain: 24, vignette: 30 }),
  look('oppenheimer', 'Oppenheimer', 2023, 'Hoyte van Hoytema', 'Hangat dan kaya, butiran film terasa.',
    mood([46, 8, 18], [24, 8, 12], [2, 6], [8, 22]), { contrast: 10 }, { stock: 'warm', stockAmount: 50, grain: 20, halation: 12 }),
]

/** Look Film yang sedang terpasang (dicocokkan dari nama referensinya). */
export const filmLookOf = (g: GradeParams | null | undefined): FilmLook | undefined =>
  g?.reference ? FILM_LOOKS.find((f) => f.title === g.reference!.name) : undefined
