import { useState } from 'react'
import { Box, Check, ChevronDown, Clapperboard, CloudAlert, Copy, Download, FileDown, FileUp, Frame, GalleryHorizontalEnd, House, LoaderCircle, Moon, Play, Plus, Redo2, Save, Scaling, Sun, Undo2 } from 'lucide-react'
import { clonePage, makeDoc } from '../engine/factory'
import { switchMode } from '../stores/actions'
import { packProject, unpackProject } from '../export/project'
import { download, safeName } from '../lib/util'
import { findPage, useDoc } from '../stores/documentStore'
import { closeDoc, openDoc, saveNow } from '../stores/projects'
import { useUI } from '../stores/uiStore'
import { IconBtn, Logo, pickFiles, Popover } from './ui'

export function toggleTheme() {
  const theme = useUI.getState().theme === 'dark' ? 'light' : 'dark'
  document.documentElement.dataset.theme = theme
  localStorage.setItem('cravto-theme', theme)
  useUI.getState().set({ theme })
}
export const ThemeButton = () => { const t = useUI((s) => s.theme); return <IconBtn label={t === 'dark' ? 'Mode terang' : 'Mode gelap'} onClick={toggleTheme}>{t === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</IconBtn> }

export async function importProject() {
  const [f] = await pickFiles('.json,application/json')
  if (!f) return
  try {
    const doc = await unpackProject(await f.text())
    await saveNow()
    openDoc(doc, true)
  } catch (e) { useUI.getState().notify(e instanceof Error ? e.message : 'File tidak bisa dibuka', true) }
}
export async function exportProjectFile() {
  const doc = useDoc.getState().doc!
  download(await packProject(doc), `${safeName(doc.name)}.cravto.json`)
}

function SaveState() {
  const s = useDoc((d) => d.save)
  if (s === 'error') return <button type="button" className="save-state err" onClick={() => { useDoc.getState().setSave('dirty'); void saveNow() }}><CloudAlert size={14} />Gagal menyimpan, coba lagi</button>
  return <span className="save-state" role="status">{s === 'saved' ? <><Check size={14} />Tersimpan</> : <><LoaderCircle size={14} className="spin" />Menyimpan</>}</span>
}

function ProjectName() {
  const doc = useDoc((s) => s.doc)!, edit = useDoc((s) => s.edit)
  const [v, setV] = useState<string | null>(null)
  return (
    <input
      className="project-name" aria-label="Nama proyek" value={v ?? doc.name} maxLength={120} size={Math.max(8, (v ?? doc.name).length)}
      onFocus={(e) => { setV(doc.name); e.target.select() }} onChange={(e) => setV(e.target.value)}
      onBlur={() => { const n = v?.trim(); if (n && n !== doc.name) edit((d) => { d.name = n }); setV(null) }}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur() }}
    />
  )
}

/** Pindah ke Cravto Video: simpan dulu supaya perubahan terakhir tidak hilang. */
const openVideo = () => void saveNow().then(() => { sessionStorage.setItem('cravto-project', location.hash); location.href = '/video.html' }) // video.html kembali ke proyek ini

function ModeSwitcher() {
  const doc = useDoc((s) => s.doc)!, pageId = useUI((s) => s.pageId)
  const carousel = !!findPage(doc, pageId).slideW
  return (
    <div className="segment modes" role="group" aria-label="Mode kerja">
      <button type="button" aria-pressed={!carousel} className={carousel ? '' : 'on'} title="Design Canvas" onClick={() => switchMode('design')}><Frame size={15} /><span>Design Canvas</span></button>
      <button type="button" aria-pressed={carousel} className={carousel ? 'on' : ''} title="Seamless Carousel" onClick={() => switchMode('carousel')}><GalleryHorizontalEnd size={15} /><span>Seamless Carousel</span></button>
      <button type="button" aria-pressed={false} title="Cravto Video" onClick={openVideo}><Clapperboard size={15} /><span>Cravto Video</span></button>
      <button type="button" aria-pressed={false} title="Cravto 3D" onClick={() => void saveNow().then(() => { location.href = '/motion.html' })}><Box size={15} /><span>Cravto 3D</span></button>
    </div>
  )
}

export function TopBar() {
  const { past, future, undo, redo } = useDoc()
  const set = useUI((s) => s.set)
  const item = (icon: React.ReactNode, label: string, fn: () => void, key?: string) => (close: () => void) => <button key={label} type="button" className="menu-item" onClick={() => { close(); fn() }}>{icon}{label}{key && <kbd>{key}</kbd>}</button>
  const duplicate = async () => {
    await saveNow()
    const d = useDoc.getState().doc!
    openDoc({ ...makeDoc(`${d.name} (salinan)`, d.width, d.height, d.pages.map(clonePage)) }, true)
    useUI.getState().notify('Salinan proyek dibuka')
  }
  const items = [
    item(<Plus size={15} />, 'Desain baru', () => void closeDoc()),
    item(<Save size={15} />, 'Simpan', () => void saveNow(), 'Ctrl S'),
    item(<Copy size={15} />, 'Duplikat proyek', () => void duplicate()),
    item(<FileUp size={15} />, 'Impor .cravto.json', () => void importProject()),
    item(<FileDown size={15} />, 'Simpan file .cravto.json', () => void exportProjectFile()),
  ]
  return (
    <header className="topbar">
      <div className="side">
        <button type="button" className="brand" aria-label="Cravto Studio, ke beranda" onClick={() => void closeDoc()}><Logo /><span>Cravto</span></button>
        <IconBtn label="Beranda" onClick={() => void closeDoc()}><House size={17} /></IconBtn>
        <ModeSwitcher />
        <Popover label="File" className="icon-btn wide" trigger={<>File<ChevronDown size={14} /></>}>{(close) => items.map((i) => i(close))}</Popover>
        <IconBtn label="Smart Cascade Resize" onClick={() => set({ modal: 'resize' })}><Scaling size={16} /></IconBtn>
        <span className="sep" />
        <IconBtn label="Undo (Ctrl+Z)" disabled={!past.length} onClick={undo}><Undo2 size={17} /></IconBtn>
        <IconBtn label="Redo (Ctrl+Y)" disabled={!future.length} onClick={redo}><Redo2 size={17} /></IconBtn>
        <SaveState />
      </div>
      <ProjectName />
      <div className="side end">
        <ThemeButton />
        <IconBtn label="Preview" text onClick={() => set({ modal: 'preview' })}><Play size={16} /></IconBtn>
        <button type="button" className="btn primary" onClick={() => set({ modal: 'export' })}><Download size={15} />Export</button>
      </div>
    </header>
  )
}
