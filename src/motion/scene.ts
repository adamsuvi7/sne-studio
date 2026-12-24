// Skema adegan Cravto 3D. Ditulis alat AI lewat MCP dan panel di halaman, jadi setiap nilai diperiksa di sini
// dan pesannya menyebut apa yang boleh dipakai. Satuan: 1 = kira-kira 1 meter, y ke atas, rotasi dalam derajat, waktu dalam detik.

export type Vec3 = [number, number, number]
export const EASES = ['linear', 'in', 'out', 'inOut', 'expo', 'back', 'elastic', 'bounce', 'step'] as const
export type Ease = (typeof EASES)[number]
export const TYPES = ['box', 'sphere', 'cylinder', 'cone', 'capsule', 'torus', 'knot', 'ring', 'plane', 'gem', 'star', 'heart', 'text', 'svg', 'image', 'video', 'phone', 'laptop', 'model', 'tube', 'lathe', 'particles', 'group'] as const
export type ObjType = (typeof TYPES)[number]
export const MATERIALS = ['clay', 'matte', 'plastic', 'glossy', 'metal', 'chrome', 'gold', 'glass', 'frosted', 'neon', 'holo', 'toon'] as const
export type MaterialName = (typeof MATERIALS)[number]
export const ENVS = ['studio', 'soft', 'sunset', 'night', 'none'] as const
export const INS = ['none', 'pop', 'rise', 'drop', 'fade', 'spin', 'left', 'right', 'zoom', 'flip'] as const
export type InKind = (typeof INS)[number]
export const LOOPS = ['none', 'spin', 'float', 'pulse', 'swing', 'orbit'] as const
export const DRIFTS = ['float', 'snow', 'rise', 'burst', 'orbit'] as const

export interface Material { type: MaterialName; color?: string; roughness?: number; metalness?: number; glow?: number }
export interface Key { t: number; pos?: Vec3; rot?: Vec3; scale?: Vec3; opacity?: number; color?: string; ease: Ease }
export interface InOut { type: InKind; at?: number; dur: number; ease?: Ease }
export interface Loop { type: (typeof LOOPS)[number]; speed: number; amount: number }
export interface Repeat { count: Vec3; gap: Vec3; circle?: number; stagger: number }

export interface Obj {
  id: string
  type: ObjType
  pos: Vec3
  rot: Vec3
  scale: Vec3
  color: string
  material: Material
  opacity: number
  shadow: boolean
  /** Tampil hanya di antara dua detik ini */
  from: number
  to: number
  parent?: string
  /** Selalu menghadap kamera */
  face?: boolean
  in?: InOut
  out?: InOut
  loop?: Loop
  keys: Key[]
  repeat?: Repeat
  // Ukuran bentuk
  size: Vec3
  radius: number
  depth: number
  tube: number
  points: number
  // Teks
  text: string
  font: string
  weight: number
  align: 'left' | 'center' | 'right'
  spacing: number
  lineHeight: number
  bevel: number
  /** Lebar akhir teks, svg, foto, atau model; 0 = ukuran alami */
  width: number
  by: 'all' | 'line' | 'word' | 'letter'
  stagger: number
  // Foto, video, model, svg
  src: string
  d: string
  curve: number
  start: number
  clip: string
  // Tabung dan partikel
  path: Vec3[]
  draw?: InOut
  count: number
  area: Vec3
  drift: (typeof DRIFTS)[number]
  speed: number
}
export interface CamKey { t: number; pos?: Vec3; look?: Vec3; fov?: number; roll?: number; ease: Ease; /** Langsung pindah, bukan bergerak */ cut?: boolean }
/** `sky` = cahaya dari seluruh langit di arah `pos`: celah dan kolong benda menggelap halus. `soft` = lebar lampu; makin lebar, tepi bayangannya makin kabur. */
export interface Light { type: 'sun' | 'spot' | 'point' | 'sky'; pos: Vec3; look: Vec3; color: string; intensity: number; shadow: boolean; angle: number; soft: number; from: number; to: number }
export interface Sound { src: string; at: number; from: number; dur: number; volume: number; fadeIn: number; fadeOut: number }
export interface Scene {
  name: string
  width: number
  height: number
  fps: number
  duration: number
  background: { from: string; to: string; image?: string }
  world: { env: (typeof ENVS)[number]; strength: number; exposure: number; fog?: { color: string; near: number; far: number } }
  floor: { y: number; color: string; mode: 'none' | 'shadow' | 'solid' | 'glossy' }
  camera: { fov: number; keys: CamKey[]; orbit?: { center: Vec3; radius: number; height: number; from: number; to: number }; shake: number; /** Kekuatan bokeh 0..100 */ blur: number; /** Titik atau id objek yang tajam */ focus?: Vec3 | string }
  lights: Light[]
  objects: Obj[]
  post: { bloom: number; vignette: number; grain: number; chroma: number; /** Buram gerak 0..100, 50 = rana 180 derajat */ motionBlur: number; look?: string; lookAmount: number }
  sounds: Sound[]
}

type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v)

class Reader {
  readonly path: string
  private readonly raw: Raw
  private readonly seen = new Set<string>()
  constructor(path: string, raw: unknown) {
    if (!isObj(raw)) throw new Error(`${path} harus objek`)
    this.path = path; this.raw = raw
  }
  get(k: string) { this.seen.add(k); return this.raw[k] }
  bad(k: string, why: string): never { throw new Error(`${this.path}.${k}: ${why}`) }
  num(k: string, def: number, lo: number, hi: number): number {
    const v = this.get(k)
    if (v === undefined) return def
    if (typeof v !== 'number' || !(v >= lo && v <= hi)) return this.bad(k, `angka ${lo} sampai ${hi}`)
    return v
  }
  opt(k: string, lo: number, hi: number): number | undefined { return this.get(k) === undefined ? undefined : this.num(k, 0, lo, hi) }
  str(k: string, def: string, max = 2000): string {
    const v = this.get(k)
    if (v === undefined) return def
    if (typeof v !== 'string' || v.length > max) return this.bad(k, `teks, paling panjang ${max} huruf`)
    return v
  }
  bool(k: string, def: boolean): boolean { const v = this.get(k); return v === undefined ? def : typeof v === 'boolean' ? v : this.bad(k, 'true atau false') }
  one<T extends string>(k: string, def: T, list: readonly T[]): T {
    const v = this.get(k)
    if (v === undefined) return def
    return list.includes(v as T) ? (v as T) : this.bad(k, `salah satu dari ${list.join(', ')}`)
  }
  color(k: string, def: string): string {
    const v = this.get(k)
    if (v === undefined) return def
    return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : this.bad(k, 'warna seperti "#FF8800"')
  }
  vec(k: string, def: Vec3, lim = 10_000): Vec3 {
    const v = this.get(k)
    if (v === undefined) return def
    return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Math.abs(n) <= lim) ? (v as Vec3) : this.bad(k, 'tiga angka [x, y, z]')
  }
  optVec(k: string): Vec3 | undefined { return this.get(k) === undefined ? undefined : this.vec(k, [0, 0, 0]) }
  /** Skala boleh satu angka */
  scale(k: string): Vec3 | undefined { const v = this.get(k); return v === undefined ? undefined : typeof v === 'number' && Math.abs(v) <= 1000 ? [v, v, v] : this.vec(k, [1, 1, 1], 1000) }
  list<T>(k: string, max: number, fn: (r: Reader, i: number) => T): T[] {
    const v = this.get(k)
    if (v === undefined) return []
    if (!Array.isArray(v) || v.length > max) return this.bad(k, `daftar berisi paling banyak ${max}`)
    return v.map((x, i) => { const r = new Reader(`${this.path}.${k}[${i}]`, x), out = fn(r, i); r.done(); return out })
  }
  sub<T>(k: string, fn: (r: Reader) => T): T | undefined {
    const v = this.get(k)
    if (v === undefined || v === null || v === false) return undefined
    const r = new Reader(`${this.path}.${k}`, v), out = fn(r)
    r.done()
    return out
  }
  /** Kunci salah ketik lebih baik ditolak daripada diam-diam diabaikan. */
  done() { const extra = Object.keys(this.raw).filter((k) => !this.seen.has(k)); if (extra.length) throw new Error(`${this.path}: "${extra.join('", "')}" tidak dikenal. Yang ada: ${[...this.seen].join(', ')}`) }
}

const inOut = (r: Reader): InOut => ({ type: r.one('type', 'pop', INS), at: r.opt('at', 0, 3600), dur: r.num('dur', 0.8, 0.01, 60), ease: r.get('ease') === undefined ? undefined : r.one('ease', 'out', EASES) })
const DEFAULT_COLOR = '#F4F4F5'

function material(r: Reader, color: string): Material {
  const v = r.get('material')
  if (v === undefined) return { type: 'plastic' }
  if (typeof v === 'string') return { type: r.one('material', 'plastic', MATERIALS) }
  const m = new Reader(`${r.path}.material`, v)
  const out: Material = { type: m.one('type', 'plastic', MATERIALS), color: m.color('color', color), roughness: m.opt('roughness', 0, 1), metalness: m.opt('metalness', 0, 1), glow: m.opt('glow', 0, 50) }
  m.done()
  return out
}

function object(r: Reader, i: number): Obj {
  const type = r.one('type', '' as ObjType, TYPES)
  if (!type) r.bad('type', TYPES.join(', '))
  const color = r.color('color', DEFAULT_COLOR), size = r.get('size')
  const o: Obj = {
    id: r.str('id', `${type}-${i + 1}`, 60), type, color, material: material(r, color),
    pos: r.vec('pos', [0, 0, 0]), rot: r.vec('rot', [0, 0, 0], 1e6), scale: r.scale('scale') ?? [1, 1, 1], opacity: r.num('opacity', 1, 0, 1), shadow: r.bool('shadow', true),
    from: r.num('from', 0, 0, 3600), to: r.num('to', 1e9, 0, 1e9), parent: r.get('parent') === undefined ? undefined : r.str('parent', '', 60), face: r.bool('face', false),
    in: r.sub('in', inOut), out: r.sub('out', inOut),
    loop: r.sub('loop', (l) => ({ type: l.one('type', 'float', LOOPS), speed: l.num('speed', 1, -50, 50), amount: l.num('amount', 1, 0, 100) })),
    keys: r.list('keys', 2000, (k) => ({ t: k.num('t', 0, 0, 3600), pos: k.optVec('pos'), rot: k.optVec('rot'), scale: k.scale('scale'), opacity: k.opt('opacity', 0, 1), color: k.get('color') === undefined ? undefined : k.color('color', color), ease: k.one('ease', 'inOut', EASES) })).sort((a, b) => a.t - b.t),
    repeat: r.sub('repeat', (p) => { const c = p.get('count'); return { count: typeof c === 'number' ? [c, 1, 1] as Vec3 : p.vec('count', [3, 1, 1], 200), gap: p.vec('gap', [1.2, 1.2, 1.2]), circle: p.opt('circle', 0, 1000), stagger: p.num('stagger', 0.05, 0, 10) } }),
    size: typeof size === 'number' ? [size, size, size] : type === 'text' ? [1, 1, 1] : r.vec('size', [1, 1, 1], 1000),
    radius: r.num('radius', type === 'box' ? 0.06 : type === 'image' || type === 'video' ? 0.08 : 0.5, 0, 1000), depth: r.num('depth', type === 'text' || type === 'svg' ? 0.2 : type === 'image' || type === 'video' ? 0.04 : 1, 0, 1000), tube: r.num('tube', 0.18, 0.001, 100), points: r.num('points', 5, 3, 60),
    text: r.str('text', 'Cravto', 600), font: r.str('font', 'Inter', 80), weight: r.num('weight', 800, 100, 900), align: r.one('align', 'center', ['left', 'center', 'right']), spacing: r.num('spacing', 0, -1, 5), lineHeight: r.num('lineHeight', 1.1, 0.3, 5), bevel: r.num('bevel', 0.02, 0, 0.3),
    width: r.num('width', 0, 0, 1000), by: r.one('by', 'all', ['all', 'line', 'word', 'letter']), stagger: r.num('stagger', 0.05, 0, 10),
    src: r.str('src', ''), d: r.str('d', '', 60_000), curve: r.num('curve', 0, -360, 360), start: r.num('start', 0, 0, 36_000), clip: r.str('clip', '', 200),
    path: (() => { const v = r.get('path'); if (v === undefined) return []; if (!Array.isArray(v) || v.length < 2 || v.length > 500 || !v.every((p) => Array.isArray(p) && p.length === 3 && p.every((n) => typeof n === 'number' && Math.abs(n) < 1e4))) return r.bad('path', 'minimal dua titik [[x,y,z], ...]'); return v as Vec3[] })(),
    draw: r.sub('draw', (x) => ({ type: 'none' as const, at: x.num('at', 0, 0, 3600), dur: x.num('dur', 2, 0.01, 600), ease: x.one('ease', 'inOut', EASES) })),
    count: Math.round(r.num('count', 200, 1, 5000)), area: r.vec('area', [6, 6, 6], 1000), drift: r.one('drift', 'float', DRIFTS), speed: r.num('speed', 1, -50, 50),
  }
  if (o.repeat) { o.repeat.count = o.repeat.count.map((n) => Math.max(1, Math.round(n))) as Vec3; if (o.repeat.count.reduce((a, b) => a * b, 1) > 400) r.bad('repeat', 'paling banyak 400 salinan; untuk lebih banyak pakai particles') }
  if (['image', 'video', 'model'].includes(type) && !o.src) r.bad('src', 'alamat berkas lengkap')
  if (type === 'svg' && !o.d && !o.src) r.bad('d', 'jalur SVG, atau src berkas .svg')
  if ((type === 'tube' || type === 'lathe') && !o.path.length) r.bad('path', 'minimal dua titik')
  return o
}

const LIGHTS: Light[] = [
  { type: 'spot', pos: [4, 6, 5], look: [0, 0, 0], color: '#FFF4E6', intensity: 3, shadow: true, angle: 40, soft: 0, from: 0, to: 1e9 },
  { type: 'sun', pos: [-5, 3, 2], look: [0, 0, 0], color: '#CFE3FF', intensity: 0.8, shadow: false, angle: 40, soft: 0, from: 0, to: 1e9 },
  { type: 'point', pos: [0, 3, -5], look: [0, 0, 0], color: '#FFFFFF', intensity: 2, shadow: false, angle: 40, soft: 0, from: 0, to: 1e9 },
]

export function parseScene(raw: unknown): Scene {
  const r = new Reader('scene', raw), bg = r.get('background')
  const plain = typeof bg === 'string' ? r.color('background', '#101014') : null
  const s: Scene = {
    name: r.str('name', 'Animasi 3D', 120), width: Math.round(r.num('width', 1080, 64, 3840) / 2) * 2, height: Math.round(r.num('height', 1920, 64, 3840) / 2) * 2, fps: Math.round(r.num('fps', 30, 1, 60)), duration: r.num('duration', 6, 0.1, 600),
    background: plain ? { from: plain, to: plain } : r.sub('background', (b) => ({ from: b.color('from', '#1B1B22'), to: b.color('to', '#0A0A0C'), image: b.get('image') === undefined ? undefined : b.str('image', '') })) ?? { from: '#1B1B22', to: '#0A0A0C' },
    world: r.sub('world', (w) => ({ env: w.one('env', 'studio', ENVS), strength: w.num('strength', 0.7, 0, 10), exposure: w.num('exposure', 1, 0.05, 10), fog: w.sub('fog', (f) => ({ color: f.color('color', '#0A0A0C'), near: f.num('near', 6, 0, 1e4), far: f.num('far', 24, 0.1, 1e4) })) })) ?? { env: 'studio', strength: 0.7, exposure: 1 },
    floor: r.sub('floor', (f) => ({ y: f.num('y', -1.5, -1e4, 1e4), color: f.color('color', '#1B1B22'), mode: f.one('mode', 'shadow', ['none', 'shadow', 'solid', 'glossy']) })) ?? { y: 0, color: '#000000', mode: 'none' },
    camera: r.sub('camera', (c) => ({
      fov: c.num('fov', 35, 5, 120),
      keys: c.list('keys', 200, (k) => ({ t: k.num('t', 0, 0, 3600), pos: k.optVec('pos'), look: k.optVec('look'), fov: k.opt('fov', 5, 120), roll: k.opt('roll', -3600, 3600), ease: k.one('ease', 'inOut', EASES), cut: k.bool('cut', false) })).sort((a, b) => a.t - b.t),
      orbit: c.sub('orbit', (o) => ({ center: o.vec('center', [0, 0, 0]), radius: o.num('radius', 8, 0.1, 1000), height: o.num('height', 1, -1000, 1000), from: o.num('from', -30, -1e5, 1e5), to: o.num('to', 30, -1e5, 1e5) })),
      shake: c.num('shake', 0, 0, 100), blur: c.num('blur', 0, 0, 100),
      focus: ((f) => (f === undefined ? undefined : typeof f === 'string' ? f : c.vec('focus', [0, 0, 0])))(c.get('focus')),
    })) ?? { fov: 35, keys: [], shake: 0, blur: 0 },
    lights: r.get('lights') === undefined ? LIGHTS : r.list('lights', 40, (l) => ({ type: l.one('type', 'spot', ['sun', 'spot', 'point', 'sky']), pos: l.vec('pos', [4, 6, 5]), look: l.vec('look', [0, 0, 0]), color: l.color('color', '#FFFFFF'), intensity: l.num('intensity', 2, 0, 1000), shadow: l.bool('shadow', false), angle: l.num('angle', 40, 1, 89), soft: l.num('soft', 0, 0, 100), from: l.num('from', 0, 0, 3600), to: l.num('to', 1e9, 0, 1e9) })),
    objects: r.list('objects', 500, object),
    post: r.sub('post', (p) => ({ bloom: p.num('bloom', 0, 0, 100), vignette: p.num('vignette', 0, 0, 100), grain: p.num('grain', 0, 0, 100), chroma: p.num('chroma', 0, 0, 100), motionBlur: p.num('motionBlur', 50, 0, 100), look: p.get('look') === undefined ? undefined : p.str('look', ''), lookAmount: p.num('lookAmount', 100, 0, 100) })) ?? { bloom: 12, vignette: 18, grain: 4, chroma: 0, motionBlur: 50, lookAmount: 100 },
    sounds: r.list('sounds', 20, (a) => ({ src: a.str('src', ''), at: a.num('at', 0, 0, 3600), from: a.num('from', 0, 0, 36_000), dur: a.num('dur', 1e9, 0.01, 1e9), volume: a.num('volume', 1, 0, 4), fadeIn: a.num('fadeIn', 0, 0, 60), fadeOut: a.num('fadeOut', 0, 0, 60) })),
  }
  r.done()
  const ids = new Set<string>()
  for (const o of s.objects) { if (ids.has(o.id)) throw new Error(`Dua objek memakai id "${o.id}"`); ids.add(o.id) }
  for (const o of s.objects) {
    const chain = new Set([o.id])
    for (let p = o.parent; p; p = s.objects.find((x) => x.id === p)?.parent) { if (!ids.has(p)) throw new Error(`Objek "${o.id}": parent "${p}" tidak ada`); if (chain.has(p)) throw new Error(`Objek "${o.id}": parent berputar`); chain.add(p) }
  }
  if (typeof s.camera.focus === 'string' && !ids.has(s.camera.focus)) throw new Error(`camera.focus: objek "${s.camera.focus}" tidak ada`)
  return s
}

// ---- Gerak: semuanya fungsi waktu murni, jadi pratinjau dan ekspor selalu sama ----
export function ease(kind: Ease, x: number): number {
  const p = Math.min(1, Math.max(0, x))
  switch (kind) {
    case 'linear': return p
    case 'in': return p ** 3
    case 'out': return 1 - (1 - p) ** 3
    case 'inOut': return p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2
    case 'expo': return p === 0 || p === 1 ? p : p < 0.5 ? 2 ** (20 * p - 10) / 2 : (2 - 2 ** (-20 * p + 10)) / 2
    case 'back': return 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2
    case 'elastic': return p === 0 || p === 1 ? p : 2 ** (-10 * p) * Math.sin((p * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1
    case 'bounce': { const n = 7.5625, d = 2.75; if (p < 1 / d) return n * p * p; if (p < 2 / d) return n * (p - 1.5 / d) ** 2 + 0.75; if (p < 2.5 / d) return n * (p - 2.25 / d) ** 2 + 0.9375; return n * (p - 2.625 / d) ** 2 + 0.984375 }
    case 'step': return p < 1 ? 0 : 1
  }
}
const mix = <T extends number | Vec3>(a: T, b: T, k: number): T => (typeof a === 'number' ? a + ((b as number) - a) * k : (a as Vec3).map((v, i) => v + ((b as Vec3)[i] - v) * k)) as T

/** Nilai satu properti pada waktu t. Sebelum kunci pertama dipakai `base`, kecuali kunci pertamanya di awal. */
export function track<K extends { t: number; ease: Ease; cut?: boolean }, T extends number | Vec3>(keys: K[], pick: (k: K) => T | undefined, base: T, t: number): T {
  let prev: T = base, at = 0
  for (const k of keys) {
    const v = pick(k)
    if (v === undefined) continue
    if (t >= k.t) { prev = v; at = k.t; continue }
    return k.cut ? prev : mix(prev, v, ease(k.ease, (t - at) / Math.max(1e-6, k.t - at)))
  }
  return prev
}
/** Pseudo-acak tetap: angka yang sama untuk nomor yang sama. */
export const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
