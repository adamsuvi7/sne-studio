import { useEffect, useState } from 'react'
import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignStartHorizontal, AlignStartVertical, ArrowDown, ArrowUp, Brush, ChevronsDown, ChevronsUp,
  Highlighter, PenTool, Plus, Trash2, Upload, X,
} from 'lucide-react'
import type { AssetRecord, DesignObject, TemplateDef, TextEffect, TextObj } from '../../types'
import { CATEGORIES, STARTERS } from '../../templates/starter'
import { SIZES } from '../../templates/sizes'
import { clonePage, makeText } from '../../engine/factory'
import { frameOf, sizeOf, slideCount } from '../../engine/size'
import { naturalWidth } from '../../engine/textLayout'
import { DND, type DragPayload } from '../../engine/StageView'
import { srcUrl } from '../../lib/images'
import { cssFamily, ensureFont } from '../../lib/fonts'
import { uid } from '../../lib/util'
import { addObjects, align, insertImage, patchObjects, patchSelected, reorder, type Edge } from '../../stores/actions'
import { assetInUse, useAssets } from '../../stores/assetStore'
import { findPage, useDoc } from '../../stores/documentStore'
import { useUI, type DrawTool } from '../../stores/uiStore'
import { ColorButton, ColorEditor, IMAGE_ACCEPT, NumField, pickFiles, Segment, Slider } from '../ui'
import { FontPicker } from '../ContextToolbar'
import { TemplateThumb } from '../thumbs'

// ---------------- Templates ----------------
function applyTemplate(t: TemplateDef) {
  const pages = t.pages.map(clonePage)
  const d = useDoc.getState().doc!
  const empty = d.pages.every((p) => !p.objects.length)
  const cur = findPage(d, useUI.getState().pageId), a = sizeOf(d, cur)
  const fits = !t.pages[0].slideW && !cur.slideW && a.width === t.width && a.height === t.height
  useDoc.getState().edit((doc) => {
    if (empty) { doc.width = t.width; doc.height = t.height; doc.pages = pages; return }
    const own = pages.map((p) => (doc.width === t.width && doc.height === t.height ? p : { width: t.width, height: t.height, ...p }))
    // Ukuran sama: halaman aktif diganti. Ukuran lain: disisipkan sesudahnya, isi yang ada tidak disentuh.
    doc.pages.splice(doc.pages.findIndex((p) => p.id === cur.id) + (fits ? 0 : 1), fits ? 1 : 0, ...own)
  })
  useUI.getState().set({ pageId: pages[0].id, sel: [], fitMode: true })
}

export function TemplatesPanel() {
  const { templates, saveTemplate, removeTemplate } = useAssets()
  const doc = useDoc((s) => s.doc)!
  const [cat, setCat] = useState('Semua')
  const all = [...templates, ...STARTERS]
  const list = cat === 'Semua' ? all : cat === 'Milik saya' ? templates : all.filter((t) => t.category === cat)
  const save = () => {
    const category = doc.pages[0].slideW ? 'Seamless Carousel' : SIZES.find((s) => s.w === doc.width && s.h === doc.height)?.name ?? 'Lainnya'
    void saveTemplate({ id: uid(), name: doc.name, category, width: doc.width, height: doc.height, pages: structuredClone(doc.pages), custom: true })
    useUI.getState().notify(`"${doc.name}" disimpan sebagai template`)
  }
  return (
    <div className="stack">
      <select className="field" aria-label="Kategori template" value={cat} onChange={(e) => setCat(e.target.value)}>{['Semua', 'Milik saya', ...CATEGORIES].map((c) => <option key={c}>{c}</option>)}</select>
      <button type="button" className="btn" onClick={save}>Simpan desain ini sebagai template</button>
      <div className="masonry">
        {list.map((t) => (
          <div key={t.id} className="preset">
            <button type="button" className="tpl" onClick={() => applyTemplate(t)}><TemplateThumb t={t} /><span className="ellipsis">{t.name}</span><small>{t.width} × {t.height}{t.pages[0].slideW ? `, ${slideCount(sizeOf(t, t.pages[0]))} slide` : t.pages.length > 1 ? `, ${t.pages.length} halaman` : ''}</small></button>
            {t.custom && <button type="button" className="del" aria-label={`Hapus template ${t.name}`} onClick={() => { if (confirm(`Hapus template "${t.name}"?`)) void removeTemplate(t.id) }}><Trash2 size={12} /></button>}
          </div>
        ))}
      </div>
      {!list.length && <p className="muted">Belum ada template di sini.</p>}
    </div>
  )
}

// ---------------- Text ----------------
interface Pair { name: string; head: Partial<TextObj>; sub: Partial<TextObj> }
const PAIRS: Pair[] = [
  { name: 'Klasik modern', head: { fontFamily: 'Playfair Display', text: 'Musim Baru' }, sub: { fontFamily: 'Inter', text: 'Koleksi pilihan minggu ini' } },
  { name: 'Tegas', head: { fontFamily: 'Anton', text: 'BUKA HARI INI' }, sub: { fontFamily: 'Work Sans', text: 'Pukul sepuluh pagi sampai habis' } },
  { name: 'Anggun', head: { fontFamily: 'Great Vibes', text: 'Selamat datang' }, sub: { fontFamily: 'Montserrat', text: 'DI RUMAH KAMI', letterSpacing: 8 } },
  { name: 'Teknis', head: { fontFamily: 'Space Grotesk', bold: true, text: 'Versi dua' }, sub: { fontFamily: 'Space Mono', text: 'rilis 12 maret' } },
  { name: 'Editorial', head: { fontFamily: 'Instrument Serif', italic: true, text: 'Tentang jeda' }, sub: { fontFamily: 'DM Sans', text: 'Sebuah esai foto' } },
]

/** Teks baru selebar isinya, setelah font-nya siap diukur. */
async function fitText(p: Partial<TextObj>, scale: number): Promise<TextObj> {
  await ensureFont(p.fontFamily ?? 'Inter')
  const o = makeText({ align: 'center', ...p, fontSize: (p.fontSize ?? 48) * scale, letterSpacing: (p.letterSpacing ?? 0) * scale })
  return { ...o, width: Math.ceil(naturalWidth(o)) + 4, height: o.fontSize * o.lineHeight }
}

export function TextPanel() {
  const doc = useDoc((s) => s.doc)!, { headingFont, bodyFont } = useAssets((s) => s.brand)
  const pageId = useUI((s) => s.pageId), f = frameOf(sizeOf(doc, findPage(doc, pageId)))
  const k = Math.min(f.width, f.height) / 1080
  useEffect(() => { void ensureFont(headingFont); void ensureFont(bodyFont) }, [headingFont, bodyFont])
  const add = async (p: Partial<TextObj>) => addObjects([await fitText(p, k)])
  const addPair = async ({ head, sub }: Pair) => {
    const groupId = uid()
    const a = await fitText({ fontSize: 110, ...head }, k), b = await fitText({ fontSize: 34, ...sub }, k)
    const width = Math.max(a.width, b.width)
    addObjects([{ ...a, width, groupId }, { ...b, width, y: a.height + 12 * k, groupId }])
  }
  return (
    <div className="stack">
      <button type="button" className="add-text h" style={{ fontFamily: cssFamily(headingFont) }} onClick={() => void add({ text: 'Tambah judul', fontSize: 96, bold: true, fontFamily: headingFont })}>Tambah judul</button>
      <button type="button" className="add-text s" style={{ fontFamily: cssFamily(headingFont) }} onClick={() => void add({ text: 'Tambah subjudul', fontSize: 54, bold: true, fontFamily: headingFont })}>Tambah subjudul</button>
      <button type="button" className="add-text b" style={{ fontFamily: cssFamily(bodyFont) }} onClick={() => void add({ text: 'Tambah isi teks', fontSize: 32, fontFamily: bodyFont })}>Tambah isi teks</button>
      <section><h4>Pasangan font</h4>{PAIRS.map((p) => <PairCard key={p.name} pair={p} onClick={() => void addPair(p)} />)}</section>
    </div>
  )
}

function PairCard({ pair: { name, head, sub }, onClick }: { pair: Pair; onClick: () => void }) {
  useEffect(() => { void ensureFont(head.fontFamily!); void ensureFont(sub.fontFamily!) }, [head, sub])
  return (
    <button type="button" className="pair" title={name} onClick={onClick}>
      <span style={{ fontFamily: cssFamily(head.fontFamily!), fontWeight: head.bold ? 700 : 400, fontStyle: head.italic ? 'italic' : undefined }}>{head.text}</span>
      <small style={{ fontFamily: cssFamily(sub.fontFamily!), letterSpacing: sub.letterSpacing ? 2 : 0 }}>{sub.text}</small>
    </button>
  )
}

// ---------------- Uploads & Brand ----------------
function AssetGrid({ list }: { list: AssetRecord[] }) {
  const removeAsset = useAssets((s) => s.removeAsset)
  const remove = async (a: AssetRecord) => {
    if (await assetInUse(a.id, useDoc.getState().doc)) return useUI.getState().notify(`"${a.name}" masih dipakai di sebuah desain`, true)
    if (confirm(`Hapus "${a.name}" dari unggahan?`)) await removeAsset(a.id)
  }
  return (
    <div className="masonry">
      {list.map((a) => {
        const image = { src: `asset:${a.id}`, w: a.width, h: a.height, name: a.name }
        return (
          <div key={a.id} className="preset">
            <button
              type="button" className="tile photo" title={a.name} draggable onClick={() => insertImage(image)}
              onDragStart={(e) => { const p: DragPayload = { kind: 'image', image }; e.dataTransfer.setData(DND, JSON.stringify(p)); e.dataTransfer.effectAllowed = 'copy' }}
            ><img src={srcUrl(image.src)} alt={a.name} draggable={false} loading="lazy" style={{ aspectRatio: `${a.width} / ${a.height}` }} /></button>
            <button type="button" className="del" aria-label={`Hapus ${a.name}`} onClick={() => void remove(a)}><Trash2 size={12} /></button>
          </div>
        )
      })}
    </div>
  )
}

export function UploadsPanel() {
  const { assets, upload } = useAssets()
  const [over, setOver] = useState(false)
  const list = assets.filter((a) => a.kind === 'image')
  return (
    <div className="stack">
      <button
        type="button" className={`dropzone${over ? ' on' : ''}`} onClick={() => void pickFiles(IMAGE_ACCEPT, true).then((f) => upload(f))}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void upload([...e.dataTransfer.files]) }}
      ><Upload size={18} /><span>Unggah foto atau SVG</span><small>Klik, atau seret file ke sini. HEIC iPhone didukung.</small></button>
      <p className="muted">Foto tersimpan di browser ini saja, tidak dikirim ke server.</p>
      <AssetGrid list={list} />
    </div>
  )
}

export function BrandPanel() {
  const { brand, setBrand, assets, upload } = useAssets()
  const applyFonts = () => useDoc.getState().edit((d) => {
    const big = Math.min(d.width, d.height) * 0.045 // batas ukuran antara judul dan isi
    for (const p of d.pages) for (const o of p.objects) if (o.type === 'text') o.fontFamily = o.fontSize >= big ? brand.headingFont : brand.bodyFont
  })
  return (
    <div className="stack">
      <section><h4>Palet warna</h4>
        <div className="brand-colors">
          {brand.colors.map((c, i) => (
            <div key={i} className="preset">
              <ColorButton label={`Warna brand ${c}`} color={c} onChange={(v) => setBrand({ colors: brand.colors.map((x, j) => (j === i ? v : x)) })} />
              <button type="button" className="del" aria-label={`Hapus warna ${c}`} onClick={() => setBrand({ colors: brand.colors.filter((_, j) => j !== i) })}><X size={11} /></button>
            </div>
          ))}
          <button type="button" className="icon-btn" aria-label="Tambah warna" title="Tambah warna" onClick={() => setBrand({ colors: [...brand.colors, '#71717A'] })}><Plus size={16} /></button>
        </div>
      </section>
      <section><h4>Font judul</h4><FontPicker value={brand.headingFont} onChange={(headingFont) => setBrand({ headingFont })} /></section>
      <section><h4>Font isi</h4><FontPicker value={brand.bodyFont} onChange={(bodyFont) => setBrand({ bodyFont })} /><button type="button" className="btn" onClick={applyFonts}>Terapkan font ke desain ini</button></section>
      <section><h4>Logo</h4>
        <button type="button" className="btn" onClick={() => void pickFiles(IMAGE_ACCEPT, true).then((f) => upload(f, 'logo'))}><Upload size={15} />Unggah logo</button>
        <AssetGrid list={assets.filter((a) => a.kind === 'logo')} />
      </section>
    </div>
  )
}

// ---------------- Draw ----------------
const TOOLS: [DrawTool, React.ReactNode][] = [['pen', <><PenTool size={15} />Pen</>], ['marker', <><Brush size={15} />Marker</>], ['highlighter', <><Highlighter size={15} />Stabilo</>]]
export function DrawPanel() {
  const { drawing, draw, set } = useUI()
  const change = (p: Partial<typeof draw>) => set({ draw: { ...draw, ...p }, drawing: true, sel: [] })
  return (
    <div className="stack">
      <button type="button" className={`btn${drawing ? ' primary' : ''}`} onClick={() => set({ drawing: !drawing, sel: [] })}>{drawing ? 'Selesai menggambar (Esc)' : 'Mulai menggambar'}</button>
      <Segment label="Alat gambar" value={draw.tool} options={TOOLS} onChange={(tool) => change({ tool })} />
      <Slider label="Ketebalan" min={1} max={80} value={draw.size} onChange={(size) => change({ size })} />
      <Slider label="Penghalusan" min={0} max={100} value={draw.smooth} onChange={(smooth) => change({ smooth })} />
      <ColorEditor color={draw.color} onChange={(color) => change({ color })} />
    </div>
  )
}

// ---------------- Position ----------------
const EDGES: [Edge, string, React.ReactNode][] = [
  ['top', 'Atas', <AlignStartHorizontal size={15} />], ['left', 'Kiri', <AlignStartVertical size={15} />],
  ['middle', 'Tengah', <AlignCenterHorizontal size={15} />], ['center', 'Pusat', <AlignCenterVertical size={15} />],
  ['bottom', 'Bawah', <AlignEndHorizontal size={15} />], ['right', 'Kanan', <AlignEndVertical size={15} />],
]
export function PositionPanel() {
  const doc = useDoc((s) => s.doc)!, { sel, pageId } = useUI()
  const objs = findPage(doc, pageId).objects.filter((o) => sel.includes(o.id)), o = objs[0]
  if (!o) return <p className="muted">Pilih elemen untuk mengatur posisinya.</p>
  const several = objs.length > 1 && !objs.every((x) => x.groupId && x.groupId === o.groupId)
  const size = (k: 'width' | 'height', v: number) => patchObjects([o.id], (x: DesignObject) => {
    if (x.type === 'shape') return { [k]: v }
    if (x.type === 'text' || x.type === 'line') return k === 'width' ? { width: v } : {}
    const r = v / x[k] // foto, ikon, goresan: rasio dijaga
    return { width: x.width * r, height: x.height * r }
  }, 'num')
  return (
    <div className="stack">
      <section><h4>Urutan</h4><div className="grid2">
        <button type="button" className="btn" onClick={() => reorder('forward')}><ArrowUp size={15} />Maju</button>
        <button type="button" className="btn" onClick={() => reorder('backward')}><ArrowDown size={15} />Mundur</button>
        <button type="button" className="btn" onClick={() => reorder('front')}><ChevronsUp size={15} />Terdepan</button>
        <button type="button" className="btn" onClick={() => reorder('back')}><ChevronsDown size={15} />Terbelakang</button>
      </div></section>
      <section><h4>{several ? 'Ratakan antar elemen' : 'Ratakan ke halaman'}</h4><div className="grid2">{EDGES.map(([e, l, i]) => <button key={e} type="button" className="btn" onClick={() => align(e)}>{i}{l}</button>)}</div></section>
      {objs.length === 1 && <section><h4>Ukuran dan posisi</h4><div className="grid2">
        <NumField label="Lebar" prefix="L" value={o.width} min={1} onChange={(v) => size('width', v)} />
        <NumField label="Tinggi" prefix="T" value={o.height} min={1} onChange={(v) => size('height', v)} />
        <NumField label="Posisi X" prefix="X" value={o.x} onChange={(x) => patchObjects([o.id], { x }, 'num')} />
        <NumField label="Posisi Y" prefix="Y" value={o.y} onChange={(y) => patchObjects([o.id], { y }, 'num')} />
        <NumField label="Rotasi" prefix="R" unit="°" value={o.rotation} min={-360} max={360} onChange={(rotation) => patchObjects([o.id], { rotation }, 'num')} />
      </div></section>}
    </div>
  )
}

// ---------------- Text effects ----------------
const EFFECTS: [TextEffect, string, React.CSSProperties][] = [
  ['none', 'Tanpa', {}], ['shadow', 'Shadow', { textShadow: '3px 3px 2px #71717A' }], ['lift', 'Lift', { textShadow: '0 4px 12px #71717A' }],
  ['hollow', 'Hollow', { WebkitTextFillColor: 'transparent', WebkitTextStroke: '1px var(--text)' }], ['outline', 'Outline', { WebkitTextStroke: '4px #71717A', paintOrder: 'stroke' }],
  ['background', 'Background', { background: '#71717A', padding: '0 6px', borderRadius: 4 }],
]
export function EffectsPanel() {
  const doc = useDoc((s) => s.doc)!, { sel, pageId } = useUI()
  const o = findPage(doc, pageId).objects.find((x): x is TextObj => x.type === 'text' && sel.includes(x.id))
  if (!o) return <p className="muted">Pilih teks untuk memberi efek.</p>
  return (
    <div className="stack">
      <div className="grid3">{EFFECTS.map(([e, l, css]) => <button key={e} type="button" className={`tile fx${o.effect === e ? ' on' : ''}`} onClick={() => patchSelected({ effect: e })}><b style={css}>Ag</b><span>{l}</span></button>)}</div>
      {o.effect !== 'none' && <Slider label="Kekuatan" min={0} max={100} value={o.effectAmount} reset={50} onChange={(effectAmount) => patchSelected({ effectAmount }, 'fxa')} />}
      {(o.effect === 'shadow' || o.effect === 'outline' || o.effect === 'background') && <div className="row between"><span>Warna efek</span><ColorButton label="Warna efek" color={o.effectColor} onChange={(effectColor) => patchSelected({ effectColor }, 'fxc')} /></div>}
      <Slider label="Lengkungan" min={-100} max={100} value={o.curve} reset={0} onChange={(curve) => patchSelected({ curve }, 'curve')} />
    </div>
  )
}
