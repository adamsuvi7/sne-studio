import { useState } from 'react'
import { Download, LoaderCircle, Send } from 'lucide-react'
import { makeFiles, type FileOptions } from '../export/files'
import { framesOf } from '../export/frames'
import { zipFiles, type Files } from '../export/slices'
import { canvaReady, sendToCanva } from '../engines/canvaExport/canvaConnectService'
import { frameOf, sizeOf, slideCount } from '../engine/size'
import { download, safeName } from '../lib/util'
import { currentPage } from '../stores/actions'
import { useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'
import { exportProjectFile } from './TopBar'
import { Modal, Segment, Slider, Toggle } from './ui'

const close = () => useUI.getState().set({ modal: null })
type Format = 'png' | 'jpg' | 'pdf' | 'canva' | 'json'

export function ExportDialog() {
  const doc = useDoc((s) => s.doc)!
  const [format, setFormat] = useState<Format>('png')
  const [scale, setScale] = useState(1)
  const [quality, setQuality] = useState(90)
  const [transparent, setTransparent] = useState(false)
  const [scope, setScope] = useState<'page' | 'all'>(doc.pages.length > 1 && !currentPage().slideW ? 'all' : 'page')
  const [cut, setCut] = useState<'slides' | 'whole'>('slides')
  const [skip, setSkip] = useState<number[]>([])
  const [vector, setVector] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [note, setNote] = useState('')

  const pages = scope === 'all' ? doc.pages : [currentPage()]
  const size = sizeOf(doc, pages[0]), one = frameOf(size), pano = pages.some((p) => p.slideW)
  const n = pages.length === 1 ? slideCount(size) : 0 // pilihan per slide hanya masuk akal untuk satu panorama
  const split = cut === 'slides' || format === 'canva'
  const frames = framesOf(doc, pages, { split, slides: n > 1 ? Array.from({ length: n }, (_, i) => i).filter((i) => !skip.includes(i)) : undefined })
  const name = safeName(doc.name)

  const make = (opt: FileOptions) => makeFiles(doc, frames, opt, setBusy)
  const save = async (files: Files) => {
    if (files.length === 1) return download(files[0][1], name + files[0][0].slice(files[0][0].lastIndexOf('.')))
    setBusy('Menyusun ZIP')
    download(await zipFiles(files), `${name}.zip`)
  }
  /** Jalankan ekspor; pesan yang dikembalikan ditampilkan dulu sebelum dialog ditutup. */
  const guard = async (work: () => Promise<string | void>) => {
    setError(''); setNote(''); setBusy('Menyiapkan')
    try {
      const msg = await work()
      if (msg) setNote(msg)
      else { close(); useUI.getState().notify('Export selesai') }
    } catch (e) { setError(e instanceof Error ? e.message : 'Export gagal') } finally { setBusy('') }
  }
  const run = (as: Format = format) => guard(async () => {
    if (as === 'json') return exportProjectFile()
    const { files, rasterText: r } = await make({ format: as === 'canva' ? 'pptx' : as, scale, quality: quality / 100, transparent, vector: vector || as !== format })
    await save(files)
    if (r.length) return `PDF selesai. Teks ini disimpan sebagai gambar karena efek atau font-nya tidak bisa dijadikan vektor: ${r.slice(0, 5).join(', ')}${r.length > 5 ? ', dan lainnya' : ''}.`
  })
  const send = () => {
    const popup = window.open('', 'cravto-canva', 'popup,width=520,height=720') // harus langsung dari klik, kalau tidak diblokir
    void guard(async () => {
      try {
        const { files: d } = await make({ format: 'pptx' })
        if (d.length > 1) throw new Error('Halaman dengan ukuran berbeda harus dikirim satu per satu. Pilih "Halaman ini".')
        const url = await sendToCanva(d[0][1], doc.name, popup, setBusy)
        if (popup && !popup.closed) popup.location.href = url
        else window.open(url, '_blank', 'noopener')
      } catch (e) { popup?.close(); throw e }
    })
  }

  return (
    <Modal title="Export" onClose={() => { if (!busy) close() }}>
      <Segment label="Format" value={format} options={[['png', 'PNG'], ['jpg', 'JPG'], ['pdf', 'PDF'], ['canva', 'Canva'], ['json', 'Proyek']]} onChange={(f) => { setFormat(f); setNote(''); setError('') }} />
      {doc.pages.length > 1 && format !== 'json' && <Segment label="Halaman" value={scope} options={[['page', 'Halaman ini'], ['all', `Semua (${doc.pages.length})`]]} onChange={setScope} />}
      {pano && format !== 'json' && format !== 'canva' && <Segment label="Panorama" value={cut} options={[['slides', 'Potong per slide'], ['whole', 'Panorama utuh']]} onChange={setCut} />}
      {n > 1 && split && format !== 'json' && (
        <div className="slide-pick" role="group" aria-label="Slide yang diekspor">
          {Array.from({ length: n }, (_, i) => <button key={i} type="button" className={`btn${skip.includes(i) ? '' : ' on'}`} aria-label={`Slide ${i + 1}`} aria-pressed={!skip.includes(i)} onClick={() => setSkip(skip.includes(i) ? skip.filter((x) => x !== i) : [...skip, i])}>{i + 1}</button>)}
          <span className="muted">slide yang ikut</span>
        </div>
      )}
      {(format === 'png' || format === 'jpg') && <>
        <Slider label="Skala" min={0.5} max={4} step={0.5} unit="×" value={scale} onChange={setScale} />
        <p className="muted">{Math.round((split ? one.width : size.width) * scale)} × {Math.round(one.height * scale)} px{frames.length > 1 ? `, ${frames.length} file dalam satu ZIP` : ''}</p>
      </>}
      {format === 'jpg' && <Slider label="Kualitas" min={10} max={100} unit="%" value={quality} onChange={setQuality} />}
      {format === 'png' && <Toggle label="Latar transparan" checked={transparent} onChange={setTransparent} />}
      {format === 'pdf' && <>
        <Toggle label="PDF vektor: teks dan bentuk tetap tajam" checked={vector} onChange={setVector} />
        <p className="muted">{vector ? 'Teks bisa dipilih dan dicari. Font diunduh dari internet saat export.' : 'Tiap halaman disimpan sebagai satu gambar beresolusi tinggi.'}</p>
      </>}
      {format === 'canva' && <>
        <p className="muted">PPTX dengan teks dan bentuk asli. Di Canva, buka Create a design, pilih Import file, lalu sunting seperti biasa. Foto, ikon, dan teks melengkung masuk sebagai gambar dengan warna akhirnya.</p>
        <div className="row between connect">
          <span><b>Kirim langsung ke Canva</b><small className="muted">{canvaReady ? 'Canva akan meminta izin sekali.' : 'Siap sambung. Menyala setelah kunci Canva diisi di server.'}</small></span>
          <button type="button" className="btn" disabled={!canvaReady || !!busy || !frames.length} onClick={send}><Send size={15} />Kirim</button>
        </div>
      </>}
      {format === 'json' && <p className="muted">File .cravto.json berisi seluruh desain dan foto asli. Bisa diimpor lagi di perangkat lain.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {note && <p role="status">{note}</p>}
      <div className="row end">
        <button type="button" className="btn ghost" disabled={!!busy} onClick={close}>{note ? 'Tutup' : 'Batal'}</button>
        {format === 'canva' && <button type="button" className="btn" disabled={!!busy || !frames.length} onClick={() => void run('pdf')}>PDF vektor</button>}
        <button type="button" className="btn primary" disabled={!!busy || (format !== 'json' && !frames.length)} onClick={() => void run()}>{busy ? <><LoaderCircle size={15} className="spin" />{busy}</> : <><Download size={15} />{format === 'canva' ? 'Unduh PPTX' : 'Unduh'}</>}</button>
      </div>
    </Modal>
  )
}
