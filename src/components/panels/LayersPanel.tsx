import { useState } from 'react'
import { Brush, Eye, EyeOff, Frame, Image, Lock, Minus, Shapes, Smile, Type, Unlock } from 'lucide-react'
import type { DesignObject } from '../../types'
import { patchObjects, select } from '../../stores/actions'
import { findPage, useDoc } from '../../stores/documentStore'
import { useUI } from '../../stores/uiStore'

const ICON = { text: Type, shape: Shapes, line: Minus, icon: Smile, draw: Brush, image: Image }
/** Teks yang belum diberi nama memakai isinya sebagai label. */
const label = (o: DesignObject) => (o.type === 'text' && o.name === 'Teks' ? o.text.replace(/\s+/g, ' ').slice(0, 40) || o.name : o.name)

export function LayersPanel() {
  const doc = useDoc((s) => s.doc)!, edit = useDoc((s) => s.edit)
  const { sel, pageId } = useUI()
  const page = findPage(doc, pageId)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [drag, setDrag] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)

  const drop = (onto: string) => {
    if (drag && drag !== onto) edit((d) => {
      const a = findPage(d, page.id).objects
      const from = a.findIndex((o) => o.id === drag), to = a.findIndex((o) => o.id === onto)
      const [o] = a.splice(from, 1)
      a.splice(to, 0, o)
    })
    setDrag(null); setOver(null)
  }
  if (!page.objects.length) return <p className="muted">Halaman ini masih kosong.</p>
  return (
    <ul className="layers">
      {[...page.objects].reverse().map((o) => {
        const I = o.type === 'image' && o.isFrame ? Frame : ICON[o.type]
        const cls = [sel.includes(o.id) && 'on', over === o.id && 'over', o.hidden && 'dim', o.groupId && 'in-group'].filter(Boolean).join(' ')
        return (
          <li
            key={o.id} draggable={renaming !== o.id} className={cls}
            onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; setDrag(o.id) }} onDragOver={(e) => { e.preventDefault(); setOver(o.id) }}
            onDrop={(e) => { e.preventDefault(); drop(o.id) }} onDragEnd={() => { setDrag(null); setOver(null) }}
          >
            {renaming === o.id ? (
              <input
                autoFocus className="field grow" aria-label="Nama lapisan" defaultValue={o.name}
                onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenaming(null) }}
                onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== o.name) patchObjects([o.id], { name }); setRenaming(null) }}
              />
            ) : (
              <button type="button" className="layer-name" title="Klik dua kali untuk mengganti nama" onClick={(e) => select(e.shiftKey || e.ctrlKey || e.metaKey ? [...sel, o.id] : [o.id])} onDoubleClick={() => setRenaming(o.id)}>
                <I size={15} /><span className="ellipsis">{label(o)}</span>
              </button>
            )}
            <button type="button" className="icon-btn sm" aria-label={o.locked ? 'Buka kunci' : 'Kunci'} title={o.locked ? 'Buka kunci' : 'Kunci'} onClick={() => patchObjects([o.id], { locked: !o.locked })}>{o.locked ? <Lock size={13} /> : <Unlock size={13} className="faint" />}</button>
            <button type="button" className="icon-btn sm" aria-label={o.hidden ? 'Tampilkan' : 'Sembunyikan'} title={o.hidden ? 'Tampilkan' : 'Sembunyikan'} onClick={() => patchObjects([o.id], { hidden: !o.hidden })}>{o.hidden ? <EyeOff size={13} /> : <Eye size={13} className="faint" />}</button>
          </li>
        )
      })}
    </ul>
  )
}
