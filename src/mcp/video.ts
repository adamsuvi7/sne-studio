import { gradeFromSpec } from '../engines/colorGrading/fromSpec'
import { clamp, uid } from '../lib/util'
import { build, describe, gradeOf, looks, referenceOf, setGrade } from '../video/kit'
import { readReference, type Reference } from '../video/reference'
import type { Clip, ClipKey, Media } from '../video/types'
import { connect, look, readLocal, type Handler, type Note } from './bridge'

type Rec = Record<string, unknown>
const V = () => window.SNEVideo
const need = <T>(v: T | undefined | null | false, why: string): T => { if (v === undefined || v === null || v === false) throw new Error(why); return v }

const imported = new Map<string, Promise<Media>>()
async function mediaOf(src: unknown, kind?: 'audio'): Promise<Media> {
  if (typeof src !== 'string') throw new Error('src harus alamat berkas lengkap atau id media')
  const own = V().media.get(src)
  if (own) return own
  const file = await readLocal(src), key = `${src}|${file.size}|${kind ?? ''}`
  let p = imported.get(key)
  if (p) { const m = await p; if (V().media.has(m.id)) return m }
  p = V().importFile(file, kind).then((m) => need(m, `Berkas tidak bisa dibuka: ${src}`))
  imported.set(key, p)
  void p.catch(() => imported.delete(key))
  const m = await p
  V().renderMediaBin()
  return m
}

const names = (l: [string, string, ...unknown[]][]) => l.map((x) => x[0])
/** Pasang properti klip: hanya yang dikenal, dengan jenis nilai yang benar. */
function setProps(c: Clip, props: Rec) {
  const K = V().catalog, lists: Record<string, string[]> = { look: names(K.LOOKS), fx: names(K.EFFECTS), trans: names(K.TRANSITIONS), animIn: names(K.ANIM_IN), animOut: names(K.ANIM_OUT), loop: names(K.ANIM_LOOP), voice: names(K.VOICES), blend: names(K.BLENDS), fit: ['cover', 'contain', 'none'], align: ['left', 'center', 'right'] }
  const base = c.type === 'text' ? V().newTextClip(0) : V().newClip(c.type, null, null, 0, 1)
  for (const [k, v] of Object.entries(props)) {
    if (['id', 'type', 'mediaId', 'track'].includes(k)) throw new Error(`${k} tidak bisa diubah`)
    if (k === 'keys') { c.keys = keysOf(v); delete c.kb; if (!c.keys.length) delete c.keys; continue }
    if (k === 'adj') { const a = base.adj as Rec; for (const [q, n] of Object.entries(v as Rec)) if (!(q in a) || typeof n !== 'number') throw new Error(`adj: ${Object.keys(a).join(', ')} (angka)`); c.adj = { ...(c.adj as Rec), ...(v as Rec) }; continue }
    if (k === 'chroma') { c.chroma = v ? { on: true, color: '#00FF00', tol: 40, soft: 20, ...(v as Rec) } : null; continue }
    if (!(k in base)) throw new Error(`Properti "${k}" tidak ada pada klip ${c.type}. Lihat cravto_guide topic="video".`)
    if (lists[k] && !lists[k].includes(String(v))) throw new Error(`${k}: ${lists[k].join(', ')}`)
    if (typeof v !== typeof base[k] || (typeof v === 'number' && !Number.isFinite(v))) throw new Error(`${k} harus ${typeof base[k] === 'number' ? 'angka' : typeof base[k] === 'boolean' ? 'true/false' : 'teks'}`)
    c[k] = v
  }
  c.dur = Math.max(0.1, c.dur); c.speed = clamp(c.speed, 0.1, 10)
  const m = V().media.get(c.mediaId ?? '')
  if (m && m.kind !== 'image') { c.in = clamp(c.in, 0, Math.max(0, m.duration - 0.1)); c.dur = Math.min(c.dur, (m.duration - c.in) / c.speed) }
}
function keysOf(v: unknown): ClipKey[] {
  if (v === null) return []
  if (!Array.isArray(v)) throw new Error('keys: [{"t":0,"scale":1},{"t":2,"scale":1.2}]')
  return v.map((k: Rec) => {
    for (const [q, n] of Object.entries(k)) if (q === 'ease' ? !['linear', 'in', 'out', 'inOut'].includes(String(n)) : !['t', 'x', 'y', 'scale', 'rot', 'opacity'].includes(q) || typeof n !== 'number') throw new Error('keys: t, x, y, scale, rot, opacity (angka), ease linear|in|out|inOut')
    return { ...(k as unknown as ClipKey), t: Number(k.t) || 0 }
  }).sort((a, b) => a.t - b.t)
}
/** Isi klip yang berbeda dari bawaannya. */
function brief(c: Clip): Rec {
  const base = c.type === 'text' ? V().newTextClip(0) : V().newClip(c.type, null, null, 0, 1), out: Rec = { id: c.id, type: c.type, track: V().project.tracks.find((t) => t.id === c.track)?.kind, start: +c.start.toFixed(3), dur: +c.dur.toFixed(3), media: V().media.get(c.mediaId ?? '')?.name }
  for (const [k, v] of Object.entries(c)) if (!(k in out) && !['mediaId', 'kb', 'layers'].includes(k) && v !== undefined && JSON.stringify(v) !== JSON.stringify(base[k])) out[k] = typeof v === 'number' ? +v.toFixed(3) : v
  return out
}
const state = () => { const P = V().project; return { aspect: P.aspect, size: `${P.w}x${P.h}`, duration: +V().duration().toFixed(3), clips: [...P.clips].sort((a, b) => a.start - b.start).map(brief), beats: P.markers.length ? P.markers.map((m) => +m.toFixed(2)) : undefined } }

/** Beberapa saat dalam satu gambar. */
async function sheet(times: number[]): Promise<Blob> {
  const P = V().project, n = times.length, wide = P.w > P.h, cols = n < 4 ? n : Math.ceil(Math.sqrt(n * (wide ? 0.7 : 1.7))), rows = Math.ceil(n / cols), k = Math.min(n === 1 ? 1280 / Math.max(P.w, P.h) : 1, 1900 / (cols * P.w), 1900 / (rows * P.h)), w = Math.round(P.w * k), h = Math.round(P.h * k)
  const c = document.createElement('canvas'), x = c.getContext('2d')!, one = document.createElement('canvas'), y = one.getContext('2d')!
  c.width = cols * (w + 6) - 6; c.height = rows * (h + 6) - 6; one.width = w; one.height = h
  V().pause()
  await V().fontsReady()
  // Decoder yang sama dengan ekspor: elemen <video> bisa melapor "seeked" sebelum bingkainya siap, sehingga yang tergambar bingkai lama.
  V().beginFastExport()
  try {
    for (const [i, t] of [...times.entries()].sort((a, b) => a[1] - b[1])) { // decoder menutup klip yang sudah lewat
      const px = (i % cols) * (w + 6), py = Math.floor(i / cols) * (h + 6)
      await V().prepareFrame(t); V().renderFrame(y, t, w, h); x.drawImage(one, px, py)
      if (n > 1) { x.font = '600 14px sans-serif'; x.fillStyle = '#000B'; x.fillRect(px + 5, py + 5, 62, 21); x.fillStyle = '#FFF'; x.fillText(`${t.toFixed(1)} dtk`, px + 10, py + 20) }
    }
  } finally { V().endFastExport() }
  return look(c, 1900)
}
const spread = (n: number) => { const d = V().duration(); return Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * d) }
/** Kosong = tengah tiap klip utama, atau tersebar rata bila klipnya terlalu sedikit atau terlalu banyak. */
const timesOf = (t?: number[]) => { if (t?.length) return t.slice(0, 24).map((x) => clamp(x, 0, Math.max(0, V().duration() - 0.01))); const m = V().mainClips(); return m.length > 2 && m.length <= 16 ? m.map((c) => c.start + c.dur / 2) : spread(m.length > 16 ? 16 : 4) }

type Op = Rec & { op: string }
const without = (o: Rec, ...keys: string[]): Rec => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)))
async function applyOp(o: Op, made: string[], note: Note) {
  const P = V().project, clip = (id: unknown) => need(V().clipById(String(id)), `Klip tidak ada: ${String(id)}`), styleOf = (n: unknown) => (n === undefined ? undefined : need(V().catalog.TEXT_STYLES.find((s) => s.n.toLowerCase() === String(n).toLowerCase()), `style: ${V().catalog.TEXT_STYLES.map((s) => s.n).join(', ')}`))
  switch (o.op) {
    case 'new': V().setProject({}); return
    case 'aspect': need(V().catalog.ASPECTS[String(o.value)], `value: ${Object.keys(V().catalog.ASPECTS).join(', ')}`); V().setAspect(String(o.value)); return
    case 'background': if (!['blur', 'color'].includes(String(o.type))) throw new Error('type: blur, color'); P.bg = { type: String(o.type), color: String(o.color ?? '#000000') }; return
    case 'add': {
      note(`Mengimpor ${String(o.src).split(/[\\/]/).at(-1)}`)
      const m = await mediaOf(o.src, o.track === 'audio' ? 'audio' : undefined), { track = m.kind === 'audio' ? 'audio' : 'main', at, index, ...rest } = without(o, 'op', 'src'), start = typeof at === 'number' ? at : track === 'main' ? V().duration() : 0
      if (!['main', 'overlay', 'audio'].includes(String(track))) throw new Error('track: main, overlay, audio')
      const type = track === 'audio' ? 'audio' : m.kind, speed = typeof rest.speed === 'number' ? rest.speed : 1, from = typeof rest.in === 'number' ? rest.in : 0
      const c = V().newClip(type as Clip['type'], m.id, track === 'main' ? 'main' : null, start, m.kind === 'image' ? 3 : Math.max(0.1, (m.duration - from) / speed), track === 'overlay' ? { fit: 'contain', scale: 0.55 } : {})
      setProps(c, rest)
      if (track !== 'main') c.track = V().ensureTrack(String(track), c.start, c.dur)
      else if (typeof index === 'number') { const mains = V().mainClips(); c.start = index < mains.length ? mains[Math.max(0, index)].start - 1e-4 : V().duration() }
      P.clips.push(c); made.push(c.id); V().commit(); return
    }
    case 'text': {
      const { style, at = 0, text, ...rest } = without(o, 'op'), c = V().newTextClip(Number(at), styleOf(style), String(need(text as string, 'text butuh text')))
      setProps(c, rest); c.track = V().ensureTrack('text', c.start, c.dur)
      P.clips.push(c); made.push(c.id); await V().loadFont(String(c.font)); return
    }
    case 'set': for (const id of [o.id ?? o.ids].flat()) { const c = clip(id); setProps(c, need(o.props as Rec, 'set butuh props')); if (c.track !== 'main' && ((o.props as Rec).start !== undefined || (o.props as Rec).dur !== undefined)) c.track = V().ensureTrack(P.tracks.find((t) => t.id === c.track)?.kind ?? 'overlay', c.start, c.dur, c.id) } return
    case 'delete': { const ids = new Set([o.id ?? o.ids].flat().map((id) => clip(id).id)); P.clips = P.clips.filter((c) => !ids.has(c.id)); return }
    case 'split': { const c = clip(o.id), r = V().splitAt(c, Number(o.at)); made.push(need(r, 'Titik potong harus di dalam klip').id); return }
    case 'order': { const c = clip(o.id), rest = V().mainClips().filter((x) => x !== c), i = clamp(Number(o.to), 0, rest.length); if (c.track !== 'main') throw new Error('order hanya untuk klip utama'); rest.splice(i, 0, c); rest.forEach((x, k) => { x.start = k }); return }
    case 'subtitles': { const s = o.segments as { start: number; end: number; text: string }[]; if (!Array.isArray(s) || !s.every((q) => typeof q.text === 'string' && q.end > q.start)) throw new Error('segments: [{"start":0,"end":1.5,"text":"..."}]'); V().addCaptions(s, styleOf(o.style ?? 'Subtitle')); return }
    case 'auto_subtitles': {
      note('Mengenali ucapan'); const before = P.clips.length, lang = document.getElementById('vCapLang') as HTMLSelectElement
      if (o.language) { lang.value = String(o.language); if (!lang.value) throw new Error(`language: ${[...lang.options].map((x) => x.value).join(', ')}`) }
      const box = document.getElementById('vCapStatus')!, tick = setInterval(() => note(box.textContent ?? ''), 1000)
      try { await window.SNECaptions.run() } finally { clearInterval(tick) }
      if (V().project.clips.length === before) throw new Error(box.textContent || 'Tidak ada ucapan yang terdeteksi')
      return
    }
    case 'grade': {
      const list = o.ids || o.id ? [o.ids ?? o.id].flat().map(clip) : P.clips.filter((c) => c.type === 'video' || c.type === 'image'), { amount = 100, ...spec } = without(o, 'op', 'id', 'ids')
      if (spec.off) { for (const c of list) delete c.grade; return }
      let video = false
      const config = await gradeFromSpec(null, spec, looks(), async (src) => { const f = await readLocal(String(src)); video = f.type.startsWith('video/'); return gradeOf(await referenceOf(f, f.name), video).reference! })
      if (video && spec.skin === undefined) config.skin = 35
      setGrade(list, `ref-${uid()}`, String(spec.look ?? String(spec.reference ?? 'Setelan sendiri').split(/[\\/]/).at(-1)), config, clamp(Number(amount), 0, 100)); return
    }
    default: throw new Error(`op tidak dikenal: ${o.op}. Yang ada: new, aspect, background, add, text, set, delete, split, order, subtitles, auto_subtitles, grade`)
  }
}

const refs = new Map<string, Promise<Reference>>()
async function reference(path: string, note: Note): Promise<Reference> {
  const f = await readLocal(path), key = `${path}|${f.size}`
  let r = refs.get(key)
  if (!r) { r = readReference(f, f.name.replace(/\.\w+$/, ''), note); refs.set(key, r); void r.catch(() => refs.delete(key)) }
  return r
}
/** Satu bingkai tiap potongan, dengan nomor dan waktunya: supaya alatnya bisa menilai isi, teks, dan sudut gambarnya. */
async function stills(r: Reference): Promise<Blob> {
  const n = r.stills.length, { width: w, height: h } = r.stills[0].canvas, cols = Math.max(1, Math.round(Math.sqrt((n * h * 1.3) / w))), c = document.createElement('canvas'), x = c.getContext('2d')!
  c.width = cols * (w + 6) - 6; c.height = Math.ceil(n / cols) * (h + 6) - 6
  r.stills.forEach((s, i) => { const px = (i % cols) * (w + 6), py = Math.floor(i / cols) * (h + 6); x.drawImage(s.canvas, px, py); x.font = '600 18px sans-serif'; x.fillStyle = '#000B'; x.fillRect(px + 5, py + 5, 78, 26); x.fillStyle = '#FFF'; x.fillText(`${s.t.toFixed(1)} dtk`, px + 11, py + 24) })
  return look(c, 1900)
}

const handlers = {
  video_get: async () => ({ text: { ...state(), media: [...V().media.values()].map((m) => ({ id: m.id, name: m.name, kind: m.kind, duration: m.duration ? +m.duration.toFixed(2) : undefined, size: m.w ? `${m.w}x${m.h}` : undefined })) } }),
  video_edit: async ({ ops, view = true, times }: { ops: Op[]; view?: boolean; times?: number[] }, note: Note) => {
    if (!Array.isArray(ops) || !ops.length) throw new Error('ops harus berisi minimal satu perubahan')
    const before = structuredClone(V().project), made: string[] = []
    V().pause()
    try { for (const [i, op] of ops.entries()) await applyOp(op, made, note).catch((e: Error) => { throw new Error(`ops[${i}] (${op?.op}): ${e.message}`) }) } catch (e) { V().setProject(before); throw e } // semua berhasil atau tidak ada yang berubah
    V().commit()
    return { text: { made: made.length ? made : undefined, ...state() }, images: view && V().duration() ? [await sheet(timesOf(times))] : undefined }
  },
  video_view: async ({ times }: { times?: number[] }) => { if (!V().duration()) throw new Error('Timeline kosong'); return { images: [await sheet(timesOf(times))] } },
  video_undo: async ({ redo }: { redo?: boolean }) => { V()[redo ? 'redo' : 'undo'](); return { text: state() } },
  video_analyze: async ({ path }: { path: string }, note: Note) => {
    const r = await reference(path, note)
    return { text: { ...describe(r), beats: r.beats.map((b) => +b.toFixed(2)).slice(0, 400), timeline: r.shots.map((s, i) => ({ n: i + 1, start: +s.start.toFixed(2), dur: +(s.end - s.start).toFixed(2), join: i ? s.join : undefined, motion: s.energy > 0.05 ? 'cepat' : s.energy > 0.018 ? 'sedang' : 'tenang', camera: s.move.zoom ? (s.move.zoom > 0 ? 'mendekat' : 'menjauh') : s.move.x || s.move.y ? `bergeser ${Math.abs(s.move.x) > Math.abs(s.move.y) ? (s.move.x > 0 ? 'ke kiri' : 'ke kanan') : s.move.y > 0 ? 'ke atas' : 'ke bawah'}` : undefined })) }, images: [await stills(r)] }
  },
  video_from_reference: async (a: { reference: string; clips: (string | { path: string; in?: number })[]; music?: string; keepSound?: boolean; color?: number; motion?: boolean; duration?: number; aspect?: string; view?: boolean }, note: Note) => {
    if (!Array.isArray(a.clips) || !a.clips.length) throw new Error('clips: minimal satu video atau foto')
    if (a.aspect && !V().catalog.ASPECTS[a.aspect]) throw new Error(`aspect: ${Object.keys(V().catalog.ASPECTS).join(', ')}`)
    const r = await reference(a.reference, note), clips: { media: Media; start?: number }[] = []
    for (const [i, c] of a.clips.entries()) { note(`Mengimpor klip ${i + 1} dari ${a.clips.length}`); const m = await mediaOf(typeof c === 'string' ? c : c.path); if (m.kind === 'audio') throw new Error(`Bukan video atau foto: ${m.name}`); clips.push({ media: m, start: typeof c === 'string' ? undefined : c.in }) }
    const music = a.music && a.music !== 'none' ? await mediaOf(a.music === 'reference' ? a.reference : a.music, 'audio') : null
    build(r, { clips, color: clamp(a.color ?? 85, 0, 100), motion: a.motion !== false, music, keepSound: a.keepSound, duration: a.duration, aspect: a.aspect })
    return { text: { reference: describe(r), ...state() }, images: a.view === false ? undefined : [await sheet(timesOf())] }
  },
  video_export: async (a: { resolution?: number; fps?: number; mbps?: number; from?: number; to?: number; name?: string }, note: Note) => {
    const P = V().project, D = V().duration(), res = clamp(a.resolution ?? 1080, 240, 2160), fps = clamp(Math.round(a.fps ?? 30), 10, 60), from = clamp(a.from ?? 0, 0, D), to = clamp(a.to ?? D, 0, D)
    if (!(to > from)) throw new Error('Timeline kosong')
    const even = (v: number) => Math.max(2, Math.round(v / 2) * 2), r = P.w / P.h, W = even(r <= 1 ? res : res * r), H = even(r <= 1 ? res / r : res)
    V().pause()
    const out = await window.SNEExport.exportRange(from, to, { W, H, fps, bitrate: Math.round((a.mbps ?? (12 * (W * H)) / (1080 * 1920) * (fps > 30 ? 1.45 : 1)) * 1e6) }, { stage: note, progress: (p, s) => note(`${Math.round(p * 100)}% ${s}`) }, new AbortController().signal)
    return { text: { size: `${W}x${H}`, fps, duration: +(to - from).toFixed(2), method: out.method }, files: [[`${(a.name ?? 'video-cravto').replace(/[\\/:*?"<>|]/g, '-')}.${out.ext}`, out.blob]] as [string, Blob][] }
  },
}

export const start = async () => { await V().projectReady; connect('video', handlers as unknown as Record<string, Handler>) }
