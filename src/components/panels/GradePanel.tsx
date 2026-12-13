import { useState } from 'react'
import { Columns2, Crosshair, Eye, ImageUp, RotateCcw, Save, Trash2, X } from 'lucide-react'
import type { ImageObj } from '../../types'
import { newGrade, ZERO_ADJUST, type ColorGradeConfig, type GradeAdjust, type GradePreset } from '../../color/types'
import { MOODS } from '../../color/presets'
import { referenceFrom } from '../../color/gradeClient'
import { colorPatch, gradeAll, patchSelected, select, setGrade } from '../../stores/actions'
import { useAssets } from '../../stores/assetStore'
import { findPage, useDoc } from '../../stores/documentStore'
import { useUI } from '../../stores/uiStore'
import { uid } from '../../lib/util'
import { IMAGE_ACCEPT, pickFiles, Segment, Slider, Toggle } from '../ui'
import { GradeThumb } from '../thumbs'

const ADJUST: [keyof GradeAdjust, string, number][] = [
  ['exposure', 'Exposure', -100], ['contrast', 'Contrast', -100], ['highlights', 'Highlights', -100], ['shadows', 'Shadows', -100],
  ['temperature', 'Temperature', -100], ['tint', 'Tint', -100], ['saturation', 'Saturation', -100], ['vibrance', 'Vibrance', -100],
  ['fade', 'Fade / Matte', 0], ['vignette', 'Vignette', 0], ['grain', 'Film Grain', 0],
]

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
  const [name, setName] = useState<string | null>(null)
  const images = findPage(doc, pageId).objects.filter((o): o is ImageObj => o.type === 'image' && !!o.originalSrc)
  const targets = images.filter((o) => sel.includes(o.id))
  const target = targets[0], ids = targets.map((o) => o.id)
  const cfg = target?.colorGradeConfig ?? newGrade()
  const palette = cfg.reference?.palette ?? lastReference?.palette
  const photos = assets.filter((a) => a.kind === 'image').slice(0, 20)

  const change = (p: Partial<ColorGradeConfig>, tag?: string) => setGrade(ids, (c) => ({ ...(c ?? newGrade()), ...p }), tag)
  const applyPreset = (p: GradePreset) => {
    setGrade(ids, () => structuredClone(p.config))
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
        <h4>Mood</h4>
        <div className="grid3">
          {[...presets, ...MOODS].map((p) => (
            <div key={p.id} className="preset">
              <button type="button" className={`tile${cfg.reference && cfg.reference.name === p.config.reference?.name ? ' on' : ''}`} onClick={() => applyPreset(p)}><GradeThumb src={target.originalSrc!} crop={target.crop} config={p.config} /><span className="ellipsis">{p.name}</span></button>
              {p.custom && <button type="button" className="del" aria-label={`Hapus preset ${p.name}`} onClick={() => void removePreset(p.id)}><Trash2 size={12} /></button>}
            </div>
          ))}
        </div>
      </section>

      <section>
        <Segment label="Metode" value={cfg.method} options={[['tonal', 'Tonal + histogram'], ['reinhard', 'Reinhard']]} onChange={(method) => change({ method })} />
        <Slider label="Intensity" min={0} max={100} unit="%" value={cfg.intensity} reset={100} onChange={(intensity) => change({ intensity }, 'grade-i')} />
        <Toggle label="Preserve Luminance" checked={cfg.preserveLuminance} onChange={(preserveLuminance) => change({ preserveLuminance })} />
        <div className="row">
          <button
            type="button" className="btn grow"
            onPointerDown={() => { set({ comparing: true }); window.addEventListener('pointerup', () => set({ comparing: false }), { once: true }) }}
            onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') set({ comparing: true }) }} onKeyUp={() => set({ comparing: false })} onBlur={() => set({ comparing: false })}
          ><Eye size={15} />Tahan: asli</button>
          <button type="button" className={`btn grow${split !== null ? ' on' : ''}`} aria-pressed={split !== null} onClick={() => set({ split: split === null ? 0.5 : null })}><Columns2 size={15} />Before/After</button>
        </div>
      </section>

      <section>
        <div className="row between"><h4>Penyesuaian</h4><button type="button" className="link" onClick={() => change({ adjust: { ...ZERO_ADJUST } })}>Nolkan</button></div>
        {ADJUST.map(([k, label, min]) => (
          <Slider
            key={k} label={label} min={min} max={100} value={cfg.adjust[k]} reset={0}
            onChange={(v) => setGrade(ids, (c) => { const b = c ?? newGrade(); return { ...b, adjust: { ...b.adjust, [k]: v } } }, `grade-${k}`)}
          />
        ))}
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
        <button type="button" className="btn ghost" disabled={!target.colorGradeConfig} onClick={() => setGrade(ids, () => null)}><RotateCcw size={15} />Kembalikan foto asli</button>
      </section>
    </div>
  )
}
