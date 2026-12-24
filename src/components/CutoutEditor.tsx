import { useEffect, useRef, useState } from 'react'
import { Redo2, Undo2 } from 'lucide-react'
import type { ImageObj } from '../types'
import { erase, maskOf, swapPhoto } from '../automate/erase'
import { withBusy } from '../automate/vision'
import { composeMask } from '../engine/mask'
import { loadImage } from '../lib/images'
import { uid } from '../lib/util'
import { useAssets } from '../stores/assetStore'
import { findPage, useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'
import { IconBtn, Modal, Segment, Slider, Toggle } from './ui'

const VIEW = 1100
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
interface Work { small: HTMLCanvasElement; mask: HTMLCanvasElement; past: ImageData[]; next: ImageData[]; last?: [number, number] }

/** Kuas untuk tepi potongan (yang diubah hanya mask foto ini), atau `object`: kuas penanda benda yang dihapus dari foto. */
export function CutoutEditor({ object = false }: { object?: boolean }) {
  const doc = useDoc((s) => s.doc)!, { sel, pageId, set, notify } = useUI()
  const [o] = useState(() => findPage(doc, pageId).objects.find((x): x is ImageObj => x.type === 'image' && sel.includes(x.id) && !!x.originalSrc && (object || !!x.maskSrc)))
  const [mode, setMode] = useState<'erase' | 'restore'>('erase'), [size, setSize] = useState(60), [soft, setSoft] = useState(30), [ghost, setGhost] = useState(true)
  const [steps, setSteps] = useState({ undo: 0, redo: 0 })
  const view = useRef<HTMLCanvasElement>(null), ring = useRef<HTMLElement>(null), work = useRef<Work | null>(null)
  const close = () => set({ modal: null })
  const count = (w: Work) => setSteps({ undo: w.past.length, redo: w.next.length })

  const draw = (showGhost: boolean) => {
    const w = work.current, c = view.current
    if (!w || !c) return
    const x = c.getContext('2d')!
    x.clearRect(0, 0, c.width, c.height)
    if (object) {
      const red = canvas(c.width, c.height), r = red.getContext('2d')!
      r.drawImage(w.mask, 0, 0, c.width, c.height)
      r.globalCompositeOperation = 'source-in'; r.fillStyle = '#FF2D55'; r.fillRect(0, 0, c.width, c.height)
      x.drawImage(w.small, 0, 0)
      x.globalAlpha = 0.55; x.drawImage(red, 0, 0); x.globalAlpha = 1
      return
    }
    if (showGhost) { x.globalAlpha = 0.22; x.drawImage(w.small, 0, 0); x.globalAlpha = 1 }
    x.drawImage(composeMask(w.small, w.mask), 0, 0)
  }
  useEffect(() => {
    if (!o) return
    let live = true
    void Promise.all([loadImage(o.originalSrc!), object ? null : loadImage(o.maskSrc!)]).then(([photo, m]) => {
      if (!live || !view.current) return
      const k = Math.min(1, VIEW / Math.max(photo.width, photo.height)), small = canvas(Math.round(photo.width * k), Math.round(photo.height * k)), mask = m ? canvas(m.width, m.height) : maskOf([], photo.width, photo.height)
      small.getContext('2d')!.drawImage(photo, 0, 0, small.width, small.height)
      if (m) mask.getContext('2d', { willReadFrequently: true })!.drawImage(m, 0, 0)
      view.current.width = small.width; view.current.height = small.height
      work.current = { small, mask, past: [], next: [] }
      draw(true)
    }, () => useUI.getState().notify('Foto tidak bisa dibuka', true))
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- disiapkan sekali saat dialog dibuka
  }, [o])
  if (!o) return null

  const snap = (w: Work) => w.mask.getContext('2d')!.getImageData(0, 0, w.mask.width, w.mask.height)
  const travel = (from: 'past' | 'next', to: 'past' | 'next') => {
    const w = work.current, s = w?.[from].pop()
    if (!w || !s) return
    w[to].push(snap(w))
    w.mask.getContext('2d')!.putImageData(s, 0, 0)
    draw(ghost); count(w)
  }
  const paint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const w = work.current, r = e.currentTarget.getBoundingClientRect()
    if (ring.current) Object.assign(ring.current.style, { left: `${e.clientX - r.left}px`, top: `${e.clientY - r.top}px`, width: `${size}px`, height: `${size}px`, opacity: '1' })
    if (!w) return
    if (e.type === 'pointerdown') { e.currentTarget.setPointerCapture(e.pointerId); w.past = [...w.past.slice(-9), snap(w)]; w.next = []; w.last = undefined; count(w) } else if (!e.buttons) return
    const k = w.mask.width / r.width, to: [number, number] = [(e.clientX - r.left) * k, (e.clientY - r.top) * k], from = w.last ?? to, R = Math.max(1, (size * k) / 2)
    const x = w.mask.getContext('2d')!, n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / (R * 0.25)))
    x.globalCompositeOperation = (mode === 'erase') !== object ? 'destination-out' : 'source-over'
    for (let i = 1; i <= n; i++) {
      const px = from[0] + ((to[0] - from[0]) * i) / n, py = from[1] + ((to[1] - from[1]) * i) / n, g = x.createRadialGradient(px, py, R * (1 - soft / 100) * 0.98, px, py, R)
      g.addColorStop(0, '#000'); g.addColorStop(1, '#0000')
      x.fillStyle = g
      x.fillRect(px - R, py - R, R * 2, R * 2)
    }
    x.globalCompositeOperation = 'source-over'
    w.last = to
    draw(ghost)
  }
  const save = async () => {
    const w = work.current
    if (!w) return
    if (object) {
      if (!w.past.length) return notify('Tandai dulu benda yang mau dihapus', true)
      close()
      return withBusy('Menghapus objek', async () => { swapPhoto(o, await erase(o.originalSrc!, w.mask, o.name)); notify('Objek dihapus') })
    }
    const blob = await new Promise<Blob | null>((res) => w.mask.toBlob(res, 'image/png'))
    if (!blob) return notify('Potongan gagal disimpan', true)
    const id = uid()
    // Nama kosong: hasil kuas hanya milik foto ini, bukan jawaban bawaan untuk foto yang sama
    await useAssets.getState().addRecord({ id, name: '', kind: 'mask', width: w.mask.width, height: w.mask.height, blob, addedAt: Date.now() })
    useDoc.getState().edit((d) => { for (const p of d.pages) for (const x of p.objects) if (x.id === o.id && x.type === 'image') x.maskSrc = `asset:${id}` })
    close()
  }
  return (
    <Modal title={object ? 'Hapus objek' : 'Rapikan tepi'} wide onClose={close}>
      <div className="row cutout-tools">
        <Segment label="Kuas" value={mode} options={object ? [['erase', 'Tandai'], ['restore', 'Batalkan tanda']] : [['erase', 'Hapus'], ['restore', 'Kembalikan']]} onChange={setMode} />
        <Slider label="Ukuran kuas" min={4} max={240} value={size} onChange={setSize} />
        <Slider label="Kelembutan" min={0} max={100} value={soft} onChange={setSoft} />
        {!object && <Toggle label="Bayangan foto asli" checked={ghost} onChange={(v) => { setGhost(v); draw(v) }} />}
        <IconBtn label="Urungkan" disabled={!steps.undo} onClick={() => travel('past', 'next')}><Undo2 size={16} /></IconBtn>
        <IconBtn label="Ulangi" disabled={!steps.redo} onClick={() => travel('next', 'past')}><Redo2 size={16} /></IconBtn>
      </div>
      <div className="cutout"><span><canvas ref={view} aria-label="Area kuas" onPointerDown={paint} onPointerMove={paint} onPointerLeave={() => { if (ring.current) ring.current.style.opacity = '0' }} /><i ref={ring} /></span></div>
      <div className="row end"><button type="button" className="btn" onClick={close}>Batal</button><button type="button" className="btn primary" onClick={() => void save()}>{object ? 'Hapus objek' : 'Simpan'}</button></div>
    </Modal>
  )
}
