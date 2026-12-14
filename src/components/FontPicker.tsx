import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Search, Upload } from 'lucide-react'
import { cssFamily, ensureFont, FONT_GROUPS, loadCatalog, type FontMeta } from '../lib/fonts'
import { useAssets } from '../stores/assetStore'
import { pickFiles, Popover } from './ui'

function FontOption({ name, active, pick }: { name: string; active: boolean; pick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { void ensureFont(`${name}|400|`); io.disconnect() } })
    io.observe(ref.current!)
    return () => io.disconnect()
  }, [name])
  return <button ref={ref} type="button" className={`font-opt${active ? ' on' : ''}`} style={{ fontFamily: cssFamily(name) }} onClick={pick}>{name}</button>
}

const PICKS = 'Pilihan', OWN = 'Font saya', PAGE = 60
export const FONT_ACCEPT = '.ttf,.otf,.woff,.woff2'

function FontList({ value, pick }: { value: string; pick: (f: string) => void }) {
  const { assets, uploadFonts } = useAssets()
  const [q, setQ] = useState(''), [tab, setTab] = useState(PICKS), [n, setN] = useState(PAGE)
  const [all, setAll] = useState<Record<string, string[]>>({})
  useEffect(() => { void loadCatalog().then((c) => setAll(c.groups), () => {}) }, [])
  const own = assets.filter((a) => a.kind === 'font').map((a) => a.name)
  const groups: Record<string, string[]> = q ? { [OWN]: own, ...(Object.keys(all).length ? all : FONT_GROUPS) } : tab === PICKS ? { [OWN]: own, ...FONT_GROUPS } : { [tab]: all[tab] ?? [] }
  let left = n, total = 0
  const shown = Object.entries(groups).map(([g, list]) => {
    const hit = q ? list.filter((f) => f.toLowerCase().includes(q.toLowerCase())) : list
    total += hit.length
    const part = tab === PICKS && !q ? hit : hit.slice(0, left)
    left -= part.length
    return [g, part] as const
  })
  return (
    <>
      <label className="search"><Search size={14} /><input autoFocus placeholder="Cari dari 1.600+ font" aria-label="Cari font" value={q} onChange={(e) => { setQ(e.target.value); setN(PAGE) }} /></label>
      <div className="tabs" role="group" aria-label="Kelompok font">{[PICKS, ...Object.keys(FONT_GROUPS)].map((t) => <button key={t} type="button" className={!q && tab === t ? 'on' : ''} aria-pressed={tab === t} onClick={() => { setTab(t); setQ(''); setN(PAGE) }}>{t}</button>)}</div>
      {shown.map(([g, list]) => list.length > 0 && <div key={g}><h4>{g}</h4>{list.map((f) => <FontOption key={f} name={f} active={f === value} pick={() => pick(f)} />)}</div>)}
      {(q || tab !== PICKS) && total > n && <button type="button" className="btn" onClick={() => setN(n + PAGE)}>Tampilkan {Math.min(PAGE, total - n)} lagi dari {total}</button>}
      {!total && <p className="muted">Font tidak ditemukan. Unggah file font-nya sendiri.</p>}
      <button type="button" className="btn" onClick={() => void pickFiles(FONT_ACCEPT, true).then(uploadFonts).then((f) => f[0] && pick(f[0].name))}><Upload size={14} />Unggah font (TTF, OTF, WOFF)</button>
    </>
  )
}

export function FontPicker({ value, onChange }: { value: string; onChange: (f: string) => void }) {
  return (
    <Popover label="Font" width={290} className="select" trigger={<><span className="ellipsis" style={{ fontFamily: cssFamily(value) }}>{value}</span><ChevronDown size={14} /></>}>
      {(close) => <FontList value={value} pick={(f) => { void ensureFont(f); onChange(f); close() }} />}
    </Popover>
  )
}

const NAMES: Record<number, string> = { 100: 'Thin', 200: 'ExtraLight', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold', 900: 'Black', 1000: 'ExtraBlack' }
/** Ketebalan yang benar-benar dimiliki font ini. */
export function WeightSelect({ family, value, onChange }: { family: string; value: number; onChange: (w: number) => void }) {
  const [meta, setMeta] = useState<{ family: string; m?: FontMeta } | null>(null)
  useEffect(() => { let live = true; void loadCatalog().then((c) => { if (live) setMeta({ family, m: c.meta.get(family) }) }, () => {}); return () => { live = false } }, [family])
  const m = meta?.family === family ? meta.m : undefined
  const list = m?.range ? Object.keys(NAMES).map(Number).filter((w) => w >= m.range![0] && w <= m.range![1]) : m?.list ?? [400, 700]
  return <select className="field weight" aria-label="Ketebalan huruf" title="Ketebalan huruf" value={value} onChange={(e) => onChange(Number(e.target.value))}>{[...new Set([...list, value])].sort((a, b) => a - b).map((w) => <option key={w} value={w}>{NAMES[w] ?? w}</option>)}</select>
}
