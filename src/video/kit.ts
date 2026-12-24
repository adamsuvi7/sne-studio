// Tambahan untuk Cravto Video (video.html): CopyCat Grade per klip, penyuntingan berdasarkan video referensi, dan sambungan MCP.
import { FILM_LOOKS } from '../engines/colorGrading/films'
import { FrameGrader, statsOf } from '../engines/colorGrading/frameGrader'
import { MOODS } from '../engines/colorGrading/presets'
import { newGrade, type GradeParams, type GradeReference, type LabStats } from '../engines/colorGrading/types'
import { uid } from '../lib/util'
import { viaMcp } from '../mcp/bridge'
import { buildFrom, lookOf, readReference, stillsOf, type Plan, type Reference } from './reference'
import type { Clip, Project } from './types'

const V = () => window.SNEVideo
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

// ---- Warna klip ----
const stats = new Map<string, LabStats | Promise<LabStats | null>>()
const keyOf = (c: Clip) => `${c.mediaId}|${c.type === 'video' ? `${c.in.toFixed(1)}|${(c.dur * c.speed).toFixed(1)}` : ''}`
/** Statistik warna bagian klip yang dipakai; dihitung sekali, dari beberapa bingkai supaya warnanya tidak berkedip. */
function statsFor(c: Clip): LabStats | null | Promise<LabStats | null> {
  const key = keyOf(c), hit = stats.get(key)
  if (hit) return hit
  const m = V().media.get(c.mediaId ?? '')
  if (!m) return null
  const job = stillsOf(m.blob, 5, c.in, c.in + c.dur * c.speed).catch(async () => { const i = new Image(); i.src = m.thumb; await i.decode(); const cv = document.createElement('canvas'); cv.width = i.width; cv.height = i.height; cv.getContext('2d')!.drawImage(i, 0, 0); return [cv] })
    .then((f) => { const s = statsOf(f); stats.set(key, s); V().requestRender(); return s }, () => null)
  stats.set(key, job)
  return job
}
const configs = new WeakMap<GradeParams, Map<number, GradeParams>>()
function configOf(g: GradeParams, amount: number): GradeParams {
  let own = configs.get(g)
  if (!own) configs.set(g, (own = new Map()))
  let c = own.get(amount)
  if (!c) own.set(amount, (c = { ...g, intensity: (g.intensity * amount) / 100 }))
  return c
}
let grader: FrameGrader | null = null
const MAX = 1920

export const kit = {
  /** Gambar klip sesudah diberi warna, atau null bila belum siap. Dipanggil video-editor.js tiap bingkai. */
  paint(P: Project, c: Clip, so: { src: TexImageSource; w: number; h: number }, t: number) {
    const g = P.grades?.[c.grade!.id]
    if (!g || !c.grade!.amount) return null
    const s = statsFor(c)
    if (!s || s instanceof Promise) return null
    const k = Math.min(1, MAX / Math.max(so.w, so.h)), w = Math.max(1, Math.round(so.w * k)), h = Math.max(1, Math.round(so.h * k))
    try { return { src: (grader ??= new FrameGrader()).apply(so.src, w, h, s, configOf(g.config, c.grade!.amount), Math.round(t * 24)), w, h } } catch (e) { console.warn('CopyCat Grade gagal', e); return null }
  },
  /** Tunggu semua warna siap sebelum ekspor. */
  ready: (P: Project) => Promise.all(P.clips.filter((c) => c.grade && P.grades?.[c.grade.id]).map((c) => statsFor(c))),
  /** Isi bagian CopyCat Grade di panel kanan. */
  panel(P: Project, c: Clip) {
    const now = c.grade && P.grades?.[c.grade.id], opt = (id: string, name: string) => `<option value="${esc(id)}"${c.grade?.id === id ? ' selected' : ''}>${esc(name)}</option>`
    const own = Object.entries(P.grades ?? {}).filter(([id]) => id.startsWith('ref-'))
    return `<select data-kit="look" class="sne-field h-9 px-2 text-xs w-full"><option value="">Tanpa</option>${own.length ? `<optgroup label="Dari referensi">${own.map(([id, g]) => opt(id, g.name)).join('')}</optgroup>` : ''}<optgroup label="Mood">${MOODS.map((m) => opt(m.id, m.name)).join('')}</optgroup><optgroup label="Look Film">${FILM_LOOKS.map((f) => opt(f.id, f.title)).join('')}</optgroup></select>
      <button type="button" data-kit="match" class="sne-btn-secondary w-full py-1.5 text-[11px]">Tiru warna foto atau video lain</button>
      ${now ? `<label class="vrowc"><span>Kekuatan</span><input type="range" data-kit="amount" min="0" max="100" step="1" value="${c.grade!.amount}" /><output>${c.grade!.amount}%</output></label><button type="button" data-kit="all" class="sne-btn-secondary w-full py-1.5 text-[11px]">Terapkan ke semua klip</button>` : ''}`
  },
}
window.CravtoKit = kit

const visual = (c: Clip) => c.type === 'video' || c.type === 'image'
/** Simpan setelan warna di proyek, lalu pasang ke klip-klip ini. */
export function setGrade(clips: Clip[], id: string, name: string, config: GradeParams, amount = 100) {
  const P = V().project
  P.grades = { ...P.grades, [id]: { name, config } }
  for (const c of clips) if (visual(c)) c.grade = { id, amount }
}
export const looks = () => [...MOODS, ...FILM_LOOKS]
/** Satu foto acuan ditiru sebaran warnanya. Video berisi banyak adegan, jadi yang ditiru nuansanya saja: warna kulit dan langit tetap wajar. */
export const gradeOf = ({ name, palette, stats: { samples, ...stats } }: GradeReference, video: boolean): GradeParams => ({ ...newGrade(), reference: { name, palette, stats: video ? stats : { ...stats, samples } }, skin: video ? 35 : 0 })
export const referenceOf = async (blob: Blob, name: string) => lookOf(await stillsOf(blob), name)

function pick(accept: string): Promise<File | null> { return new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => res(i.files?.[0] ?? null); i.oncancel = () => res(null); i.click() }) }
const fail = (e: unknown) => V().showToast(e instanceof Error ? e.message : 'Gagal', 6000)

$('vInspector').addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement, c = V().selected
  if (!c || !el.dataset.kit) return
  if (el.dataset.kit === 'look') { const id = el.value, m = looks().find((x) => x.id === id); if (!id) delete c.grade; else if (m) setGrade([c], id, m.name, structuredClone(m.config), c.grade?.amount ?? 100); else c.grade = { id, amount: c.grade?.amount ?? 100 } }
  V().commit()
})
$('vInspector').addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement, c = V().selected
  if (el.dataset.kit !== 'amount' || !c?.grade) return
  c.grade.amount = Number(el.value); el.nextElementSibling!.textContent = `${el.value}%`; V().requestRender()
})
$('vInspector').addEventListener('click', (e) => {
  const what = (e.target as HTMLElement).closest<HTMLElement>('button[data-kit]')?.dataset.kit, c = V().selected
  if (!c) return
  if (what === 'all') { for (const x of V().project.clips) if (visual(x)) x.grade = { ...c.grade! }; V().commit(); V().showToast('Warna dipasang ke semua klip') }
  if (what === 'match') void pick('image/*,video/*').then(async (f) => { if (!f) return; V().showToast('Membaca warna referensi'); setGrade([c], `ref-${uid()}`, f.name.replace(/\.\w+$/, ''), gradeOf(await referenceOf(f, f.name), f.type.startsWith('video/'))); V().commit() }).catch(fail)
})

// ---- Berdasarkan referensi ----
const JOINS = { cut: 'potong', fade: 'larut', black: 'lewat hitam', white: 'kilat putih' }
export function describe(r: Reference) {
  const len = r.shots.map((s) => s.end - s.start), avg = len.reduce((a, b) => a + b, 0) / len.length
  return { size: `${r.width}x${r.height}`, duration: +r.duration.toFixed(2), fps: r.fps, shots: r.shots.length, averageShot: +avg.toFixed(2), bpm: r.bpm || null, cutsOnBeat: r.bpm ? `${Math.round(r.onBeat * 100)}%` : null, palette: r.look.palette, joins: Object.fromEntries(Object.entries(JOINS).map(([k, n]) => [n, r.shots.slice(1).filter((s) => s.join === k).length]).filter(([, v]) => v)) }
}
export function build(ref: Reference, plan: Plan) {
  const id = `ref-${uid()}`, P = buildFrom(ref, plan, { newClip: V().newClip, aspects: V().catalog.ASPECTS, gradeId: id })
  P.grades = plan.color ? { [id]: { name: ref.name, config: gradeOf(ref.look, true) } } : {}
  V().pause()
  V().setProject(P)
}

let ref: Reference | null = null, refFile: File | null = null
$('vRefPick').addEventListener('click', () => void pick('video/*').then(async (f) => {
  if (!f) return
  const box = $('vRefInfo'), go = $<HTMLButtonElement>('vRefBuild')
  box.classList.remove('hidden'); go.disabled = true
  try {
    ref = await readReference(f, f.name.replace(/\.\w+$/, ''), (s) => { box.textContent = s }); refFile = f
    const d = describe(ref)
    box.innerHTML = `<div class="font-bold text-[var(--ink)] truncate">${esc(ref.name)}</div><div>${d.shots} potongan, rata-rata ${d.averageShot} detik${d.bpm ? `, sekitar ${d.bpm} BPM` : ''}${d.cutsOnBeat ? `, ${d.cutsOnBeat} potongan tepat di ketukan` : ''}.</div><div class="flex gap-1 mt-2">${d.palette.map((c) => `<span style="background:${esc(c)}" class="h-5 flex-1 rounded"></span>`).join('')}</div>`
    go.disabled = false
  } catch (e) { ref = null; box.textContent = e instanceof Error ? e.message : 'Video tidak bisa dibaca' }
}))
$('vRefBuild').addEventListener('click', () => void (async () => {
  if (!ref || !refFile) return
  const on = (id: string) => $<HTMLInputElement>(id).checked, clips = [...V().media.values()].filter((m) => m.kind !== 'audio').map((media) => ({ media }))
  if (!clips.length) return V().showToast('Impor dulu video atau fotomu di tab Media')
  const music = on('vRefMusic') ? await V().importFile(new File([refFile], `Suara ${refFile.name}`, { type: refFile.type }), 'audio') : null
  build(ref, { clips, color: on('vRefColor') ? 85 : 0, motion: on('vRefMove'), music, keepSound: false })
  V().renderMediaBin()
  V().showToast(`${V().mainClips().length} potongan disusun mengikuti referensi. Ctrl+Z untuk kembali.`, 5000)
})().catch(fail))

// Klip berwarna dari proyek tersimpan digambar ulang sesudah modul ini siap
void V().projectReady?.then(() => { V().renderInspector(); V().requestRender() })
if (viaMcp()) void import('../mcp/video').then((m) => m.start())
