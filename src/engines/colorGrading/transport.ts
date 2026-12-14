import type { Triple } from './lab'

// Peniruan warna 3D: sebaran warna foto dipindahkan sampai berimpit dengan sebaran referensi (iterative distribution
// transfer), lalu perpindahannya dihaluskan menjadi peta yang berlaku untuk semua warna di LUT.

/** [L, a, b] berderet; jumlahnya selalu SAMPLES supaya dua foto bisa dipasangkan satu-satu. */
export const SAMPLES = 640

/** Wakil warna foto: diurutkan menurut terang lalu diambil satu per kelompok, jadi sebaran gelap-terangnya tepat. */
export function sampleLab(px: Triple[]): number[] {
  if (!px.length) return []
  const s = px.toSorted((p, q) => p[0] - q[0]), out: number[] = []
  for (let i = 0; i < SAMPLES; i++) {
    const v = Math.sin(i * 91.17 + 4.7) * 43758.5453, p = s[Math.min(s.length - 1, Math.floor(((i + v - Math.floor(v)) / SAMPLES) * s.length))]
    out.push(...p.map((c) => Math.round(c * 10) / 10))
  }
  return out
}

/** Tiga sumbu tegak lurus ke arah acak yang selalu sama untuk langkah ke-k. */
function basis(k: number): Triple[] {
  const r = (n: number) => { const v = Math.sin((k + 1) * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v) }
  const a = r(1) * 2 * Math.PI, b = Math.acos(2 * r(2) - 1), c = r(3) * 2 * Math.PI
  const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)]
  return [[ca * cb * cc - sa * sc, -ca * cb * sc - sa * cc, ca * sb], [sa * cb * cc + ca * sc, -sa * cb * sc + ca * cc, sa * sb], [-sb * cc, sb * sc, cb]]
}

/** Geser titik `x` sampai sebarannya sama dengan `ref`. */
export function transport(x: number[], ref: number[], steps = 24): Float64Array {
  const n = x.length / 3, y = Float64Array.from(x), idx = Array.from({ length: n }, (_, i) => i)
  for (let k = 0; k < steps; k++) {
    const move = new Float64Array(n * 3)
    for (const [u, v, w] of basis(k)) {
      const py = new Float64Array(n), pr = new Float64Array(n)
      for (let i = 0; i < n; i++) { py[i] = y[i * 3] * u + y[i * 3 + 1] * v + y[i * 3 + 2] * w; pr[i] = ref[i * 3] * u + ref[i * 3 + 1] * v + ref[i * 3 + 2] * w }
      pr.sort()
      idx.sort((i, j) => py[i] - py[j])
      idx.forEach((i, rank) => { const d = pr[rank] - py[i]; move[i * 3] += d * u; move[i * 3 + 1] += d * v; move[i * 3 + 2] += d * w })
    }
    for (let i = 0; i < y.length; i++) y[i] += move[i]
  }
  return y
}

/** Peta afin terbaik x -> y (kuadrat terkecil), ditarik ke identitas supaya warna yang jarang muncul tidak meledak. */
function affine(x: number[], y: Float64Array): (p: Triple) => Triple {
  const n = x.length / 3, mx = [0, 0, 0], my = [0, 0, 0]
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { mx[c] += x[i * 3 + c] / n; my[c] += y[i * 3 + c] / n }
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], ridge = 12
  for (let i = 0; i < n; i++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const d = (x[i * 3 + r] - mx[r]) / n
    A[r][c] += d * (x[i * 3 + c] - mx[c]); B[r][c] += d * (y[i * 3 + c] - my[c])
  }
  for (let r = 0; r < 3; r++) { A[r][r] += ridge; B[r][r] += ridge }
  // Balikkan A (3x3 simetris) dengan kofaktor
  const [[a, b, c], [d, e, f], [g, h, i]] = A, det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
  const inv = [[e * i - f * h, c * h - b * i, b * f - c * e], [f * g - d * i, a * i - c * g, c * d - a * f], [d * h - e * g, b * g - a * h, a * e - b * d]].map((r) => r.map((v) => v / det))
  const M = inv.map((r) => [0, 1, 2].map((k) => r[0] * B[0][k] + r[1] * B[1][k] + r[2] * B[2][k]))
  return (p) => [0, 1, 2].map((k) => my[k] + (p[0] - mx[0]) * M[0][k] + (p[1] - mx[1]) * M[1][k] + (p[2] - mx[2]) * M[2][k]) as Triple
}

const SIGMA = 6
/** Peta warna halus dari sebaran `src` ke sebaran `ref`, dihitung untuk setiap titik di `grid` (Lab berderet). */
export function transportGrid(grid: Float32Array, src: number[], ref: number[]): Float32Array {
  const base = affine(src, transport(src, ref)), rest = new Float64Array(src.length)
  const at = (L: number, a: number, b: number): Triple => {
    const to = base([L, a, b])
    let w = 0.35, d0 = 0, d1 = 0, d2 = 0 // bobot awal: jauh dari semua contoh, hanya peta afin yang dipakai
    for (let i = 0; i < src.length; i += 3) {
      const q = (L - src[i]) ** 2 + (a - src[i + 1]) ** 2 + (b - src[i + 2]) ** 2
      if (q > SIGMA * SIGMA * 12) continue
      const k = Math.exp(-q / (2 * SIGMA * SIGMA))
      w += k; d0 += k * rest[i]; d1 += k * rest[i + 1]; d2 += k * rest[i + 2]
    }
    return [to[0] + d0 / w, to[1] + d1 / w, to[2] + d2 / w]
  }
  // Penghalusan menyisakan selisih; sisanya dikoreksi beberapa kali sampai sebarannya berimpit
  for (let pass = 0; pass < 5; pass++) {
    const now: number[] = []
    for (let i = 0; i < src.length; i += 3) now.push(...at(src[i], src[i + 1], src[i + 2]))
    const want = transport(now, ref, 12)
    for (let i = 0; i < rest.length; i++) rest[i] += want[i] - now[i]
  }
  const out = new Float32Array(grid.length)
  for (let p = 0; p < grid.length; p += 3) out.set(at(grid[p], grid[p + 1], grid[p + 2]), p)
  return out
}

/** Jarak dua sebaran warna (sliced Wasserstein, satuan Lab). 0 = warnanya sama persis. */
export function colorDistance(x: ArrayLike<number>, ref: ArrayLike<number>): number {
  const n = x.length / 3
  let sum = 0, m = 0
  for (let k = 0; k < 12; k++) for (const [u, v, w] of basis(k + 100)) {
    const p = (s: ArrayLike<number>) => Float64Array.from({ length: n }, (_, i) => s[i * 3] * u + s[i * 3 + 1] * v + s[i * 3 + 2] * w).sort()
    const a = p(x), b = p(ref)
    for (let i = 0; i < n; i++) sum += Math.abs(a[i] - b[i])
    m += n
  }
  return sum / m
}
