import { useRef } from 'react'
import { Aperture, Eraser, Focus, RotateCcw, Scissors, WandSparkles } from 'lucide-react'
import type { ImageObj } from '../../types'
import { focusAt, needDepth, shootWith } from '../../automate/camera'
import { toggleBackground } from '../../automate/subject'
import { LENSES } from '../../engines/colorGrading/camera'
import { newGrade, NO_CAMERA, type CameraParams } from '../../engines/colorGrading/types'
import { useOriginal } from '../../engine/useObjectImage'
import { select, setGrade } from '../../stores/actions'
import { findPage, useDoc } from '../../stores/documentStore'
import { useUI } from '../../stores/uiStore'
import { Slider } from '../ui'
import { GradeThumb } from '../thumbs'

const LENS_SLIDERS: [keyof CameraParams, string][] = [['bokeh', 'Bokeh (buram latar)'], ['focus', 'Titik fokus'], ['range', 'Tebal bidang tajam'], ['highlight', 'Lampu jadi bulatan'], ['oval', 'Bokeh lonjong']]
const TONE_SLIDERS: [keyof CameraParams, string, number][] = [['denoise', 'Bersihkan noise', 0], ['sharpen', 'Ketajaman', -100], ['clarity', 'Clarity / tekstur', -100], ['dehaze', 'Hilangkan kabut', -100], ['hdr', 'Seimbangkan gelap terang', 0]]

/** Ketuk foto kecil untuk memindahkan fokus, seperti layar kamera. */
function FocusPicker({ o, onFocus }: { o: ImageObj; onFocus: (v: number) => void }) {
  const img = useOriginal(o.originalSrc), ref = useRef<HTMLButtonElement>(null)
  if (!img || !o.depthSrc) return null
  return (
    <button ref={ref} type="button" className="focus-pick" title="Ketuk bagian foto yang harus tajam" aria-label="Ketuk bagian foto yang harus tajam" onClick={(e) => {
      const r = ref.current!.getBoundingClientRect()
      void focusAt(o.depthSrc!, e.detail ? (e.clientX - r.left) / r.width : 0.5, e.detail ? (e.clientY - r.top) / r.height : 0.5).then(onFocus)
    }}><img src={img.src} alt="" draggable={false} /><span><Focus size={13} />Ketuk untuk fokus</span></button>
  )
}

export function PhotoPanel() {
  const doc = useDoc((s) => s.doc)!, { sel, pageId, busy, set } = useUI()
  const images = findPage(doc, pageId).objects.filter((o): o is ImageObj => o.type === 'image' && !!o.originalSrc && !o.followId)
  const targets = images.filter((o) => sel.includes(o.id)), o = targets[0]
  if (!o) return (
    <div className="stack">
      <p className="muted">Pilih foto di canvas untuk mengubah hasil HP menjadi hasil kamera profesional, atau menghapus latarnya.</p>
      {images.length > 0 && <><h4>Foto di halaman ini</h4><div className="grid3">{images.map((p) => <button key={p.id} type="button" className="tile" title={p.name} onClick={() => select([p.id])}><GradeThumb src={p.originalSrc!} config={null} crop={p.crop} /></button>)}</div></>}
    </div>
  )
  const cam = o.gradeParams?.camera ?? NO_CAMERA, ids = targets.map((t) => t.id)
  const change = (p: Partial<CameraParams>, tag?: string) => setGrade(ids, (c) => { const b = c ?? newGrade(); return { ...b, camera: { ...(b.camera ?? NO_CAMERA), ...p } } }, tag)
  return (
    <div className="stack">
      <section>
        <h4>Background dan objek</h4>
        <div className="row">
          <button type="button" className={`btn grow${o.maskSrc ? ' on' : ''}`} disabled={!!busy} onClick={() => void toggleBackground(o)}><Scissors size={15} />{o.maskSrc ? 'Kembalikan latar' : 'Hapus background'}</button>
          {o.maskSrc && <button type="button" className="btn grow" onClick={() => set({ modal: 'cutout' })}><Eraser size={15} />Rapikan tepi</button>}
        </div>
        <button type="button" className="btn" disabled={!!busy} onClick={() => { select([o.id]); set({ modal: 'erase' }) }}><WandSparkles size={15} />Hapus objek di foto</button>
        <p className="muted">Diproses di perangkat ini; fotomu tidak dikirim ke mana pun. Pemakaian pertama mengunduh modelnya.</p>
      </section>
      <section>
        <h4>Jadikan hasil kamera profesional</h4>
        <div className="moods">
          {LENSES.map((l) => <button key={l.id} type="button" className="tile mood" disabled={!!busy} onClick={() => void shootWith(targets, l)}><Aperture size={18} /><span>{l.name}<small>{l.note}</small></span></button>)}
        </div>
      </section>
      <section>
        <div className="row between"><h4>Lensa</h4>{o.gradeParams?.camera && <button type="button" className="link" onClick={() => setGrade(ids, (c) => (c ? { ...c, camera: undefined } : null))}><RotateCcw size={12} /> Lepas kamera</button>}</div>
        {o.depthSrc ? <>
          <FocusPicker o={o} onFocus={(focus) => change({ focus, bokeh: cam.bokeh || 50 })} />
          {LENS_SLIDERS.map(([k, label]) => <Slider key={k} label={label} min={0} max={100} value={cam[k]} reset={NO_CAMERA[k]} onChange={(v) => change({ [k]: v }, `cam-${k}`)} />)}
        </> : <button type="button" className="btn" disabled={!!busy} onClick={() => void needDepth(o)}><Focus size={15} />Siapkan bokeh dan titik fokus</button>}
      </section>
      <section>
        <h4>Sensor</h4>
        {TONE_SLIDERS.map(([k, label, min]) => <Slider key={k} label={label} min={min} max={100} value={cam[k]} reset={0} onChange={(v) => change({ [k]: v }, `cam-${k}`)} />)}
      </section>
    </div>
  )
}
