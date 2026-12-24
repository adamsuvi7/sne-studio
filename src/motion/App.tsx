import { useEffect, useRef, useState } from 'react'
import { Box, Clapperboard, Copy, Download, FolderOpen, Frame, LoaderCircle, Pause, Play, Plus, Redo2, Trash2, Undo2, Upload, X } from 'lucide-react'
import { IconBtn, Logo, Modal, NumField, Segment, Slider } from '../components/ui'
import { MOODS } from '../engines/colorGrading/presets'
import { FILM_LOOKS } from '../engines/colorGrading/films'
import { FONT_GROUPS } from '../lib/fonts'
import { download, safeName, uid } from '../lib/util'
import { ENVS, INS, LOOPS, MATERIALS, type Obj, type Vec3 } from './scene'
import { apply, exportVideo, keepFile, loadList, openMotion, pause, pickAt, play, removeMotion, seek, travel, useMotion, view, type Quality, type RawScene } from './store'
import { TEMPLATES } from './templates'

const TYPE_NAMES: Partial<Record<Obj['type'], string>> = { box: 'Balok', sphere: 'Bola', cylinder: 'Tabung', cone: 'Kerucut', capsule: 'Kapsul', torus: 'Donat', knot: 'Simpul', ring: 'Cincin', plane: 'Bidang', gem: 'Permata', star: 'Bintang', heart: 'Hati', text: 'Teks 3D', image: 'Foto', video: 'Video', phone: 'HP', laptop: 'Laptop', model: 'Model GLB', particles: 'Partikel', svg: 'SVG', tube: 'Garis', group: 'Grup' }
const MATERIAL_NAMES: Record<string, string> = { clay: 'Tanah liat', matte: 'Doff', plastic: 'Plastik', glossy: 'Mengilap', metal: 'Logam', chrome: 'Krom', gold: 'Emas', glass: 'Kaca', frosted: 'Kaca buram', neon: 'Neon', holo: 'Hologram', toon: 'Kartun' }
const IN_NAMES: Record<string, string> = { none: 'Tanpa', pop: 'Membal', rise: 'Naik', drop: 'Jatuh', fade: 'Memudar', spin: 'Berputar', left: 'Dari kiri', right: 'Dari kanan', zoom: 'Mendekat', flip: 'Membalik' }
const LOOP_NAMES: Record<string, string> = { none: 'Diam', spin: 'Berputar', float: 'Melayang', pulse: 'Berdenyut', swing: 'Berayun', orbit: 'Mengorbit' }
const ENV_NAMES: Record<string, string> = { studio: 'Studio foto', soft: 'Cahaya lembut', sunset: 'Senja', night: 'Malam neon', none: 'Tanpa' }
const ADD: Obj['type'][] = ['text', 'image', 'phone', 'laptop', 'video', 'model', 'box', 'sphere', 'cylinder', 'torus', 'knot', 'gem', 'star', 'heart', 'particles']
const RATIOS: [string, number, number][] = [['9:16', 1080, 1920], ['4:5', 1080, 1350], ['1:1', 1080, 1080], ['16:9', 1920, 1080]]
const CAMERAS: [string, Record<string, unknown>][] = [
  ['Mengitar', { orbit: { center: [0, 0, 0], radius: 8, height: 0.9, from: -30, to: 30 } }],
  ['Mendekat', { keys: [{ t: 0, pos: [0, 0.8, 11], look: [0, 0, 0] }, { t: 1e3, pos: [0, 0.3, 6.4], look: [0, 0, 0] }] }],
  ['Menjauh', { keys: [{ t: 0, pos: [0, 0.2, 5], look: [0, 0, 0] }, { t: 1e3, pos: [0, 1.2, 10], look: [0, 0, 0] }] }],
  ['Turun dari atas', { keys: [{ t: 0, pos: [0, 6, 7], look: [0, 0, 0] }, { t: 1e3, pos: [0, 0.3, 8], look: [0, 0, 0] }] }],
  ['Diam', { keys: [{ t: 0, pos: [0, 0.4, 8], look: [0, 0, 0] }] }],
]
const EMPTY: RawScene = { name: 'Animasi baru', width: 1080, height: 1920, duration: 5, background: { from: '#23232B', to: '#0B0B0E' }, floor: { y: -1.3, mode: 'shadow' }, camera: CAMERAS[0][1], objects: [{ id: 'teks-1', type: 'text', text: 'Halo', width: 2.2, in: { type: 'pop', at: 0.2 } }] }

let timer = 0
/** Ubah adegan; geseran slider digabung supaya adegan tidak dibangun ulang puluhan kali. */
function edit(fn: (raw: RawScene) => void, wait = 0) {
  const { raw, set } = useMotion.getState()
  if (!raw) return
  const next = structuredClone(raw)
  fn(next)
  if (!wait) return void apply(next).catch(() => {})
  set({ raw: next }) // nilai di panel langsung berubah, gambarnya menyusul
  clearTimeout(timer)
  timer = window.setTimeout(() => void apply(next).catch(() => {}), wait)
}
const part = (r: RawScene, k: string) => ((r[k] ??= {}) as Record<string, unknown>)
const editSel = (p: Record<string, unknown>, wait = 0) => edit((r) => { const o = r.objects?.find((x, i) => (x.id ?? `${String(x.type)}-${i + 1}`) === useMotion.getState().sel); if (o) Object.assign(o, p) }, wait)

function pickFile(accept: string): Promise<File | null> {
  return new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => res(i.files?.[0] ?? null); i.oncancel = () => res(null); i.click() })
}
const ACCEPT: Partial<Record<Obj['type'], string>> = { image: 'image/*', video: 'video/*', phone: 'image/*,video/*', laptop: 'image/*,video/*', model: '.glb', svg: '.svg' }

function Select({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return <label className="motion-field"><span>{label}</span><select className="field" value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
}
function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <label className="motion-field"><span>{label}</span><input type="color" value={value} onChange={(e) => onChange(e.target.value)} /></label>
}
function Three({ label, value, step, onChange }: { label: string; value: Vec3; step: number; onChange: (v: Vec3) => void }) {
  return <div className="motion-field"><span>{label}</span><div className="motion-three">{(['X', 'Y', 'Z'] as const).map((n, i) => <NumField key={n} label={`${label} ${n}`} prefix={n} step={step} value={value[i]} onChange={(v) => onChange(value.map((x, j) => (j === i ? v : x)) as Vec3)} />)}</div></div>
}

function ObjectPanel({ o }: { o: Obj }) {
  const files = ACCEPT[o.type], timing = o.in ?? { type: 'none' as const, at: 0, dur: 0.8 }
  const [text, setText] = useState(o.text)
  return (
    <div className="stack">
      <section>
        <div className="row between"><h4>{TYPE_NAMES[o.type]}: {o.id}</h4><div className="row">
          <IconBtn label="Duplikat" onClick={() => edit((r) => { const i = r.objects!.findIndex((x) => x.id === o.id); if (i >= 0) r.objects!.splice(i + 1, 0, { ...structuredClone(r.objects![i]), id: `${o.type}-${uid().slice(0, 4)}`, pos: [o.pos[0] + 0.5, o.pos[1], o.pos[2]] }) })}><Copy size={15} /></IconBtn>
          <IconBtn label="Hapus" onClick={() => edit((r) => { r.objects = r.objects!.filter((x) => x.id !== o.id && x.parent !== o.id) })}><Trash2 size={15} /></IconBtn>
          <IconBtn label="Tutup" onClick={() => useMotion.getState().set({ sel: null })}><X size={15} /></IconBtn>
        </div></div>
        {o.type === 'text' && <>
          <textarea className="field motion-text" aria-label="Isi teks" value={text} onChange={(e) => { setText(e.target.value); if (e.target.value.trim()) editSel({ text: e.target.value }, 350) }} />
          <Select label="Font" value={o.font} options={[...new Set([o.font, ...Object.values(FONT_GROUPS).flat()])].map((f) => [f, f])} onChange={(font) => editSel({ font })} />
          <Select label="Bergerak per" value={o.by} options={[['all', 'Seluruh teks'], ['line', 'Baris'], ['word', 'Kata'], ['letter', 'Huruf']]} onChange={(by) => editSel({ by })} />
          <Slider label="Tebal huruf" min={0.01} max={1.5} step={0.01} value={o.depth} onChange={(depth) => editSel({ depth }, 200)} />
        </>}
        {files && <button type="button" className="btn" onClick={() => void pickFile(files).then(async (f) => { if (f) editSel({ src: await keepFile(f), ...(o.type === 'image' && f.type.startsWith('video/') ? { type: 'video' } : {}) }) })}><Upload size={15} />{o.src ? 'Ganti isi' : 'Pilih berkas'}</button>}
        {['text', 'svg', 'image', 'video', 'phone', 'laptop', 'model'].includes(o.type) && <Slider label="Lebar" min={0.1} max={10} step={0.05} value={o.width || 2} onChange={(width) => editSel({ width }, 200)} />}
      </section>
      <section>
        <h4>Permukaan</h4>
        <Color label="Warna" value={o.color} onChange={(color) => editSel({ color: color.toUpperCase() }, 200)} />
        <Select label="Bahan" value={o.material.type} options={MATERIALS.map((m) => [m, MATERIAL_NAMES[m]])} onChange={(material) => editSel({ material })} />
      </section>
      <section>
        <h4>Letak</h4>
        {o.keys.some((k) => k.pos || k.rot || k.scale) && <p className="muted">Objek ini punya kunci gerak; letaknya mengikuti kunci itu.</p>}
        <Three label="Posisi" step={0.1} value={o.pos} onChange={(pos) => editSel({ pos })} />
        <Three label="Putaran" step={5} value={o.rot} onChange={(rot) => editSel({ rot })} />
        <Slider label="Skala" min={0.05} max={5} step={0.05} value={o.scale[0]} onChange={(scale) => editSel({ scale }, 200)} />
      </section>
      <section>
        <h4>Gerak</h4>
        <Select label="Cara masuk" value={timing.type} options={INS.map((k) => [k, IN_NAMES[k]])} onChange={(type) => editSel({ in: { type, at: timing.at ?? 0, dur: timing.dur } })} />
        {timing.type !== 'none' && <><Slider label="Mulai" unit=" dtk" min={0} max={useMotion.getState().scene?.duration ?? 10} step={0.1} value={timing.at ?? 0} onChange={(at) => editSel({ in: { type: timing.type, at, dur: timing.dur } }, 200)} /><Slider label="Lama masuk" unit=" dtk" min={0.1} max={4} step={0.1} value={timing.dur} onChange={(dur) => editSel({ in: { type: timing.type, at: timing.at ?? 0, dur } }, 200)} /></>}
        <Select label="Gerak terus-menerus" value={o.loop?.type ?? 'none'} options={LOOPS.map((k) => [k, LOOP_NAMES[k]])} onChange={(type) => editSel({ loop: { type, speed: o.loop?.speed ?? 1, amount: o.loop?.amount ?? 1 } })} />
      </section>
    </div>
  )
}

function ScenePanel() {
  const { scene: s, list, id, raw } = useMotion()
  if (!s) return null
  const cam = raw?.camera as Record<string, unknown> | undefined
  const addObj = async (type: Obj['type']) => {
    const spec: Record<string, unknown> = { id: `${type}-${uid().slice(0, 4)}`, type, in: { type: 'pop', at: 0, dur: 0.7 } }
    if (type === 'text') spec.width = 2
    if (type === 'particles') delete spec.in
    if (['image', 'video', 'model'].includes(type)) { const f = await pickFile(ACCEPT[type]!); if (!f) return; spec.src = await keepFile(f) }
    edit((r) => { (r.objects ??= []).push(spec) })
    useMotion.getState().set({ sel: spec.id as string })
  }
  return (
    <div className="stack">
      <section><h4>Tambah objek</h4><div className="motion-add">{ADD.map((t) => <button key={t} type="button" className="btn" onClick={() => void addObj(t)}>{TYPE_NAMES[t]}</button>)}</div></section>
      <section><h4>Isi adegan</h4><div className="motion-list">{s.objects.map((o) => <button key={o.id} type="button" className="menu-item" onClick={() => useMotion.getState().set({ sel: o.id })}><Box size={14} /><span className="ellipsis">{o.id}</span><kbd>{TYPE_NAMES[o.type]}</kbd></button>)}</div></section>
      <section>
        <h4>Kanvas</h4>
        <Segment label="Rasio" value={RATIOS.find(([, w, h]) => w === s.width && h === s.height)?.[0] ?? ''} options={RATIOS.map(([n]) => [n, n])} onChange={(v) => { const r = RATIOS.find(([n]) => n === v)!; edit((x) => { x.width = r[1]; x.height = r[2] }) }} />
        <Slider label="Durasi" unit=" dtk" min={1} max={60} step={0.5} value={s.duration} onChange={(duration) => edit((r) => { r.duration = duration }, 200)} />
        <Color label="Latar atas" value={s.background.from} onChange={(from) => edit((r) => { r.background = { ...(typeof r.background === 'object' ? r.background : { to: s.background.to }), from } }, 200)} />
        <Color label="Latar bawah" value={s.background.to} onChange={(to) => edit((r) => { r.background = { ...(typeof r.background === 'object' ? r.background : { from: s.background.from }), to } }, 200)} />
        <Select label="Pencahayaan" value={s.world.env} options={ENVS.map((e) => [e, ENV_NAMES[e]])} onChange={(env) => edit((r) => { part(r, 'world').env = env })} />
      </section>
      <section>
        <h4>Kamera</h4>
        <div className="motion-add">{CAMERAS.map(([n, c]) => <button key={n} type="button" className="btn" onClick={() => edit((r) => { const next = structuredClone(c) as { keys?: { t: number }[] }; next.keys?.forEach((k) => { if (k.t > s.duration) k.t = s.duration }); r.camera = { fov: s.camera.fov, blur: s.camera.blur, shake: s.camera.shake, ...next } })}>{n}</button>)}</div>
        {([['blur', 'Bokeh'], ['shake', 'Getar genggam']] as const).map(([k, n]) => <Slider key={k} label={n} min={0} max={100} value={Number(cam?.[k] ?? 0)} onChange={(v) => edit((r) => { part(r, 'camera')[k] = v }, 200)} />)}
      </section>
      <section>
        <h4>Hasil akhir</h4>
        <Select label="Look warna" value={s.post.look ?? ''} options={[['', 'Tanpa'], ...MOODS.map((m): [string, string] => [m.id, m.name]), ...FILM_LOOKS.map((f): [string, string] => [f.id, `Film: ${f.title}`]), ...(s.post.look?.startsWith('file:') ? [[s.post.look, 'Dari foto referensi'] as [string, string]] : [])]} onChange={(v) => edit((r) => { const p = part(r, 'post'); if (v) p.look = v; else delete p.look })} />
        {([['bloom', 'Cahaya menyebar'], ['motionBlur', 'Buram gerak'], ['vignette', 'Vignette'], ['grain', 'Grain'], ['chroma', 'Pinggiran warna']] as const).map(([k, n]) => <Slider key={k} label={n} min={0} max={100} value={Number((raw?.post as Record<string, unknown> | undefined)?.[k] ?? s.post[k])} onChange={(v) => edit((r) => { part(r, 'post')[k] = v }, 200)} />)}
        <button type="button" className="btn" onClick={() => void pickFile('audio/*,video/*').then(async (f) => { if (f) { const src = await keepFile(f); edit((r) => { r.sounds = [{ src, fadeOut: 1 }] }) } })}><Upload size={15} />{s.sounds.length ? 'Ganti musik' : 'Tambah musik'}</button>
        {!!s.sounds.length && <button type="button" className="link" onClick={() => edit((r) => { delete r.sounds })}>Hapus musik</button>}
      </section>
      {list.length > 1 && <section><h4>Animasi lain</h4><div className="motion-list">{list.filter((x) => x.id !== id).map((x) => <div key={x.id} className="row"><button type="button" className="menu-item grow" onClick={() => void openMotion(x.id).catch(() => {})}><FolderOpen size={14} /><span className="ellipsis">{x.name}</span></button><IconBtn label={`Hapus ${x.name}`} onClick={() => { if (confirm(`Hapus "${x.name}"? Ini tidak bisa diurungkan.`)) void removeMotion(x.id) }}><Trash2 size={14} /></IconBtn></div>)}</div></section>}
    </div>
  )
}

function ExportBox({ close }: { close: () => void }) {
  const { scene: s, busy } = useMotion(), [quality, setQuality] = useState<Quality>('good'), [error, setError] = useState(''), stop = useRef<AbortController | null>(null), [running, setRunning] = useState(false)
  if (!s) return null
  const run = async () => {
    setError(''); setRunning(true)
    stop.current = new AbortController()
    try { download(await exportVideo({ quality, signal: stop.current.signal }), `${safeName(s.name)}.mp4`); close() } catch (e) { if ((e as Error).name !== 'AbortError') setError((e as Error).message) } finally { setRunning(false) }
  }
  return (
    <Modal title="Ekspor MP4" onClose={() => { stop.current?.abort(); close() }}>
      <Segment label="Mutu" value={quality} options={[['draft', 'Cepat'], ['good', 'Bagus'], ['best', 'Terbaik']]} onChange={setQuality} />
      <p className="muted">{s.width} × {s.height}, {s.fps} bingkai per detik, {s.duration} detik. Mutu lebih tinggi membuat bokeh dan buram gerak lebih halus, tapi lebih lama.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row end"><button type="button" className="btn ghost" onClick={() => { if (running) stop.current?.abort(); else close() }}>Batal</button><button type="button" className="btn primary" disabled={running} onClick={() => void run()}>{running ? <><LoaderCircle size={15} className="spin" />{busy ?? 'Menyiapkan'}</> : <><Download size={15} />Unduh</>}</button></div>
    </Modal>
  )
}

function Viewer() {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => { const h = host.current!; view.className = 'motion-canvas'; h.append(view); return () => view.remove() }, [])
  return <div ref={host} className="motion-view" onClick={(e) => { if (e.target !== view) return; const r = view.getBoundingClientRect(); void pickAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height) }} />
}

export function MotionApp() {
  const { scene, sel, t, playing, busy, error, past, future, set } = useMotion(), [exporting, setExporting] = useState(false), [tab, setTab] = useState<'templates' | 'scene'>('templates')
  useEffect(() => {
    void loadList().then(() => { const id = /^#\/([\w-]+)$/.exec(location.hash)?.[1] ?? useMotion.getState().list[0]?.id; return id ? openMotion(id) : apply(TEMPLATES[0].scene, { id: uid() }) }).catch(() => apply(TEMPLATES[0].scene, { id: uid() })).catch(() => {})
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return
      if (e.code === 'Space') { e.preventDefault(); void play() }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); travel(e.shiftKey ? 'future' : 'past') }
    }
    addEventListener('keydown', key)
    return () => { removeEventListener('keydown', key); pause() }
  }, [])
  const o = scene?.objects.find((x) => x.id === sel)
  return (
    <div className="motion">
      <header className="topbar">
        <div className="side">
          <a className="brand" href="/" aria-label="Cravto Studio, ke beranda"><Logo /><span>Cravto</span></a>
          <div className="segment modes" role="group" aria-label="Mode kerja">
            <button type="button" onClick={() => { location.href = '/' }}><Frame size={15} /><span>Studio</span></button>
            <button type="button" onClick={() => { location.href = '/video.html' }}><Clapperboard size={15} /><span>Video</span></button>
            <button type="button" className="on" aria-pressed><Box size={15} /><span>3D</span></button>
          </div>
          <IconBtn label="Undo (Ctrl+Z)" disabled={!past.length} onClick={() => travel('past')}><Undo2 size={17} /></IconBtn>
          <IconBtn label="Redo (Ctrl+Shift+Z)" disabled={!future.length} onClick={() => travel('future')}><Redo2 size={17} /></IconBtn>
        </div>
        <input className="project-name" aria-label="Nama animasi" key={scene?.name} defaultValue={scene?.name ?? ''} onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== scene?.name) edit((r) => { r.name = name }) }} />
        <div className="side end"><button type="button" className="btn primary" disabled={!scene} onClick={() => { pause(); setExporting(true) }}><Download size={15} />Ekspor</button></div>
      </header>
      <aside className="motion-side">
        {o ? <ObjectPanel key={o.id} o={o} /> : <>
          <Segment label="Panel" value={tab} options={[['templates', 'Template'], ['scene', 'Adegan']]} onChange={setTab} />
          {tab === 'scene' ? <ScenePanel /> : <div className="stack">
            <button type="button" className="btn" onClick={() => { void apply(EMPTY, { id: uid() }).catch(() => {}); setTab('scene') }}><Plus size={15} />Mulai kosong</button>
            {TEMPLATES.map((x) => <button key={x.id} type="button" className="tile mood" onClick={() => void apply(x.scene, { id: uid() }).then(() => play()).catch(() => {})}><Box size={18} /><span>{x.name}<small>{x.note}</small></span></button>)}
          </div>}
        </>}
      </aside>
      <main className="motion-main">
        <Viewer />
        {error && <p className="error motion-note" role="alert">{error}</p>}
        <div className="motion-bar">
          <IconBtn label={playing ? 'Jeda (Spasi)' : 'Putar (Spasi)'} disabled={!scene} onClick={() => void play()}>{playing ? <Pause size={17} /> : <Play size={17} />}</IconBtn>
          <input type="range" aria-label="Waktu" min={0} max={scene?.duration ?? 1} step={0.01} value={t} onChange={(e) => { pause(); seek(Number(e.target.value)) }} style={{ '--b': `${(t / (scene?.duration ?? 1)) * 100}%` } as React.CSSProperties} />
          <span className="muted">{t.toFixed(1)} / {scene?.duration ?? 0} dtk</span>
        </div>
      </main>
      {busy && !exporting && <div className="toast-host"><div className="toast busy"><LoaderCircle size={15} className="spin" />{busy}</div></div>}
      {exporting && <ExportBox close={() => { setExporting(false); set({ busy: null }) }} />}
    </div>
  )
}
