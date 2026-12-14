import { useEffect, useRef } from 'react'
import type { TextObj } from '../types'
import { cssFamily } from '../lib/fonts'
import { patchObjects, removeSelected } from '../stores/actions'
import { shiftSpans, weightOf } from './textLayout'
import { useUI } from '../stores/uiStore'

/** Textarea tepat di atas objek teks; isi dokumen diperbarui langsung saat mengetik. */
export function TextEditor({ o }: { o: TextObj }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const { zoom, pan, set } = useUI()
  useEffect(() => { const t = ref.current!; t.focus(); t.select() }, [])
  const finish = () => {
    if (useUI.getState().editingText !== o.id) return
    set({ editingText: null })
    if (!o.text.trim()) { set({ sel: [o.id] }); removeSelected() }
  }
  return (
    <textarea
      ref={ref} className="text-editor" value={o.text} spellCheck={false} aria-label="Isi teks"
      onChange={(e) => patchObjects([o.id], { text: e.target.value, spans: shiftSpans(o.spans, o.text, e.target.value) }, 'g:ketik')}
      onBlur={finish}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') finish() }}
      style={{
        left: 0, top: 0, width: o.width, height: Math.max(o.height, o.fontSize * o.lineHeight),
        transform: `translate(${pan.x + o.x * zoom}px, ${pan.y + o.y * zoom}px) rotate(${o.rotation}deg) scale(${zoom})`,
        font: `${o.italic ? 'italic ' : ''}${weightOf(o)} ${o.fontSize}px/${o.lineHeight} ${cssFamily(o.fontFamily)}`,
        letterSpacing: o.letterSpacing, color: o.color, textAlign: o.align,
        paddingLeft: o.list === 'none' ? 0 : o.fontSize * (o.list === 'number' ? 1.5 : 0.9),
        outlineWidth: 1.5 / zoom,
      }}
    />
  )
}
