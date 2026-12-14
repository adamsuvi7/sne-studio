import { newGrade, NO_CAMERA, type CameraParams, type FilmParams, type GradeParams, type LabStats } from './types'

// Dari jepretan HP ke kamera profesional: setelan lensa + koreksi dasar yang dihitung dari fotonya sendiri.
export interface Lens { id: string; name: string; note: string; camera: Partial<CameraParams>; film?: Partial<FilmParams> }
export const LENSES: Lens[] = [
  { id: 'portrait', name: 'Portrait 85mm f/1.4', note: 'Subjek tajam, latar meleleh', camera: { bokeh: 72, range: 24, highlight: 55, denoise: 30, sharpen: 28, clarity: 10, hdr: 18 } },
  { id: 'fifty', name: 'Prime 50mm f/1.8', note: 'Bokeh alami serbaguna', camera: { bokeh: 48, range: 30, highlight: 40, denoise: 25, sharpen: 32, clarity: 16, hdr: 20 } },
  { id: 'street', name: 'Street 35mm f/2', note: 'Cerita dan latar tetap terbaca', camera: { bokeh: 24, range: 42, highlight: 25, denoise: 20, sharpen: 38, clarity: 26, hdr: 24 } },
  { id: 'landscape', name: 'Landscape 24mm f/8', note: 'Tajam dari depan sampai gunung', camera: { denoise: 20, sharpen: 48, clarity: 36, dehaze: 28, hdr: 38 } },
  { id: 'cinema', name: 'Cinema Anamorphic', note: 'Bokeh lonjong dan cahaya menyebar', camera: { bokeh: 58, range: 28, highlight: 75, oval: 75, denoise: 25, sharpen: 12, clarity: 8, hdr: 22 }, film: { stock: 'cine', stockAmount: 55, halation: 24, bloom: 14, grain: 8, grainSize: 30 } },
  { id: 'medium', name: 'Medium Format', note: 'Halus, tonal kaya', camera: { bokeh: 40, range: 34, highlight: 30, denoise: 45, sharpen: 18, clarity: 20, hdr: 30 }, film: { stock: 'portra', stockAmount: 45 } },
  { id: 'macro', name: 'Macro 100mm f/2.8', note: 'Bidang fokus sangat tipis', camera: { bokeh: 86, range: 8, highlight: 50, denoise: 30, sharpen: 45, clarity: 18, hdr: 12 } },
]

const lim = (v: number, m: number) => Math.round(Math.max(-m, Math.min(m, v)))
/** Koreksi yang biasa dikerjakan fotografer lebih dulu: pencahayaan, kontras, dan white balance. */
export function autoAdjust(s: LabStats): Partial<GradeParams['adjust']> {
  // Bagian netral ada di ujung gelap dan terang; rerata seluruh foto ikut terseret warna bendanya
  const a = (s.shadow[0] + s.highlight[0]) / 2, b = (s.shadow[1] + s.highlight[1]) / 2, at = (q: number) => Math.max(0, s.cdf.findIndex((v) => v >= q))
  return {
    exposure: lim((52 - s.mean[0]) * 0.7, 28), contrast: lim((24 - s.std[0]) * 1.4, 24), temperature: lim(-(b - 3) * 0.9, 22), tint: lim(-a * 0.8, 14),
    whites: lim((95 - at(0.99)) * 0.8, 24), blacks: lim((5 - at(0.01)) * 0.9, 20), vibrance: 12,
  }
}

/** Pasang lensa di atas grading yang sudah ada; warna dan referensinya tidak disentuh. */
export function withLens(g: GradeParams | null, lens: Lens, focus: number, stats: LabStats): GradeParams {
  const b = g ?? newGrade(), fresh = !g?.camera && Object.values(b.adjust).every((v) => v === 0) && !b.reference
  return { ...b, camera: { ...NO_CAMERA, ...lens.camera, focus }, film: { ...b.film, ...lens.film }, adjust: fresh ? { ...b.adjust, ...autoAdjust(stats) } : b.adjust }
}
