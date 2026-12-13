/** PDF minimal: satu JPEG per halaman. Cukup untuk ekspor raster, tanpa pustaka tambahan. */
export function buildPdf(pages: { jpeg: Uint8Array; pxW: number; pxH: number; ptW: number; ptH: number }[], title: string): Blob {
  const enc = new TextEncoder()
  const parts: Uint8Array[] = []
  const offsets: number[] = []
  let size = 0
  const push = (b: Uint8Array | string) => { const u = typeof b === 'string' ? enc.encode(b) : b; parts.push(u); size += u.length }
  const obj = (n: number, body: () => void) => { offsets[n] = size; push(`${n} 0 obj\n`); body(); push('\nendobj\n') }
  const stream = (dict: string, data: Uint8Array) => { push(`<< ${dict} /Length ${data.length} >>\nstream\n`); push(data); push('\nendstream') }
  // Judul UTF-16BE heksadesimal: aman untuk karakter apa pun
  const hexTitle = 'FEFF' + Array.from({ length: title.length }, (_, i) => title.charCodeAt(i).toString(16).padStart(4, '0')).join('')
  const n = (v: number) => v.toFixed(2)

  push('%PDF-1.4\n')
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'))
  obj(2, () => push(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`))
  obj(3, () => push(`<< /Title <${hexTitle}> /Creator (Cravto Studio) >>`))
  pages.forEach((p, i) => {
    const id = 4 + i * 3
    obj(id, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(p.ptW)} ${n(p.ptH)}] /Contents ${id + 1} 0 R /Resources << /XObject << /Im ${id + 2} 0 R >> >> >>`))
    obj(id + 1, () => stream('', enc.encode(`q ${n(p.ptW)} 0 0 ${n(p.ptH)} 0 0 cm /Im Do Q`)))
    obj(id + 2, () => stream(`/Type /XObject /Subtype /Image /Width ${p.pxW} /Height ${p.pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, p.jpeg))
  })
  const xref = size
  push(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`)
  push(`trailer\n<< /Size ${offsets.length} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF`)
  return new Blob(parts as BlobPart[], { type: 'application/pdf' })
}
