import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Copy, Download, LoaderCircle, Plus, Trash2, X } from 'lucide-react'
import type { Page } from '../types'
import { renderPage } from '../export/render'
import { buildPdf } from '../export/pdf'
import { dpiFor, SIZES } from '../templates/sizes'
import { canvasBlob, download, safeName } from '../lib/util'
import { addPage, currentPage, deletePage, duplicatePage, goPage, movePage, resizeDoc } from '../stores/actions'
import { useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'
import { exportProjectFile } from './TopBar'
import { Modal, NumField, Segment, Slider, Toggle } from './ui'
import { PageThumb } from './thumbs'

const close = () => useUI.getState().set({ modal: null })
type Format = 'png' | 'jpg' | 'pdf' | 'json'

export function ExportDialog() {
  const doc = useDoc((s) => s.doc)!
  const [format, setFormat] = useState<Format>('png')
  const [scale, setScale] = useState(1)
  const [quality, setQuality] = useState(90)
  const [transparent, setTransparent] = useState(false)
  const [scope, setScope] = useState<'page' | 'all'>(doc.pages.length > 1 ? 'all' : 'page')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const run = async () => {
    setError('')
    try {
      if (format === 'json') { setBusy('Menyiapkan file'); await exportProjectFile(); return close() }
      const pages: Page[] = scope === 'all' ? doc.pages : [currentPage()]
      const name = safeName(doc.name)
      const pdf: Parameters<typeof buildPdf>[0] = []
      for (const [i, page] of pages.entries()) {
        setBusy(`Halaman ${i + 1} dari ${pages.length}`)
        const c = await renderPage(doc, page, { scale: format === 'pdf' ? Math.max(2, scale) : scale, transparent: format === 'png' && transparent, placeholders: false, strict: true })
        if (format === 'png') download(await canvasBlob(c, 'image/png'), pages.length > 1 ? `${name}-${i + 1}.png` : `${name}.png`)
        else {
          // JPEG tidak mengenal transparansi: area kosong dibuat putih, bukan hitam
          const ctx = c.getContext('2d')!
          ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height)
          const jpeg = await canvasBlob(c, 'image/jpeg', format === 'pdf' ? 0.95 : quality / 100)
          if (format === 'jpg') download(jpeg, pages.length > 1 ? `${name}-${i + 1}.jpg` : `${name}.jpg`)
          else { const pt = 72 / dpiFor(doc.width, doc.height); pdf.push({ jpeg: new Uint8Array(await jpeg.arrayBuffer()), pxW: c.width, pxH: c.height, ptW: doc.width * pt, ptH: doc.height * pt }) }
        }
        c.width = 0 // lepas memori kanvas sebelum halaman berikutnya
        if (pages.length > 1) await new Promise((r) => setTimeout(r, 250)) // browser menolak unduhan beruntun tanpa jeda
      }
      if (format === 'pdf') download(buildPdf(pdf, doc.name), `${name}.pdf`)
      close()
      useUI.getState().notify('Export selesai')
    } catch (e) { setError(e instanceof Error ? e.message : 'Export gagal') } finally { setBusy('') }
  }
  const many = doc.pages.length > 1 && format !== 'json'
  return (
    <Modal title="Export" onClose={() => { if (!busy) close() }}>
      <Segment label="Format" value={format} options={[['png', 'PNG'], ['jpg', 'JPG'], ['pdf', 'PDF'], ['json', 'Proyek']]} onChange={setFormat} />
      {(format === 'png' || format === 'jpg') && <><Slider label="Skala" min={0.5} max={4} step={0.5} unit="×" value={scale} onChange={setScale} /><p className="muted">{Math.round(doc.width * scale)} × {Math.round(doc.height * scale)} px</p></>}
      {format === 'jpg' && <Slider label="Kualitas" min={10} max={100} unit="%" value={quality} onChange={setQuality} />}
      {format === 'png' && <Toggle label="Latar transparan" checked={transparent} onChange={setTransparent} />}
      {format === 'pdf' && <p className="muted">Tiap halaman disimpan sebagai gambar beresolusi tinggi. Teks di PDF tidak bisa disunting.</p>}
      {format === 'json' && <p className="muted">File .cravto.json berisi seluruh desain dan foto asli. Bisa diimpor lagi di perangkat lain.</p>}
      {many && <Segment label="Halaman" value={scope} options={[['page', 'Halaman ini'], ['all', `Semua (${doc.pages.length})`]]} onChange={setScope} />}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row end"><button type="button" className="btn ghost" disabled={!!busy} onClick={close}>Batal</button><button type="button" className="btn primary" disabled={!!busy} onClick={() => void run()}>{busy ? <><LoaderCircle size={15} className="spin" />{busy}</> : <><Download size={15} />Unduh</>}</button></div>
    </Modal>
  )
}

export function ResizeDialog() {
  const doc = useDoc((s) => s.doc)!
  const [w, setW] = useState(doc.width), [h, setH] = useState(doc.height)
  const apply = (a: number, b: number) => { close(); if (a !== doc.width || b !== doc.height) resizeDoc(a, b) }
  return (
    <Modal title="Magic Resize" onClose={close}>
      <p className="muted">Semua halaman diubah ukurannya dan elemennya ditata ulang. Bisa dibatalkan dengan Undo.</p>
      <div className="grid2">{SIZES.map((s) => <button key={s.id} type="button" className={`btn size${s.w === doc.width && s.h === doc.height ? ' on' : ''}`} onClick={() => apply(s.w, s.h)}><span>{s.name}</span><small>{s.w} × {s.h}</small></button>)}</div>
      <div className="row"><NumField label="Lebar" prefix="L" min={16} max={8000} value={w} onChange={(v) => setW(Math.round(v))} /><NumField label="Tinggi" prefix="T" min={16} max={8000} value={h} onChange={(v) => setH(Math.round(v))} /><button type="button" className="btn primary" onClick={() => apply(w, h)}>Ubah ukuran</button></div>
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
    const scale = Math.min(2, Math.max(1, (Math.max(screen.width, screen.height) * devicePixelRatio) / Math.max(doc.width, doc.height)))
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
