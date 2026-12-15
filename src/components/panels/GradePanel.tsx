import { useState } from 'react'
import { Clapperboard, Columns2, Crosshair, Eye, FileDown, ImageUp, RotateCcw, Save, Trash2, X } from 'lucide-react'
import type { ImageObj } from '../../types'
import { newGrade, NO_FILM, ZERO_ADJUST, type FilmParams, type FilmStock, type GradeAdjust, type GradeParams, type GradePreset, type InputProfile } from '../../engines/colorGrading/types'
import { MOOD_GROUPS, MOODS } from '../../engines/colorGrading/presets'
import { FILM_LOOKS, filmLookOf } from '../../engines/colorGrading/films'
import { cubeFor, referenceFrom } from '../../engines/colorGrading/gradeClient'
import { colorPatch, gradeAll, patchSelected, select, setGrade } from '../../stores/actions'
import { useAssets } from '../../stores/assetStore'
import { findPage, useDoc } from '../../stores/documentStore'
import { useUI } from '../../stores/uiStore'
import { download, safeName, uid } from '../../lib/util'
import { IMAGE_ACCEPT, pickFiles, Slider } from '../ui'
import { GradeThumb } from '../thumbs'
import { ColorWheels, HslMixer, ToneCurve } from './ColorTools'

const ADJUST: [keyof GradeAdjust, string, number][] = [
  ['exposure', 'Exposure', -100], ['contrast', 'Contrast', -100], ['highlights', 'Highlights', -100], ['shadows', 'Shadows', -100], ['whites', 'Whites', -100], ['blacks', 'Blacks', -100],
  ['temperature', 'Temperature', -100], ['tint', 'Tint', -100], ['saturation', 'Saturation', -100], ['vibrance', 'Vibrance', -100],
  ['fade', 'Fade / Matte', 0],
]
const MATCH: [keyof GradeParams['match'], string][] = [['exact', 'Ketepatan 3D (sama persis)'], ['color', 'Warna'], ['tone', 'Tonal (gelap-terang)'], ['split', 'Split tone 3 arah']]
const FILM: [Exclude<keyof FilmParams, 'stock' | 'stockAmount'>, string][] = [['grain', 'Grain'], ['grainSize', 'Ukuran grain'], ['halation', 'Halation'], ['bloom', 'Bloom / Diffusion'], ['vignette', 'Vignette']]
const STOCK: [FilmStock, string][] = [['none', 'Tanpa film stock'], ['warm', 'Kodak-style Warm'], ['crisp', 'Fuji-style Crisp'], ['noir', 'Noir B&W'], ['matte', 'Matte Editorial'], ['portra', 'Portra-style Skin'], ['ektar', 'Ektar-style Vivid'], ['velvia', 'Velvia-style Landscape'], ['cine', 'Cinema Tungsten'], ['instant', 'Instant Film'], ['silver', 'Silver Gelatin B&W']]
const INPUT: [InputProfile, string][] = [['srgb', 'Standard sRGB'], ['flat', 'Flat / Neutral'], ['slog3', 'Sony S-Log3'], ['applelog', 'Apple Log'], ['dlogm', 'DJI D-Log M (perkiraan)']]

function Palette({ colors }: { colors: string[] }) {
  const { brand, setBrand } = useAssets()
  const doc = useDoc((s) => s.doc)!
  const { sel, pageId, notify } = useUI()
  const colorable = findPage(doc, pageId).objects.some((o) => sel.includes(o.id) && o.type !== 'image')
  return (
    <div className="palette">
      {colors.map((c, i) => (
        <button key={c + i} type="button" style={{ background: c }} title={c} aria-label={`Pakai warna ${c}`} onClick={() => {
          if (colorable) return patchSelected((o) => colorPatch(o, c))
          if (!brand.colors.includes(c)) setBrand({ colors: [...brand.colors, c] })
          notify(`${c} ditambahkan ke Brand Kit. Pilih teks atau bentuk untuk langsung mewarnainya.`)
        }} />
      ))}
    </div>
  )
}

export function GradePanel() {
  const doc = useDoc((s) => s.doc)!
  const { sel, pageId, split, pickRefFor, lastReference, set, notify } = useUI()
  const { presets, assets, upload, savePreset, removePreset } = useAssets()
  const [name, setName] = useState<string | null>(null), [group, setGroup] = useState('Semua')
  const images = findPage(doc, pageId).objects.filter((o): o is ImageObj => o.type === 'image' && !!o.originalSrc)
  const targets = images.filter((o) => sel.includes(o.id))
  const target = targets[0], ids = targets.map((o) => o.id)
  const cfg = target?.gradeParams ?? newGrade()
  const palette = cfg.reference?.palette ?? lastReference?.palette
  const photos = assets.filter((a) => a.kind === 'image').slice(0, 20)
  const film = filmLookOf(cfg)
  const [allFilms, setAllFilms] = useState(false)

  const change = (p: Partial<GradeParams>, tag?: string) => setGrade(ids, (c) => ({ ...(c ?? newGrade()), ...p }), tag)
  const applyPreset = (p: GradePreset) => {
    setGrade(ids, (c) => ({ ...structuredClone(p.config), camera: c?.camera })) // mood hanya warna: lensa yang sudah dipasang tetap
    if (p.config.reference) set({ lastReference: p.config.reference })
  }
  const matchTo = async (src: string, label: string) => {
    try {
      const reference = await referenceFrom(src, label)
      set({ lastReference: reference })
      change({ reference, intensity: cfg.intensity || 100 })
    } catch { notify('Foto referensi tidak bisa dibaca', true) }
  }
  const uploadRef = async () => {
    const [a] = await upload(await pickFiles(IMAGE_ACCEPT))
    if (a) await matchTo(`asset:${a.id}`, a.name)
  }
  const nested = <K extends 'match' | 'adjust' | 'film'>(key: K, p: Partial<GradeParams[K]>, tag: string) =>
    setGrade(ids, (c) => { const b = c ?? newGrade(); return { ...b, [key]: { ...b[key], ...p } } }, `grade-${tag}`)
  const exportCube = async () => {
    const title = cfg.reference?.name ?? 'Cravto grade'
    download(new Blob([await cubeFor(target.originalSrc!, cfg, title)], { type: 'text/plain' }), `${safeName(title)}.cube`)
  }
  const batch = (scope: 'page' | 'project') => notify(`Grading diterapkan ke ${gradeAll(cfg, scope)} foto`)

  if (!target) return (
    <div className="stack">
      <p className="muted">Pilih foto di canvas, lalu pilih foto referensi. Warna, kontras, dan mood-nya dipindahkan otomatis.</p>
      {images.length > 0 && <><h4>Foto di halaman ini</h4><div className="grid3">{images.map((o) => <button key={o.id} type="button" className="tile" title={o.name} onClick={() => select([o.id])}><GradeThumb src={o.originalSrc!} config={null} crop={o.crop} /></button>)}</div></>}
      {palette && <><h4>Warna referensi terakhir</h4><Palette colors={palette} /></>}
    </div>
  )

  return (
    <div className="stack">
      <section>
        <h4>Foto referensi</h4>
        <div className="row">
          <button type="button" className="btn grow" onClick={() => void uploadRef()}><ImageUp size={15} />Unggah</button>
          <button type="button" className={`btn grow${pickRefFor ? ' on' : ''}`} onClick={() => set({ pickRefFor: pickRefFor ? null : ids })}><Crosshair size={15} />Dari canvas</button>
        </div>
        {cfg.reference && (
          <div className="ref-card">
            <div className="row between"><strong className="ellipsis">{cfg.reference.name}</strong><button type="button" className="icon-btn sm" aria-label="Lepas referensi" title="Lepas referensi" onClick={() => change({ reference: null })}><X size={14} /></button></div>
            <Palette colors={cfg.reference.palette} />
          </div>
        )}
        {photos.length > 0 && (
          <div className="strip" aria-label="Unggahan sebagai referensi">
            {photos.map((a) => <button key={a.id} type="button" className="tile" title={`Pakai "${a.name}" sebagai referensi`} onClick={() => void matchTo(`asset:${a.id}`, a.name)}><GradeThumb src={`asset:${a.id}`} config={null} /></button>)}
          </div>
        )}
      </section>

      <section>
        <div className="row between"><h4>Look Film</h4><button type="button" className="link" onClick={() => set({ modal: 'films' })}><Clapperboard size={13} />Putar semua</button></div>
        <p className="muted">Warna ala film terkenal, langsung di fotomu. Atur kekuatannya dengan Intensity di bawah.</p>
        <div className="grid2 film-looks">
          {(allFilms ? FILM_LOOKS : FILM_LOOKS.slice(0, 6)).map((f) => (
            <button key={f.id} type="button" className={`tile film-look${film?.id === f.id ? ' on' : ''}`} aria-pressed={film?.id === f.id} title={f.note} onClick={() => applyPreset(f)}>
              <GradeThumb src={target.originalSrc!} crop={target.crop} config={f.config} />
              <span><b className="ellipsis">{f.title}</b><small className="ellipsis">{`${f.year} · ${f.dop}`}</small></span>
            </button>
          ))}
        </div>
        <button type="button" className="link" onClick={() => setAllFilms(!allFilms)}>{allFilms ? 'Tampilkan lebih sedikit' : `Lihat semua ${FILM_LOOKS.length} look film`}</button>
        {film && <div className="ref-card"><strong>{film.title}</strong><small className="muted">{`${film.year} · Sinematografer ${film.dop}`}</small><span className="muted">{film.note}</span></div>}
      </section>

      <section>
        <h4>Filter dan mood</h4>
        <div className="tabs" role="group" aria-label="Kelompok mood">{['Semua', ...MOOD_GROUPS].map((g) => <button key={g} type="button" className={g === group ? 'on' : ''} aria-pressed={g === group} onClick={() => setGroup(g)}>{g}</button>)}</div>
        <div className="grid3">
          {[...(group === 'Semua' ? presets : []), ...MOODS.filter((m) => group === 'Semua' || m.group === group)].map((p) => (
            <div key={p.id} className="preset">
              <button type="button" className={`tile${cfg.reference && cfg.reference.name === p.config.reference?.name ? ' on' : ''}`} onClick={() => applyPreset(p)}><GradeThumb src={target.originalSrc!} crop={target.crop} config={p.config} /><span className="ellipsis">{p.name}</span></button>
              {p.custom && <button type="button" className="del" aria-label={`Hapus preset ${p.name}`} onClick={() => void removePreset(p.id)}><Trash2 size={12} /></button>}
            </div>
          ))}
        </div>
      </section>

      <section>
        <Slider label="Intensity" min={0} max={100} unit="%" value={cfg.intensity} reset={100} onChange={(intensity) => change({ intensity }, 'grade-i')} />
        <Slider label="Skin Tone Protection" min={0} max={100} unit="%" value={cfg.skin} reset={0} onChange={(skin) => change({ skin }, 'grade-skin')} />
        <div className="row">
          <button
            type="button" className="btn grow"
            onPointerDown={() => { set({ comparing: true }); window.addEventListener('pointerup', () => set({ comparing: false }), { once: true }) }}
            onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') set({ comparing: true }) }} onKeyUp={() => set({ comparing: false })} onBlur={() => set({ comparing: false })}
          ><Eye size={15} />Tahan: asli</button>
          <button type="button" className={`btn grow${split !== null ? ' on' : ''}`} aria-pressed={split !== null} onClick={() => set({ split: split === null ? 0.5 : null })}><Columns2 size={15} />Before/After</button>
        </div>
      </section>

      {cfg.reference && (
        <section>
          <h4>Kekuatan CopyCat</h4>
          {MATCH.map(([k, label]) => <Slider key={k} label={label} min={0} max={100} unit="%" value={cfg.match[k]} reset={100} onChange={(v) => nested('match', { [k]: v }, k)} />)}
        </section>
      )}

      <section>
        <div className="row between"><h4>Penyesuaian</h4><button type="button" className="link" onClick={() => change({ adjust: { ...ZERO_ADJUST } })}>Nolkan</button></div>
        <select className="field" aria-label="Profil input foto" value={cfg.input} onChange={(e) => change({ input: e.target.value as InputProfile })}>{INPUT.map(([v, l]) => <option key={v} value={v}>{`Input: ${l}`}</option>)}</select>
        {ADJUST.map(([k, label, min]) => <Slider key={k} label={label} min={min} max={100} value={cfg.adjust[k]} reset={0} onChange={(v) => nested('adjust', { [k]: v }, k)} />)}
      </section>

      <ToneCurve cfg={cfg} change={change} />
      <HslMixer cfg={cfg} change={change} />
      <ColorWheels cfg={cfg} change={change} />

      <section>
        <div className="row between"><h4>Film</h4><button type="button" className="link" onClick={() => change({ film: { ...NO_FILM } })}>Nolkan</button></div>
        <select className="field" aria-label="Film stock" value={cfg.film.stock} onChange={(e) => nested('film', { stock: e.target.value as FilmStock }, 'stock')}>{STOCK.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        {cfg.film.stock !== 'none' && <Slider label="Kekuatan film" min={0} max={100} unit="%" value={cfg.film.stockAmount} reset={100} onChange={(stockAmount) => nested('film', { stockAmount }, 'stockAmount')} />}
        {FILM.map(([k, label]) => (k !== 'grainSize' || cfg.film.grain > 0) && <Slider key={k} label={label} min={0} max={100} value={cfg.film[k]} reset={NO_FILM[k]} onChange={(v) => nested('film', { [k]: v }, k)} />)}
      </section>

      <section>
        <h4>Terapkan ke semua foto</h4>
        <div className="row">
          <button type="button" className="btn grow" onClick={() => batch('page')}>Halaman ini</button>
          <button type="button" className="btn grow" onClick={() => batch('project')}>Seluruh proyek</button>
        </div>
        {name === null ? <button type="button" className="btn" onClick={() => setName(cfg.reference?.name ?? 'Grade saya')}><Save size={15} />Simpan sebagai preset</button> : (
          <form className="row" onSubmit={(e) => {
            e.preventDefault()
            const n = name.trim() || 'Grade saya', config = structuredClone(cfg)
            if (config.reference) config.reference.name = n
            void savePreset({ id: uid(), name: n, custom: true, config })
            setName(null)
            notify(`Preset "${n}" disimpan`)
          }}>
            <input autoFocus className="field grow" aria-label="Nama preset" value={name} onChange={(e) => setName(e.target.value)} /><button className="btn primary">Simpan</button>
          </form>
        )}
        <button type="button" className="btn" disabled={!target.gradeParams} title="Warna saja; grain, halation, bloom, dan vignette tidak bisa disimpan dalam LUT" onClick={() => void exportCube().catch(() => notify('LUT gagal dibuat', true))}><FileDown size={15} />Export LUT .cube</button>
        <button type="button" className="btn ghost" disabled={!target.gradeParams} onClick={() => setGrade(ids, () => null)}><RotateCcw size={15} />Kembalikan foto asli</button>
      </section>
    </div>
  )
}
