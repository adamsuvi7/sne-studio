import { useState } from 'react'
import { ChevronDown, Copy, LayoutGrid, Maximize, Minus, Plus, Ruler, ShieldCheck, Smartphone, Trash2 } from 'lucide-react'
import { SAFE } from '../engine/SliceOverlay'
import { fitView, MAX_ZOOM, MIN_ZOOM, zoomTo } from '../engine/view'
import { addPage, deletePage, duplicatePage, goPage, movePage } from '../stores/actions'
import { findPage, useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'
import { IconBtn, Popover } from './ui'
import { PageThumb } from './thumbs'

export function BottomBar() {
  const doc = useDoc((s) => s.doc)!
  const { pageId, zoom, rulers, safe, set } = useUI()
  const cur = findPage(doc, pageId)
  const showRulers = rulers ?? !!cur.slideW
  const [drag, setDrag] = useState<string | null>(null)
  return (
    <footer className="bottombar">
      <nav className="pages" aria-label="Halaman">
        {doc.pages.map((p, i) => (
          <div
            key={p.id} className={`page-chip${p.id === cur.id ? ' on' : ''}`} draggable
            onDragStart={() => setDrag(p.id)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (drag && drag !== p.id) movePage(drag, i); setDrag(null) }} onDragEnd={() => setDrag(null)}
          >
            <button type="button" aria-label={`Halaman ${i + 1}`} aria-current={p.id === cur.id ? 'page' : undefined} onClick={() => goPage(p.id)}><PageThumb doc={doc} page={p} max={120} /><small>{i + 1}</small></button>
          </div>
        ))}
        <IconBtn label="Tambah halaman" onClick={addPage}><Plus size={16} /></IconBtn>
      </nav>
      <div className="row">
        <IconBtn label="Duplikat halaman" onClick={() => duplicatePage()}><Copy size={15} /></IconBtn>
        <IconBtn label="Hapus halaman" disabled={doc.pages.length < 2} onClick={() => deletePage()}><Trash2 size={15} /></IconBtn>
        <span className="sep" />
        <IconBtn label="Perkecil" onClick={() => zoomTo(zoom / 1.2)}><Minus size={15} /></IconBtn>
        <input type="range" className="zoom" aria-label="Zoom" min={Math.log(MIN_ZOOM)} max={Math.log(MAX_ZOOM)} step={0.01} value={Math.log(zoom)} onChange={(e) => zoomTo(Math.exp(Number(e.target.value)))} />
        <IconBtn label="Perbesar" onClick={() => zoomTo(zoom * 1.2)}><Plus size={15} /></IconBtn>
        <Popover label="Preset zoom" width={130} align="end" className="icon-btn wide zoom-val" trigger={<>{Math.round(zoom * 100)}%<ChevronDown size={13} /></>}>
          {(close) => <>
            <button type="button" className="menu-item" onClick={() => { fitView(); close() }}>Fit</button>
            {[0.5, 1, 2].map((z) => <button key={z} type="button" className="menu-item" onClick={() => { zoomTo(z); close() }}>{z * 100}%</button>)}
          </>}
        </Popover>
        <IconBtn label="Penggaris" active={showRulers} onClick={() => set({ rulers: !showRulers })}><Ruler size={16} /></IconBtn>
        <Popover label="Area aman" width={210} align="end" className={`icon-btn${safe ? ' on' : ''}`} trigger={<ShieldCheck size={16} />}>
          {(close) => ([null, 'instagram', 'tiktok'] as const).map((v) => <button key={v ?? 'off'} type="button" className="menu-item" aria-pressed={safe === v} onClick={() => { set({ safe: v }); close() }}>{v ? `Area aman ${SAFE[v].label}` : 'Tanpa area aman'}{safe === v && <kbd>aktif</kbd>}</button>)}
        </Popover>
        <IconBtn label="Grid View" onClick={() => set({ modal: 'grid' })}><LayoutGrid size={16} /></IconBtn>
        <IconBtn label="Swipe Preview" onClick={() => set({ modal: 'swipe' })}><Smartphone size={16} /></IconBtn>
        <IconBtn label="Fullscreen Preview" onClick={() => set({ modal: 'preview' })}><Maximize size={16} /></IconBtn>
      </div>
    </footer>
  )
}
