import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Copy, Plus, Trash2, X } from 'lucide-react'
import { renderPage } from '../export/render'
import { frameOf, sizeOf } from '../engine/size'
import { SIZES, SLIDE_SIZES } from '../templates/sizes'
import { addPage, addPanorama, cascade, currentPage, deletePage, duplicatePage, goPage, MAX_SLIDES, movePage, resizeCurrent } from '../stores/actions'
import { findPage, useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'
import { Modal, NumField, Slider, Toggle } from './ui'
import { PageThumb } from './thumbs'

const close = () => useUI.getState().set({ modal: null })

/** Rasio tujuan Smart Cascade Resize */
export const RATIOS = [
  { id: '1:1', name: 'Kotak 1:1', w: 1080, h: 1080 },
  { id: '4:5', name: 'Potret 4:5', w: 1080, h: 1350 },
  { id: '9:16', name: 'Story 9:16', w: 1080, h: 1920 },
  { id: '16:9', name: 'Lanskap 16:9', w: 1920, h: 1080 },
]
export function CascadeForm({ onDone }: { onDone?: () => void }) {
  const doc = useDoc((s) => s.doc)!, pageId = useUI((s) => s.pageId)
  const f = frameOf(sizeOf(doc, findPage(doc, pageId)))
  const others = RATIOS.filter((r) => Math.abs(r.w / r.h - f.width / f.height) > 0.01)
  const [off, setOff] = useState<string[]>([])
  const pick = others.filter((r) => !off.includes(r.id))
  const run = () => { onDone?.(); cascade(pick); useUI.getState().notify(`${pick.length} halaman baru dibuat. Periksa tata letaknya, lalu ubah seperlunya.`) }
  return (
    <>
      {others.map((r) => <Toggle key={r.id} label={`${r.name} (${r.w} × ${r.h})`} checked={!off.includes(r.id)} onChange={(on) => setOff(on ? off.filter((x) => x !== r.id) : [...off, r.id])} />)}
      <button type="button" className="btn primary" disabled={!pick.length} onClick={run}>Gandakan ke {pick.length} rasio</button>
    </>
  )
}

export function ResizeDialog() {
  const doc = useDoc((s) => s.doc)!, page = currentPage()
  const f = frameOf(sizeOf(doc, page))
  const [w, setW] = useState(f.width), [h, setH] = useState(f.height)
  const apply = (a: number, b: number) => { close(); if (a !== f.width || b !== f.height) resizeCurrent(a, b) }
  const sizes = page.slideW ? SLIDE_SIZES : SIZES
  return (
    <Modal title="Smart Cascade Resize" onClose={close}>
      <p className="muted">Halaman ini digandakan ke rasio lain sebagai halaman baru. Elemen di dekat tepi tetap menempel di tepinya.</p>
      <CascadeForm onDone={close} />
      <hr />
      <h3>Atau ubah ukuran yang sekarang</h3>
      <p className="muted">{page.slideW ? 'Ukuran satu slide. Jumlah slide tidak berubah.' : page.width ? 'Hanya halaman ini yang berubah.' : 'Semua halaman seukuran dokumen ikut berubah.'} Bisa dibatalkan dengan Undo.</p>
      <div className="grid2">{sizes.map((s) => <button key={s.id} type="button" className={`btn size${s.w === f.width && s.h === f.height ? ' on' : ''}`} onClick={() => apply(s.w, s.h)}><span>{s.name}</span><small>{s.w} × {s.h}</small></button>)}</div>
      <div className="row"><NumField label="Lebar" prefix="L" min={16} max={8000} value={w} onChange={(v) => setW(Math.round(v))} /><NumField label="Tinggi" prefix="T" min={16} max={8000} value={h} onChange={(v) => setH(Math.round(v))} /><button type="button" className="btn" onClick={() => apply(w, h)}>Ubah ukuran</button></div>
    </Modal>
  )
}

/** Dipakai dialog editor dan beranda. */
export function CarouselForm({ onCreate }: { onCreate: (name: string, w: number, h: number, slides: number) => void }) {
  const [slides, setSlides] = useState(3)
  return (
    <>
      <Slider label="Jumlah slide" min={2} max={10} value={slides} onChange={(v) => setSlides(Math.round(v))} />
      <div className="sizes">{SLIDE_SIZES.map((s) => <button key={s.id} type="button" className="size-card" onClick={() => onCreate(s.name, s.w, s.h, slides)}><SlideRatio w={s.w} h={s.h} n={slides} /><span>{s.name}</span><small>{slides} × {s.w} × {s.h}</small></button>)}</div>
    </>
  )
}
function SlideRatio({ w, h, n }: { w: number; h: number; n: number }) {
  const k = Math.min(112 / (w * n), 60 / h)
  return <span className="ratio pano">{Array.from({ length: n }, (_, i) => <i key={i} style={{ width: w * k, height: h * k }} />)}</span>
}
export function CarouselDialog() {
  return (
    <Modal title="Seamless Carousel baru" onClose={close}>
      <p className="muted">Satu kanvas panjang yang dipotong rapi per slide saat export. Slide bisa ditambah kapan saja, sampai {MAX_SLIDES}.</p>
      <CarouselForm onCreate={(_, w, h, n) => { close(); addPanorama(w, h, n) }} />
    </Modal>
  )
}

export function GridView() {
  const doc = useDoc((s) => s.doc)!, pageId = useUI((s) => s.pageId)
  const [drag, setDrag] = useState<string | null>(null)
  return (
    <Modal title="Semua halaman" wide onClose={close}>
      <div className="page-grid">
        {doc.pages.map((p, i) => (
          <div key={p.id} className={`page-card${p.id === pageId ? ' on' : ''}`} draggable onDragStart={() => setDrag(p.id)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (drag && drag !== p.id) movePage(drag, i); setDrag(null) }}>
            <button type="button" aria-label={`Buka halaman ${i + 1}`} onClick={() => { goPage(p.id); close() }}><PageThumb doc={doc} page={p} max={420} /></button>
            <div className="row between"><span>{i + 1}</span><span className="row">
              <button type="button" className="icon-btn sm" aria-label={`Majukan halaman ${i + 1}`} title="Geser ke kiri" disabled={i === 0} onClick={() => movePage(p.id, i - 1)}><ChevronLeft size={14} /></button>
              <button type="button" className="icon-btn sm" aria-label={`Mundurkan halaman ${i + 1}`} title="Geser ke kanan" disabled={i === doc.pages.length - 1} onClick={() => movePage(p.id, i + 1)}><ChevronRight size={14} /></button>
              <button type="button" className="icon-btn sm" aria-label={`Duplikat halaman ${i + 1}`} title="Duplikat" onClick={() => duplicatePage(p.id)}><Copy size={14} /></button>
              <button type="button" className="icon-btn sm" aria-label={`Hapus halaman ${i + 1}`} title="Hapus" disabled={doc.pages.length < 2} onClick={() => deletePage(p.id)}><Trash2 size={14} /></button>
            </span></div>
          </div>
        ))}
        <button type="button" className="page-add" onClick={addPage}><Plus size={20} />Tambah halaman</button>
      </div>
    </Modal>
  )
}

export function Preview() {
  const doc = useDoc((s) => s.doc)!
  const [i, setI] = useState(() => Math.max(0, doc.pages.indexOf(currentPage())))
  const [url, setUrl] = useState('')
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = host.current!
    el.focus()
    void el.requestFullscreen?.().catch(() => {}) // layar penuh hanya bonus; pratinjau tetap jalan tanpanya
    const out = () => { if (!document.fullscreenElement) close() }
    document.addEventListener('fullscreenchange', out)
    return () => { document.removeEventListener('fullscreenchange', out); if (document.fullscreenElement) void document.exitFullscreen() }
  }, [])
  useEffect(() => {
    let live = true
    const { width, height } = sizeOf(doc, doc.pages[i])
    const scale = Math.min(2, Math.max(1, (Math.max(screen.width, screen.height) * devicePixelRatio) / Math.max(width, height)))
    renderPage(doc, doc.pages[i], { scale, maxPhoto: 2400, placeholders: false }).then((c) => { if (live) setUrl(c.toDataURL('image/webp', 0.95)) }, () => {})
    return () => { live = false }
  }, [doc, i])
  const go = (d: number) => setI((v) => Math.min(doc.pages.length - 1, Math.max(0, v + d)))
  return (
    <div ref={host} className="preview" tabIndex={-1} role="dialog" aria-label="Preview" onKeyDown={(e) => {
      e.stopPropagation()
      if (e.key === 'Escape') close()
      if (e.key === 'ArrowRight' || e.key === ' ') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }}>
      {url && <img src={url} alt={`Halaman ${i + 1}`} />}
      <div className="preview-bar">
        <button type="button" className="icon-btn" aria-label="Sebelumnya" disabled={i === 0} onClick={() => go(-1)}><ChevronLeft size={18} /></button><span>{i + 1} / {doc.pages.length}</span>
        <button type="button" className="icon-btn" aria-label="Berikutnya" disabled={i === doc.pages.length - 1} onClick={() => go(1)}><ChevronRight size={18} /></button>
        <button type="button" className="icon-btn" aria-label="Tutup preview" onClick={close}><X size={18} /></button>
      </div>
    </div>
  )
}
