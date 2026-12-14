import type { AssetRecord, Page, TextObj } from '../types'
import { clonePage } from '../engine/factory'
import { fillImage } from '../engine/crop'
import type { GradeReference } from '../engines/colorGrading/types'
import { newGrade } from '../engines/colorGrading/types'

/** CSV/TSV sederhana: pemisah , ; atau tab dikenali dari baris pertama; kutip ganda sesuai RFC 4180. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), first = src.split('\n', 1)[0].replace(/"[^"]*"/g, '')
  const sep = ['\t', ';', ','].reduce((a, s) => (first.split(s).length > first.split(a).length ? s : a))
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) { if (c !== '"') cell += c; else if (src[i + 1] === '"') { cell += c; i++ } else quoted = false }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = '' }
    else if (c === sep || c === '\n') { row.push(cell.trim()); cell = ''; if (c === '\n') { rows.push(row); row = [] } }
    else cell += c
  }
  rows.push([...row, cell.trim()])
  return rows.filter((r) => r.some(Boolean))
}

export interface Slot { id: string; type: 'text' | 'image'; label: string }
/** Elemen halaman yang bisa diisi: teks dari yang terbesar, lalu foto/frame. */
export function slotsOf(page: Page): Slot[] {
  const text = page.objects.filter((o): o is TextObj => o.type === 'text' && !o.locked && !o.hidden).toSorted((a, b) => b.fontSize - a.fontSize)
  const img = page.objects.filter((o) => o.type === 'image' && !o.hidden && !o.followId)
  return [...text.map((o): Slot => ({ id: o.id, type: 'text', label: o.text.replace(/\s+/g, ' ').slice(0, 32) })), ...img.map((o, i): Slot => ({ id: o.id, type: 'image', label: `${o.name} ${i + 1}` }))]
}

const PHOTO = /foto|gambar|image|photo|file/i
/** Tebakan awal kolom -> elemen: nama lapisan yang sama, lalu urutan. */
export function autoMap(headers: string[], page: Page, slots: Slot[]): (string | null)[] {
  const free = [...slots], take = (f: (s: Slot) => boolean) => { const i = free.findIndex(f); return i < 0 ? null : free.splice(i, 1)[0].id }
  const named = headers.map((h) => take((s) => page.objects.find((o) => o.id === s.id)!.name.toLowerCase() === h.toLowerCase()))
  return headers.map((h, i) => named[i] ?? take((s) => s.type === (PHOTO.test(h) ? 'image' : 'text')))
}

const base = (s: string) => s.split(/[\\/]/).pop()!.replace(/\.\w{2,5}$/, '').toLowerCase()
export interface BatchResult { pages: Page[]; missing: string[] }

/** Satu baris data = satu halaman. Foto dicari dari nama file di Unggahan; baris tanpa kolom foto memakai `photos` berurutan. */
export function fillPages(tpl: Page, rows: string[][], map: (string | null)[], assets: AssetRecord[], photos: AssetRecord[], fit: (t: TextObj, maxH: number) => number, reference: GradeReference | null): BatchResult {
  const missing = new Set<string>()
  const firstImage = slotsOf(tpl).find((s) => s.type === 'image' && !map.includes(s.id))?.id
  const pages = rows.map((row, r) => {
    const values = new Map(map.flatMap((id, c) => (id && row[c] ? [[id, row[c]] as const] : [])))
    // clonePage memberi id baru dengan urutan objek yang sama
    const page = clonePage(tpl)
    page.name = row[0]?.slice(0, 40) ?? ''
    page.objects = page.objects.map((o, i) => {
      const id = tpl.objects[i].id, v = values.get(id)
      if (o.type === 'text' && v !== undefined) { const t = { ...o, text: v.replace(/\\n/g, '\n'), spans: undefined }; return { ...t, fontSize: fit(t, o.height) } }
      if (o.type !== 'image') return o
      let a = v === undefined ? undefined : assets.find((x) => base(x.name) === base(v))
      if (v !== undefined && !a) missing.add(v)
      if (!a && v === undefined && id === firstImage && photos.length) a = photos[r % photos.length]
      if (!a) return o
      const g = o.gradeParams ?? (reference ? newGrade() : null)
      return { ...o, ...fillImage(o, `asset:${a.id}`, a.width, a.height), name: a.name, gradeParams: g && reference ? { ...g, reference } : g }
    })
    return page
  })
  return { pages, missing: [...missing] }
}
