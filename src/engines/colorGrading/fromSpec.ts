import { clamp } from '../../lib/util'
import { HUES, INPUTS, newGrade, NO_CAMERA, NO_WHEEL, STOCKS, type GradeParams, type GradePreset, type GradeReference } from './types'

type Rec = Record<string, unknown>
/** Gabungkan angka dari luar ke `base`: hanya kunci yang dikenal, dibatasi ke rentangnya. */
function numbers<T extends object>(base: T, raw: unknown, lo: number, hi: number, what: string): T {
  if (raw === undefined) return base
  const out = { ...base } as Rec
  for (const [k, v] of Object.entries(raw as Rec)) {
    if (!(k in base)) throw new Error(`${what}.${k} tidak dikenal. Yang ada: ${Object.keys(base).join(', ')}`)
    out[k] = typeof v === 'number' ? clamp(v, lo, hi) : v
  }
  return out as T
}
/** Setelan warna dari keterangan singkat: look, foto acuan, dan penyesuaian. Dipakai alat MCP dan Cravto Video. */
export async function gradeFromSpec(prev: GradeParams | null, s: Rec, looks: GradePreset[], referenceOf: (src: unknown) => Promise<GradeReference>): Promise<GradeParams> {
  const lookOf = () => {
    const key = String(s.look).toLowerCase(), hit = looks.find((m) => m.id.toLowerCase() === key || m.name.toLowerCase() === key)
    if (!hit) throw new Error(`Look tidak dikenal: ${String(s.look)}. Lihat design_list what="looks".`)
    return structuredClone(hit.config)
  }
  let g = s.look !== undefined ? { ...lookOf(), camera: prev?.camera } : structuredClone(prev ?? newGrade())
  if (s.reference !== undefined) {
    const k = typeof s.strength === 'number' ? clamp(s.strength, 0, 100) : 100
    const reference = await referenceOf(s.reference)
    g = { ...g, reference, match: { color: k, tone: k, split: k, exact: 100 } }
  }
  g.adjust = numbers(g.adjust, s.adjust, -100, 100, 'adjust')
  g.film = numbers(g.film, s.film, 0, 100, 'film')
  if (!(STOCKS as readonly string[]).includes(g.film.stock)) throw new Error(`film.stock: ${STOCKS.join(', ')}`)
  if (s.camera) g.camera = numbers(g.camera ?? NO_CAMERA, s.camera, -100, 100, 'camera')
  if (s.hsl) {
    for (const k of Object.keys(s.hsl)) if (!(k in HUES)) throw new Error(`hsl.${k} tidak dikenal. Yang ada: ${Object.keys(HUES).join(', ')}`)
    g.hsl = { ...g.hsl, ...(s.hsl as GradeParams['hsl']) }
  }
  if (s.wheels) for (const [k, v] of Object.entries(s.wheels)) {
    if (!['shadow', 'mid', 'highlight'].includes(k)) throw new Error('wheels: shadow, mid, highlight')
    g.wheels = { ...g.wheels, [k]: { ...NO_WHEEL, ...(v as object) } }
  }
  if (s.curve) { if (!Array.isArray(s.curve) || s.curve.length !== 5) throw new Error('curve: lima angka 0..100'); g.curve = s.curve.map((v) => clamp(Number(v), 0, 100)) }
  if (s.input) { if (!(INPUTS as readonly string[]).includes(String(s.input))) throw new Error(`input: ${INPUTS.join(', ')}`); g.input = s.input as GradeParams['input'] }
  if (typeof s.intensity === 'number') g.intensity = clamp(s.intensity, 0, 100)
  if (typeof s.skin === 'number') g.skin = clamp(s.skin, 0, 100)
  return g
}
