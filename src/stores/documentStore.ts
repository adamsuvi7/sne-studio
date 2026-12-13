import { create } from 'zustand'
import { produce, setAutoFreeze } from 'immer'
import type { DesignDoc, DesignObject, Page } from '../types'
import { layoutText } from '../engine/textLayout'
import { syncFollowers } from '../engine/follow'
import { upgradeDoc } from '../engine/migrate'

setAutoFreeze(false) // dokumen disalin lewat structural sharing; pembekuan dalam hanya memperlambat drag

const MAX_HISTORY = 200
const COALESCE_MS = 900

interface DocumentState {
  doc: DesignDoc | null
  past: DesignDoc[]
  future: DesignDoc[]
  tag: string | null
  tagAt: number
  save: 'saved' | 'dirty' | 'saving' | 'error'
  open: (doc: DesignDoc | null) => void
  /** Ubah dokumen. Edit beruntun dengan tag yang sama (slider, drag) digabung jadi satu langkah Undo. */
  edit: (recipe: (d: DesignDoc) => void, tag?: string) => void
  undo: () => void
  redo: () => void
  setSave: (s: DocumentState['save']) => void
  /** Hitung ulang tinggi teks (mis. setelah font selesai dimuat) tanpa menambah riwayat. */
  remeasure: () => void
}

const canMeasure = typeof document !== 'undefined'

/** Tinggi teks selalu turunan dari isinya; dihitung hanya untuk objek yang berubah. */
function measureTexts(next: DesignDoc, prev: DesignDoc | null): DesignDoc {
  if (!canMeasure) return next
  const known = new Set<DesignObject>(prev?.pages.flatMap((p) => p.objects))
  let changed = false
  const pages = next.pages.map((p) => {
    let dirty = false
    const objects = p.objects.map((o) => {
      if (o.type !== 'text' || known.has(o)) return o
      const height = layoutText(o).height
      if (Math.abs(height - o.height) < 0.01) return o
      dirty = true
      return { ...o, height }
    })
    changed ||= dirty
    return dirty ? { ...p, objects } : p
  })
  return changed ? { ...next, pages } : next
}

export const useDoc = create<DocumentState>((set, get) => ({
  doc: null, past: [], future: [], tag: null, tagAt: 0, save: 'saved',
  open: (doc) => set({ doc: doc && measureTexts(upgradeDoc(doc), null), past: [], future: [], tag: null, save: 'saved' }),
  edit: (recipe, tag) => {
    const { doc, past, tag: last, tagAt } = get()
    if (!doc) return
    const next = measureTexts(syncFollowers(produce(doc, (d) => { recipe(d) })), doc)
    if (next === doc) return
    const now = Date.now()
    // Tag "g:" = satu gerakan pointer: digabung walau pengguna berhenti sejenak di tengahnya
    const merge = !!tag && tag === last && (tag.startsWith('g:') || now - tagAt < COALESCE_MS)
    set({ doc: next, past: merge ? past : [...past.slice(-MAX_HISTORY + 1), doc], future: [], tag: tag ?? null, tagAt: now, save: 'dirty' })
  },
  undo: () => {
    const { doc, past, future } = get()
    if (doc && past.length) set({ doc: past[past.length - 1], past: past.slice(0, -1), future: [doc, ...future], tag: null, save: 'dirty' })
  },
  redo: () => {
    const { doc, past, future } = get()
    if (doc && future.length) set({ doc: future[0], past: [...past, doc], future: future.slice(1), tag: null, save: 'dirty' })
  },
  setSave: (save) => set({ save }),
  remeasure: () => { const { doc } = get(); if (doc) set({ doc: measureTexts(doc, null) }) },
}))

export const findPage = (d: DesignDoc, id: string | null): Page => d.pages.find((p) => p.id === id) ?? d.pages[0]
