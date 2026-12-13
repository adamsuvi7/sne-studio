import { useLayoutEffect, useRef, useState } from 'react'
import { addPage, align, copySelected, copyStyle, detachImage, duplicateSelected, expandGroups, groupSelected, imageToBackground, pasteClip, pasteStyle, removeSelected, reorder, select, currentPage, slideCuts, splitFrame, toggleLock, ungroupSelected } from '../stores/actions'
import { findPage, useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'
import { screenToPage } from '../engine/view'
import { clamp } from '../lib/util'

type Item = [label: string, fn: () => void, key?: string, disabled?: boolean] | null

export function ContextMenu() {
  const { menu, sel, clip, styleClip, pageId, set } = useUI()
  const doc = useDoc((s) => s.doc)!
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: 0, top: 0 })
  useLayoutEffect(() => {
    if (!menu || !ref.current) return
    const { offsetWidth: w, offsetHeight: h } = ref.current
    setPos({ left: clamp(menu.x, 8, innerWidth - w - 8), top: clamp(menu.y, 8, Math.max(8, innerHeight - h - 8)) })
    ref.current.querySelector('button')?.focus()
  }, [menu])
  if (!menu) return null
  const objs = findPage(doc, pageId).objects.filter((o) => sel.includes(o.id)), o = objs[0]
  const grouped = !!o?.groupId && expandGroups([o.id]).length === objs.length
  const allLocked = objs.length > 0 && objs.every((x) => x.locked)
  const pasteHere = () => {
    const r = document.querySelector('.stage')!.getBoundingClientRect()
    pasteClip(screenToPage(menu.x - r.left, menu.y - r.top))
  }
  const items: Item[] = o ? [
    ['Salin', () => void copySelected(), 'Ctrl C'], ['Tempel di sini', pasteHere, 'Ctrl V', !clip], ['Duplikat', duplicateSelected, 'Ctrl D'], ['Hapus', removeSelected, 'Del', allLocked], null,
    ['Salin gaya', copyStyle], ['Tempel gaya', pasteStyle, undefined, !styleClip], null,
    ...(objs.length > 1 && !grouped ? [['Gabungkan grup', groupSelected, 'Ctrl G'] as Item] : []), ...(grouped ? [['Pisahkan grup', ungroupSelected, 'Ctrl Shift G'] as Item] : []),
    [allLocked ? 'Buka kunci' : 'Kunci', toggleLock], null,
    ['Bawa maju', () => reorder('forward')], ['Bawa mundur', () => reorder('backward')], ['Paling depan', () => reorder('front')], ['Paling belakang', () => reorder('back')], null,
    ['Tengah horizontal', () => align('center')], ['Tengah vertikal', () => align('middle')],
    ...(objs.length === 1 && o.type === 'image' && o.originalSrc ? [null, ...(o.isFrame ? [['Detach Image', detachImage] as Item] : []), ['CopyCat Grade', () => set({ panel: 'grade' })] as Item, [o.isFrame ? 'Geser foto di bingkai' : 'Crop', () => set({ cropping: o.id }), undefined, o.locked && !o.isFrame] as Item, ['Jadikan latar halaman', imageToBackground] as Item] : []),
    ...(objs.length === 1 && slideCuts(o).length ? [null, ['Pecah frame per slide', splitFrame] as Item] : []),
  ] : [
    ['Tempel di sini', pasteHere, 'Ctrl V', !clip], ['Pilih semua', () => select(currentPage().objects.filter((x) => !x.locked && !x.hidden).map((x) => x.id)), 'Ctrl A'], ['Tambah halaman', addPage],
  ]
  return (
    <div className="menu-layer" onPointerDown={() => set({ menu: null })} onContextMenu={(e) => { e.preventDefault(); set({ menu: null }) }}>
      <div ref={ref} className="popover menu" role="menu" style={pos} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => {
        if (e.key === 'Escape') { e.stopPropagation(); set({ menu: null }) }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault(); e.stopPropagation()
          const all = [...ref.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')], i = all.indexOf(document.activeElement as HTMLButtonElement)
          all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus()
        }
      }}>
        {items.map((it, i) => it ? <button key={it[0]} type="button" role="menuitem" className="menu-item" disabled={it[3]} onClick={() => { set({ menu: null }); it[1]() }}>{it[0]}{it[2] && <kbd>{it[2]}</kbd>}</button> : <hr key={i} />)}
      </div>
    </div>
  )
}
