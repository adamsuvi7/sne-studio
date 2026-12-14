import { useState } from 'react'
import { curveAt } from '../../engines/colorGrading/lut'
import { FLAT_CURVE, HUES, NO_WHEEL, type GradeParams, type HslShift, type Hue, type Wheel, type Wheels } from '../../engines/colorGrading/types'
import { Segment, Slider } from '../ui'

type Change = (p: Partial<GradeParams>, tag?: string) => void
const HUE_NAMES: Record<Hue, [string, string]> = { red: ['Merah', '#E5484D'], orange: ['Oranye (kulit)', '#F08A3C'], yellow: ['Kuning', '#E8C51C'], green: ['Hijau', '#46A758'], aqua: ['Aqua', '#12A594'], blue: ['Biru', '#3E7BFA'], purple: ['Ungu', '#8E4EC6'], magenta: ['Magenta', '#D6409F'] }

/** Delapan rona, masing-masing dengan rona, kejenuhan, dan terangnya sendiri. */
export function HslMixer({ cfg, change }: { cfg: GradeParams; change: Change }) {
  const [hue, setHue] = useState<Hue>('orange')
  const v = cfg.hsl?.[hue] ?? [0, 0, 0]
  const set = (i: number, n: number) => change({ hsl: { ...cfg.hsl, [hue]: v.map((x, j) => (j === i ? n : x)) as HslShift } }, `hsl-${hue}-${i}`)
  return (
    <section>
      <div className="row between"><h4>HSL Mixer: {HUE_NAMES[hue][0]}</h4><button type="button" className="link" onClick={() => change({ hsl: undefined })}>Nolkan</button></div>
      <div className="hues" role="group" aria-label="Rona">{(Object.keys(HUES) as Hue[]).map((h) => <button key={h} type="button" className={h === hue ? 'on' : ''} aria-pressed={h === hue} title={HUE_NAMES[h][0]} aria-label={HUE_NAMES[h][0]} style={{ background: HUE_NAMES[h][1] }} onClick={() => setHue(h)}>{cfg.hsl?.[h]?.some(Boolean) ? '•' : ''}</button>)}</div>
      {['Rona', 'Kejenuhan', 'Terang'].map((l, i) => <Slider key={l} label={l} min={-100} max={100} value={v[i]} reset={0} onChange={(n) => set(i, n)} />)}
    </section>
  )
}

const ZONES: [keyof Wheels, string][] = [['shadow', 'Gelap'], ['mid', 'Tengah'], ['highlight', 'Terang']]
export function ColorWheels({ cfg, change }: { cfg: GradeParams; change: Change }) {
  const [zone, setZone] = useState<keyof Wheels>('shadow')
  const w = cfg.wheels?.[zone] ?? NO_WHEEL
  const set = (p: Partial<Wheel>) => change({ wheels: { ...cfg.wheels, [zone]: { ...w, ...p } } }, `wheel-${zone}`)
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    else if (!e.buttons) return
    const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5
    set({ hue: Math.round(((Math.atan2(-y, x) * 180) / Math.PI + 360) % 360), amount: Math.round(Math.min(1, Math.hypot(x, y) * 2) * 100) })
  }
  const a = (w.hue * Math.PI) / 180, d = w.amount / 200
  return (
    <section>
      <div className="row between"><h4>Color Wheels</h4><button type="button" className="link" onClick={() => change({ wheels: undefined })}>Nolkan</button></div>
      <Segment label="Zona" value={zone} options={ZONES} onChange={setZone} />
      <div className="wheel" onPointerDown={pick} onPointerMove={pick} onDoubleClick={() => set(NO_WHEEL)}><i style={{ left: `${50 + Math.cos(a) * d * 100}%`, top: `${50 - Math.sin(a) * d * 100}%` }} /></div>
      <Slider label="Rona" min={0} max={360} unit="°" value={w.hue} onChange={(hue) => set({ hue })} />
      <Slider label="Kekuatan" min={0} max={100} value={w.amount} reset={0} onChange={(amount) => set({ amount })} />
      <Slider label="Terang" min={-100} max={100} value={w.light} reset={0} onChange={(light) => set({ light })} />
    </section>
  )
}

const CURVES: [string, number[]][] = [['Lurus', FLAT_CURVE], ['Kurva S', [0, 18, 50, 82, 100]], ['S kuat', [0, 11, 50, 89, 100]], ['Matte', [9, 28, 52, 77, 94]], ['Terang', [0, 32, 60, 83, 100]]]
/** Lima titik yang digeser naik turun, seperti kurva Master di Lightroom. */
export function ToneCurve({ cfg, change }: { cfg: GradeParams; change: Change }) {
  const pts = cfg.curve ?? FLAT_CURVE
  const set = (i: number, v: number) => change({ curve: pts.map((p, j) => (j === i ? Math.round(Math.max(0, Math.min(100, v))) : p)) }, 'curve')
  const drag = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    else if (!e.buttons) return
    const r = e.currentTarget.getBoundingClientRect()
    const i = e.type === 'pointerdown' ? Math.round(Math.max(0, Math.min(4, ((e.clientX - r.left) / r.width) * 4))) : Number(e.currentTarget.dataset.i ?? 0)
    e.currentTarget.dataset.i = String(i)
    set(i, 100 - ((e.clientY - r.top) / r.height) * 100)
  }
  const line = Array.from({ length: 51 }, (_, i) => `${i * 2},${100 - curveAt(pts, i * 2)}`).join(' ')
  return (
    <section>
      <h4>Kurva</h4>
      <svg className="curve" viewBox="0 0 100 100" preserveAspectRatio="none" onPointerDown={drag} onPointerMove={drag}>
        {[25, 50, 75].map((g) => <path key={g} d={`M${g} 0V100M0 ${g}H100`} className="grid" />)}
        <polyline points={line} />
        {pts.map((p, i) => <ellipse key={i} cx={i * 25} cy={100 - p} rx="1.8" ry="3.2" tabIndex={0} role="slider" aria-label={`Titik kurva ${i * 25}%`} aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} onKeyDown={(e) => { const d = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0; if (d) { e.preventDefault(); e.stopPropagation(); set(i, p + d) } }} />)}
      </svg>
      <div className="tabs">{CURVES.map(([n, c]) => <button key={n} type="button" className={c.every((v, i) => v === pts[i]) ? 'on' : ''} onClick={() => change({ curve: c === FLAT_CURVE ? undefined : [...c] })}>{n}</button>)}</div>
    </section>
  )
}
