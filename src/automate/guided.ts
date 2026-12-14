/** Jumlah kotak (2r+1)² tiap titik, dibagi banyaknya titik; O(n) berapa pun radiusnya. */
function box(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length)
  for (let y = 0; y < h; y++) {
    let s = 0
    const o = y * w
    for (let x = -r; x < w; x++) {
      if (x + r < w) s += src[o + x + r]
      if (x - r - 1 >= 0) s -= src[o + x - r - 1]
      if (x >= 0) tmp[o + x] = s / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1)
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0
    for (let y = -r; y < h; y++) {
      if (y + r < h) s += tmp[(y + r) * w + x]
      if (y - r - 1 >= 0) s -= tmp[(y - r - 1) * w + x]
      if (y >= 0) out[y * w + x] = s / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1)
    }
  }
  return out
}

/**
 * Rapatkan peta ke tepi fotonya (guided filter, pemandu = terang foto RGBA). Untuk potongan, hanya pita tepi yang diubah
 * supaya bagian dalam subjek tetap padat; `smooth` (peta jarak) mengubah semuanya.
 */
export function guidedAlpha(rgba: Uint8ClampedArray, p: Float32Array, w: number, h: number, smooth = false): Float32Array {
  const n = w * h, side = Math.max(w, h), r = Math.max(2, Math.round(side / (smooth ? 120 : 260))), eps = smooth ? 1e-3 : 2e-4
  const I = new Float32Array(n), Ip = new Float32Array(n), II = new Float32Array(n)
  for (let i = 0; i < n; i++) { const v = (rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11) / 255; I[i] = v; II[i] = v * v; Ip[i] = v * p[i] }
  const mI = box(I, w, h, r), mp = box(p, w, h, r), mIp = box(Ip, w, h, r), mII = box(II, w, h, r)
  for (let i = 0; i < n; i++) { const a = (mIp[i] - mI[i] * mp[i]) / (mII[i] - mI[i] * mI[i] + eps); Ip[i] = a; II[i] = mp[i] - a * mI[i] }
  const a = box(Ip, w, h, r), b = box(II, w, h, r), out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const q = Math.min(1, Math.max(0, a[i] * I[i] + b[i]))
    if (smooth) { out[i] = q; continue }
    // mp dekat 0 atau 1 = jauh dari tepi: pakai jawaban model apa adanya
    const edge = Math.min(1, Math.min(mp[i], 1 - mp[i]) * 8), v = p[i] + (q - p[i]) * edge
    out[i] = Math.min(1, Math.max(0, (v - 0.04) / 0.92))
  }
  return out
}

/** Buang noda lepas di latar: pulau yang kecil atau yang modelnya sendiri ragu. Mengubah `a` langsung. */
export function dropSpecks(a: Float32Array, w: number, h: number): Float32Array {
  const id = new Int32Array(a.length), islands: { max: number; area: number }[] = [{ max: 1, area: 0 }], stack: number[] = []
  for (let s = 0; s < a.length; s++) {
    if (id[s] || a[s] < 0.06) continue
    const n = islands.length, it = { max: 0, area: 0 }
    islands.push(it); stack.push(s); id[s] = n
    while (stack.length) {
      const i = stack.pop()!, x = i % w
      it.area += a[i]; if (a[i] > it.max) it.max = a[i]
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !id[j] && a[j] >= 0.06) { id[j] = n; stack.push(j) }
    }
  }
  const big = islands.reduce((m, x) => Math.max(m, x.area), 0)
  for (let i = 0; i < a.length; i++) { const it = islands[id[i]]; if (!id[i] || it.max < 0.8 || it.area < big * 0.005) a[i] = 0 }
  return a
}
