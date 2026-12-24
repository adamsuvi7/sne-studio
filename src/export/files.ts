import type { DesignDoc } from '../types'
import { canvasBlob, safeName } from '../lib/util'
import { dpiFor } from '../templates/sizes'
import { byPage, type Frame } from './frames'
import { buildPdf } from './pdf'
import { renderRegions } from './render'
import type { Files } from './slices'

export interface FileOptions {
  format: 'png' | 'jpg' | 'pdf' | 'pptx'
  scale?: number
  /** 0..1, hanya JPG */
  quality?: number
  transparent?: boolean
  /** PDF: teks dan bentuk asli, bukan gambar */
  vector?: boolean
}

export function jpegBlob(c: HTMLCanvasElement, q: number): Promise<Blob> {
  // JPEG tidak mengenal transparansi: area kosong dibuat putih, bukan hitam
  const x = c.getContext('2d')!
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height)
  return canvasBlob(c, 'image/jpeg', q)
}

/** Semua berkas untuk satu ekspor. `rasterText`: teks yang terpaksa menjadi gambar di PDF vektor. */
export async function makeFiles(doc: DesignDoc, frames: Frame[], opt: FileOptions, note: (text: string) => void): Promise<{ files: Files; rasterText: string[] }> {
  const { format } = opt, name = safeName(doc.name), dpi = dpiFor(doc.width, doc.height), files: Files = []
  /** Gambar semua bingkai berurutan, lalu lepas memorinya. */
  const eachFrame = async (scale: number, transparent: boolean, fn: (c: HTMLCanvasElement, f: Frame) => Promise<void>) => {
    let done = 0
    for (const group of byPage(frames)) {
      await renderRegions(doc, group[0].page, group.map((f) => f.region), { scale, transparent, placeholders: false, strict: true }, async (c, i) => {
        note(`${++done} dari ${frames.length}`)
        await fn(c, group[i])
        c.width = 0
      })
    }
  }
  if (format === 'pptx') {
    // Satu PPTX per ukuran, karena satu file hanya mengenal satu ukuran slide
    const { buildPptx } = await import('../engines/canvaExport/pptx')
    const groups = new Map<string, Frame[]>()
    for (const f of frames) { const k = `${f.region.w}x${f.region.h}`; groups.set(k, [...(groups.get(k) ?? []), f]) }
    for (const [k, g] of groups) { note(`Menyusun PPTX ${k}`); files.push([`${name}-${k}.pptx`, await buildPptx(doc, g, doc.name)]) }
    return { files, rasterText: [] }
  }
  if (format === 'pdf' && opt.vector !== false) {
    note('Menyusun PDF')
    const { blob, rasterText } = await (await import('../engines/canvaExport/vectorPdf')).buildVectorPdf(doc, frames, dpi)
    return { files: [[`${name}.pdf`, blob]], rasterText }
  }
  if (format === 'pdf') {
    const list: Parameters<typeof buildPdf>[0] = []
    await eachFrame(2, false, async (c, f) => { list.push({ jpeg: new Uint8Array(await (await jpegBlob(c, 0.95)).arrayBuffer()), pxW: c.width, pxH: c.height, ptW: (f.region.w * 72) / dpi, ptH: (f.region.h * 72) / dpi }) })
    return { files: [[`${name}.pdf`, buildPdf(list, doc.name)]], rasterText: [] }
  }
  await eachFrame(opt.scale ?? 1, format === 'png' && !!opt.transparent, async (c, f) => { files.push([`${f.name}.${format}`, format === 'png' ? await canvasBlob(c, 'image/png') : await jpegBlob(c, opt.quality ?? 0.9)]) })
  return { files, rasterText: [] }
}
