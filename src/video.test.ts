import { expect, test } from 'vitest'
import { beatsOf, deal, GW, moveOf, shotsOf, shrink, type Small } from './video/analyze'

const H = 27
/** Gambar bertekstur tetap untuk tiap `seed`, bisa digeser dan diperbesar. */
function picture(seed: number, o: { zoom?: number; dx?: number; level?: number } = {}) {
  const px = new Uint8ClampedArray(GW * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < GW; x++) {
    const u = (x - GW / 2) / (o.zoom ?? 1) - (o.dx ?? 0), v = (y - H / 2) / (o.zoom ?? 1)
    const s = Math.sin(u * 0.31 * (1 + (seed % 3)) + seed * 2) + Math.cos(v * 0.43 + seed) + Math.sin((u + v) * 0.17 * seed)
    for (let c = 0; c < 3; c++) px[(y * GW + x) * 4 + c] = (110 + s * 34 + (((seed * 53 + c * 91) % 120) - 60)) * (o.level ?? 1)
    px[(y * GW + x) * 4 + 3] = 255
  }
  return px
}
const blend = (a: Uint8ClampedArray, b: Uint8ClampedArray, k: number) => a.map((v, i) => v * (1 - k) + b[i] * k)
const film = (frames: Uint8ClampedArray[]): Small[] => frames.map((f, i) => shrink(i / 24, f))
const hold = (seed: number, n: number) => Array.from({ length: n }, (_, i) => picture(seed, { dx: i * 0.02 }))

test('potongan keras ditemukan tepat di bingkainya', () => {
  const s = shotsOf(film([...hold(1, 24), ...hold(4, 12), ...hold(7, 36)]))
  expect(s.map((x) => Math.round(x.start * 24))).toEqual([0, 24, 36])
  expect(s.every((x) => x.join === 'cut')).toBe(true)
})
test('peralihan larut dikenali, kilatan bukan potongan', () => {
  const a = picture(1), b = picture(4), s = shotsOf(film([...hold(1, 24), ...Array.from({ length: 14 }, (_, i) => blend(a, b, (i + 1) / 15)), ...hold(4, 24)]))
  expect(s).toHaveLength(2)
  expect(s[1].join).toBe('fade')
  const white = new Uint8ClampedArray(GW * H * 4).fill(255)
  expect(shotsOf(film([...hold(1, 20), white, ...hold(1, 20)]))).toHaveLength(1)
})
test('kamera mendekat terbaca sebagai perbesaran', () => {
  const m = moveOf(shrink(0, picture(2)).luma, shrink(1, picture(2, { zoom: 1.16 })).luma)
  expect(m.zoom).toBeGreaterThan(0.07)
  expect(moveOf(shrink(0, picture(2)).luma, shrink(1, picture(2)).luma).zoom).toBe(0)
})
test('tempo 120 terbaca dari ketukan', () => {
  const rate = 8000, d = new Float32Array(rate * 8)
  for (let b = 0; b < 16; b++) for (let i = 0; i < 900; i++) d[b * rate * 0.5 + i] = Math.sin((i / rate) * 2 * Math.PI * 70) * Math.exp(-i / 200)
  const r = beatsOf(d, rate)
  expect(r.beats.length).toBeGreaterThanOrEqual(14)
  expect(Math.abs(r.bpm - 120)).toBeLessThanOrEqual(3)
})
test('klip dibagi bergiliran tanpa mengulang bagian', () => {
  const d = deal([1, 1, 1, 1], [{ dur: 2.5 }, { dur: 1.2 }])
  expect(d.map((x) => [x.clip, x.in])).toEqual([[0, 0], [1, 0], [0, 1], [1, 0]])
  expect(deal([3], [{ dur: 2 }])[0].dur).toBe(2)
})
