import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, FileSpreadsheet, Images, PersonStanding, Ruler, Scaling, Sparkles, TableProperties, WandSparkles } from 'lucide-react'
import type { AssetRecord, DesignDoc, ImageObj, Page } from '../../types'
import { autoMap, fillPages, parseCsv, slotsOf } from '../../automate/batch'
import { harmonize } from '../../automate/harmonize'
import { restyle, STYLES, VARIANTS, type Keep } from '../../automate/mood'
import { toggleSubject } from '../../automate/subject'
import { referenceFrom } from '../../engines/colorGrading/gradeClient'
import { MOODS } from '../../engines/colorGrading/presets'
import { boxOf } from '../../engine/geometry'
import { sizeOf } from '../../engine/size'
import { fitFont, fontKeys } from '../../engine/textLayout'
import { renderRegions } from '../../export/render'
import { ensureFont } from '../../lib/fonts'
import { currentPage, goPage, replacePages, select } from '../../stores/actions'
import { useAssets } from '../../stores/assetStore'
import { findPage, useDoc } from '../../stores/documentStore'
import { useUI } from '../../stores/uiStore'
import { CascadeForm } from '../dialogs'
import { PageThumb } from '../thumbs'
import { IMAGE_ACCEPT, pickFiles, Toggle } from '../ui'

const notify = (t: string, err?: boolean) => useUI.getState().notify(t, err)

function Tool({ icon, title, hint, children, open }: { icon: ReactNode; title: string; hint: string; children: ReactNode; open?: boolean }) {
  return <details className="tool" open={open}><summary>{icon}<span><b>{title}</b><small>{hint}</small></span><ChevronDown size={15} /></summary><div className="stack tight">{children}</div></details>
}

// ---------------- Auto-Mood ----------------
function MoodTool({ doc, page }: { doc: DesignDoc; page: Page }) {
  const [id, setId] = useState(STYLES[0].id)
  const [keep, setKeep] = useState<Keep>({ color: false, font: false, background: false })
  const [photos, setPhotos] = useState(false), [all, setAll] = useState(false)
  const [fonts, setFonts] = useState('') // id gaya yang font-nya sudah siap diukur
  const style = STYLES.find((s) => s.id === id)!
  useEffect(() => {
    let live = true
    void Promise.all([ensureFont(style.head), ensureFont(style.body)]).then(() => { if (live) setFonts(style.id) })
    return () => { live = false }
  }, [style])
  const make = (p: Page, v: number) => restyle(p, sizeOf(doc, p), style, v, keep, { fit: fitFont, grade: photos ? MOODS.find((m) => m.id === style.grade)?.config : undefined })
  const previews = fonts === id ? VARIANTS.map((_, v) => make(page, v)) : []
  const apply = (v: number) => { replacePages((all ? doc.pages : [page]).map((p) => make(p, v))); notify(`Gaya "${style.name}, ${VARIANTS[v]}" diterapkan. Elemen yang terkunci tidak berubah.`) }
  return (
    <>
      <div className="moods" role="group" aria-label="Palet">
        {STYLES.map((s) => (
          <button key={s.id} type="button" className={`tile mood${s.id === id ? ' on' : ''}`} aria-pressed={s.id === id} onClick={() => setId(s.id)}>
            <i>{[s.paper, s.soft, s.accent, s.ink].map((c) => <b key={c} style={{ background: c }} />)}</i><span>{s.name}<small>{s.head} + {s.body}</small></span>
          </button>
        ))}
      </div>
      <div className="grid3">{VARIANTS.map((v, i) => <button key={v} type="button" className="tpl" disabled={!previews[i]} onClick={() => apply(i)}>{previews[i] && <PageThumb doc={doc} page={previews[i]} max={240} />}<small>{v}</small></button>)}</div>
      <Toggle label="Pertahankan warna elemen" checked={keep.color} onChange={(color) => setKeep({ ...keep, color })} />
      <Toggle label="Pertahankan font" checked={keep.font} onChange={(font) => setKeep({ ...keep, font })} />
      <Toggle label="Pertahankan latar" checked={keep.background} onChange={(background) => setKeep({ ...keep, background })} />
      <Toggle label="Warnai foto sesuai gaya" checked={photos} onChange={setPhotos} />
      {doc.pages.length > 1 && <Toggle label="Terapkan ke semua halaman" checked={all} onChange={setAll} />}
      <p className="muted">Kunci sebuah elemen dulu kalau tidak boleh berubah.</p>
    </>
  )
}

// ---------------- Text Behind Subject ----------------
function SubjectTool({ page }: { page: Page }) {
  const { sel, busy } = useUI()
  const photos = page.objects.filter((o): o is ImageObj => o.type === 'image' && !!o.originalSrc && !o.followId)
  const o = photos.find((x) => sel.includes(x.id)) ?? (photos.length === 1 ? photos[0] : undefined)
  const on = !!o && page.objects.some((x) => x.type === 'image' && x.followId === o.id)
  return (
    <>
      <p className="muted">Orang atau benda di foto dipisahkan, lalu ditaruh di depan teks. Diproses di perangkat ini; pemakaian pertama mengunduh model sekitar 45 MB.</p>
      {o ? <button type="button" className={`btn${on ? '' : ' primary'}`} disabled={!!busy} onClick={() => { select([o.id]); void toggleSubject(o) }}><PersonStanding size={15} />{on ? 'Gabungkan lagi subjeknya' : 'Taruh teks di belakang subjek'}</button>
        : <p className="muted">{photos.length ? 'Pilih satu foto di canvas.' : 'Halaman ini belum punya foto.'}</p>}
    </>
  )
}

// ---------------- Batch Auto-Fill ----------------
function BatchTool({ page }: { page: Page }) {
  const [text, setText] = useState('')
  const [header, setHeader] = useState(true), [match, setMatch] = useState(true)
  const [photos, setPhotos] = useState<AssetRecord[]>([])
  const [over, setOver] = useState<Record<number, string | null>>({})
  const [busy, setBusy] = useState(false)
  const slots = useMemo(() => slotsOf(page), [page])
  const table = useMemo(() => parseCsv(text), [text])
  const width = Math.max(0, ...table.map((r) => r.length))
  const heads = Array.from({ length: width }, (_, i) => (header && table[0]?.[i]) || `Kolom ${i + 1}`), rows = header ? table.slice(1) : table
  const auto = autoMap(heads, page, slots), map = heads.map((_, i) => (i in over ? over[i] : auto[i]))
  const hasPhoto = page.objects.some((o) => o.type === 'image' && !!o.originalSrc && !o.followId)
  const change = (t: string) => { setText(t); setOver({}) }
  const count = Math.min(rows.length || (photos.length && slots.some((s) => s.type === 'image') ? photos.length : 0), 100)

  const run = async () => {
    setBusy(true)
    try {
      await Promise.all(page.objects.flatMap((o) => (o.type === 'text' ? fontKeys(o).map(ensureFont) : [])))
      const main = page.objects.find((o): o is ImageObj => o.type === 'image' && !!o.originalSrc && !o.followId)
      const reference = !match || !main ? null : main.gradeParams?.reference ?? await referenceFrom(main.originalSrc!, main.name)
      const data = rows.length ? rows.slice(0, count) : photos.map(() => [])
      const r = fillPages(page, data, map, useAssets.getState().assets, photos, fitFont, reference)
      useDoc.getState().edit((d) => { d.pages.splice(d.pages.findIndex((p) => p.id === page.id) + 1, 0, ...r.pages) })
      goPage(r.pages[0].id)
      if (r.missing.length) notify(`${r.pages.length} halaman dibuat. Foto ini tidak ada di Unggahan: ${r.missing.slice(0, 3).join(', ')}${r.missing.length > 3 ? ` dan ${r.missing.length - 3} lainnya` : ''}`, true)
      else notify(`${r.pages.length} halaman dibuat dari halaman ini`)
    } catch (e) { notify(e instanceof Error ? e.message : 'Batch gagal', true) } finally { setBusy(false) }
  }
  return (
    <>
      <p className="muted">Halaman ini jadi cetakan. Satu baris data menghasilkan satu halaman baru.</p>
      <textarea className="field area" rows={5} aria-label="Data CSV atau daftar" placeholder={'judul,harga,foto\nEs kopi,Rp18.000,kopi.jpg\nTeh susu,Rp15.000,teh.jpg'} value={text} onChange={(e) => change(e.target.value)} />
      <div className="row">
        <button type="button" className="btn grow" onClick={() => void pickFiles('.csv,.tsv,.txt,text/csv').then(async ([f]) => { if (f) change(await f.text()) })}><FileSpreadsheet size={15} />File CSV</button>
        <button type="button" className="btn grow" onClick={() => void pickFiles(IMAGE_ACCEPT, true).then((f) => useAssets.getState().upload(f)).then((l) => { if (l.length) setPhotos(l) })}><Images size={15} />{photos.length ? `${photos.length} foto` : 'Foto'}</button>
      </div>
      {width > 0 && <Toggle label="Baris pertama adalah judul kolom" checked={header} onChange={setHeader} />}
      {heads.map((h, i) => (
        <label key={i} className="row between map"><span className="ellipsis">{h}</span>
          <select className="field" value={map[i] ?? ''} onChange={(e) => setOver({ ...over, [i]: e.target.value || null })}><option value="">Abaikan</option>{slots.map((s) => <option key={s.id} value={s.id}>{s.type === 'image' ? 'Foto: ' : 'Teks: '}{s.label}</option>)}</select>
        </label>
      ))}
      {hasPhoto && <Toggle label="CopyCat: samakan warna foto baru dengan foto cetakan" checked={match} onChange={setMatch} />}
      <button type="button" className="btn primary" disabled={!count || busy} onClick={() => void run()}><TableProperties size={15} />{count ? `Buat ${count} halaman` : 'Isi data dulu'}</button>
    </>
  )
}

// ---------------- Harmonize ----------------
/** Warna rata-rata di belakang tiap teks, dari hasil gambar sebenarnya (foto, gradasi, dan grading ikut terhitung). */
async function behindTexts(doc: DesignDoc, page: Page): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (const [i, o] of page.objects.entries()) {
    if (o.type !== 'text' || o.hidden) continue
    const b = boxOf(o)
    await renderRegions(doc, { ...page, objects: page.objects.slice(0, i) }, [b], { scale: Math.min(1, 48 / Math.max(b.w, b.h)), maxPhoto: 480, placeholders: true }, (c) => {
      if (!c.width || !c.height) return
      const px = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data, s = [0, 0, 0, 0]
      for (let k = 0; k < px.length; k += 4) { const a = px[k + 3]; s[0] += px[k] * a; s[1] += px[k + 1] * a; s[2] += px[k + 2] * a; s[3] += a }
      if (s[3] / (px.length / 4) > 200) out.set(o.id, '#' + s.slice(0, 3).map((v) => Math.round(v / s[3]).toString(16).padStart(2, '0')).join('').toUpperCase())
    })
  }
  return out
}

async function runHarmonize() {
  const doc = useDoc.getState().doc!, page = currentPage()
  const r = harmonize(page, sizeOf(doc, page), await behindTexts(doc, page))
  if (useDoc.getState().doc !== doc) return notify('Halaman berubah saat diperiksa. Coba lagi.', true)
  if (!r.moved && !r.recolored) return notify('Halaman ini sudah rapi')
  replacePages([r.page])
  notify(`${r.moved} elemen digeser, ${r.recolored} teks diberi warna yang lebih terbaca. Ctrl+Z untuk membatalkan.`)
}

export function AutomatePanel() {
  const doc = useDoc((s) => s.doc)!, pageId = useUI((s) => s.pageId), page = findPage(doc, pageId)
  const [busy, setBusy] = useState(false)
  const live = useRef(true)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])
  return (
    <div className="stack tools">
      <Tool icon={<Sparkles size={17} />} title="Auto-Mood" hint="Palet dan font, tiga variasi" open><MoodTool doc={doc} page={page} /></Tool>
      <Tool icon={<Ruler size={17} />} title="Rapikan instan" hint="Jarak, kesejajaran, kontras teks">
        <p className="muted">Menyejajarkan elemen yang hampir lurus, menyamakan jarak, dan memperbaiki teks yang sulit dibaca.</p>
        <button type="button" className="btn primary" disabled={busy || !page.objects.length} onClick={() => { setBusy(true); void runHarmonize().catch(() => notify('Halaman gagal diperiksa', true)).finally(() => { if (live.current) setBusy(false) }) }}><WandSparkles size={15} />Rapikan halaman ini</button>
      </Tool>
      <Tool icon={<PersonStanding size={17} />} title="Text Behind Subject" hint="Teks di belakang orang atau benda"><SubjectTool page={page} /></Tool>
      <Tool icon={<Scaling size={17} />} title="Smart Cascade Resize" hint="Gandakan ke 1:1, 4:5, 9:16, 16:9"><CascadeForm /></Tool>
      <Tool icon={<TableProperties size={17} />} title="Batch Auto-Fill" hint="Banyak halaman dari CSV atau daftar foto"><BatchTool page={page} /></Tool>
    </div>
  )
}
