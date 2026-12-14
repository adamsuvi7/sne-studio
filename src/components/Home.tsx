import { useEffect, useState } from 'react'
import { FileUp, Trash2 } from 'lucide-react'
import type { DesignDoc, TemplateDef } from '../types'
import { SIZES } from '../templates/sizes'
import { STARTERS } from '../templates/starter'
import { clonePage, makeDoc, makePage } from '../engine/factory'
import { sizeOf, slideCount } from '../engine/size'
import { deleteProject, listProjects, openDoc, projectThumb } from '../stores/projects'
import { useAssets } from '../stores/assetStore'
import { useUI } from '../stores/uiStore'
import { importProject, ThemeButton } from './TopBar'
import { CarouselForm } from './dialogs'
import { AccountButton } from './Account'
import { useCloud } from '../lib/cloud'
import { Logo, NumField } from './ui'
import { TemplateThumb } from './thumbs'

const date = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function ProjectCard({ p, onDelete }: { p: DesignDoc; onDelete: () => void }) {
  const [url, setUrl] = useState('')
  useEffect(() => { void projectThumb(p.id).then((u) => setUrl(u ?? ''), () => {}) }, [p.id, p.updatedAt])
  return (
    <div className="preset card">
      <button type="button" className="tpl" onClick={() => openDoc(p)}>
        <span className="cover">{url && <img src={url} alt="" />}</span>
        <span className="ellipsis">{p.name}</span><small>{p.width} × {p.height}{p.pages[0].slideW ? ` × ${slideCount(sizeOf(p, p.pages[0]))} slide` : ''}, {date.format(p.updatedAt)}</small>
      </button>
      <button type="button" className="del" aria-label={`Hapus proyek ${p.name}`} onClick={onDelete}><Trash2 size={13} /></button>
    </div>
  )
}

export function Home() {
  const [projects, setProjects] = useState<DesignDoc[] | null>(null)
  const custom = useAssets((s) => s.templates)
  const [w, setW] = useState(1080), [h, setH] = useState(1080)
  const rev = useCloud((s) => s.rev) // naik saat proyek datang dari perangkat lain
  useEffect(() => { listProjects().then(setProjects, () => setProjects([])) }, [rev])
  const create = (name: string, a: number, b: number) => openDoc(makeDoc(name, a, b), true)
  const fromTemplate = (t: TemplateDef) => openDoc(makeDoc(t.name, t.width, t.height, t.pages.map(clonePage)), true)
  const remove = (p: DesignDoc) => {
    if (!confirm(`Hapus proyek "${p.name}"? Tindakan ini tidak bisa dibatalkan.`)) return
    deleteProject(p.id).then(() => setProjects((l) => l!.filter((x) => x.id !== p.id)), () => useUI.getState().notify('Proyek gagal dihapus', true))
  }
  return (
    <div className="home">
      <header className="home-bar">
        <span className="brand"><Logo size={26} /><span>Cravto Studio</span></span>
        <nav><a href="/video.html">Cravto Video</a><a href="/classic.html">Studio Story klasik</a><ThemeButton /><AccountButton /></nav>
      </header>
      <main>
        <section>
          <h1>Desain baru</h1>
          <div className="sizes">
            {SIZES.map((s) => {
              const k = 64 / Math.max(s.w, s.h)
              return <button key={s.id} type="button" className="size-card" onClick={() => create(s.name, s.w, s.h)}><span className="ratio"><i style={{ width: s.w * k, height: s.h * k }} /></span><span>{s.name}</span><small>{s.w} × {s.h}</small></button>
            })}
          </div>
          <form className="row custom-size" onSubmit={(e) => { e.preventDefault(); create('Desain tanpa judul', w, h) }}>
            <NumField label="Lebar" prefix="L" min={16} max={8000} value={w} onChange={(v) => setW(Math.round(v))} />
            <NumField label="Tinggi" prefix="T" min={16} max={8000} value={h} onChange={(v) => setH(Math.round(v))} />
            <button className="btn">Buat ukuran sendiri</button>
            <button type="button" className="btn ghost" onClick={() => void importProject()}><FileUp size={15} />Impor .cravto.json</button>
          </form>
        </section>
        <section>
          <h2>Seamless Carousel</h2>
          <p className="muted">Satu kanvas panjang untuk Instagram atau TikTok, dipotong rapi per slide saat export.</p>
          <div className="carousel-new"><CarouselForm onCreate={(name, a, b, n) => openDoc(makeDoc(`Carousel ${name}`, a, b, [makePage({ width: a * n, height: b, slideW: a })]), true)} /></div>
        </section>
        <section>
          <h2>Proyek</h2>
          {projects?.length === 0 && <p className="muted">Belum ada proyek. Pilih ukuran di atas, atau mulai dari template.</p>}
          <div className="cards">{projects?.map((p) => <ProjectCard key={p.id} p={p} onDelete={() => remove(p)} />)}</div>
        </section>
        <section>
          <h2>Mulai dari template</h2>
          <div className="cards tall">
            {[...custom, ...STARTERS].map((t) => <button key={t.id} type="button" className="tpl" onClick={() => fromTemplate(t)}><TemplateThumb t={t} /><span className="ellipsis">{t.name}</span><small>{t.category}</small></button>)}
          </div>
        </section>
      </main>
    </div>
  )
}
