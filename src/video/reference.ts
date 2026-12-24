import { extractPalette } from '../engines/colorGrading/lab'
import { statsOf } from '../engines/colorGrading/frameGrader'
import type { GradeReference } from '../engines/colorGrading/types'
import { framesAt, readAudio, videoInfo } from '../lib/media'
import { beatsOf, deal, GW, shotsOf, shrink, type Shot, type Small } from './analyze'
import type { Clip, ClipKey, Media, Project } from './types'

export interface Reference { name: string; width: number; height: number; duration: number; fps: number; shots: Shot[]; beats: number[]; bpm: number; /** Bagian potongan yang jatuh tepat di ketukan, 0..1 */ onBeat: number; look: GradeReference; stills: { t: number; canvas: HTMLCanvasElement }[] }

/** Video panjang dibaca bagian awalnya saja. */
const MAX = 180
const copy = (c: CanvasImageSource & { width: number; height: number }) => { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d')!.drawImage(c, 0, 0); return o }

/** Warna sebuah foto atau video sebagai acuan. */
export function lookOf(frames: HTMLCanvasElement[], name: string): GradeReference {
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true })!
  c.width = 64; c.height = 64 * Math.max(1, frames.length)
  frames.forEach((f, i) => x.drawImage(f, 0, i * 64, 64, 64))
  return { name, stats: statsOf(frames), palette: extractPalette(x.getImageData(0, 0, c.width, c.height).data) }
}
/** Beberapa bingkai tersebar dari foto atau video. */
export async function stillsOf(blob: Blob, n = 5, from = 0, to = Infinity): Promise<HTMLCanvasElement[]> {
  if (!blob.type.startsWith('video/')) { const b = await createImageBitmap(blob); const o = copy(b); b.close(); return [o] }
  const out: HTMLCanvasElement[] = []
  for await (const f of framesAt(blob, (end) => { const a = Math.min(from, end), b = Math.min(to, end); return Array.from({ length: n }, (_, i) => a + ((i + 0.5) / n) * (b - a)) }, 160)) out.push(copy(f.canvas))
  if (!out.length) throw new Error('Video tidak bisa dibaca')
  return out
}

export async function readReference(blob: Blob, name: string, note: (s: string) => void): Promise<Reference> {
  const info = await videoInfo(blob), fps = Math.min(24, Math.max(8, info.fps || 24)), small: Small[] = [], total = Math.min(MAX, info.duration)
  for await (const { t, canvas } of framesAt(blob, (end) => Array.from({ length: Math.max(2, Math.floor(Math.min(MAX, end) * fps)) }, (_, i) => i / fps), GW)) {
    small.push(shrink(t, (canvas.getContext('2d') as CanvasRenderingContext2D).getImageData(0, 0, canvas.width, canvas.height).data))
    if (small.length % 24 === 0) note(`Membaca video ${Math.round((t / total) * 100)}%`)
  }
  const shots = shotsOf(small)
  note('Membaca musik dan warna')
  const audio = info.audio ? await readAudio(blob).catch(() => null) : null, { beats, bpm } = audio ? beatsOf(audio.getChannelData(0), audio.sampleRate) : { beats: [], bpm: 0 }
  const cuts = shots.slice(1), onBeat = cuts.length && beats.length ? cuts.filter((s) => beats.some((b) => Math.abs(b - s.start) < 0.09)).length / cuts.length : 0
  const pick = shots.length > 24 ? shots.filter((_, i) => i % Math.ceil(shots.length / 24) === 0) : shots, stills: Reference['stills'] = []
  for await (const f of framesAt(blob, () => pick.map((s) => (s.start + s.end) / 2), 320)) stills.push({ t: f.t, canvas: copy(f.canvas) })
  if (!stills.length) throw new Error('Video referensi tidak bisa dibaca')
  return { name, width: info.width, height: info.height, duration: total, fps: info.fps, shots, beats: beats.filter((b) => b < total), bpm, onBeat, look: lookOf(stills.map((s) => s.canvas), name), stills }
}

export interface Plan { clips: { media: Media; start?: number }[]; color: number; /** Tiru gerak kamera dan peralihan */ motion: boolean; music?: Media | null; keepSound?: boolean; duration?: number; aspect?: string }
/** Timeline baru: klip pengguna dengan panjang potongan, peralihan, gerak, dan warna video referensi. */
export function buildFrom(ref: Reference, plan: Plan, tools: { newClip: Window['SNEVideo']['newClip']; aspects: Record<string, [number, number]>; gradeId: string }): Partial<Project> {
  const until = Math.min(ref.duration, plan.duration ?? Infinity), shots = ref.shots.filter((s) => s.start < until - 0.05).map((s) => ({ ...s, end: Math.min(s.end, until) }))
  const parts = deal(shots.map((s) => s.end - s.start), plan.clips.map((c) => ({ dur: c.media.kind === 'image' ? Infinity : c.media.duration - 0.05, start: c.start })))
  let at = 0
  const clips: Clip[] = parts.map((p, i) => {
    const m = plan.clips[p.clip].media, s = shots[i], { zoom, x, y } = s.move, extra: Partial<Clip> = { in: m.kind === 'image' ? 0 : p.in, mute: !plan.keepSound, grade: plan.color ? { id: tools.gradeId, amount: plan.color } : undefined }
    if (plan.motion) {
      if (i && s.join !== 'cut') Object.assign(extra, { trans: s.join, transDur: Math.min(s.joinDur || 0.5, p.dur * 0.8) })
      if (zoom || x || y) {
        // Ruang ekstra supaya tepi klip tidak masuk layar saat bergeser
        const room = 1 + 2 * Math.max(Math.abs(x), Math.abs(y)), a = room * Math.max(1, 1 / (1 + zoom)), b = a * (1 + zoom), keys: ClipKey[] = [{ t: 0, scale: a, x: 0.5 - x / 2, y: 0.5 - y / 2 }, { t: p.dur, scale: b, x: 0.5 + x / 2, y: 0.5 + y / 2, ease: 'linear' }]
        extra.keys = keys
      } else if (m.kind === 'image') Object.assign(extra, { fx: 'kenburns', fxAmt: 0.4 })
    }
    const c = tools.newClip(m.kind, m.id, 'main', at, p.dur, extra)
    at += p.dur
    return c
  })
  const tracks = [{ id: 'main', kind: 'main' }]
  if (plan.music) { tracks.push({ id: 'musik-referensi', kind: 'audio' }); clips.push(tools.newClip('audio', plan.music.id, 'musik-referensi', 0, Math.min(at, plan.music.duration), { fadeOut: Math.min(1, at / 4) })) }
  const ratio = ref.width / ref.height, aspect = plan.aspect ?? Object.entries(tools.aspects).reduce((a, b) => (Math.abs(Math.log(b[1][0] / b[1][1] / ratio)) < Math.abs(Math.log(a[1][0] / a[1][1] / ratio)) ? b : a))[0]
  return { aspect, w: tools.aspects[aspect][0], h: tools.aspects[aspect][1], tracks, clips, markers: ref.beats.filter((b) => b < at) }
}
