import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Pipette, X } from 'lucide-react'
import type { Fill } from '../types'
import { clamp, round } from '../lib/util'
import { useAssets } from '../stores/assetStore'
import { useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M22.5 11.2a8 8 0 1 0 0 9.6" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="23" cy="16" r="2" fill="currentColor" />
    </svg>
  )
}

interface BtnProps { label: string; onClick?: () => void; active?: boolean; disabled?: boolean; children: ReactNode; text?: boolean; testid?: string }
/** Tombol ikon; `text` menampilkan labelnya juga. */
export function IconBtn({ label, onClick, active, disabled, children, text }: BtnProps) {
  return <button type="button" className={`icon-btn${active ? ' on' : ''}${text ? ' wide' : ''}`} title={label} aria-label={label} aria-pressed={active} disabled={disabled} onClick={onClick}>{children}{text && <span>{label}</span>}</button>
}

export function Popover({ trigger, children, label, width = 240, align = 'start', className = 'icon-btn', title }: { trigger: ReactNode; children: ReactNode | ((close: () => void) => ReactNode); label: string; width?: number; align?: 'start' | 'end'; className?: string; title?: string }) {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: 0, top: 0, maxHeight: 400 })
  useLayoutEffect(() => {
    if (!open) return
    const r = btn.current!.getBoundingClientRect()
    const below = innerHeight - r.bottom - 16
    setPos({ left: clamp(align === 'end' ? r.right - width : r.left, 8, innerWidth - width - 8), top: r.bottom + 6, maxHeight: Math.max(160, below) })
  }, [open, align, width])
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => {
      const t = e.target as Element
      if (pop.current?.contains(t) || btn.current?.contains(t) || t.closest('.popover')) return
      setOpen(false)
    }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.current?.focus() } }
    window.addEventListener('pointerdown', down, true); window.addEventListener('keydown', key, true)
    return () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('keydown', key, true) }
  }, [open])
  return (
    <>
      <button ref={btn} type="button" className={`${className}${open ? ' on' : ''}`} aria-label={label} title={title ?? label} aria-expanded={open} onClick={() => setOpen(!open)}>{trigger}</button>
      {open && createPortal(<div ref={pop} className="popover" role="dialog" aria-label={label} style={{ ...pos, width }}>{typeof children === 'function' ? children(() => setOpen(false)) : children}</div>, document.body)}
    </>
  )
}

export function Slider({ label, value, min, max, step = 1, unit = '', onChange, reset }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void; reset?: number }) {
  const id = useId()
  const p = ((value - min) / (max - min)) * 100, zero = min < 0 ? (-min / (max - min)) * 100 : 0
  return (
    <div className="slider">
      <label htmlFor={id} onDoubleClick={() => reset !== undefined && onChange(reset)} title={reset !== undefined ? 'Klik dua kali untuk reset' : undefined}>{label}</label>
      <NumField label={`${label} (angka)`} value={value} min={min} max={max} step={step} unit={unit} onChange={onChange} />
      <input id={id} type="range" min={min} max={max} step={step} value={clamp(value, min, max)} onChange={(e) => onChange(Number(e.target.value))} style={{ '--a': `${Math.min(p, zero)}%`, '--b': `${Math.max(p, zero)}%` } as React.CSSProperties} />
    </div>
  )
}

/** Kolom angka: boleh diketik bebas, diterapkan saat Enter/blur, panah atas/bawah untuk menaikkan. */
export function NumField({ label, value, min = -1e5, max = 1e5, step = 1, unit = '', onChange, prefix }: { label: string; value: number; min?: number; max?: number; step?: number; unit?: string; onChange: (v: number) => void; prefix?: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = String(round(value, step < 0.1 ? 2 : step < 1 ? 1 : 0))
  const apply = (s: string) => { const v = parseFloat(s.replace(',', '.')); if (Number.isFinite(v)) onChange(clamp(v, min, max)); setDraft(null) }
  return (
    <span className="num">
      {prefix && <i>{prefix}</i>}
      <input
        aria-label={label} inputMode="decimal" value={draft ?? shown}
        onFocus={(e) => { setDraft(shown); e.target.select() }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => { if (draft !== null && draft !== shown) apply(draft); else setDraft(null) }}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const v = clamp(value + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1), min, max); onChange(v); setDraft(String(round(v, 2))) }
        }}
      />
      {unit && <i>{unit}</i>}
    </span>
  )
}

const BASIC = ['#000000', '#27272A', '#52525B', '#A1A1AA', '#D4D4D8', '#FFFFFF', '#E5484D', '#F76B15', '#F5D90A', '#30A46C', '#0090FF', '#8E4EC6']
export const cssFill = (f: Fill | null) => (!f ? 'transparent' : f.kind === 'solid' ? f.color : `linear-gradient(${f.angle}deg, ${f.from}, ${f.to})`)

export function Swatches({ colors, onPick, label }: { colors: string[]; onPick: (c: string) => void; label: string }) {
  if (!colors.length) return null
  return <div className="swatch-group"><h4>{label}</h4><div className="swatches">{colors.map((c, i) => <button key={c + i} type="button" style={{ background: c }} title={c} aria-label={`Warna ${c}`} onClick={() => onPick(c)} />)}</div></div>
}

export function ColorEditor({ color, onChange }: { color: string; onChange: (c: string) => void }) {
  const brand = useAssets((s) => s.brand.colors), ref = useUI((s) => s.lastReference)
  const doc = useDoc((s) => s.doc)
  const [hex, setHex] = useState<string | null>(null)
  const used = [...new Set(doc?.pages.flatMap((p) => p.objects.flatMap((o) => (o.type === 'text' || o.type === 'icon' ? [o.color] : o.type === 'shape' ? (o.fill.kind === 'solid' ? [o.fill.color] : [o.fill.from.slice(0, 7), o.fill.to.slice(0, 7)]) : o.type === 'image' ? [] : [o.stroke]))).map((c) => c.toUpperCase()))].slice(0, 12)
  const commit = (v: string) => {
    const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(v.trim())
    if (m) onChange('#' + (m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]).toUpperCase())
    setHex(null)
  }
  return (
    <div className="color-editor">
      <div className="row">
        <label className="well" style={{ background: color }}><Pipette size={16} /><input type="color" aria-label="Pilih warna" value={color.slice(0, 7)} onChange={(e) => onChange(e.target.value.toUpperCase())} /></label>
        <input className="field" aria-label="Kode hex" value={hex ?? color.slice(0, 7).toUpperCase()} onChange={(e) => setHex(e.target.value)} onBlur={() => hex !== null && commit(hex)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') commit(e.currentTarget.value) }} />
      </div>
      <Swatches label="Dipakai di desain" colors={used} onPick={onChange} />
      <Swatches label="Dari foto referensi" colors={ref?.palette ?? []} onPick={onChange} />
      <Swatches label="Brand Kit" colors={brand} onPick={onChange} />
      <Swatches label="Dasar" colors={BASIC} onPick={onChange} />
    </div>
  )
}

export function ColorButton({ label, color, onChange }: { label: string; color: string; onChange: (c: string) => void }) {
  return <Popover label={label} width={252} trigger={<span className="chip" style={{ background: color }} />}><ColorEditor color={color} onChange={onChange} /></Popover>
}

export function FillButton({ label, fill, onChange, allowNone }: { label: string; fill: Fill | null; onChange: (f: Fill | null) => void; allowNone?: boolean }) {
  const [stop, setStop] = useState<'from' | 'to'>('from')
  const base = !fill ? '#FFFFFF' : fill.kind === 'solid' ? fill.color : fill.from
  const kind = fill?.kind ?? 'none'
  return (
    <Popover label={label} width={252} trigger={<span className={`chip${fill ? '' : ' none'}`} style={{ background: cssFill(fill) }} />}>
      <Segment
        value={kind} label="Jenis isian"
        options={[['solid', 'Solid'], ['linear', 'Gradasi'], ...(allowNone ? [['none', 'Transparan'] as [string, string]] : [])]}
        onChange={(k) => onChange(k === 'none' ? null : k === 'solid' ? { kind: 'solid', color: base.slice(0, 7) } : { kind: 'linear', from: base, to: fill?.kind === 'linear' ? fill.to : '#A1A1AA', angle: 180 })}
      />
      {fill?.kind === 'solid' && <ColorEditor color={fill.color} onChange={(color) => onChange({ kind: 'solid', color })} />}
      {fill?.kind === 'linear' && (
        <>
          <div className="grad-bar" style={{ background: `linear-gradient(90deg, ${fill.from}, ${fill.to})` }}>
            {(['from', 'to'] as const).map((s) => <button key={s} type="button" className={stop === s ? 'on' : ''} style={{ background: fill[s] }} aria-label={s === 'from' ? 'Warna awal' : 'Warna akhir'} onClick={() => setStop(s)} />)}
          </div>
          <Slider label="Arah" min={0} max={360} unit="°" value={fill.angle} onChange={(angle) => onChange({ ...fill, angle })} />
          <ColorEditor color={fill[stop]} onChange={(c) => onChange({ ...fill, [stop]: c })} />
        </>
      )}
    </Popover>
  )
}

export function Segment<T extends string>({ value, options, onChange, label }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void; label: string }) {
  return <div className="segment" role="group" aria-label={label}>{options.map(([v, l]) => <button key={v} type="button" aria-pressed={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="toggle"><span>{label}</span><input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} /></label>
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} className={wide ? 'modal wide' : 'modal'} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => { if (e.target === ref.current) onClose() }} onKeyDown={(e) => e.stopPropagation()}>
      <div className="modal-body"><div className="row between"><h2>{title}</h2><button type="button" className="icon-btn" aria-label="Tutup" onClick={onClose}><X size={16} /></button></div>{children}</div>
    </dialog>
  )
}

export function pickFiles(accept: string, multiple = false): Promise<File[]> {
  return new Promise((res) => {
    const i = document.createElement('input')
    i.type = 'file'; i.accept = accept; i.multiple = multiple
    i.onchange = () => res([...(i.files ?? [])])
    i.oncancel = () => res([])
    i.click()
  })
}
export const IMAGE_ACCEPT = 'image/*,.heic,.heif,.svg'
