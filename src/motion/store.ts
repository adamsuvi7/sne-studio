import { create } from 'zustand'
import type { DesignDoc } from '../types'
import { renderPage } from '../export/render'
import { FrameGrader, statsOf } from '../engines/colorGrading/frameGrader'
import { FILM_LOOKS } from '../engines/colorGrading/films'
import { referenceFrom } from '../engines/colorGrading/gradeClient'
import { MOODS } from '../engines/colorGrading/presets'
import { newGrade, type GradeParams, type LabStats } from '../engines/colorGrading/types'
import { idb } from '../lib/idb'
import { encodeMp4, readAudio } from '../lib/media'
import { canvasBlob, uid } from '../lib/util'
import { useAssets } from '../stores/assetStore'
import { readLocal, viaMcp } from '../mcp/bridge'
import { Stage } from './engine'
import { parseScene, type Scene } from './scene'

export type RawScene = Record<string, unknown> & { objects?: Record<string, unknown>[] }
export interface MotionInfo { id: string; name: string; updatedAt: number }

interface MotionState {
  id: string | null
  /** Adegan seperti yang ditulis; `scene` = hasil periksanya */
  raw: RawScene | null
  scene: Scene | null
  list: MotionInfo[]
  past: RawScene[]
  future: RawScene[]
  sel: string | null
  t: number
  playing: boolean
  busy: string | null
  error: string | null
  set: (p: Partial<MotionState>) => void
}
export const useMotion = create<MotionState>((set) => ({ id: null, raw: null, scene: null, list: [], past: [], future: [], sel: null, t: 0, playing: false, busy: null, error: null, set }))
const st = () => useMotion.getState()

/** Kanvas yang dilihat pengguna: hasil 3D sesudah diberi warna. */
export const view = document.createElement('canvas')
const paper = view.getContext('2d')!
let stage: Stage | null = null
const getStage = () => (stage ??= new Stage(document.createElement('canvas')))
let grader: FrameGrader | null = null
let look: { config: GradeParams; stats: LabStats } | null = null

// ---- Berkas ----
/** Foto, video, model, dan suara yang disebut adegan. Berkas komputer disalin dulu ke browser supaya proyeknya tetap utuh. */
export async function fileOf(src: string): Promise<Blob> {
  if (src.startsWith('file:')) { const b = await idb.get<Blob>('kv', `motion-file:${src.slice(5).split('/')[0]}`); if (!b) throw new Error(`Berkas hilang dari penyimpanan: ${src}`); return b }
  if (src.startsWith('/samples/')) { const r = await fetch(src); if (!r.ok) throw new Error(`Foto contoh tidak ada: ${src}`); return r.blob() }
  await useAssets.getState().load()
  if (src.startsWith('asset:')) { const a = useAssets.getState().assets.find((x) => `asset:${x.id}` === src); if (!a) throw new Error(`Foto tidak ada: ${src}`); return a.blob }
  if (src.startsWith('design:')) {
    const [id, n = '1'] = src.slice(7).split('/'), doc = await idb.get<DesignDoc>('projects', id), page = doc?.pages[Number(n) - 1]
    if (!doc || !page) throw new Error(`Desain Studio tidak ada: ${src}`)
    return canvasBlob(await renderPage(doc, page, { scale: 1 }), 'image/png')
  }
  throw new Error(`Sumber tidak dikenal: ${src}. Pakai alamat berkas lengkap, asset:<id>, atau design:<id>/<halaman>.`)
}
export async function keepFile(f: File): Promise<string> { const id = uid(); await idb.put('kv', f, `motion-file:${id}`); return `file:${id}/${f.name.replace(/[/\\]/g, '-')}` }
const kept = new Map<string, Promise<string>>()
const isPath = (s: unknown): s is string => typeof s === 'string' && s !== '' && !/^(file:|asset:|design:|\/samples\/)/.test(s)
/** Ganti alamat berkas komputer di seluruh adegan dengan salinannya di browser. */
async function adopt(raw: RawScene): Promise<RawScene> {
  const out = structuredClone(raw)
  const take = async (o: Record<string, unknown> | undefined, k: string) => {
    const v = o?.[k]
    if (!o || !isPath(v)) return
    if (!viaMcp()) throw new Error(`Berkas "${v}" hanya bisa dibuka lewat MCP. Unggah lewat tombol di panel.`)
    if (!kept.has(v)) { const p = readLocal(v).then(keepFile); kept.set(v, p); void p.catch(() => kept.delete(v)) }
    o[k] = await kept.get(v)
  }
  for (const o of Array.isArray(out.objects) ? out.objects : []) await take(o, 'src')
  for (const o of Array.isArray(out.sounds) ? out.sounds as Record<string, unknown>[] : []) await take(o, 'src')
  if (out.background && typeof out.background === 'object') await take(out.background as Record<string, unknown>, 'image')
  const post = out.post as Record<string, unknown> | undefined
  if (typeof post?.look === 'string' && /[\\/]/.test(post.look)) await take(post, 'look')
  return out
}

// ---- Menggambar ----
const PREVIEW = 1000
const previewScale = (s: Scene) => Math.min(1, PREVIEW / Math.max(s.width, s.height))
async function shoot(s: Scene, t: number, samples: number, scale: number, out = paper): Promise<void> {
  const g = getStage(), w = Math.max(2, Math.round(s.width * scale)), h = Math.max(2, Math.round(s.height * scale)), at = Math.min(t, s.duration - 1e-4)
  g.resize(w, h)
  await g.prepare(at)
  g.render(at, samples)
  if (out.canvas.width !== w || out.canvas.height !== h) { out.canvas.width = w; out.canvas.height = h }
  const src = look ? (grader ??= new FrameGrader()).apply(g.canvas, w, h, look.stats, look.config, Math.round(at * s.fps)) : g.canvas
  out.drawImage(src, 0, 0)
}
async function lookFor(s: Scene): Promise<typeof look> {
  if (!s.post.look || !s.post.lookAmount) return null
  const key = s.post.look.toLowerCase(), found = [...MOODS, ...FILM_LOOKS].find((m) => m.id === key || m.name.toLowerCase() === key)
  let config: GradeParams
  if (found) config = structuredClone(found.config)
  else {
    const url = URL.createObjectURL(await fileOf(s.post.look).catch(() => { throw new Error(`post.look "${s.post.look}" tidak dikenal. Pakai id dari design_list what="looks", atau alamat foto referensi.`) }))
    config = { ...newGrade(), reference: await referenceFrom(url, 'Referensi') }
  }
  config.intensity = s.post.lookAmount
  look = null
  const frames: HTMLCanvasElement[] = []
  for (const p of [0.3, 0.6, 0.9]) { const c = document.createElement('canvas'); await shoot(s, s.duration * p, 1, 160 / Math.max(s.width, s.height), c.getContext('2d')!); frames.push(c) }
  return { config, stats: statsOf(frames) }
}

// Semua yang memakai mesin 3D berjalan bergiliran
let turn: Promise<unknown> = Promise.resolve()
const lock = <T>(fn: () => Promise<T>): Promise<T> => { const p = turn.then(fn); turn = p.catch(() => {}); return p }

/** Pasang adegan. Bila isinya salah atau berkasnya tidak terbaca, adegan lama tetap utuh. */
export const apply = (raw: RawScene, opt: { id?: string; history?: boolean; note?: (s: string) => void } = {}) => lock(async () => {
  const say = (busy: string | null) => { st().set({ busy }); if (busy) opt.note?.(busy) }
  try {
    say('Menyiapkan adegan')
    const own = await adopt(raw), scene = parseScene(own)
    await getStage().load(scene, fileOf, say)
    look = await lookFor(scene)
    const now = st(), same = !opt.id || opt.id === now.id
    now.set({
      raw: own, scene, error: null, id: opt.id ?? now.id ?? uid(), t: same ? Math.min(now.t, scene.duration) : 0, sel: scene.objects.some((o) => o.id === now.sel) ? now.sel : null,
      ...(!same ? { past: [], future: [] } : opt.history === false || !now.raw ? {} : { past: [...now.past.slice(-60), now.raw], future: [] }),
    })
    await shoot(scene, st().t, 1, previewScale(scene))
    await save()
    refine()
    return scene
  } catch (e) { st().set({ error: e instanceof Error ? e.message : String(e) }); throw e } finally { say(null) }
})
export function travel(dir: 'past' | 'future') {
  const s = st(), to = s[dir].at(-1)
  if (!to || !s.raw) return
  const other = dir === 'past' ? 'future' : 'past'
  s.set({ [dir]: s[dir].slice(0, -1), [other]: [...s[other], s.raw] } as Partial<MotionState>)
  void apply(to, { history: false }).catch(() => {})
}

let fine = 0
/** Sesudah berhenti sejenak, bingkai yang sama digambar ulang dengan mutu akhir. */
function refine() {
  clearTimeout(fine)
  fine = window.setTimeout(() => { if (!st().playing) void lock(async () => { const s = st(); if (s.scene && !s.playing) await shoot(s.scene, s.t, 12, previewScale(s.scene)) }) }, 260)
}
export const seek = (t: number) => { const { scene, set } = st(); if (!scene) return; set({ t: Math.max(0, Math.min(scene.duration, t)) }); void lock(async () => { if (st().scene === scene) await shoot(scene, st().t, 1, previewScale(scene)) }); refine() }

let sound: { ctx: AudioContext; node: AudioBufferSourceNode } | null = null
let mixed: { scene: Scene; buffer: AudioBuffer | null } | null = null
export async function mix(s: Scene): Promise<AudioBuffer | null> {
  if (mixed?.scene === s) return mixed.buffer
  let buffer: AudioBuffer | null = null
  if (s.sounds.length) {
    const ctx = new OfflineAudioContext(2, Math.ceil(s.duration * 48_000), 48_000)
    for (const a of s.sounds) {
      const data = await readAudio(await fileOf(a.src))
      if (!data) throw new Error(`Suara tidak bisa dibaca: ${a.src}`)
      const n = ctx.createBufferSource(), g = ctx.createGain(), len = Math.min(a.dur, data.duration - a.from, s.duration - a.at)
      if (len <= 0) continue
      n.buffer = data; n.connect(g).connect(ctx.destination)
      g.gain.setValueAtTime(a.fadeIn ? 0 : a.volume, a.at)
      if (a.fadeIn) g.gain.linearRampToValueAtTime(a.volume, a.at + Math.min(a.fadeIn, len))
      if (a.fadeOut) { g.gain.setValueAtTime(a.volume, Math.max(a.at + Math.min(a.fadeIn, len), a.at + len - a.fadeOut)); g.gain.linearRampToValueAtTime(0, a.at + len) }
      n.start(a.at, a.from, len)
    }
    buffer = await ctx.startRendering()
  }
  mixed = { scene: s, buffer }
  return buffer
}
export function pause() { sound?.node.stop(); void sound?.ctx.close(); sound = null; if (st().playing) { st().set({ playing: false }); refine() } }
export async function play() {
  const { scene, set } = st()
  if (!scene) return
  if (st().playing) return pause()
  if (st().t >= scene.duration - 0.05) set({ t: 0 })
  set({ playing: true })
  const audio = await mix(scene).catch((e: Error) => { set({ error: e.message }); return null }), t0 = st().t
  if (audio) { const ctx = new AudioContext(), node = ctx.createBufferSource(); node.buffer = audio; node.connect(ctx.destination); node.start(0, t0); sound = { ctx, node } }
  const w0 = performance.now()
  const tick = async () => {
    if (!st().playing || st().scene !== scene) return pause()
    const t = t0 + (performance.now() - w0) / 1000
    if (t >= scene.duration) { set({ t: scene.duration }); return pause() }
    set({ t })
    await lock(() => shoot(scene, t, 1, previewScale(scene) * 0.8))
    requestAnimationFrame(() => void tick())
  }
  void tick()
}

// ---- Hasil ----
export const QUALITY = { draft: 1, good: 8, best: 20 } as const
export type Quality = keyof typeof QUALITY
export const exportVideo = (opt: { quality?: Quality; scale?: number; from?: number; to?: number; signal?: AbortSignal; note?: (s: string) => void } = {}) => lock(async () => {
  const { scene: s, set } = st()
  if (!s) throw new Error('Belum ada adegan')
  pause()
  const c = document.createElement('canvas'), x = c.getContext('2d', { alpha: false })!, k = opt.scale ?? 1, from = Math.max(0, opt.from ?? 0), to = Math.min(s.duration, opt.to ?? s.duration), samples = QUALITY[opt.quality ?? 'good']
  c.width = Math.round((s.width * k) / 2) * 2; c.height = Math.round((s.height * k) / 2) * 2
  if (!(to > from)) throw new Error('Rentang waktu kosong')
  const frames = Math.max(1, Math.round((to - from) * s.fps)), full = document.createElement('canvas').getContext('2d')!, t0 = performance.now()
  try {
    let audio = await mix(s)
    if (audio && (from || to < s.duration)) { const ctx = new OfflineAudioContext(2, Math.ceil((to - from) * 48_000), 48_000), n = ctx.createBufferSource(); n.buffer = audio; n.connect(ctx.destination); n.start(0, from, to - from); audio = await ctx.startRendering() }
    return await encodeMp4({
      canvas: c, fps: s.fps, frames, audio, signal: opt.signal, bitrate: Math.round(Math.max(4e6, c.width * c.height * s.fps * 0.19)),
      draw: async (_, t) => { await shoot(s, from + t, samples, k, full); x.drawImage(full.canvas, 0, 0, c.width, c.height) },
      progress: (p) => { const left = ((performance.now() - t0) / 1000 / p) * (1 - p), m = `Merender ${Math.round(p * 100)}% dari ${frames} bingkai, sisa sekitar ${Math.ceil(left)} detik`; set({ busy: m }); opt.note?.(m) },
    })
  } finally { set({ busy: null }); refine() }
})
export const still = (t: number, samples = 12, scale = 1) => lock(async () => { const { scene } = st(); if (!scene) throw new Error('Belum ada adegan'); const c = document.createElement('canvas'); await shoot(scene, t, samples, scale, c.getContext('2d')!); refine(); return c })
export const pickAt = (x: number, y: number) => lock(async () => { st().set({ sel: await getStage().pick(x, y) }) })

// ---- Penyimpanan ----
async function save() {
  const { id, raw, scene, set } = st()
  if (!id || !raw || !scene) return
  const list = [{ id, name: scene.name, updatedAt: Date.now() }, ...((await idb.get<MotionInfo[]>('kv', 'motion-list')) ?? []).filter((x) => x.id !== id)]
  await idb.put('kv', raw, `motion:${id}`); await idb.put('kv', list, 'motion-list')
  set({ list })
  history.replaceState(null, '', `#/${id}`)
}
export async function openMotion(id: string, note?: (s: string) => void) { const raw = await idb.get<RawScene>('kv', `motion:${id}`); if (!raw) throw new Error(`Animasi tidak ada: ${id}`); return apply(raw, { id, note }) }
export async function removeMotion(id: string) {
  const raw = await idb.get<RawScene>('kv', `motion:${id}`), list = ((await idb.get<MotionInfo[]>('kv', 'motion-list')) ?? []).filter((x) => x.id !== id), others = await Promise.all(list.map((x) => idb.get<RawScene>('kv', `motion:${x.id}`)))
  // Berkas yang masih dipakai animasi lain (hasil duplikat) tetap disimpan
  const rest = JSON.stringify(others)
  for (const m of new Set(JSON.stringify(raw ?? {}).match(/file:[\w-]+/g) ?? [])) if (!rest.includes(m)) await idb.del('kv', `motion-${m}`)
  await idb.del('kv', `motion:${id}`); await idb.put('kv', list, 'motion-list')
  st().set({ list })
}
export const loadList = async () => st().set({ list: (await idb.get<MotionInfo[]>('kv', 'motion-list')) ?? [] })
