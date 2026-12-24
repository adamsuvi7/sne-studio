import { useEffect } from 'react'
import { Aperture, Brush, CloudUpload, Layers, LayoutTemplate, Palette, Shapes, SwatchBook, Type, WandSparkles, X, type LucideIcon } from 'lucide-react'
import { StageView } from '../engine/StageView'
import { fitView, zoomTo } from '../engine/view'
import { isTyping } from '../lib/util'
import { copySelected, currentPage, duplicateSelected, groupSelected, insertImage, nudge, pasteClip, removeSelected, select, ungroupSelected } from '../stores/actions'
import { useAssets } from '../stores/assetStore'
import { useDoc } from '../stores/documentStore'
import { saveNow } from '../stores/projects'
import { useUI, type Panel } from '../stores/uiStore'
import { BottomBar } from './BottomBar'
import { ContextMenu } from './ContextMenu'
import { ContextToolbar } from './ContextToolbar'
import { CarouselDialog, GridView, Preview, ResizeDialog } from './dialogs'
import { ExportDialog } from './ExportDialog'
import { SwipePreview } from './SwipePreview'
import { AutomatePanel } from './panels/AutomatePanel'
import { PhotoPanel } from './panels/PhotoPanel'
import { CutoutEditor } from './CutoutEditor'
import { EffectsPanel } from './panels/EffectsPanel'
import { ElementsPanel } from './panels/ElementsPanel'
import { GradePanel } from './panels/GradePanel'
import { FilmLookReel } from './FilmLookReel'
import { LayersPanel } from './panels/LayersPanel'
import { BrandPanel, DrawPanel, PositionPanel, TemplatesPanel, TextPanel, UploadsPanel } from './panels/LibraryPanels'
import { TopBar } from './TopBar'
import { IconBtn } from './ui'

const RAIL: [Panel, string, LucideIcon][] = [
  ['templates', 'Template', LayoutTemplate], ['elements', 'Elemen', Shapes], ['text', 'Teks', Type], ['uploads', 'Unggahan', CloudUpload],
  ['grade', 'CopyCat Grade', Palette], ['photo', 'Foto Pro', Aperture], ['automate', 'Automate', WandSparkles], ['layers', 'Lapisan', Layers], ['draw', 'Coretan', Brush], ['brand', 'Brand Kit', SwatchBook],
]
const PANELS: Record<Panel, [string, () => React.ReactNode]> = {
  templates: ['Template', TemplatesPanel], elements: ['Elemen', ElementsPanel], text: ['Teks', TextPanel], uploads: ['Unggahan', UploadsPanel],
  grade: ['CopyCat Grade', GradePanel], photo: ['Foto Pro', PhotoPanel], automate: ['Automate', AutomatePanel], layers: ['Lapisan', LayersPanel], draw: ['Coretan', DrawPanel], brand: ['Brand Kit', BrandPanel],
  position: ['Posisi', PositionPanel], effects: ['Efek teks', EffectsPanel],
}

function onKey(e: KeyboardEvent) {
  const ui = useUI.getState(), { undo, redo } = useDoc.getState()
  if (isTyping(e.target) || ui.modal) return
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase()
  const run = (fn: () => void) => { e.preventDefault(); fn() }
  if (mod) {
    if (k === 'z') return run(e.shiftKey ? redo : undo)
    if (k === 'y') return run(redo)
    if (k === 's') return run(() => void saveNow())
    if (k === '0') return run(fitView)
    if (k === '=' || k === '+') return run(() => zoomTo(ui.zoom * 1.2))
    if (k === '-') return run(() => zoomTo(ui.zoom / 1.2))
    if (ui.cropping) return
    if (k === 'd') return run(duplicateSelected)
    if (k === 'g') return run(e.shiftKey ? ungroupSelected : groupSelected)
    if (k === 'a') return run(() => select(currentPage().objects.filter((o) => !o.locked && !o.hidden).map((o) => o.id)))
    return
  }
  if (ui.cropping) return
  if (k === 'delete' || k === 'backspace') return run(removeSelected)
  if (k === 'escape') {
    if (ui.pickRefFor) return ui.set({ pickRefFor: null })
    if (ui.drawing) return ui.set({ drawing: false })
    return select([])
  }
  // Panah pada slider atau menu yang sedang fokus tetap milik kontrol itu
  if (e.target instanceof HTMLInputElement || (e.target instanceof Element && e.target.closest('.menu'))) return
  const d = e.shiftKey ? 10 : 1
  const step = ({ arrowleft: [-d, 0], arrowright: [d, 0], arrowup: [0, -d], arrowdown: [0, d] } as Record<string, [number, number]>)[k]
  if (step && ui.sel.length) return run(() => nudge(...step))
  const o = ui.sel.length === 1 ? currentPage().objects.find((x) => x.id === ui.sel[0]) : undefined
  if (k === 'enter' && o?.type === 'text' && !o.locked && e.target === document.body) return run(() => ui.set({ editingText: o.id }))
}

function onClipboard(e: ClipboardEvent) {
  const ui = useUI.getState()
  if (isTyping(e.target) || ui.modal || ui.cropping || !e.clipboardData) return
  if (e.type === 'paste') {
    const files = [...e.clipboardData.files]
    // Penanda di clipboard sistem membedakan elemen yang baru disalin dari gambar lama di luar aplikasi
    if (ui.clip && (e.clipboardData.getData('text/plain') === ui.clip.token || !files.length)) { e.preventDefault(); return pasteClip() }
    if (files.length) {
      e.preventDefault()
      void useAssets.getState().upload(files).then((l) => l.forEach((a) => insertImage({ src: `asset:${a.id}`, w: a.width, h: a.height, name: a.name })))
    }
    return
  }
  if (getSelection()?.toString()) return
  const token = copySelected()
  if (!token) return
  e.preventDefault()
  e.clipboardData.setData('text/plain', token)
  if (e.type === 'cut') removeSelected()
}

export function Editor() {
  const { panel, modal, set } = useUI()
  useEffect(() => {
    window.addEventListener('keydown', onKey)
    const ev = ['copy', 'cut', 'paste'] as const
    ev.forEach((t) => window.addEventListener(t, onClipboard))
    return () => { window.removeEventListener('keydown', onKey); ev.forEach((t) => window.removeEventListener(t, onClipboard)) }
  }, [])
  const open = panel && PANELS[panel], Body = open?.[1]
  return (
    <div className="editor">
      <TopBar />
      <nav className="rail" aria-label="Panel">
        {RAIL.map(([id, label, I]) => (
          <button key={id} type="button" className={panel === id ? 'on' : ''} aria-pressed={panel === id} onClick={() => set({ panel: panel === id ? null : id, drawing: id === 'draw' && panel !== id })}>
            <I size={19} strokeWidth={1.75} /><span>{label}</span>
          </button>
        ))}
      </nav>
      {open && Body && (
        <aside className="drawer" aria-label={open[0]}>
          <div className="drawer-head"><h3>{open[0]}</h3><IconBtn label="Tutup panel" onClick={() => set({ panel: null, drawing: false })}><X size={16} /></IconBtn></div>
          <div className="drawer-body" key={panel}><Body /></div>
        </aside>
      )}
      <main className="work"><ContextToolbar /><StageView /><BottomBar /></main>
      <ContextMenu />
      {modal === 'export' && <ExportDialog />}
      {modal === 'resize' && <ResizeDialog />}
      {modal === 'grid' && <GridView />}
      {modal === 'preview' && <Preview />}
      {modal === 'carousel' && <CarouselDialog />}
      {modal === 'swipe' && <SwipePreview />}
      {(modal === 'cutout' || modal === 'erase') && <CutoutEditor object={modal === 'erase'} />}
      {modal === 'films' && <FilmLookReel />}
    </div>
  )
}
