import type { AssetRecord, DesignDoc } from '../types'
import { useAssets } from '../stores/assetStore'
import { uid } from '../lib/util'

interface PackedAsset { id: string; name: string; kind: AssetRecord['kind']; width: number; height: number; data: string }
interface ProjectFile { app: 'cravto-studio'; version: 1; doc: DesignDoc; assets: PackedAsset[] }

const toDataUrl = (b: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader()
  r.onload = () => res(r.result as string)
  r.onerror = () => rej(r.error)
  r.readAsDataURL(b)
})

/** File .cravto.json mandiri: dokumen + semua foto asli yang dipakai. */
export async function packProject(doc: DesignDoc): Promise<Blob> {
  const used = new Set(doc.pages.flatMap((p) => p.objects.flatMap((o) => (o.type === 'image' ? [o.originalSrc, o.maskSrc, o.depthSrc].flatMap((s) => (s?.startsWith('asset:') ? [s.slice(6)] : [])) : []))))
  const fonts = new Set(doc.pages.flatMap((p) => p.objects.flatMap((o) => (o.type === 'text' ? [o.fontFamily, ...(o.spans ?? []).map((s) => s.fontFamily)] : []))))
  const assets: PackedAsset[] = []
  for (const a of useAssets.getState().assets) {
    if (used.has(a.id) || (a.kind === 'font' && fonts.has(a.name))) assets.push({ id: a.id, name: a.name, kind: a.kind, width: a.width, height: a.height, data: await toDataUrl(a.blob) })
  }
  const file: ProjectFile = { app: 'cravto-studio', version: 1, doc, assets }
  return new Blob([JSON.stringify(file)], { type: 'application/json' })
}

const TYPES = new Set(['text', 'shape', 'line', 'icon', 'draw', 'image'])
const num = (v: unknown, lo = -1e6, hi = 1e6) => typeof v === 'number' && v >= lo && v <= hi

/** Periksa file dari luar sebelum dipakai: isi yang salah bentuk bisa merusak editor saat digambar. */
export function parseProject(text: string): ProjectFile {
  const bad = (why: string) => new Error(`File proyek tidak valid: ${why}`)
  let f: ProjectFile
  try { f = JSON.parse(text) } catch { throw bad('bukan JSON') }
  if (f?.app !== 'cravto-studio' || f.version !== 1) throw bad('bukan file .cravto.json')
  const d = f.doc
  if (!d || typeof d.name !== 'string' || !num(d.width, 1, 16000) || !num(d.height, 1, 16000)) throw bad('ukuran halaman')
  if (!Array.isArray(d.pages) || !d.pages.length || !Array.isArray(f.assets)) throw bad('halaman kosong')
  const ids = new Set(f.assets.map((a) => a.id))
  for (const p of d.pages) {
    if (typeof p?.id !== 'string' || !Array.isArray(p.objects)) throw bad('halaman')
    const own = [p.width, p.height, p.slideW].filter((v) => v !== undefined)
    if (!own.every((v) => num(v, 1, 100_000))) throw bad('ukuran halaman')
    // Panorama: lebarnya harus kelipatan bulat slide, kalau tidak potongannya meleset
    if (p.slideW && (!p.width || !p.height || p.width / p.slideW > 40 || !Number.isInteger(p.width / p.slideW))) throw bad('ukuran slide')
    for (const o of p.objects) {
      if (!TYPES.has(o?.type) || typeof o.id !== 'string' || ![o.x, o.y, o.rotation].every((v) => num(v)) || ![o.width, o.height].every((v) => num(v, 0)) || (o.tilt !== undefined && !num(o.tilt, -60, 60))) throw bad('elemen')
      if (o.type === 'text' && (typeof o.text !== 'string' || typeof o.fontFamily !== 'string' || !num(o.fontSize, 0.1, 10000))) throw bad('teks')
      if (o.type === 'text' && !([o.weight, o.jitter, o.rough, o.skew, o.warp?.amount].every((v) => v === undefined || num(v, -100, 1000)) && (o.spans === undefined || (Array.isArray(o.spans) && o.spans.every((s) => num(s?.from, 0) && num(s.to, 0) && (s.scale === undefined || num(s.scale, 0.01, 50)) && (s.dy === undefined || num(s.dy, -50, 50)) && (s.fontFamily === undefined || typeof s.fontFamily === 'string')))))) throw bad('gaya teks')
      if (o.type === 'draw' && (!Array.isArray(o.points) || o.points.length < 2)) throw bad('goresan')
      if (o.type === 'shape' && (!o.fill || (o.blur !== undefined && !num(o.blur, 0, 1000)))) throw bad('bentuk')
      if (o.type === 'image') {
        if (!o.crop || ![o.crop.x, o.crop.y, o.crop.w, o.crop.h].every((v) => num(v, -0.01, 1.01))) throw bad('potongan foto')
        if (o.slot && (!num(o.slot.n) || (o.slot.at && !(Array.isArray(o.slot.at) && o.slot.at.length === 2 && o.slot.at.every((v) => num(v)))))) throw bad('slot foto')
        // Hanya foto di dalam file atau contoh bawaan: URL luar akan membocorkan siapa yang membuka file ini
        for (const s of [o.originalSrc, o.maskSrc ?? null, o.depthSrc ?? null]) if (s !== null && !(typeof s === 'string' && ((s.startsWith('asset:') && ids.has(s.slice(6))) || /^\/samples\/[\w-]+\.(jpg|png|webp)$/.test(s)))) throw bad('sumber foto')
      }
    }
  }
  return f
}

export async function unpackProject(text: string): Promise<DesignDoc> {
  const f = parseProject(text)
  const store = useAssets.getState()
  const have = new Set(store.assets.map((a) => a.id))
  for (const a of f.assets) {
    if (have.has(a.id)) continue
    const font = a.kind === 'font'
    if (font && store.assets.some((x) => x.kind === 'font' && x.name === a.name)) continue
    if (!(font ? /^data:(font|application)\// : /^data:image\//).test(a.data)) throw new Error('File proyek tidak valid: foto')
    const blob = await (await fetch(a.data)).blob()
    if (font) { await store.uploadFonts([new File([blob], `${a.name}.ttf`)]); continue }
    await store.addRecord({ id: a.id, name: String(a.name), kind: a.kind === 'logo' || a.kind === 'mask' || a.kind === 'depth' ? a.kind : 'image', width: a.width, height: a.height, blob, addedAt: Date.now() })
  }
  return { ...f.doc, id: uid(), updatedAt: Date.now() }
}
