import type { DesignDoc, Page } from '../types'
import { canvasBlob, download, safeName } from '../lib/util'
import { framesOf } from './frames'
import { renderRegions } from './render'

export type Files = [name: string, blob: Blob][]

export async function zipFiles(files: Files): Promise<Blob> {
  const zip = new (await import('jszip')).default()
  for (const [f, b] of files) zip.file(f, b)
  return zip.generateAsync({ type: 'blob' }) // isinya sudah terkompresi
}

/** Auto-Slice: satu panorama menjadi slide-01.png dan seterusnya pada ukuran aslinya, dalam satu ZIP. */
export async function exportSlices(doc: DesignDoc, page: Page, progress: (text: string) => void): Promise<number> {
  const frames = framesOf(doc, [page], { split: true }), files: Files = []
  await renderRegions(doc, page, frames.map((f) => f.region), { scale: 1, placeholders: false, strict: true }, async (c, i) => {
    progress(`Memotong slide ${i + 1} dari ${frames.length}`)
    files.push([`${frames[i].name}.png`, await canvasBlob(c, 'image/png')])
    c.width = 0
  })
  progress('Menyusun ZIP')
  download(await zipFiles(files), `${safeName(doc.name)}.zip`)
  return files.length
}
