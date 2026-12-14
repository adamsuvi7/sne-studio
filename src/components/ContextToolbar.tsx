import {
  AlignCenter, AlignJustify, Aperture, Scissors, AlignLeft, AlignRight, ArrowLeft, ArrowRight, Blend, Bold, ClipboardPaste, Copy, Droplet, FileArchive, Crop as CropIcon, FlipHorizontal2, FlipVertical2, Group as GroupIcon,
  Italic, List, ListOrdered, Lock, Minus, Paintbrush, PaintBucket, Plus, SquareRoundCorner, Strikethrough, SunMedium, Trash2, Underline, Ungroup, Unlock, SeparatorHorizontal, PenLine, PersonStanding, Rotate3d, WandSparkles, Palette, Square,
} from 'lucide-react'
import type { DesignObject, Fill, ImageObj, ShapeObj, TextObj } from '../types'
import { weightOf } from '../engine/textLayout'
import { FontPicker, WeightSelect } from './FontPicker'
import { copyStyle, duplicateSelected, groupSelected, pasteStyle, patchSelected, removeSelected, setBackground, tiltSelected, toggleLock, ungroupSelected } from '../stores/actions'
import { findPage, useDoc } from '../stores/documentStore'
import { MAX_SLIDES, setSlides } from '../stores/actions'
import { sizeOf, slideCount } from '../engine/size'
import { subjectOf, toggleBackground, toggleBehind, toggleSubject } from '../automate/subject'
import { exportSlices } from '../export/slices'
import { useUI, type Panel } from '../stores/uiStore'
import { ColorButton, ColorEditor, FillButton, IconBtn, NumField, Popover, Slider, Toggle } from './ui'

const panel = (p: Panel) => useUI.getState().set({ panel: p })
const ALIGN = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify } as const
const ALIGN_NAMES = { left: 'kiri', center: 'tengah', right: 'kanan', justify: 'kiri-kanan' }, NEXT_ALIGN = { left: 'center', center: 'right', right: 'justify', justify: 'left' } as const

function TextTools({ o }: { o: TextObj }) {
  const A = ALIGN[o.align]
  const size = (v: number) => patchSelected((x) => (x.type === 'text' ? { fontSize: v } : {}), 'size')
  const flag = (k: 'italic' | 'underline' | 'strike') => () => patchSelected({ [k]: !o[k] })
  return (
    <>
      <FontPicker value={o.fontFamily} onChange={(fontFamily) => patchSelected({ fontFamily })} />
      <div className="stepper">
        <button type="button" aria-label="Perkecil huruf" onClick={() => size(Math.max(1, Math.round(o.fontSize) - 1))}><Minus size={13} /></button>
        <NumField label="Ukuran huruf" value={o.fontSize} min={1} max={2000} onChange={size} />
        <button type="button" aria-label="Perbesar huruf" onClick={() => size(Math.round(o.fontSize) + 1)}><Plus size={13} /></button>
      </div>
      <FillButton label="Warna teks" fill={o.fill ?? { kind: 'solid', color: o.color }} onChange={(f) => f && patchSelected(f.kind === 'solid' ? { color: f.color, fill: undefined } : { color: f.from.slice(0, 7), fill: f }, 'color')} />
      <WeightSelect family={o.fontFamily} value={weightOf(o)} onChange={(weight) => patchSelected({ weight, bold: weight >= 600 })} />
      <IconBtn label="Tebal" active={weightOf(o) >= 600} onClick={() => patchSelected({ bold: weightOf(o) < 600, weight: undefined })}><Bold size={16} /></IconBtn>
      <IconBtn label="Miring" active={o.italic} onClick={flag('italic')}><Italic size={16} /></IconBtn>
      <IconBtn label="Garis bawah" active={o.underline} onClick={flag('underline')}><Underline size={16} /></IconBtn>
      <IconBtn label="Coret" active={o.strike} onClick={flag('strike')}><Strikethrough size={16} /></IconBtn>
      <IconBtn label={`Perataan: ${ALIGN_NAMES[o.align]}`} onClick={() => patchSelected({ align: NEXT_ALIGN[o.align] })}><A size={16} /></IconBtn>
      <IconBtn label="Daftar" active={o.list !== 'none'} onClick={() => patchSelected({ list: o.list === 'none' ? 'bullet' : o.list === 'bullet' ? 'number' : 'none' })}>{o.list === 'number' ? <ListOrdered size={16} /> : <List size={16} />}</IconBtn>
      <Popover label="Jarak" trigger={<SeparatorHorizontal size={16} />}>
        <Slider label="Jarak huruf" min={-30} max={150} step={0.5} value={o.letterSpacing} reset={0} onChange={(letterSpacing) => patchSelected({ letterSpacing }, 'ls')} />
        <Slider label="Jarak baris" min={0.4} max={3} step={0.05} value={o.lineHeight} reset={1.2} onChange={(lineHeight) => patchSelected({ lineHeight }, 'lh')} />
      </Popover>
      <IconBtn label="Efek" text onClick={() => panel('effects')}><WandSparkles size={16} /></IconBtn>
      <BehindButton o={o} />
    </>
  )
}

function BehindButton({ o }: { o: TextObj }) {
  const doc = useDoc((s) => s.doc)!, { pageId, busy } = useUI()
  const { behind } = subjectOf(findPage(doc, pageId).objects, o)
  return <IconBtn label={behind ? 'Bawa ke depan subjek' : 'Taruh di belakang subjek'} active={behind} disabled={!!busy} onClick={() => void toggleBehind(o)}><PersonStanding size={16} /></IconBtn>
}

/** Satu klik: semua slide panorama menjadi PNG dalam ZIP. */
async function autoSlice() {
  const doc = useDoc.getState().doc!, { pageId, set, notify } = useUI.getState(), page = findPage(doc, pageId)
  const empty = page.objects.filter((o) => o.type === 'image' && o.isFrame && !o.originalSrc && !o.hidden).length
  set({ busy: 'Menyiapkan slide' })
  try {
    const n = await exportSlices(doc, page, (busy) => set({ busy }))
    notify(`${n} slide tersimpan dalam ZIP${empty ? `, ${empty} slot foto masih kosong` : ''}`)
  } catch (e) { notify(e instanceof Error ? e.message : 'Export gagal', true) } finally { set({ busy: null }) }
}

function StrokeTools({ o }: { o: ShapeObj | ImageObj }) {
  return (
    <>
      <Popover label="Garis tepi" trigger={<Square size={16} />}>
        <Slider label="Tebal garis" min={0} max={80} value={o.strokeWidth} reset={0} onChange={(strokeWidth) => patchSelected({ strokeWidth }, 'sw')} />
        <ColorEditor color={o.stroke} onChange={(stroke) => patchSelected((x) => ('strokeWidth' in x && x.strokeWidth === 0 ? { stroke, strokeWidth: 6 } : { stroke }), 'stroke')} />
      </Popover>
      {!(o.type === 'shape' && (o.shape === 'ellipse' || o.shape === 'heart' || o.shape === 'blob' || o.shape === 'arch')) && (
        <Popover label="Sudut membulat" trigger={<SquareRoundCorner size={16} />}>
          <Slider label="Radius sudut" min={0} max={Math.round(Math.min(o.width, o.height) / 2)} value={o.cornerRadius} reset={0} onChange={(cornerRadius) => patchSelected({ cornerRadius }, 'cr')} />
        </Popover>
      )}
    </>
  )
}

function SubjectButton({ o }: { o: ImageObj }) {
  const doc = useDoc((s) => s.doc)!, { pageId, busy } = useUI()
  const on = findPage(doc, pageId).objects.some((x) => x.type === 'image' && x.followId === o.id)
  return <IconBtn label="Text Behind Subject" text active={on} disabled={!o.originalSrc || !!busy || !!o.followId} onClick={() => void toggleSubject(o)}><PersonStanding size={16} /></IconBtn>
}

function ImageTools({ o }: { o: ImageObj }) {
  const busy = useUI((s) => !!s.busy)
  return (
    <>
      <IconBtn label="CopyCat Grade" text onClick={() => panel('grade')} disabled={!o.originalSrc}><Palette size={16} /></IconBtn>
      <IconBtn label="Foto Pro" text onClick={() => panel('photo')} disabled={!o.originalSrc}><Aperture size={16} /></IconBtn>
      <IconBtn label="Hapus BG" text active={!!o.maskSrc && !o.followId} disabled={!o.originalSrc || !!o.followId || busy} onClick={() => void toggleBackground(o)}><Scissors size={16} /></IconBtn>
      <SubjectButton o={o} />
      <IconBtn label="Crop" text disabled={!o.originalSrc || (o.locked && !o.isFrame)} onClick={() => useUI.getState().set({ cropping: o.id })}><CropIcon size={16} /></IconBtn>
      <Popover label="Balik" trigger={<FlipHorizontal2 size={16} />} width={190}>
        <button type="button" className="menu-item" onClick={() => patchSelected((x) => (x.type === 'image' ? { flipX: !x.flipX } : {}))}><FlipHorizontal2 size={15} />Balik horizontal</button>
        <button type="button" className="menu-item" onClick={() => patchSelected((x) => (x.type === 'image' ? { flipY: !x.flipY } : {}))}><FlipVertical2 size={15} />Balik vertikal</button>
      </Popover>
      <StrokeTools o={o} />
    </>
  )
}

function ShadowTool({ o }: { o: DesignObject }) {
  const s = o.shadow
  const set = (p: object) => patchSelected((x) => ({ shadow: { ...(x.shadow ?? { color: '#000000', blur: 24, x: 0, y: 10 }), ...p } }), 'shadow')
  return (
    <Popover label="Bayangan" trigger={<SunMedium size={16} />}>
      <Toggle label="Bayangan" checked={!!s} onChange={(on) => (on ? set({}) : patchSelected({ shadow: undefined }))} />
      {s && <>
        <Slider label="Lembut" min={0} max={150} value={s.blur} onChange={(blur) => set({ blur })} />
        <Slider label="Geser X" min={-100} max={100} value={s.x} reset={0} onChange={(x) => set({ x })} />
        <Slider label="Geser Y" min={-100} max={100} value={s.y} reset={0} onChange={(y) => set({ y })} />
        <ColorEditor color={s.color} onChange={(color) => set({ color })} />
      </>}
    </Popover>
  )
}

export function ContextToolbar() {
  const doc = useDoc((s) => s.doc)!
  const { sel, pageId, styleClip, cropping, busy } = useUI()
  const page = findPage(doc, pageId)
  const objs = page.objects.filter((o) => sel.includes(o.id))
  const o = objs[0]
  const same = objs.every((x) => x.type === o?.type)
  const grouped = objs.length > 1 && objs.every((x) => x.groupId && x.groupId === o.groupId)

  if (!o) return (
    <div className="toolbar" role="toolbar" aria-label="Halaman">
      <FillButton label="Latar halaman" allowNone fill={page.background} onChange={(f) => setBackground(f, 'bg')} />
      <span className="muted">Latar halaman</span>
      {page.slideW && <>
        <span className="sep" />
        <div className="stepper">
          <button type="button" aria-label="Kurangi slide" disabled={slideCount(sizeOf(doc, page)) <= 2} onClick={() => setSlides(slideCount(sizeOf(doc, page)) - 1)}><Minus size={13} /></button>
          <NumField label="Jumlah slide" value={slideCount(sizeOf(doc, page))} min={2} max={MAX_SLIDES} onChange={(v) => setSlides(Math.round(v))} />
          <button type="button" aria-label="Tambah slide" disabled={slideCount(sizeOf(doc, page)) >= MAX_SLIDES} onClick={() => setSlides(slideCount(sizeOf(doc, page)) + 1)}><Plus size={13} /></button>
        </div>
        <span className="muted">slide, total {sizeOf(doc, page).width} × {sizeOf(doc, page).height} px</span>
        <button type="button" className="btn" disabled={!!busy} onClick={() => void autoSlice()}><FileArchive size={15} />Auto-Slice Export ZIP</button>
      </>}
    </div>
  )
  if (cropping) return <div className="toolbar" role="toolbar"><span className="muted">{o.type === 'image' && o.isFrame ? 'Geser foto di dalam bingkai, gulir untuk zoom. Enter atau klik di luar untuk selesai.' : 'Geser foto di dalam bingkai, atau tarik tepi bingkai. Enter untuk selesai.'}</span></div>
  return (
    <div className="toolbar" role="toolbar" aria-label="Alat elemen">
      {same && o.type === 'text' && <TextTools o={o} />}
      {same && o.type === 'image' && <ImageTools o={o} />}
      {same && o.type === 'shape' && <><FillButton label="Warna isi" fill={o.fill} onChange={(fill) => patchSelected({ fill: fill as Fill }, 'fill')} /><StrokeTools o={o} /><Popover label="Efek kaca" trigger={<Droplet size={16} />}><Slider label="Buram di belakang" min={0} max={80} value={o.blur ?? 0} reset={0} onChange={(blur) => patchSelected({ blur }, 'blur')} /><p className="muted">Terlihat bila warna isinya agak transparan.</p></Popover></>}
      {same && (o.type === 'line' || o.type === 'draw') && <>
        <ColorButton label="Warna garis" color={o.stroke} onChange={(stroke) => patchSelected({ stroke }, 'stroke')} />
        <Popover label="Ketebalan" trigger={<PenLine size={16} />}>
          <Slider label="Ketebalan" min={1} max={120} value={o.strokeWidth} onChange={(strokeWidth) => patchSelected((x) => (x.type === 'line' ? { strokeWidth, height: Math.max(24, strokeWidth * 2), y: x.y + (x.height - Math.max(24, strokeWidth * 2)) / 2 } : { strokeWidth }), 'sw')} />
        </Popover>
      </>}
      {same && o.type === 'line' && <>
        <select className="field" aria-label="Gaya garis" value={o.dash} onChange={(e) => patchSelected({ dash: e.target.value })}><option value="solid">Utuh</option><option value="dashed">Putus-putus</option><option value="dotted">Titik</option></select>
        <IconBtn label="Panah awal" active={o.startArrow} onClick={() => patchSelected({ startArrow: !o.startArrow })}><ArrowLeft size={16} /></IconBtn>
        <IconBtn label="Panah akhir" active={o.endArrow} onClick={() => patchSelected({ endArrow: !o.endArrow })}><ArrowRight size={16} /></IconBtn>
      </>}
      {same && o.type === 'icon' && <>
        <ColorButton label="Warna ikon" color={o.color} onChange={(color) => patchSelected({ color }, 'color')} />
        <Popover label="Ketebalan ikon" trigger={<PenLine size={16} />}><Slider label="Ketebalan" min={0.25} max={4} step={0.05} value={o.strokeWidth} onChange={(strokeWidth) => patchSelected({ strokeWidth }, 'sw')} /></Popover>
        <IconBtn label="Isi penuh" active={o.filled} onClick={() => patchSelected({ filled: !o.filled })}><PaintBucket size={16} /></IconBtn>
      </>}
      <span className="sep" />
      <ShadowTool o={o} />
      <Popover label="Transparansi" trigger={<Blend size={16} />}><Slider label="Opasitas" min={0} max={100} unit="%" value={o.opacity * 100} reset={100} onChange={(v) => patchSelected({ opacity: v / 100 }, 'op')} /></Popover>
      <Popover label="Kemiringan 3D" trigger={<Rotate3d size={16} />}><Slider label="Miring" min={-45} max={45} unit="°" value={o.tilt ?? 0} reset={0} onChange={tiltSelected} /><p className="muted">Beberapa elemen sekaligus miring sebagai satu panel.</p></Popover>
      <IconBtn label="Posisi" text onClick={() => panel('position')}><span /></IconBtn>
      <IconBtn label="Salin gaya" onClick={copyStyle}><Paintbrush size={16} /></IconBtn>
      {styleClip && <IconBtn label="Tempel gaya" onClick={pasteStyle}><ClipboardPaste size={16} /></IconBtn>}
      {objs.length > 1 && (grouped ? <IconBtn label="Pisahkan grup" onClick={ungroupSelected}><Ungroup size={16} /></IconBtn> : <IconBtn label="Gabungkan grup" onClick={groupSelected}><GroupIcon size={16} /></IconBtn>)}
      <span className="sep" />
      <IconBtn label={objs.every((x) => x.locked) ? 'Buka kunci' : 'Kunci'} active={objs.every((x) => x.locked)} onClick={toggleLock}>{objs.every((x) => x.locked) ? <Lock size={16} /> : <Unlock size={16} />}</IconBtn>
      <IconBtn label="Duplikat" onClick={duplicateSelected}><Copy size={16} /></IconBtn>
      <IconBtn label="Hapus" onClick={removeSelected} disabled={objs.every((x) => x.locked)}><Trash2 size={16} /></IconBtn>
    </div>
  )
}
