import { useLayoutEffect, useRef } from 'react'
import { Group, Line, Rect, Text } from 'react-konva'
import { Plus } from 'lucide-react'
import { MAX_SLIDES, setSlides } from '../stores/actions'
import { useUI } from '../stores/uiStore'
import type { Box } from './geometry'
import { showSlide } from './view'

/**
 * Area yang tertutup tombol aplikasi, pecahan dari satu slide [x, y, w, h].
 * Perkiraan dari tata letak aplikasi saat ini; TikTok dan Instagram tidak menerbitkan angka resmi untuk postingan foto.
 */
export const SAFE: Record<'tiktok' | 'instagram', { label: string; zones: [string, number, number, number, number][] }> = {
  tiktok: { label: 'TikTok', zones: [['Tab atas', 0, 0, 1, 0.07], ['Tombol', 0.86, 0.36, 0.14, 0.45], ['Nama, caption, musik', 0, 0.81, 1, 0.19]] },
  instagram: { label: 'Instagram', zones: [['1/5', 0.84, 0.02, 0.14, 0.06], ['Titik carousel', 0.3, 0.955, 0.4, 0.045]] },
}

/** Garis potong dan area aman. Digambar di lapisan UI Konva, jadi tidak pernah ikut export. */
export function SliceGuides({ w, h, slideW, zoom, safe }: { w: number; h: number; slideW?: number; zoom: number; safe: 'tiktok' | 'instagram' | null }) {
  const sw = slideW ?? w, n = Math.round(w / sw), px = 1 / zoom
  return (
    <Group listening={false}>
      {/* Tepi halaman: latar hitam tidak boleh menyatu dengan area kerja */}
      <Rect width={w} height={h} stroke="#A1A1AA" strokeWidth={px} opacity={0.4} />
      {safe && Array.from({ length: n }, (_, i) => SAFE[safe].zones.map(([label, x, y, zw, zh]) => (
        <Group key={`${i}${label}`} x={(i + x) * sw} y={y * h}>
          <Rect width={zw * sw} height={zh * h} fill="#0A0A0A" opacity={0.38} />
          <Rect width={zw * sw} height={zh * h} stroke="#FFFFFF" strokeWidth={px} dash={[4 * px, 4 * px]} opacity={0.8} />
          {zw * sw * zoom > 60 && zh * h * zoom > 16 && <Text x={6 * px} y={5 * px} text={label} fontSize={10.5 * px} fontFamily="Inter Variable" fill="#FFFFFF" />}
        </Group>
      )))}
      {slideW && Array.from({ length: n - 1 }, (_, i) => (
        <Group key={i}>
          <Line points={[(i + 1) * sw, 0, (i + 1) * sw, h]} stroke="#0A0A0A" strokeWidth={3 * px} opacity={0.5} />
          <Line points={[(i + 1) * sw, 0, (i + 1) * sw, h]} stroke="#FFFFFF" strokeWidth={1.5 * px} dash={[9 * px, 6 * px]} />
        </Group>
      ))}
    </Group>
  )
}

/** Label tiap slide di atas kanvas dan tombol tambah slide di tepi kanannya. */
export function SliceChrome({ w, h, slideW, zoom, pan }: { w: number; h: number; slideW: number; zoom: number; pan: { x: number; y: number } }) {
  const n = Math.round(w / slideW)
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <button key={i} type="button" className="slide-badge" title={`Dekatkan slide ${i + 1}`} style={{ left: pan.x + (i + 0.5) * slideW * zoom, top: pan.y - 8 }} onClick={() => showSlide(i)}>{slideW * zoom < 64 ? i + 1 : `Slide ${i + 1}`}</button>
      ))}
      {n < MAX_SLIDES && (
        <button type="button" className="slide-add" aria-label="Tambah slide bersambung" title="Tambah slide bersambung" style={{ left: pan.x + w * zoom + 10, top: pan.y + (h * zoom) / 2 }} onClick={() => setSlides(n + 1)}>
          <Plus size={16} /><span>Tambah slide</span>
        </button>
      )}
    </>
  )
}

const R = 20 // tebal penggaris dalam px layar
const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000]

function drawRuler(c: HTMLCanvasElement, len: number, zoom: number, offset: number, horizontal: boolean, colors: { text: string; line: string; sel: string }, sel: [number, number] | null, slideW?: number) {
  const d = devicePixelRatio
  c.width = (horizontal ? len : R) * d; c.height = (horizontal ? R : len) * d
  const x = c.getContext('2d')!
  x.scale(d, d)
  if (!horizontal) { x.translate(R, 0); x.rotate(Math.PI / 2) } // gambar selalu mendatar, sumbu tegak diputar
  const step = STEPS.find((s) => s * zoom >= 56) ?? 10000
  if (sel) { x.fillStyle = colors.sel; x.fillRect(offset + sel[0] * zoom, 0, (sel[1] - sel[0]) * zoom, R) }
  x.font = '9.5px "Inter Variable", sans-serif'
  x.textBaseline = 'top'
  for (let v = Math.floor(-offset / zoom / step) * step; offset + v * zoom < len; v += step) {
    const p = Math.round(offset + v * zoom) + 0.5
    x.fillStyle = colors.text
    x.fillText(String(v), p + 3, horizontal ? 3 : 4)
    x.strokeStyle = colors.line
    x.beginPath()
    for (let i = 0; i < 10; i++) { const q = Math.round(p + (i * step * zoom) / 10) + 0.5, near = horizontal ? R : 0, dir = horizontal ? -1 : 1; x.moveTo(q, near); x.lineTo(q, near + dir * (i === 0 ? R : i === 5 ? 6 : 3)) }
    x.stroke()
  }
  if (slideW) for (let v = 0; offset + v * zoom < len; v += slideW) { x.fillStyle = colors.text; x.fillRect(Math.round(offset + v * zoom) - 0.5, 0, 1.5, R) }
}

export function Rulers({ zoom, pan, viewport, slideW, sel }: { zoom: number; pan: { x: number; y: number }; viewport: { w: number; h: number }; slideW?: number; sel: Box | null }) {
  const top = useRef<HTMLCanvasElement>(null), left = useRef<HTMLCanvasElement>(null)
  const theme = useUI((s) => s.theme)
  useLayoutEffect(() => {
    const css = getComputedStyle(document.documentElement), v = (n: string) => css.getPropertyValue(n).trim()
    const colors = { text: v('--text-2'), line: v('--text-3'), sel: v('--active') }
    drawRuler(top.current!, viewport.w, zoom, pan.x, true, colors, sel && [sel.x, sel.x + sel.w], slideW)
    drawRuler(left.current!, viewport.h, zoom, pan.y, false, colors, sel && [sel.y, sel.y + sel.h])
  }, [zoom, pan, viewport, slideW, sel, theme])
  return (
    <>
      <canvas ref={top} className="ruler" style={{ width: viewport.w, height: R }} aria-hidden="true" />
      <canvas ref={left} className="ruler" style={{ width: R, height: viewport.h }} aria-hidden="true" />
      <span className="ruler corner">px</span>
    </>
  )
}
