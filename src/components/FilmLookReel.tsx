import { useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Clapperboard, Pause, Play } from 'lucide-react'
import type { Crop, ImageObj } from '../types'
import { FILM_LOOKS } from '../engines/colorGrading/films'
import { gradeImage } from '../engines/colorGrading/gradeClient'
import { setGrade } from '../stores/actions'
import { findPage, useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'
import { loadImage } from '../lib/images'
import { download } from '../lib/util'
import { Modal, Segment } from './ui'

/** Lama tiap look tampil dan lama peralihannya, dalam milidetik. */
const HOLD = 1300, FADE = 320
const MAX = 1080

type Frame = { img: CanvasImageSource; w: number; h: number }
type Shape = 'photo' | 'story'

const close = () => useUI.getState().set({ modal: null })

/** Gambar potongan foto (crop) memenuhi kanvas, dipotong di tengah bila rasionya beda. */
function cover(ctx: CanvasRenderingContext2D, f: Frame, crop: Crop, W: number, H: number) {
  const sw = crop.w * f.w, sh = crop.h * f.h, k = Math.min(sw / W, sh / H), w = W * k, h = H * k
  ctx.drawImage(f.img, crop.x * f.w + (sw - w) / 2, crop.y * f.h + (sh - h) / 2, w, h, 0, 0, W, H)
}

/** Label ala reel: judul film, lalu "tahun · sinematografer". */
function label(ctx: CanvasRenderingContext2D, i: number, W: number, H: number, alpha: number) {
  const f = FILM_LOOKS[i - 1], u = Math.min(W, H * 0.75)
  const title = f ? f.title : 'Foto asli', meta = f ? `${f.year} · ${f.dop}` : 'Sebelum diberi warna'
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.textAlign = 'center'
  ctx.fillStyle = '#fff'
  ctx.shadowColor = 'rgb(0 0 0 / 0.55)'
  ctx.shadowBlur = u * 0.03
  let size = u * 0.068
  ctx.font = `600 ${size}px "Inter Variable", system-ui, sans-serif`
  const room = W * 0.88, tw = ctx.measureText(title).width
  if (tw > room) { size *= room / tw; ctx.font = `600 ${size}px "Inter Variable", system-ui, sans-serif` }
  const y = H * 0.11
  ctx.fillText(title, W / 2, y)
  ctx.globalAlpha = alpha * 0.9
  ctx.font = `400 ${u * 0.036}px "Inter Variable", system-ui, sans-serif`
  ctx.fillText(meta, W / 2, y + u * 0.058)
  ctx.restore()
}

function pickType(): [string, string] | null {
  if (typeof MediaRecorder === 'undefined') return null
  for (const [t, ext] of [['video/mp4;codecs=avc1', 'mp4'], ['video/mp4', 'mp4'], ['video/webm;codecs=vp9', 'webm'], ['video/webm', 'webm']] as const)
    if (MediaRecorder.isTypeSupported(t)) return [t, ext]
  return null
}

/** Tayangan seperti reel "cinema look": foto yang sama berganti-ganti warna film, lengkap dengan labelnya. */
export function FilmLookReel() {
  const doc = useDoc((s) => s.doc)!
  const { sel, pageId, notify, set } = useUI()
  const [target] = useState(() => findPage(doc, pageId).objects.find((o): o is ImageObj => o.type === 'image' && !!o.originalSrc && sel.includes(o.id)))
  const ids = sel
  const total = FILM_LOOKS.length + 1 // 0 = foto asli
  const [ready, setReady] = useState(0)
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [shape, setShape] = useState<Shape>('photo')
  const [recording, setRecording] = useState(false)
  const frames = useRef<(Frame | null)[]>(Array(total).fill(null))
  const cv = useRef<HTMLCanvasElement>(null)
  // Status animasi disimpan di ref supaya loop gambar tidak bergantung pada render React
  const anim = useRef({ at: 0, prev: 0, t0: 0, playing: true, holding: false, rec: null as MediaRecorder | null })
  const crop = target?.crop ?? { x: 0, y: 0, w: 1, h: 1 }

  const go = (i: number) => {
    const a = anim.current, n = ((i % total) + total) % total
    if (n === a.at) return
    a.prev = a.at; a.at = n; a.t0 = performance.now()
    setAt(n)
  }

  // Siapkan semua look satu per satu; yang sudah jadi langsung bisa ditayangkan
  useEffect(() => {
    if (!target) return
    let live = true
    void (async () => {
      const src = target.originalSrc!
      const img = await loadImage(src)
      frames.current[0] = { img, w: img.naturalWidth, h: img.naturalHeight }
      if (live) setReady(1)
      for (const [i, f] of FILM_LOOKS.entries()) {
        const bmp = await gradeImage(src, { ...structuredClone(f.config), camera: target.gradeParams?.camera }, crop, 1600, false, target.depthSrc)
        if (!live) { bmp.close(); return }
        frames.current[i + 1] = { img: bmp, w: bmp.width, h: bmp.height }
        setReady(i + 2)
      }
    })().catch(() => notify('Look film gagal disiapkan', true))
    return () => {
      live = false
      for (const f of frames.current) if (f?.img instanceof ImageBitmap) f.img.close()
      frames.current = Array(total).fill(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- disiapkan sekali saat dialog dibuka
  }, [])

  // Ukuran kanvas: rasio foto, atau 9:16 untuk Reels/TikTok
  useEffect(() => {
    const c = cv.current, f = frames.current[0]
    if (!c || !f) return
    const ratio = shape === 'story' ? 9 / 16 : (crop.w * f.w) / (crop.h * f.h)
    const k = MAX / Math.max(ratio, 1)
    c.width = Math.round(ratio >= 1 ? MAX : k * ratio)
    c.height = Math.round(ratio >= 1 ? MAX / ratio : k)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- crop tetap selama dialog terbuka
  }, [shape, ready > 0])

  // Loop gambar: peralihan halus, label, dan maju otomatis
  useEffect(() => {
    let raf = 0
    anim.current.t0 = performance.now()
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const c = cv.current, a = anim.current
      if (!c || !frames.current[0]) return
      const ctx = c.getContext('2d')!, W = c.width, H = c.height
      const show = a.holding ? 0 : a.at, from = a.holding ? 0 : a.prev
      const t = Math.min(1, (now - a.t0) / FADE)
      const base = frames.current[from] ?? frames.current[0]!, top = frames.current[show]
      ctx.globalAlpha = 1
      cover(ctx, base, crop, W, H)
      if (top) { ctx.globalAlpha = a.holding ? 1 : t; cover(ctx, top, crop, W, H); ctx.globalAlpha = 1 }
      label(ctx, show, W, H, a.holding ? 1 : t)
      if (a.playing && !a.holding && now - a.t0 > HOLD + FADE) {
        let next = (a.at + 1) % total
        if (a.rec && next === 0) { a.rec.stop(); a.rec = null; return }
        while (next !== 0 && !frames.current[next]) next = (next + 1) % total
        if (next !== a.at) { a.prev = a.at; a.at = next; a.t0 = now; setAt(next) }
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- semua status dibaca lewat ref
  }, [])

  useEffect(() => () => { anim.current.rec?.stop() }, [])

  const toggle = () => { const p = !anim.current.playing; anim.current.playing = p; anim.current.t0 = performance.now(); setPlaying(p) }
  const hold = (on: boolean) => { anim.current.holding = on }

  const apply = () => {
    const f = FILM_LOOKS[at - 1]
    if (!f || !target) return
    setGrade(ids, (c) => ({ ...structuredClone(f.config), camera: c?.camera }))
    if (f.config.reference) set({ lastReference: f.config.reference })
    notify(`Look ${f.title} dipasang`)
    close()
  }

  const record = () => {
    const c = cv.current, type = pickType()
    if (!c || !type) return notify('Browser ini belum bisa merekam video. Coba Chrome terbaru.', true)
    const chunks: Blob[] = []
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: type[0], videoBitsPerSecond: 8_000_000 })
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
    rec.onstop = () => {
      setRecording(false)
      if (chunks.length) download(new Blob(chunks, { type: type[0].split(';')[0] }), `cravto-look-film.${type[1]}`)
    }
    const a = anim.current
    a.prev = 0; a.at = 0; a.t0 = performance.now(); a.playing = true; a.holding = false; a.rec = rec
    setAt(0); setPlaying(true); setRecording(true)
    rec.start(250)
  }

  if (!target) return <Modal title="Tayangan Look Film" onClose={close}><p className="muted">Pilih satu foto di canvas dulu.</p></Modal>
  const f = FILM_LOOKS[at - 1], allReady = ready === total, seconds = Math.round((total * (HOLD + FADE)) / 1000)

  return (
    <Modal title="Tayangan Look Film" onClose={() => { if (!recording) close() }}>
      <div className="reel-stage">
        <canvas
          ref={cv} className="reel-canvas" aria-label={f ? `${f.title}, ${f.year}, ${f.dop}` : 'Foto asli'}
          onPointerDown={() => { hold(true); window.addEventListener('pointerup', () => hold(false), { once: true }) }}
        />
        {!ready && <span className="muted reel-wait">Menyiapkan foto...</span>}
      </div>
      <p className="muted reel-note">{recording ? `Merekam... video ${seconds} detik akan terunduh otomatis.` : f ? f.note : 'Foto asli. Tahan foto untuk membandingkan dengan look mana pun.'}</p>
      {!allReady && <p className="muted reel-note">Menyiapkan look {Math.max(0, ready - 1)} dari {FILM_LOOKS.length}...</p>}
      <div className="row">
        <button type="button" className="icon-btn" aria-label="Look sebelumnya" disabled={recording} onClick={() => go(at - 1)}><ChevronLeft size={18} /></button>
        <button type="button" className="icon-btn" aria-label={playing ? 'Jeda' : 'Putar'} disabled={recording} onClick={toggle}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>
        <button type="button" className="icon-btn" aria-label="Look berikutnya" disabled={recording || (at + 1) % total >= ready} onClick={() => go(at + 1)}><ChevronRight size={18} /></button>
        <span className="grow muted reel-count">{at === 0 ? 'Asli' : `${at} / ${FILM_LOOKS.length}`}</span>
        <button type="button" className="btn primary" disabled={!f || recording} onClick={apply}><Check size={15} />Pakai look ini</button>
      </div>
      <div className="row">
        <Segment<Shape> label="Bentuk video" value={shape} options={[['photo', 'Sesuai foto'], ['story', '9:16 Reels']]} onChange={setShape} />
        <button type="button" className="btn grow" disabled={!allReady || recording} title={allReady ? undefined : 'Tunggu semua look selesai disiapkan'} onClick={record}><Clapperboard size={15} />{recording ? 'Merekam...' : 'Unduh video'}</button>
      </div>
      <p className="muted reel-note">Warna terinspirasi film-film tersebut, racikan Cravto, bukan LUT resmi filmnya.</p>
    </Modal>
  )
}
