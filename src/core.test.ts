import { describe, expect, it } from 'vitest'
import { applyGradeCpu, bakeLut, curveAt, decodeInput, LUT_SIZE, mixLab, toCube } from './engines/colorGrading/lut'
import { computeStats, extractPalette, hexToLab, labToHex, type Triple } from './engines/colorGrading/lab'
import { colorDistance } from './engines/colorGrading/transport'
import { INPUTS, isNeutral, newGrade, STOCKS, upgradeGrade, type GradeParams } from './engines/colorGrading/types'
import { FILM_LOOKS, filmLookOf } from './engines/colorGrading/films'
import { coverCrop, refitCrop } from './engine/crop'
import { makeDoc, makeImage, makePage, makeShape, makeText } from './engine/factory'
import { magicResize } from './engine/resize'
import { snapMove } from './engine/snapping'
import { wrapText } from './engine/textLayout'
import { buildPdf } from './export/pdf'
import { parseProject } from './export/project'
import { useDoc } from './stores/documentStore'

const FULL = { x: 0, y: 0, w: 1, h: 1 }
/** Foto uji: gradasi gelap-terang dengan tint tertentu */
function photo(tr: number, tg: number, tb: number, lo: number, hi: number, n = 64) {
  const d = new Uint8ClampedArray(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const v = lo + ((hi - lo) * (i % n)) / (n - 1) + ((i * 7) % 13)
    d.set([v * tr, v * tg, v * tb, 255], i * 4)
  }
  return d
}
const grade = (src: Uint8ClampedArray, cfg: GradeParams, n = 64) => {
  const out = new Uint8ClampedArray(src)
  applyGradeCpu(out, n, n, bakeLut(computeStats(src), cfg), cfg, FULL)
  return out
}

describe('color grading', () => {
  const cool = photo(0.7, 0.9, 1.1, 20, 200), warm = photo(1.2, 0.95, 0.6, 60, 160)
  const ref = { name: 'r', stats: computeStats(warm), palette: [] }

  it('Lab bolak-balik', () => {
    for (const h of ['#000000', '#FFFFFF', '#3366CC', '#E0A030']) expect(labToHex(hexToLab(h))).toBe(h)
    expect(hexToLab('#FF0000')[0]).toBeCloseTo(53.24, 1)
    expect(hexToLab('#FF0000')[1]).toBeCloseTo(80.09, 1)
  })
  it('config netral hampir tidak mengubah piksel', () => {
    const out = grade(cool, newGrade())
    expect(Math.max(...out.map((v, i) => Math.abs(v - cool[i])))).toBeLessThanOrEqual(2)
  })
  it.each([0, 100])('split tone %i: statistik pindah ke referensi', (split) => {
    const before = computeStats(cool), after = computeStats(grade(cool, { ...newGrade(), match: { color: 100, tone: 100, split, exact: 0 }, reference: ref }))
    for (const k of [0, 1, 2]) expect(Math.abs(after.mean[k] - ref.stats.mean[k])).toBeLessThan(Math.max(3, Math.abs(before.mean[k] - ref.stats.mean[k]) * 0.25))
  })
  it('intensity 0 = asli, 50 = di tengah', () => {
    expect(grade(cool, { ...newGrade(), reference: ref, intensity: 0 })).toEqual(cool)
    const b = (c: Uint8ClampedArray) => computeStats(c).mean[2]
    const half = b(grade(cool, { ...newGrade(), reference: ref, intensity: 50 }))
    expect(half).toBeGreaterThan(b(cool) + 5)
    expect(half).toBeLessThan(ref.stats.mean[2] - 5)
  })
  it('tonal 0 menjaga L*', () => {
    const out = computeStats(grade(cool, { ...newGrade(), reference: ref, match: { color: 100, tone: 0, split: 100, exact: 100 } }))
    expect(Math.abs(out.mean[0] - computeStats(cool).mean[0])).toBeLessThan(1.5)
  })
  it('penyesuaian bergerak ke arah yang benar', () => {
    const m = (adj: object) => computeStats(grade(cool, { ...newGrade(), adjust: { ...newGrade().adjust, ...adj } }))
    const b = computeStats(cool)
    expect(m({ exposure: 40 }).mean[0]).toBeGreaterThan(b.mean[0] + 5)
    expect(m({ temperature: 50 }).mean[2]).toBeGreaterThan(b.mean[2] + 5)
    expect(m({ contrast: 60 }).std[0]).toBeGreaterThan(b.std[0])
    expect(m({ contrast: -60 }).std[0]).toBeLessThan(b.std[0])
    expect(Math.abs(m({ saturation: -100 }).mean[2])).toBeLessThan(1)
  })
  it('vignette menggelapkan sudut, bukan tengah', () => {
    const d = new Uint8ClampedArray(64 * 64 * 4).fill(200)
    const g = newGrade()
    applyGradeCpu(d, 64, 64, bakeLut(computeStats(d), g), { ...g, film: { ...g.film, vignette: 100 } }, FULL)
    expect(d[(32 * 64 + 32) * 4]).toBeGreaterThan(195)
    expect(d[0]).toBeLessThan(80)
  })
  it('profil log: abu-abu 18% kembali ke 18% linear, hitam tetap gelap', () => {
    const grey = { slog3: 420 / 1023, applelog: 0.488, dlogm: 0.3988 }
    for (const [k, v] of Object.entries(grey)) {
      const p = k as (typeof INPUTS)[number]
      expect(decodeInput(p, v, v, v)[1]).toBeCloseTo(0.18, 1)
      expect(decodeInput(p, 0.05, 0.05, 0.05)[1]).toBeLessThan(0.02)
      expect(decodeInput(p, 1, 1, 1)[1]).toBeLessThanOrEqual(1)
    }
  })
  it('setiap film stock dan profil input menghasilkan LUT yang sah; noir tanpa warna', () => {
    const s = computeStats(cool)
    for (const stock of STOCKS) for (const input of INPUTS) {
      const lut = bakeLut(s, { ...newGrade(), input, film: { ...newGrade().film, stock } })
      expect(lut.every((v) => v >= 0 && v <= 1)).toBe(true)
      if (stock === 'noir') for (let i = 0; i < lut.length; i += 300) expect(Math.abs(lut[i] - lut[i + 2])).toBeLessThan(0.01)
    }
  })
  it('skin protection menahan pergeseran warna kulit, bukan warna lain', () => {
    const cell = (skin: number, r: number, g: number, b: number) => {
      const lut = bakeLut(computeStats(cool), { ...newGrade(), skin, adjust: { ...newGrade().adjust, tint: 100 } })
      return [...lut.slice((r + g * LUT_SIZE + b * LUT_SIZE ** 2) * 3)].slice(0, 3)
    }
    const move = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]))
    const face = [26, 19, 15].map((v) => v / 32), sky = [8, 14, 26].map((v) => v / 32)
    expect(move(cell(100, 26, 19, 15), face)).toBeLessThan(move(cell(0, 26, 19, 15), face) * 0.4)
    expect(move(cell(100, 8, 14, 26), sky)).toBeCloseTo(move(cell(0, 8, 14, 26), sky), 3)
  })
  it('.cube: urutan merah tercepat dan Master Blend ikut', () => {
    const rows = (k: number) => toCube(bakeLut(computeStats(cool), newGrade()), 'a"b', k).trim().split('\n')
    expect(rows(1)).toHaveLength(4 + LUT_SIZE ** 3)
    expect(rows(1)[0]).toBe('TITLE "ab"')
    expect(rows(0)[5]).toBe('0.031250 0.000000 0.000000')
    expect(rows(1)[5].split(' ').map(Number)[0]).toBeCloseTo(1 / 32, 1)
  })
  it('grading versi lama dibaca tanpa kehilangan nilai, dan aman diulang', () => {
    const old = { reference: ref, method: 'reinhard', intensity: 70, preserveLuminance: true, adjust: { exposure: 12, vignette: 30, grain: 5 } }
    const g = upgradeGrade(old)!
    expect(g).toMatchObject({ intensity: 100, match: { color: 70, tone: 0, split: 0 }, adjust: { exposure: 12, whites: 0 }, film: { vignette: 30, grain: 5 } })
    expect(upgradeGrade(g)).toEqual(g)
    expect(upgradeGrade(null)).toBeNull()
  })
  it('palet menemukan warna dominan', () => {
    const d = new Uint8ClampedArray(400 * 4)
    const cols = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255], [0, 0, 0]]
    for (let i = 0; i < 400; i++) d.set([...cols[i % 5], 255], i * 4)
    expect(extractPalette(d).sort()).toEqual(['#000000', '#0000FF', '#00FF00', '#FF0000', '#FFFFFF'])
  })
})

describe('engine', () => {
  it('snap ke tengah halaman dan jarak simetris', () => {
    expect(snapMove({ x: 447, y: 10, w: 100, h: 100 }, [], 1000, 1000, 6).dx).toBe(3)
    const g = snapMove({ x: 203, y: 400, w: 50, h: 50 }, [{ x: 0, y: 400, w: 100, h: 50 }, { x: 350, y: 400, w: 100, h: 50 }], 4000, 4000, 6)
    expect(g.dx).toBe(-3)
    expect(g.guides.some((x) => x.gap)).toBe(true)
  })
  it('wrap teks', () => {
    const m = (s: string) => s.length
    expect(wrapText('satu dua tiga', 8, m)).toEqual(['satu dua', 'tiga'])
    expect(wrapText('panjangsekali', 5, m)).toEqual(['panja', 'ngsek', 'ali'])
    expect(wrapText('', 5, m)).toEqual([''])
  })
  it('crop tidak membuat foto gepeng', () => {
    const o = makeImage('x', 3000, 2000, { width: 300, height: 200 })
    for (const [w, h] of [[150, 200], [300, 100], [600, 200], [100, 400]]) {
      const c = refitCrop(o, w, h)
      expect((c.w * 3000) / (c.h * 2000)).toBeCloseTo(w / h, 5)
      expect(c.x + c.w).toBeLessThanOrEqual(1.00001)
      expect(c.x).toBeGreaterThanOrEqual(0)
    }
    expect(coverCrop(100, 100, 2, 1)).toEqual({ x: 0, y: 0.25, w: 1, h: 0.5 })
  })
  it('magic resize: latar penuh tetap menutup, teks berskala dan di tengah', () => {
    const bg = makeShape('rect', { width: 1080, height: 1080 })
    const t = makeText({ x: 340, y: 500, width: 400, height: 80, fontSize: 60 })
    const r = magicResize(makeDoc('a', 1080, 1080, [makePage({ objects: [bg, t] })]), 1080, 1920)
    const [b2, t2] = r.pages[0].objects
    expect([b2.width, b2.height]).toEqual([1080, 1920])
    expect(t2.x + t2.width / 2).toBeCloseTo(540)
    expect(t2.y + t2.height / 2).toBeCloseTo(960)
  })
  it('undo/redo dan penggabungan slider', () => {
    const s = useDoc.getState
    s().open(makeDoc('a', 100, 100))
    s().edit((d) => { d.name = 'b' })
    for (const n of ['c', 'd', 'e']) s().edit((d) => { d.name = n }, 'nama')
    expect(s().past).toHaveLength(2)
    s().undo(); expect(s().doc!.name).toBe('b')
    s().undo(); expect(s().doc!.name).toBe('a')
    s().redo(); s().redo(); expect(s().doc!.name).toBe('e')
  })
})

describe('file', () => {
  it('PDF: tabel xref menunjuk objek yang benar', async () => {
    const j = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])
    const t = new TextDecoder('latin1').decode(await buildPdf([1, 2].map(() => ({ jpeg: j, pxW: 1, pxH: 1, ptW: 10, ptH: 10 })), 'Uji é').arrayBuffer())
    const start = Number(/startxref\n(\d+)/.exec(t)![1])
    expect(t.slice(start, start + 4)).toBe('xref')
    const rows = [...t.slice(start).matchAll(/(\d{10}) 00000 n/g)]
    expect(rows).toHaveLength(9)
    rows.forEach((m, i) => expect(t.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)).toBe(true))
  })
  it('menolak file proyek rusak atau bersumber foto luar', () => {
    const doc = makeDoc('a', 100, 100, [makePage({ objects: [makeImage('https://jahat.example/x.png', 1, 1)] })])
    const pack = (d: unknown) => JSON.stringify({ app: 'cravto-studio', version: 1, doc: d, assets: [] })
    expect(() => parseProject('{}')).toThrow()
    expect(() => parseProject(pack(doc))).toThrow(/sumber foto/)
    expect(() => parseProject(pack({ ...doc, width: 'x' }))).toThrow()
    expect(parseProject(pack(makeDoc('ok', 100, 100))).doc.name).toBe('ok')
  })
})

describe('peniruan warna 3D', () => {
  // Dua "foto" dengan sebaran warna yang bentuknya berbeda: rerata dan simpangan saja tidak cukup untuk menyamakannya
  const photo = (f: (t: number, s: number) => [number, number, number]) => { const px = new Uint8ClampedArray(64 * 64 * 4); for (let i = 0; i < 4096; i++) { const [r, g, b] = f((i % 64) / 63, Math.floor(i / 64) / 63); px.set([r, g, b, 255], i * 4) } return px }
  const a = photo((t, s) => [60 + 120 * t, 80 + 90 * s, 90 + 60 * t]), b = photo((t, s) => (s > 0.6 ? [235 - 40 * t, 150 + 30 * t, 70] : [20 + 60 * t, 45 + 50 * t, 60 + 70 * s]))
  const run = (exact: number) => {
    const cfg = { ...newGrade(), match: { color: 100, tone: 100, split: 100, exact }, reference: { name: 'r', stats: computeStats(b), palette: [] } }, out = a.slice()
    applyGradeCpu(out, 64, 64, bakeLut(computeStats(a), cfg), cfg, { x: 0, y: 0, w: 1, h: 1 })
    return colorDistance(computeStats(out).samples!, computeStats(b).samples!)
  }
  it('jauh lebih dekat ke referensi daripada penyamaan statistik', () => {
    const before = colorDistance(computeStats(a).samples!, computeStats(b).samples!), stats = run(0), exact = run(100)
    expect(exact).toBeLessThan(before * 0.25)
    expect(exact).toBeLessThan(stats * 0.6)
  })
})

describe('mixer warna', () => {
  it('HSL hanya menyentuh rona yang dipilih', () => {
    const red: Triple = [50, 60, 37], blue: Triple = [40, 0, -50], cfg = { hsl: { blue: [0, -100, 0] as [number, number, number] } }
    expect(Math.hypot(mixLab(blue, cfg)[1], mixLab(blue, cfg)[2])).toBeLessThan(8)
    mixLab(red, cfg).forEach((v, i) => expect(v).toBeCloseTo(red[i], 5))
  })
  it('kurva lurus tidak mengubah apa pun dan kurva apa pun tidak berbalik arah', () => {
    expect(curveAt([0, 25, 50, 75, 100], 37)).toBeCloseTo(37, 6)
    const v = Array.from({ length: 101 }, (_, i) => curveAt([0, 5, 50, 95, 100], i))
    expect(v.every((x, i) => !i || x >= v[i - 1] - 1e-9)).toBe(true)
  })
})

describe('Look Film', () => {
  it('tiap look punya id dan judul unik, label lengkap, dan benar-benar mengubah warna', () => {
    expect(new Set(FILM_LOOKS.map((f) => f.id)).size).toBe(FILM_LOOKS.length)
    expect(new Set(FILM_LOOKS.map((f) => f.title)).size).toBe(FILM_LOOKS.length)
    for (const f of FILM_LOOKS) {
      expect(f.dop.length).toBeGreaterThan(3)
      expect(f.year).toBeGreaterThan(1900)
      expect(isNeutral(f.config)).toBe(false)
      expect(filmLookOf(f.config)?.id).toBe(f.id)
      const lut = bakeLut(f.config.reference!.stats, f.config)
      expect(lut.every(Number.isFinite)).toBe(true)
    }
  })
})
