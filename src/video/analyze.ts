// Membaca gaya sebuah video: potongan, peralihan, gerak kamera, dan ketukan musiknya.
// Semuanya bekerja pada bingkai kecil (terang per piksel) dan suara satu kanal, jadi bisa dites tanpa browser.

export interface Small { t: number; luma: Float32Array; hist: Float32Array }
export type Join = 'cut' | 'fade' | 'black' | 'white'
export interface Move { zoom: number; x: number; y: number }
export interface Shot { start: number; end: number; join: Join; joinDur: number; energy: number; move: Move }

export const GW = 48
/** Ringkas satu bingkai RGBA lebar GW: terang tiap piksel dan sebaran warnanya. */
export function shrink(t: number, rgba: ArrayLike<number>): Small {
  const n = rgba.length / 4, luma = new Float32Array(n), hist = new Float32Array(125)
  for (let i = 0; i < n; i++) {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2]
    luma[i] = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    hist[Math.min(4, Math.floor(r / 51.2)) * 25 + Math.min(4, Math.floor(g / 51.2)) * 5 + Math.min(4, Math.floor(b / 51.2))] += 1 / n
  }
  return { t, luma, hist }
}
const pixels = (a: Float32Array, b: Float32Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length }
/** Beda dua bingkai 0..1: susunan gambar dan warnanya sama-sama dihitung. */
export function differ(a: Small, b: Small): number { let h = 0; for (let i = 0; i < a.hist.length; i++) h += Math.abs(a.hist[i] - b.hist[i]); return h / 4 + Math.min(1, pixels(a.luma, b.luma) * 3) / 2 }
const mean = (a: ArrayLike<number>) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : 0 }
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0

/** Gerak kamera dari bingkai a ke b: perbesaran dan geseran (pecahan lebar/tinggi) yang paling cocok; 0 bila tidak jelas. */
export function moveOf(a: Float32Array, b: Float32Array, w = GW): Move {
  const h = a.length / w, score = (z: number, dx: number, dy: number) => {
    let s = 0, n = 0
    for (let y = 2; y < h - 2; y += 2) for (let x = 2; x < w - 2; x += 2) {
      const u = Math.round((x - w / 2) / z + w / 2 - dx), v = Math.round((y - h / 2) / z + h / 2 - dy)
      if (u < 0 || v < 0 || u >= w || v >= h) continue
      s += Math.abs(b[y * w + x] - a[v * w + u]); n++
    }
    return n > ((w * h) / 4) * 0.4 ? s / n : 1
  }
  const still = score(1, 0, 0)
  let best = { s: still, z: 1, x: 0, y: 0 }
  for (const z of [0.8, 0.86, 0.92, 1, 1.08, 1.16, 1.25]) for (let x = -8; x <= 8; x += 2) for (let y = -8; y <= 8; y += 2) { const s = score(z, x, y); if (s < best.s) best = { s, z, x, y } }
  return still > 0.012 && best.s < still * 0.62 ? { zoom: best.z - 1, x: best.x / w, y: best.y / h } : { zoom: 0, x: 0, y: 0 }
}

export function shotsOf(f: Small[]): Shot[] {
  if (f.length < 2) return f.length ? [{ start: 0, end: f[0].t, join: 'cut', joinDur: 0, energy: 0, move: { zoom: 0, x: 0, y: 0 } }] : []
  const step = (f.at(-1)!.t - f[0].t) / (f.length - 1), n = f.length, d = new Float32Array(n), win = Math.max(3, Math.round(0.5 / step))
  for (let i = 1; i < n; i++) d[i] = differ(f[i - 1], f[i])
  const cuts: { i: number; join: Join; dur: number }[] = []
  for (let i = 1; i < n; i++) {
    const around = [...d.slice(Math.max(1, i - win), i), ...d.slice(i + 1, i + 1 + win)], usual = median(around)
    if (d[i] < 0.16 || d[i] < usual * 3.2 + 0.05 || d[i] < d[i - 1] || d[i] < (d[i + 1] ?? 0)) continue
    // Kilatan: gambarnya kembali seperti semula sesudah beberapa bingkai
    const back = Math.min(n - 1, i + Math.max(2, Math.round(0.12 / step)))
    if (differ(f[i - 1], f[back]) < d[i] * 0.35) continue
    if (cuts.length && (i - cuts.at(-1)!.i) * step < 0.12) continue
    cuts.push({ i, join: 'cut', dur: 0 })
  }
  // Larut: di tengah jendela, gambarnya mirip campuran kedua ujungnya
  const span = Math.max(4, Math.round(0.6 / step)), half = span >> 1
  for (let i = half; i + half < n; i++) {
    const a = f[i - half], b = f[i + half], c = f[i], apart = pixels(a.luma, b.luma)
    if (apart < 0.09 || differ(a, b) < 0.2 || cuts.some((k) => Math.abs(k.i - i) <= half + 1)) continue
    let blend = 0
    for (let j = 0; j < c.luma.length; j++) blend += Math.abs(c.luma[j] - (a.luma[j] + b.luma[j]) / 2)
    blend /= c.luma.length
    if (blend < apart * 0.24 && moveOf(a.luma, b.luma).zoom === 0) { cuts.push({ i, join: 'fade', dur: Math.min(1.2, span * step) }); i += span }
  }
  cuts.sort((a, b) => a.i - b.i)
  // Lewat hitam atau putih
  for (const c of cuts) { const near = f.slice(Math.max(0, c.i - half), c.i + half + 1).map((x) => mean(x.luma)); if (Math.min(...near) < 0.035) { c.join = 'black'; c.dur = Math.max(c.dur, 0.5) } else if (Math.max(...near) > 0.93) { c.join = 'white'; c.dur = Math.max(c.dur, 0.35) } }
  const edges = cuts.filter((c, k) => !k || (c.i - cuts[k - 1].i) * step >= 0.12), out: Shot[] = []
  for (let k = 0; k <= edges.length; k++) {
    const from = k ? edges[k - 1].i : 0, to = k < edges.length ? edges[k].i : n, len = to - from, a = f[Math.min(n - 1, from + Math.floor(len * 0.2))], b = f[Math.min(n - 1, from + Math.floor(len * 0.8))]
    out.push({ start: k ? f[from].t : 0, end: k < edges.length ? f[to].t : f[n - 1].t + step, join: k ? edges[k - 1].join : 'cut', joinDur: k ? edges[k - 1].dur : 0, energy: mean(d.slice(from + 1, to)), move: len * step > 0.3 ? moveOf(a.luma, b.luma) : { zoom: 0, x: 0, y: 0 } })
  }
  return out
}

/** Ketukan (detik) dan tempo dari suara satu kanal. */
export function beatsOf(d: Float32Array, rate: number): { beats: number[]; bpm: number } {
  const hop = Math.round(rate / 100), n = Math.floor(d.length / hop), env = new Float32Array(n)
  let low = 0
  const k = Math.min(1, (2 * Math.PI * 160) / rate) // tendangan drum ada di bawah 160 Hz
  for (let i = 0; i < n; i++) { let e = 0, h = 0; for (let j = i * hop; j < (i + 1) * hop; j++) { low += k * (d[j] - low); e += low * low; h += d[j] * d[j] } env[i] = Math.log1p(60 * Math.sqrt(e / hop)) + 0.5 * Math.log1p(20 * Math.sqrt(h / hop)) }
  const flux = new Float32Array(n)
  for (let i = 1; i < n; i++) flux[i] = Math.max(0, env[i] - env[i - 1])
  const beats: number[] = []
  for (let i = 1; i < n - 1; i++) { const near = flux.slice(Math.max(0, i - 50), i + 50); if (flux[i] > mean(near) * 2.4 + 0.02 && flux[i] >= flux[i - 1] && flux[i] > flux[i + 1] && (!beats.length || i / 100 - beats.at(-1)! > 0.2)) beats.push(i / 100) }
  // Tempo: jarak yang paling sering berulang di selubung suaranya
  let best = 0, bpm = 0
  for (let lag = 30; lag <= 100 && lag < n / 2; lag++) { let s = 0; for (let i = 0; i + lag * 2 < n; i++) s += flux[i] * (flux[i + lag] + 0.5 * flux[i + lag * 2]); s *= 1 - Math.abs(Math.log2(lag / 50)) * 0.25; if (s > best) { best = s; bpm = 6000 / lag } }
  return { beats, bpm: beats.length > 3 ? Math.round(bpm) : 0 }
}

/** Bagian klip yang dipakai untuk tiap potongan: bergiliran, tidak mengulang bagian yang sama selama masih ada sisa. */
export function deal(shots: number[], clips: { dur: number; start?: number }[]): { clip: number; in: number; dur: number }[] {
  const at = clips.map((c) => c.start ?? 0), out: { clip: number; in: number; dur: number }[] = []
  let turn = 0
  for (const want of shots) {
    const order = clips.map((_, i) => (turn + i) % clips.length), fits = order.find((i) => clips[i].dur - at[i] >= want - 1e-3) ?? order.find((i) => clips[i].dur >= want)
    const i = fits ?? order.reduce((a, b) => (clips[b].dur > clips[a].dur ? b : a))
    if (clips[i].dur - at[i] < want - 1e-3) at[i] = 0
    out.push({ clip: i, in: at[i], dur: Math.min(want, clips[i].dur) })
    at[i] += want; turn = i + 1
  }
  return out
}
