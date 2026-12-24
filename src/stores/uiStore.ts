import { create } from 'zustand'
import type { DesignObject } from '../types'
import type { GradeReference } from '../engines/colorGrading/types'
import { isNarrow } from '../lib/util'

export type Panel = 'templates' | 'elements' | 'text' | 'uploads' | 'grade' | 'photo' | 'automate' | 'layers' | 'draw' | 'brand' | 'position' | 'effects'
export type DrawTool = 'pen' | 'marker' | 'highlighter'

interface UIState {
  pageId: string | null
  sel: string[]
  panel: Panel | null
  theme: 'dark' | 'light'
  zoom: number
  pan: { x: number; y: number }
  fitMode: boolean
  viewport: { w: number; h: number }
  drawing: boolean
  draw: { tool: DrawTool; color: string; size: number; smooth: number }
  editingText: string | null
  /** Foto yang sedang diseret berada di atas frame ini. `image` kosong = file dari komputer, isinya belum bisa dibaca. */
  drop: { frame: string; image: { src: string; w: number; h: number } | null; from?: string } | null
  cropping: string | null
  /** Tahan Compare: foto terpilih tampil tanpa grading */
  comparing: boolean
  /** Posisi pembagi Before/After 0..1; null = mati */
  split: number | null
  /** Sedang memilih foto referensi di canvas untuk objek-objek ini */
  pickRefFor: string[] | null
  lastReference: GradeReference | null
  styleClip: DesignObject | null
  clip: { objects: DesignObject[]; token: string } | null
  menu: { x: number; y: number } | null
  modal: 'export' | 'resize' | 'grid' | 'preview' | 'carousel' | 'swipe' | 'cutout' | 'films' | null
  /** Pekerjaan latar yang sedang jalan, ditampilkan sebagai status */
  busy: string | null
  /** null = otomatis: hanya tampil pada panorama */
  rulers: boolean | null
  /** Lapisan area aman; hanya panduan, tidak pernah ikut export */
  safe: 'tiktok' | 'instagram' | null
  toast: { text: string; n: number; error?: boolean } | null
  set: (p: Partial<UIState>) => void
  notify: (text: string, error?: boolean) => void
}

export const useUI = create<UIState>((set) => ({
  pageId: null, sel: [], panel: isNarrow() ? null : 'templates', // di HP panel tertutup dulu agar kanvas terlihat
  theme: (typeof document !== 'undefined' && (document.documentElement.dataset.theme as 'dark' | 'light')) || 'dark',
  zoom: 1, pan: { x: 0, y: 0 }, fitMode: true, viewport: { w: 800, h: 600 },
  drawing: false, draw: { tool: 'pen', color: '#0A0A0A', size: 8, smooth: 50 },
  editingText: null, drop: null, cropping: null, comparing: false, split: null, pickRefFor: null, lastReference: null,
  styleClip: null, clip: null, menu: null, modal: null, busy: null, rulers: null, safe: null, toast: null,
  set: (p) => set(p),
  notify: (text, error) => set((s) => ({ toast: { text, error, n: (s.toast?.n ?? 0) + 1 } })),
}))
