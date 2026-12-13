import { useEffect, useRef, useState } from 'react'
import { Bookmark, ChevronLeft, ChevronRight, Ellipsis, Heart, MessageCircle, Music2, Send, X } from 'lucide-react'
import { renderRegions } from '../export/render'
import { frameOf, sizeOf, slideCount } from '../engine/size'
import { currentPage } from '../stores/actions'
import { useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'
import { clamp } from '../lib/util'
import { Segment } from './ui'

const close = () => useUI.getState().set({ modal: null })

/** Geser carousel seperti di ponsel. Panorama = slide-slidenya; desain biasa = halaman yang seukuran. */
export function SwipePreview() {
  const doc = useDoc((s) => s.doc)!
  const [app, setApp] = useState<'instagram' | 'tiktok'>('instagram')
  const [page] = useState(currentPage)
  const size = sizeOf(doc, page), { width: w, height: h } = frameOf(size)
  const [urls, setUrls] = useState<string[]>([])
  const [at, setAt] = useState(0)
  const track = useRef<HTMLDivElement>(null), host = useRef<HTMLDivElement>(null)
  const pages = page.slideW ? [page] : doc.pages.filter((p) => { const s = sizeOf(doc, p); return !s.slideW && s.width === w && s.height === h })
  const total = page.slideW ? slideCount(size) : pages.length

  useEffect(() => {
    let live = true
    const prev = document.activeElement as HTMLElement | null
    host.current!.focus()
    void (async () => {
      const opt = { scale: Math.min(1, 900 / w), maxPhoto: 1600, placeholders: false }
      for (const p of pages) {
        const regions = Array.from({ length: page.slideW ? total : 1 }, (_, i) => ({ x: i * w, y: 0, w, h }))
        await renderRegions(doc, p, regions, opt, (c) => { const u = c.toDataURL('image/webp', 0.92); if (live) setUrls((l) => [...l, u]) })
      }
    })().catch(() => useUI.getState().notify('Preview gagal dibuat', true))
    return () => { live = false; setUrls([]); prev?.focus() }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dirender sekali saat dibuka; dokumen tidak berubah selama dialog terbuka
  }, [])

  const go = (i: number) => { const t = track.current!; t.scrollTo({ left: clamp(i, 0, total - 1) * t.clientWidth, behavior: 'smooth' }) }
  // Mouse tidak bisa menggeser elemen scroll-snap dengan menyeret, jadi dibantu di sini
  const drag = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const t = track.current!, x0 = e.clientX, s0 = t.scrollLeft
    t.setPointerCapture(e.pointerId)
    t.style.scrollSnapType = 'none'
    const mv = (m: PointerEvent) => { t.scrollLeft = s0 - (m.clientX - x0) }
    const up = (m: PointerEvent) => {
      t.removeEventListener('pointermove', mv); t.removeEventListener('pointerup', up); t.removeEventListener('pointercancel', up)
      const d = m.clientX - x0, from = Math.round(s0 / t.clientWidth)
      t.style.scrollSnapType = ''
      t.scrollTo({ left: clamp(from + (Math.abs(d) > 40 ? -Math.sign(d) : 0), 0, total - 1) * t.clientWidth, behavior: 'smooth' })
    }
    t.addEventListener('pointermove', mv); t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up)
  }
  const dots = <div className="dots" aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} className={i === at ? 'on' : ''} />)}</div>
  return (
    <div ref={host} className="preview swipe" tabIndex={-1} role="dialog" aria-modal="true" aria-label="Swipe Preview" onKeyDown={(e) => {
      e.stopPropagation()
      if (e.key === 'Escape') close()
      if (e.key === 'ArrowRight') go(at + 1)
      if (e.key === 'ArrowLeft') go(at - 1)
    }}>
      <div className="swipe-top"><Segment label="Aplikasi" value={app} options={[['instagram', 'Instagram'], ['tiktok', 'TikTok']]} onChange={setApp} /><button type="button" className="icon-btn" aria-label="Tutup preview" onClick={close}><X size={18} /></button></div>
      <button type="button" className="icon-btn arrow" aria-label="Slide sebelumnya" disabled={at === 0} onClick={() => go(at - 1)}><ChevronLeft size={22} /></button>
      <div className={`phone ${app}`}>
        {app === 'instagram' && <div className="ph-head"><i /><b>akun_kamu</b><Ellipsis size={16} /></div>}
        <div className="ph-media" style={app === 'instagram' ? { aspectRatio: `${w} / ${h}` } : undefined}>
          <div ref={track} className="ph-track" onPointerDown={drag} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
            {Array.from({ length: total }, (_, i) => <div key={i}>{urls[i] && <img src={urls[i]} alt={`Slide ${i + 1}`} draggable={false} />}</div>)}
          </div>
          {app === 'instagram' && total > 1 && <span className="count">{at + 1}/{total}</span>}
          {app === 'tiktok' && <>
            <div className="tt-tabs"><span>Mengikuti</span><b>Untuk Anda</b></div>
            <div className="tt-side"><i /><Heart size={25} /><MessageCircle size={25} /><Bookmark size={25} /><Send size={25} /></div>
            <div className="tt-foot"><b>akun_kamu</b><span>Caption tampil di sini</span><span><Music2 size={12} />Suara asli</span>{total > 1 && dots}</div>
          </>}
        </div>
        {app === 'instagram' && <><div className="ph-actions"><Heart size={22} /><MessageCircle size={22} /><Send size={22} />{total > 1 && dots}<Bookmark size={22} /></div><p><b>akun_kamu</b> Caption tampil di sini</p></>}
      </div>
      <button type="button" className="icon-btn arrow" aria-label="Slide berikutnya" disabled={at >= total - 1} onClick={() => go(at + 1)}><ChevronRight size={22} /></button>
    </div>
  )
}
