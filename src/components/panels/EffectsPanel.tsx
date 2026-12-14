import { useState } from 'react'
import { Italic, RotateCcw } from 'lucide-react'
import type { TextEffect, TextObj, TextSpan, WarpKind } from '../../types'
import { pieces, styleRange, weightOf } from '../../engine/textLayout'
import { patchObjects, patchSelected } from '../../stores/actions'
import { findPage, useDoc } from '../../stores/documentStore'
import { useUI } from '../../stores/uiStore'
import { FontPicker, WeightSelect } from '../FontPicker'
import { ColorButton, IconBtn, Segment, Slider } from '../ui'

const G = '#71717A'
const EFFECTS: [TextEffect, string, React.CSSProperties][] = [
  ['none', 'Tanpa', {}], ['shadow', 'Shadow', { textShadow: `3px 3px 2px ${G}` }], ['lift', 'Lift', { textShadow: `0 4px 12px ${G}` }],
  ['glow', 'Glow', { textShadow: `0 0 6px ${G}, 0 0 14px ${G}` }], ['neon', 'Neon', { color: '#FFF', textShadow: '0 0 4px #F0F, 0 0 10px #F0F' }],
  ['hollow', 'Hollow', { WebkitTextFillColor: 'transparent', WebkitTextStroke: '1px var(--text)' }], ['outline', 'Outline', { WebkitTextStroke: `4px ${G}`, paintOrder: 'stroke' }],
  ['splice', 'Splice', { WebkitTextFillColor: 'transparent', WebkitTextStroke: '1px var(--text)', textShadow: `3px 3px 0 ${G}` }],
  ['extrude', '3D Blok', { textShadow: `1px 1px 0 ${G}, 2px 2px 0 ${G}, 3px 3px 0 ${G}, 4px 4px 0 ${G}` }], ['echo', 'Echo', { textShadow: `0 5px 0 ${G}99, 0 10px 0 ${G}55` }],
  ['glitch', 'Glitch', { textShadow: '-2px 0 0 #00E5FF, 2px 0 0 #FF2D6F' }], ['background', 'Background', { background: G, padding: '0 6px', borderRadius: 4 }],
]
const COLORED = new Set<TextEffect>(['shadow', 'outline', 'background', 'glow', 'neon', 'splice', 'extrude', 'echo'])
const WARP_NAMES: [WarpKind, string][] = [['arch', 'Busur'], ['wave', 'Ombak'], ['flag', 'Bendera'], ['bulge', 'Gembung'], ['rise', 'Menanjak'], ['side', 'Perspektif']]

type Range = [number, number]
/** Seperti memilih huruf di Phonto: ketuk kata (atau huruf), lalu beri font, warna, dan ukuran sendiri. */
function WordStyles({ o }: { o: TextObj }) {
  const [unit, setUnit] = useState<'word' | 'letter'>('word')
  const [picked, setPicked] = useState<{ text: string; list: Range[] }>({ text: o.text, list: [] })
  const list = picked.text === o.text ? picked.list : []
  const parts = [...o.text.matchAll(unit === 'word' ? /\S+/g : /\S/g)].map((m): Range => [m.index, m.index + m[0].length])
  const on = (r: Range) => list.some((p) => p[0] <= r[0] && p[1] >= r[1])
  const toggle = (r: Range) => setPicked({ text: o.text, list: on(r) ? list.filter((p) => !(p[0] <= r[0] && p[1] >= r[1])) : [...list, r] })
  const cur = list[0] ? pieces(o, o.text.slice(...list[0]), list[0][0])[0]?.style ?? {} : {}
  const apply = (patch: Partial<TextSpan>, tag?: string) => patchObjects([o.id], (x) => {
    let t = x as TextObj
    for (const [a, b] of list) t = { ...t, spans: styleRange(t, a, b, patch) }
    return { spans: t.spans?.length ? t.spans : undefined }
  }, tag)
  const base = weightOf(o)
  return (
    <section>
      <div className="row between"><h4>Gaya per kata</h4>{o.spans?.length ? <button type="button" className="link" onClick={() => patchObjects([o.id], { spans: undefined })}>Seragamkan</button> : null}</div>
      <Segment label="Satuan" value={unit} options={[['word', 'Per kata'], ['letter', 'Per huruf']]} onChange={(u) => { setUnit(u); setPicked({ text: o.text, list: [] }) }} />
      <div className={`words ${unit}`}>{parts.slice(0, 160).map((r) => <button key={r[0]} type="button" className={on(r) ? 'on' : ''} aria-pressed={on(r)} onClick={() => toggle(r)}>{o.text.slice(...r)}</button>)}</div>
      {!list.length ? <p className="muted">Ketuk satu atau beberapa {unit === 'word' ? 'kata' : 'huruf'} untuk memberi gaya yang berbeda.</p> : (
        <div className="stack tight">
          <div className="row"><FontPicker value={cur.fontFamily ?? o.fontFamily} onChange={(fontFamily) => apply({ fontFamily })} /></div>
          <div className="row">
            <WeightSelect family={cur.fontFamily ?? o.fontFamily} value={cur.weight ?? base} onChange={(weight) => apply({ weight })} />
            <IconBtn label="Miring" active={cur.italic ?? o.italic} onClick={() => apply({ italic: !(cur.italic ?? o.italic) })}><Italic size={16} /></IconBtn>
            <ColorButton label="Warna kata" color={cur.color ?? o.color} onChange={(color) => apply({ color }, 'span-c')} />
            <IconBtn label="Kembalikan gaya kata ini" onClick={() => apply({ fontFamily: undefined, weight: undefined, italic: undefined, color: undefined, scale: undefined, dy: undefined })}><RotateCcw size={15} /></IconBtn>
          </div>
          <Slider label="Ukuran kata" min={20} max={400} unit="%" value={(cur.scale ?? 1) * 100} reset={100} onChange={(v) => apply({ scale: v === 100 ? undefined : v / 100 }, 'span-s')} />
          <Slider label="Naik turun" min={-150} max={150} value={-(cur.dy ?? 0) * 100} reset={0} onChange={(v) => apply({ dy: v ? -v / 100 : undefined }, 'span-y')} />
        </div>
      )}
    </section>
  )
}

export function EffectsPanel() {
  const doc = useDoc((s) => s.doc)!, { sel, pageId } = useUI()
  const o = findPage(doc, pageId).objects.find((x): x is TextObj => x.type === 'text' && sel.includes(x.id))
  if (!o) return <p className="muted">Pilih teks untuk memberi efek.</p>
  const warp = o.warp ?? { kind: 'arch' as WarpKind, amount: 0 }
  return (
    <div className="stack">
      <section><h4>Efek</h4>
        <div className="grid4">{EFFECTS.map(([e, l, css]) => <button key={e} type="button" className={`tile fx${o.effect === e ? ' on' : ''}`} onClick={() => patchSelected({ effect: e })}><b style={css}>Ag</b><span>{l}</span></button>)}</div>
        {o.effect !== 'none' && <Slider label="Kekuatan" min={0} max={100} value={o.effectAmount} reset={50} onChange={(effectAmount) => patchSelected({ effectAmount }, 'fxa')} />}
        {COLORED.has(o.effect) && <div className="row between"><span>Warna efek</span><ColorButton label="Warna efek" color={o.effectColor} onChange={(effectColor) => patchSelected({ effectColor }, 'fxc')} /></div>}
      </section>
      <WordStyles key={o.id} o={o} />
      <section><h4>Bentuk</h4>
        <div className="grid3">{WARP_NAMES.map(([k, l]) => <button key={k} type="button" className={`btn${warp.amount && warp.kind === k ? ' on' : ''}`} aria-pressed={!!warp.amount && warp.kind === k} onClick={() => patchSelected({ warp: warp.kind === k && warp.amount ? undefined : { kind: k, amount: warp.amount || 50 } })}>{l}</button>)}</div>
        {!!warp.amount && <Slider label="Kekuatan bentuk" min={-100} max={100} value={warp.amount} reset={0} onChange={(amount) => patchSelected({ warp: { ...warp, amount } }, 'warp')} />}
        <Slider label="Lingkaran" min={-100} max={100} value={o.curve} reset={0} onChange={(curve) => patchSelected({ curve }, 'curve')} />
        <Slider label="Kemiringan" min={-45} max={45} unit="°" value={o.skew ?? 0} reset={0} onChange={(skew) => patchSelected({ skew }, 'skew')} />
        <Slider label="Huruf acak" min={0} max={100} value={o.jitter ?? 0} reset={0} onChange={(jitter) => patchSelected({ jitter }, 'jitter')} />
        <Slider label="Tepi kasar" min={0} max={100} value={o.rough ?? 0} reset={0} onChange={(rough) => patchSelected({ rough }, 'rough')} />
      </section>
    </div>
  )
}
