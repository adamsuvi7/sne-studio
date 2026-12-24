import type { AssetRecord, DesignDoc, DesignObject, Fill, ImageObj, Page, TemplateDef } from '../types'
import { SHAPES } from '../types'
import { lensFor } from '../automate/camera'
import { erase, maskOf, type Area } from '../automate/erase'
import { depthFor, maskFor } from '../automate/vision'
import { coverCrop, fillImage } from '../engine/crop'
import { cloneObjects, clonePage, makeDoc, makeFrame, makeIcon, makeImage, makeLine, makePage, makeShape, makeText } from '../engine/factory'
import { boxOf, unionBox } from '../engine/geometry'
import { sizeOf, slideCount } from '../engine/size'
import { fontKeys } from '../engine/textLayout'
import { LENSES } from '../engines/colorGrading/camera'
import { FILM_LOOKS } from '../engines/colorGrading/films'
import { referenceFrom } from '../engines/colorGrading/gradeClient'
import { MOODS } from '../engines/colorGrading/presets'
import { gradeFromSpec } from '../engines/colorGrading/fromSpec'
import { newGrade, NO_CAMERA, type GradeParams } from '../engines/colorGrading/types'
import { jpegBlob, makeFiles } from '../export/files'
import { framesOf } from '../export/frames'
import { packProject, parseProject, unpackProject } from '../export/project'
import { renderPage } from '../export/render'
import { zipFiles } from '../export/slices'
import { FONT_GROUPS, ensureFont, loadCatalog } from '../lib/fonts'
import { canvasBlob, clamp, safeName, uid } from '../lib/util'
import { useAssets } from '../stores/assetStore'
import { useDoc } from '../stores/documentStore'
import { closeDoc, listProjects, openDoc, saveNow } from '../stores/projects'
import { useUI } from '../stores/uiStore'
import { GLYPHS } from '../templates/glyphs'
import { TITLES } from '../templates/kit'
import { CARDS, DECOR, STICKERS } from '../templates/catalog'
import { STARTERS } from '../templates/starter'
import { idb } from '../lib/idb'
import { connect, look, readLocal, type Handler, type Note, type Reply } from './bridge'

type Rec = Record<string, unknown>
const KIT: [string, (u: number) => DesignObject[]][] = [...TITLES, ...CARDS, ...DECOR, ...STICKERS]
const templates = (): TemplateDef[] => [...useAssets.getState().templates, ...STARTERS]
const need = <T>(v: T | undefined | null, why: string): T => { if (v === undefined || v === null) throw new Error(why); return v }
const current = () => need(useDoc.getState().doc, 'Belum ada desain yang terbuka. Pakai design_new atau design_open dulu.')

function pageOf(doc: DesignDoc, ref: unknown): Page {
  if (ref === undefined) return doc.pages.find((p) => p.id === useUI.getState().pageId) ?? doc.pages[0]
  return need(typeof ref === 'number' ? doc.pages[ref - 1] : doc.pages.find((p) => p.id === ref), `Halaman tidak ada: ${String(ref)} (nomor mulai 1)`)
}

// ---- Foto ----
const uploaded = new Map<string, Promise<AssetRecord>>()
/** Berkas di komputer, "asset:<id>", atau foto contoh menjadi sumber foto yang bisa dipakai dokumen. */
async function photo(src: unknown): Promise<{ src: string; w: number; h: number; name: string }> {
  if (typeof src !== 'string') throw new Error('Sumber foto harus alamat berkas lengkap')
  const store = useAssets.getState()
  if (src.startsWith('asset:')) { const a = need(store.assets.find((x) => `asset:${x.id}` === src), `Foto tidak ada: ${src}`); return { src, w: a.width, h: a.height, name: a.name } }
  if (src.startsWith('/samples/')) { const i = new Image(); i.src = src; await i.decode().catch(() => { throw new Error(`Foto contoh tidak ada: ${src}`) }); return { src, w: i.naturalWidth, h: i.naturalHeight, name: 'Foto contoh' } }
  const file = await readLocal(src), key = `${src}|${file.size}`
  let up = uploaded.get(key)
  if (!up) {
    up = store.upload([file]).then(([a]) => need(a, `Bukan gambar yang bisa dibaca: ${src}`))
    uploaded.set(key, up)
    void up.catch(() => uploaded.delete(key))
  }
  const a = await up
  return { src: `asset:${a.id}`, w: a.width, h: a.height, name: a.name }
}

// ---- Warna ----
const looks = () => [...MOODS, ...FILM_LOOKS, ...useAssets.getState().presets]
const gradeWith = (prev: GradeParams | null, spec: Rec) => gradeFromSpec(prev, spec, looks(), async (r) => { const p = await photo(r); return referenceFrom(p.src, p.name) })

type Shot = { obj: ImageObj; behind: DesignObject[]; background: Fill | null }
/** Satu langkah edit foto pada objek foto. `background` dan latar foto hanya berlaku untuk photo_edit pada berkas. */
async function photoStep(shot: Shot, s: Rec, alone: boolean, note: Note) {
  const o = shot.obj, src = need(o.originalSrc, 'Bingkai ini belum berisi foto')
  switch (s.do) {
    case 'remove_background': note('Memisahkan subjek dari latar'); o.maskSrc = await maskFor(src); return
    case 'restore_background': o.maskSrc = undefined; return
    case 'background': {
      if (!alone) throw new Error('Langkah background hanya untuk photo_edit dengan path. Di desain, taruh elemen lain di belakang fotonya.')
      note('Memisahkan subjek dari latar'); o.maskSrc ??= await maskFor(src)
      shot.behind = []
      if (s.image !== undefined) {
        const b = s.image === 'blur' ? { src, w: o.naturalW, h: o.naturalH, name: 'Latar' } : await photo(s.image)
        const bg = makeImage(b.src, b.w, b.h, { name: 'Latar', width: o.width, height: o.height, crop: coverCrop(b.w, b.h, o.width, o.height) })
        if (s.image === 'blur' || s.blur) { bg.depthSrc = await depthFor(b.src); bg.gradeParams = { ...newGrade(), camera: { ...NO_CAMERA, bokeh: typeof s.blur === 'number' ? clamp(s.blur, 0, 100) : 80, focus: 100, range: 0 } } }
        shot.behind = [bg]
        // Cahaya latar baru ikut mewarnai subjek, supaya tidak tampak ditempel
        if (s.match !== false && s.image !== 'blur') o.gradeParams = await gradeWith(o.gradeParams, { reference: b.src, strength: typeof s.match === 'number' ? s.match : 28 })
      } else shot.background = s.gradient ? { kind: 'linear', angle: 180, ...(s.gradient as { from: string; to: string }) } : s.color === 'transparent' ? null : { kind: 'solid', color: String(need(s.color, 'background butuh color, gradient, atau image')) }
      return
    }
    case 'erase': {
      if (!Array.isArray(s.areas) || !s.areas.length) throw new Error('erase butuh areas: [{x,y,w,h}] dalam pecahan 0..1 dari foto')
      note('Menghapus objek')
      const r = await erase(src, maskOf(s.areas as Area[], o.naturalW, o.naturalH), o.name)
      Object.assign(o, { originalSrc: r.src, naturalW: r.w, naturalH: r.h }); return
    }
    case 'lens': {
      const l = need(LENSES.find((x) => x.id === s.id), `Lensa: ${LENSES.map((x) => x.id).join(', ')}`)
      note('Mengukur jarak tiap benda'); Object.assign(o, await lensFor(o, l, s.focus as [number, number] | undefined)); return
    }
    case 'grade':
      if ((s.camera as Rec | undefined)?.bokeh && !o.depthSrc) o.depthSrc = await depthFor(src)
      o.gradeParams = await gradeWith(s.reset ? null : o.gradeParams, s); return
    case 'crop': {
      const full = o.crop
      if (s.ratio !== undefined) {
        const [a, b = 1] = String(s.ratio).split(':').map(Number), r = a / b
        if (!(r > 0.05 && r < 20)) throw new Error('ratio seperti "4:5"')
        const w = full.w * o.naturalW, h = full.h * o.naturalH, cw = Math.min(w, h * r), ch = cw / r, [fx, fy] = (s.center as [number, number]) ?? [0.5, 0.5]
        o.crop = { x: full.x + clamp(fx - cw / w / 2, 0, 1 - cw / w) * full.w, y: full.y + clamp(fy - ch / h / 2, 0, 1 - ch / h) * full.h, w: cw / o.naturalW, h: ch / o.naturalH }
      } else {
        const c = { x: Number(s.x), y: Number(s.y), w: Number(s.w), h: Number(s.h) }
        if (![c.x, c.y].every((v) => v >= 0) || !(c.w > 0.01 && c.h > 0.01 && c.x + c.w <= 1.001 && c.y + c.h <= 1.001)) throw new Error('crop: x, y, w, h dalam pecahan 0..1, atau ratio')
        o.crop = { x: full.x + c.x * full.w, y: full.y + c.y * full.h, w: c.w * full.w, h: c.h * full.h }
      }
      if (alone) { o.width = Math.round(o.crop.w * o.naturalW); o.height = Math.round(o.crop.h * o.naturalH); shot.behind = shot.behind.map((b) => (b.type === 'image' ? { ...b, width: o.width, height: o.height, crop: coverCrop(b.naturalW, b.naturalH, o.width, o.height) } : b)) } else o.height = (o.width * o.crop.h * o.naturalH) / (o.crop.w * o.naturalW)
      return
    }
    case 'flip': if (s.vertical) o.flipY = !o.flipY; else o.flipX = !o.flipX; return
    default: throw new Error(`Langkah tidak dikenal: ${String(s.do)}. Yang ada: remove_background, restore_background, background, erase, lens, grade, crop, flip`)
  }
}

// ---- Dokumen ----
/** Isi objek yang berbeda dari bawaannya; sisanya hanya menghabiskan token. */
const BLANK: Record<DesignObject['type'], Rec> = {
  text: { ...makeText() }, shape: { ...makeShape('rect') }, line: { ...makeLine() }, icon: { ...makeIcon('', '') }, draw: {}, image: { ...makeImage(null, 1, 1) },
}
const short = (v: unknown): unknown => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)
function brief(o: DesignObject): Rec {
  const base = BLANK[o.type], out: Rec = { id: o.id, type: o.type }
  for (const [k, v] of Object.entries(o)) {
    if (k in out || v === undefined || (!['x', 'y', 'width', 'height'].includes(k) && JSON.stringify(v) === JSON.stringify(base[k]))) continue
    if (k === 'd' && String(v).length > 60) out.d = '(jalur ikon)'
    else if (k === 'points') out.points = `${(v as number[]).length / 2} titik`
    else if (k === 'gradeParams') out.grade = (v as GradeParams).reference?.name ?? 'penyesuaian sendiri'
    else out[k] = short(v)
  }
  return out
}
const summary = (doc: DesignDoc) => ({ id: doc.id, name: doc.name, width: doc.width, height: doc.height, pages: doc.pages.map((p, i) => { const s = sizeOf(doc, p); return { n: i + 1, id: p.id, name: p.name || undefined, width: s.width, height: s.height, slides: s.slideW ? slideCount(s) : undefined, objects: p.objects.length } }) })

const MORE: Partial<Record<DesignObject['type'], string[]>> = {
  text: ['weight', 'spans', 'fill', 'jitter', 'rough', 'skew', 'warp'], shape: ['blur'], image: ['slot', 'maskSrc', 'depthSrc'],
}
const known = (o: DesignObject, k: string) => k in BLANK[o.type] || ['shadow', 'tilt', 'groupId'].includes(k) || !!MORE[o.type]?.includes(k)
function setProps(o: DesignObject, props: Rec) {
  for (const [k, v] of Object.entries(props)) {
    if (['id', 'type'].includes(k)) continue
    if (!known(o, k)) throw new Error(`Properti "${k}" tidak ada pada ${o.type}. Lihat cravto_guide topic="design".`)
    ;(o as unknown as Rec)[k] = (k === 'fill' && typeof v === 'string') ? { kind: 'solid', color: v } : v === null && !['originalSrc', 'gradeParams'].includes(k) ? undefined : v
  }
}

/** Objek baru dari keterangan singkat. Yang tidak disebut memakai nilai bawaan yang masuk akal untuk halaman itu. */
async function build(spec: Rec, size: { width: number; height: number }): Promise<DesignObject[]> {
  const { type, src, kit, icon, fit, ...rest } = spec, W = size.width
  if (kit !== undefined) {
    const make = need(KIT.find(([n]) => n.toLowerCase() === String(kit).toLowerCase()), `Elemen siap pakai tidak ada: ${String(kit)}. Lihat design_list what="kit".`)[1]
    const objs = make(Number(rest.size) || Math.min(size.width, size.height) * 0.3), b = unionBox(objs.map(boxOf))
    return cloneObjects(objs, (Number(rest.x) || 0) - b.x, (Number(rest.y) || 0) - b.y)
  }
  let o: DesignObject
  if (type === 'text') o = makeText({ width: W * 0.8, x: W * 0.1, fontSize: W * 0.06 })
  else if (type === 'shape') { if (!(SHAPES as readonly string[]).includes(String(rest.shape))) throw new Error(`shape: ${SHAPES.join(', ')}`); o = makeShape(rest.shape as (typeof SHAPES)[number]) }
  else if (type === 'line') o = makeLine()
  else if (type === 'icon') o = makeIcon(need((GLYPHS as Record<string, string>)[String(icon)] ?? (typeof rest.d === 'string' ? rest.d : undefined), `icon: ${Object.keys(GLYPHS).join(', ')}, atau d = jalur SVG 24x24`), 'Ikon')
  else if (type === 'image') {
    if (src === undefined) o = makeFrame('none', 400, 500)
    else {
      const p = await photo(src), w = Number(rest.width) || (rest.height ? (Number(rest.height) * p.w) / p.h : Math.min(p.w, W * 0.6)), h = Number(rest.height) || (w * p.h) / p.w
      o = makeImage(p.src, p.w, p.h, { name: p.name, width: w, height: h, crop: fit === 'stretch' ? { x: 0, y: 0, w: 1, h: 1 } : coverCrop(p.w, p.h, w, h) })
    }
  } else throw new Error('type: text, shape, line, icon, image, atau kit')
  setProps(o, rest)
  return [o]
}

function check(doc: DesignDoc) {
  parseProject(JSON.stringify({ app: 'cravto-studio', version: 1, doc, assets: useAssets.getState().assets.map((a) => ({ id: a.id })) }))
}
/** Pasang dokumen baru sebagai satu langkah Undo, sesudah diperiksa dan font-nya siap diukur. */
async function commit(next: DesignDoc) {
  check(next)
  await Promise.all([...new Set(next.pages.flatMap((p) => p.objects.flatMap((o) => (o.type === 'text' ? fontKeys(o) : []))))].map((k) => ensureFont(k).catch(() => {})))
  useDoc.getState().edit((d) => { Object.assign(d, { name: next.name, width: next.width, height: next.height, pages: next.pages }) })
  useDoc.getState().remeasure()
  const ui = useUI.getState()
  if (!next.pages.some((p) => p.id === ui.pageId)) ui.set({ pageId: next.pages[0].id })
  ui.set({ sel: [], editingText: null, cropping: null, fitMode: true })
  await saveNow()
}
const preview = async (doc: DesignDoc, page: Page, max: number) => { const s = sizeOf(doc, page), c = await renderPage(doc, page, { scale: Math.min(1, max / Math.max(s.width, s.height)), maxPhoto: max, placeholders: true }); return look(c, max) }

type Op = Rec & { op: string }
async function applyOp(doc: DesignDoc, op: Op, made: string[], note: Note) {
  const page = () => pageOf(doc, op.page)
  const find = (id: unknown) => { for (const p of doc.pages) { const o = p.objects.find((x) => x.id === id); if (o) return { page: p, o } } throw new Error(`Elemen tidak ada: ${String(id)}`) }
  switch (op.op) {
    case 'add': {
      const p = page(), objs = await build(need(op.object as Rec, 'add butuh object'), sizeOf(doc, p))
      p.objects.splice(typeof op.index === 'number' ? op.index : p.objects.length, 0, ...objs)
      made.push(...objs.map((o) => o.id)); return
    }
    case 'set': for (const id of [op.id ?? op.ids].flat()) setProps(find(id).o, need(op.props as Rec, 'set butuh props')); return
    case 'delete': for (const id of [op.id ?? op.ids].flat()) { const { page: p } = find(id); p.objects = p.objects.filter((o) => o.id !== id && !(o.type === 'image' && o.followId === id)) } return
    case 'duplicate': { const { page: p, o } = find(op.id), [c] = cloneObjects([o], Number(op.dx) || 40, Number(op.dy) || 40); p.objects.splice(p.objects.indexOf(o) + 1, 0, c); made.push(c.id); return }
    case 'order': { const { page: p, o } = find(op.id), rest = p.objects.filter((x) => x !== o), i = p.objects.indexOf(o); rest.splice(op.to === 'front' ? rest.length : op.to === 'back' ? 0 : clamp(typeof op.to === 'number' ? op.to : i, 0, rest.length), 0, o); p.objects = rest; return }
    case 'photo': {
      const { o } = find(op.id)
      if (o.type !== 'image') throw new Error('photo hanya untuk elemen foto atau bingkai')
      if (op.src !== undefined) { const s = await photo(op.src); Object.assign(o, fillImage(o, s.src, s.w, s.h), { name: s.name }) }
      for (const s of (op.steps as Rec[]) ?? []) await photoStep({ obj: o, behind: [], background: null }, s, false, note)
      return
    }
    case 'page_add': {
      const s = Number(op.slides) || 0, w = Number(op.width) || doc.width, h = Number(op.height) || doc.height
      const p = makePage({ ...(s > 1 ? { width: w * s, height: h, slideW: w } : w !== doc.width || h !== doc.height ? { width: w, height: h } : {}), name: String(op.name ?? '') })
      if (op.background !== undefined) p.background = typeof op.background === 'string' ? { kind: 'solid', color: op.background } : (op.background as Fill)
      doc.pages.splice(op.after === undefined ? doc.pages.length : doc.pages.indexOf(pageOf(doc, op.after)) + 1, 0, p); made.push(p.id); return
    }
    case 'page_set': { const p = page(); if (op.background !== undefined) p.background = typeof op.background === 'string' ? { kind: 'solid', color: op.background } : (op.background as Fill | null); if (op.name !== undefined) p.name = String(op.name); return }
    case 'page_duplicate': { const p = page(), c = clonePage(p); doc.pages.splice(doc.pages.indexOf(p) + 1, 0, c); made.push(c.id); return }
    case 'page_delete': if (doc.pages.length < 2) throw new Error('Desain harus punya minimal satu halaman'); doc.pages.splice(doc.pages.indexOf(page()), 1); return
    case 'template': {
      const t = need(templates().find((x) => x.id === op.id || x.name === op.id), `Template tidak ada: ${String(op.id)}`)
      const pages = t.pages.map((p) => { const c = clonePage(p); return t.width !== doc.width || t.height !== doc.height ? { ...c, width: c.width ?? t.width, height: c.height ?? t.height } : c })
      doc.pages.push(...pages); made.push(...pages.map((p) => p.id)); return
    }
    case 'rename': doc.name = String(need(op.name, 'rename butuh name')); return
    default: throw new Error(`op tidak dikenal: ${op.op}. Yang ada: add, set, delete, duplicate, order, photo, page_add, page_set, page_duplicate, page_delete, template, rename`)
  }
}

async function exportDoc(doc: DesignDoc, a: { format?: string; scale?: number; quality?: number; transparent?: boolean; pages?: number[]; split?: boolean; vector?: boolean }, note: Note): Promise<Reply> {
  const format = a.format ?? 'png'
  if (format === 'project') return { files: [[`${safeName(doc.name)}.cravto.json`, await packProject(doc)]] }
  if (!['png', 'jpg', 'pdf', 'pptx', 'zip'].includes(format)) throw new Error('format: png, jpg, pdf, pptx, zip (PNG semua slide), project')
  const pages = a.pages ? a.pages.map((n) => pageOf(doc, n)) : doc.pages, frames = framesOf(doc, pages, { split: a.split !== false })
  const { files, rasterText } = await makeFiles(doc, frames, { format: format === 'zip' ? 'png' : (format as 'png'), scale: clamp(a.scale ?? 1, 0.1, 4), quality: clamp(a.quality ?? 92, 10, 100) / 100, transparent: a.transparent, vector: a.vector }, note)
  const base = safeName(doc.name)
  return {
    files: format === 'zip' ? [[`${base}.zip`, await zipFiles(files)]] : files.length === 1 ? [[base + files[0][0].slice(files[0][0].lastIndexOf('.')), files[0][1]]] : files.map(([n, b]) => [n.startsWith(base) ? n : `${base}-${n}`, b]),
    text: rasterText.length ? `Teks ini menjadi gambar di PDF: ${rasterText.join(', ')}` : undefined,
  }
}

const handlers = {
  design_list: async ({ what = 'projects', find }: { what?: string; find?: string }) => {
    const hit = (s: string) => !find || s.toLowerCase().includes(find.toLowerCase())
    if (what === 'projects') return { text: (await listProjects()).filter((p) => hit(p.name)).slice(0, 60).map((p) => ({ id: p.id, name: p.name, size: `${p.width}x${p.height}`, pages: p.pages.length, updated: new Date(p.updatedAt).toISOString() })) }
    if (what === 'templates') return { text: templates().filter((t) => hit(`${t.name} ${t.category}`)).map((t) => ({ id: t.id, name: t.name, category: t.category, size: `${t.width}x${t.height}`, slides: t.pages[0].slideW ? Math.round(t.pages[0].width! / t.pages[0].slideW) : undefined })) }
    if (what === 'looks') return { text: { mood: MOODS.filter((m) => hit(m.name)).map((m) => `${m.id} (${m.name}, ${m.group})`), film: FILM_LOOKS.filter((f) => hit(f.title)).map((f) => `${f.id} (${f.title} ${f.year}: ${f.note})`), sendiri: useAssets.getState().presets.map((p) => `${p.id} (${p.name})`), lensa: LENSES.map((l) => `${l.id} (${l.name}: ${l.note})`) } }
    if (what === 'kit') return { text: KIT.map(([n]) => n).filter(hit) }
    if (what === 'icons') return { text: Object.keys(GLYPHS).filter(hit) }
    if (what === 'fonts') { if (!find) return { text: FONT_GROUPS }; return { text: [...(await loadCatalog()).meta.keys()].filter(hit).slice(0, 80) } }
    if (what === 'photos') return { text: useAssets.getState().assets.filter((a) => (a.kind === 'image' || a.kind === 'logo') && hit(a.name)).slice(0, 80).map((a) => ({ src: `asset:${a.id}`, name: a.name, size: `${a.width}x${a.height}` })) }
    throw new Error('what: projects, templates, looks, kit, icons, fonts, photos')
  },
  design_new: async (a: { name?: string; template?: string; width?: number; height?: number; slides?: number; background?: string }) => {
    let doc: DesignDoc
    if (a.template) {
      const t = need(templates().find((x) => x.id === a.template || x.name === a.template), `Template tidak ada: ${a.template}. Lihat design_list what="templates".`)
      doc = makeDoc(a.name ?? t.name, t.width, t.height, t.pages.map(clonePage))
    } else {
      const w = Math.round(a.width ?? 1080), h = Math.round(a.height ?? 1350), n = Math.round(a.slides ?? 1)
      if (!(w >= 16 && h >= 16 && w <= 16000 && h <= 16000) || n < 1 || n > 20) throw new Error('Ukuran 16..16000 px, slides 1..20')
      doc = makeDoc(a.name ?? 'Desain baru', w, h, [makePage(n > 1 ? { width: w * n, height: h, slideW: w } : {})])
      if (a.background) doc.pages[0].background = { kind: 'solid', color: a.background }
    }
    check(doc)
    if (useDoc.getState().doc) await closeDoc()
    openDoc(doc, true)
    return { text: summary(doc) }
  },
  design_open: async ({ id, path }: { id?: string; path?: string }) => {
    const doc = path ? await unpackProject(await (await readLocal(path)).text()) : need(await idb.get<DesignDoc>('projects', String(id)), `Proyek tidak ada: ${id}`)
    if (useDoc.getState().doc) await closeDoc()
    openDoc(doc, !!path)
    return { text: summary(doc) }
  },
  design_get: async ({ page }: { page?: number | string }) => {
    const doc = current()
    if (page === undefined && doc.pages.length > 1) return { text: { ...summary(doc), hint: 'Sebut page untuk melihat isinya' } }
    const p = pageOf(doc, page)
    return { text: { ...summary(doc), page: { id: p.id, background: p.background, objects: p.objects.map(brief) } } }
  },
  design_edit: async ({ ops, view = true }: { ops: Op[]; view?: boolean }, note: Note) => {
    if (!Array.isArray(ops) || !ops.length) throw new Error('ops harus berisi minimal satu perubahan')
    const start = current(), next = structuredClone(start), made: string[] = []
    // Semua berhasil atau tidak ada yang berubah
    for (const [i, op] of ops.entries()) await applyOp(next, op, made, note).catch((e: Error) => { throw new Error(`ops[${i}] (${op?.op}): ${e.message}`) })
    if (useDoc.getState().doc?.id !== start.id) throw new Error('Desain lain dibuka saat perubahan disiapkan')
    await commit(next)
    const doc = current(), last = ops.findLast((o) => o.page !== undefined)
    return { text: { ok: true, made: made.length ? made : undefined, pages: doc.pages.length }, images: view ? [await preview(doc, pageOf(doc, doc.pages.some((p) => p.id === last?.page) || typeof last?.page === 'number' ? last!.page : undefined), 1100)] : undefined }
  },
  design_view: async ({ pages, max = 1280 }: { pages?: (number | string)[]; max?: number }) => {
    const doc = current(), list = (pages ?? [undefined]).map((p) => pageOf(doc, p)).slice(0, 6)
    const images: Blob[] = []
    for (const p of list) images.push(await preview(doc, p, clamp(max, 200, 2400)))
    return { text: list.map((p) => `Halaman ${doc.pages.indexOf(p) + 1} (${p.id})`).join('\n'), images }
  },
  design_undo: async ({ redo }: { redo?: boolean }) => { current(); useDoc.getState()[redo ? 'redo' : 'undo'](); return { text: redo ? 'Diulangi' : 'Diurungkan', images: [await preview(current(), pageOf(current(), undefined), 900)] } },
  design_export: (a: Parameters<typeof exportDoc>[1], note: Note) => exportDoc(current(), a, note),
  photo_edit: async (a: { path: string; steps: Rec[]; format?: string; quality?: number; width?: number; name?: string }, note: Note) => {
    if (!Array.isArray(a.steps)) throw new Error('steps harus daftar langkah')
    const p = await photo(a.path), shot: Shot = { obj: makeImage(p.src, p.w, p.h, { name: p.name }), behind: [], background: null }
    for (const [i, s] of a.steps.entries()) await photoStep(shot, s, true, note).catch((e: Error) => { throw new Error(`steps[${i}] (${String(s?.do)}): ${e.message}`) })
    const o = shot.obj, doc = makeDoc(a.name ?? `${p.name} edit`, Math.round(o.width), Math.round(o.height), [{ ...makePage(), background: shot.background, objects: [...shot.behind, o].map((x) => ({ ...x, id: uid() })) }])
    check(doc)
    if (useDoc.getState().doc) await closeDoc()
    openDoc(doc, true) // tetap bisa dilanjutkan dengan tangan di Studio
    note('Merender')
    const scale = a.width ? clamp(a.width / doc.width, 0.02, 4) : 1, clear = !!o.maskSrc && !shot.background && !shot.behind.length
    const c = await renderPage(doc, doc.pages[0], { scale, strict: true, transparent: clear }), format = a.format ?? (clear ? 'png' : 'jpg')
    const blob = format === 'png' ? await canvasBlob(c, 'image/png') : format === 'webp' ? await canvasBlob(c, 'image/webp', (a.quality ?? 92) / 100) : null
    const images = [await look(c)]
    return { text: { size: `${c.width}x${c.height}`, project: doc.id }, images, files: [[`${safeName(doc.name)}.${blob ? format : 'jpg'}`, blob ?? (await jpegBlob(c, (a.quality ?? 94) / 100))]] as Reply['files'] }
  },
}

export const start = () => connect('studio', handlers as unknown as Record<string, Handler>)
