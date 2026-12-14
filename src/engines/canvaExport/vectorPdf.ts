import type { PDFFont, PDFImage } from 'pdf-lib'
import type { DesignDoc, DesignObject, TextObj } from '../../types'
import type { Frame } from '../../export/frames'
import { renderObject, renderRegions } from '../../export/render'
import { fontKeys, isWarped, layoutText, setFont, weightOf } from '../../engine/textLayout'
import { ensureFont } from '../../lib/fonts'
import { canvasBlob } from '../../lib/util'
import { bakeScale, opaque, outline, padOf, roundedBox, solidOf, splitColor, svgPath, visibleIn } from './geometry'

const fontUrl = (o: TextObj) => `https://cdn.jsdelivr.net/fontsource/fonts/${o.fontFamily.toLowerCase().replace(/[^a-z0-9]+/g, '-')}@latest/latin-${weightOf(o)}-${o.italic ? 'italic' : 'normal'}.ttf`

/**
 * PDF dengan teks dan bentuk vektor. Yang tidak punya padanan vektor (foto, gradasi, bayangan, teks melengkung, font yang
 * tidak tersedia) dipanggang sebagai gambar; `rasterText` memberi tahu teks mana saja.
 */
export async function buildVectorPdf(doc: DesignDoc, frames: Frame[], dpi: number): Promise<{ blob: Blob; rasterText: string[] }> {
  const [{ PDFDocument, rgb, concatTransformationMatrix, popGraphicsState, pushGraphicsState, setCharacterSpacing, setLineJoin, LineCapStyle, LineJoinStyle }, { default: fontkit }] = await Promise.all([import('pdf-lib'), import('@pdf-lib/fontkit')])
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle(doc.name); pdf.setCreator('Cravto Studio'); pdf.setProducer('Cravto Studio')
  const s = 72 / dpi, color = (hex: string) => rgb(...([0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]))
  const ctx = document.createElement('canvas').getContext('2d')!
  const rasterText = new Set<string>()

  const fonts = new Map<string, Promise<{ font: PDFFont; has: (t: string) => boolean } | null>>()
  const fontFor = (o: TextObj) => {
    const url = fontUrl(o)
    let f = fonts.get(url)
    if (!f) fonts.set(url, (f = (async () => {
      const r = await fetch(url)
      if (!r.ok) return null // gaya ini tidak ada di font aslinya: browser membuatnya sendiri, jadi dipanggang
      const bytes = await r.arrayBuffer(), face = fontkit.create(new Uint8Array(bytes)) as unknown as { hasGlyphForCodePoint: (c: number) => boolean }
      return { font: await pdf.embedFont(bytes, { subset: true }), has: (t: string) => [...t].every((c) => c === '\n' || face.hasGlyphForCodePoint(c.codePointAt(0)!)) }
    })().catch(() => null)))
    return f
  }
  const embed = async (c: HTMLCanvasElement) => {
    const img = opaque(c) ? await pdf.embedJpg(await (await canvasBlob(c, 'image/jpeg', 0.95)).arrayBuffer()) : await pdf.embedPng(await (await canvasBlob(c, 'image/png')).arrayBuffer())
    c.width = 0
    return img
  }
  const baked = new Map<string, Promise<PDFImage>>()
  const bake = (o: DesignObject) => {
    let p = baked.get(o.id)
    if (!p) baked.set(o.id, (p = (async () => embed(await renderObject({ ...o, opacity: 1 } as DesignObject, bakeScale(o), padOf(o))))()))
    return p
  }

  for (const { page, region } of frames) {
    const W = region.w * s, H = region.h * s, p = pdf.addPage([W, H])
    const bg = page.background && solidOf(page.background)
    if (bg) p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: color(bg.hex), opacity: bg.alpha })
    else if (page.background) await renderRegions(doc, { ...page, objects: [] }, [region], { scale: 1 }, async (c) => p.drawImage(await embed(c), { x: 0, y: 0, width: W, height: H }))

    /** Gambar sebagai vektor; false = tidak bisa, harus dipanggang. */
    const vector = async (o: DesignObject): Promise<boolean> => {
      if (o.shadow) return false
      const stroke = 'stroke' in o ? color(splitColor(o.stroke).hex) : undefined, opacity = o.opacity
      if (o.type === 'shape') {
        const f = solidOf(o.fill)
        if (!f) return false
        p.drawSvgPath(svgPath(outline(o)), { x: 0, y: 0, color: color(f.hex), opacity: f.alpha * opacity, ...(o.strokeWidth ? { borderColor: stroke, borderWidth: o.strokeWidth, borderOpacity: opacity } : {}) })
        return true
      }
      if (o.type === 'draw') {
        p.drawSvgPath(svgPath(outline(o)), { x: 0, y: 0, borderColor: stroke, borderWidth: o.strokeWidth * Math.sqrt(Math.abs((o.width / o.baseW) * (o.height / o.baseH))), borderOpacity: opacity, borderLineCap: LineCapStyle.Round })
        return true
      }
      if (o.type === 'icon') {
        const c = color(splitColor(o.color).hex)
        p.drawSvgPath(o.d, { x: 0, y: 0, scale: o.width / 24, borderColor: c, borderWidth: o.strokeWidth, borderOpacity: opacity, borderLineCap: LineCapStyle.Round, ...(o.filled ? { color: c, opacity } : {}) })
        return true
      }
      if (o.type === 'line') {
        const w = o.strokeWidth, y = o.height / 2, head = Math.max(w * 3.2, 12)
        p.drawLine({ start: { x: o.startArrow ? head * 0.8 : 0, y: -y }, end: { x: o.width - (o.endArrow ? head * 0.8 : 0), y: -y }, thickness: w, color: stroke, opacity, ...(o.dash === 'dashed' ? { dashArray: [w * 3, w * 2] } : o.dash === 'dotted' ? { dashArray: [0.01, w * 2], lineCap: LineCapStyle.Round } : {}) })
        const tip = (x: number, d: number) => p.drawSvgPath(`M ${x} ${y} L ${x - d * head} ${y - head * 0.6} L ${x - d * head} ${y + head * 0.6} Z`, { x: 0, y: 0, color: stroke, opacity })
        if (o.startArrow) tip(0, -1)
        if (o.endArrow) tip(o.width, 1)
        return true
      }
      // shortcut: teks bergaya campuran dan rata kiri-kanan dipanggang, gambar per potongan bila PDF-nya harus bisa disunting
      if (o.type !== 'text' || isWarped(o) || o.spans?.length || o.align === 'justify' || (o.effect !== 'none' && o.effect !== 'background')) return false
      await Promise.all(fontKeys(o).map(ensureFont))
      const f = await fontFor(o)
      if (!f || !f.has(o.text + (o.list === 'bullet' ? '•' : ''))) return false
      const lay = layoutText(o), fs = o.fontSize
      setFont(ctx, o)
      const m = ctx.measureText('Hg'), base = (lay.lineH - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent
      const { hex, alpha } = splitColor(o.color), ink = { color: color(hex), opacity: alpha * opacity }
      if (o.effect === 'background') {
        const pad = fs * (0.1 + (o.effectAmount / 100) * 0.35), c = splitColor(o.effectColor)
        lay.lines.forEach((l, i) => { if (l.text) p.drawSvgPath(svgPath(roundedBox(l.width + pad * 2, fs + pad * 1.2, Math.min(pad * 0.6, fs * 0.3))), { x: l.x - pad, y: -(i * lay.lineH + base - fs * 0.78 - pad * 0.6), color: color(c.hex), opacity: c.alpha * opacity }) })
      }
      lay.lines.forEach((l, i) => {
        const y = -(i * lay.lineH + base)
        const put = (t: string, x: number, width: number) => {
          if (!t) return
          // Jarak huruf disetel sampai lebar baris sama persis dengan kanvas (kerning tiap pustaka berbeda tipis)
          p.pushOperators(setCharacterSpacing((width - f.font.widthOfTextAtSize(t, fs)) / [...t].length))
          p.drawText(t, { x, y, size: fs, font: f.font, ...ink })
        }
        if (l.marker) put(l.marker, l.x - fs * (o.list === 'number' ? 1.5 : 0.9), ctx.measureText(l.marker).width)
        put(l.text, l.x, l.width)
        const bar = (dy: number) => { const h = Math.max(1, fs * 0.06); p.drawRectangle({ x: l.x, y: y - dy - h, width: l.width, height: h, ...ink }) }
        if (o.underline) bar(fs * 0.1)
        if (o.strike) bar(-fs * 0.3)
      })
      return true
    }

    for (const o of visibleIn(page.objects, region)) {
      const a = (o.rotation * Math.PI) / 180
      // Koordinat lokal: asal di sudut kiri atas objek, y ke atas, satuan px kanvas
      p.pushOperators(pushGraphicsState(), concatTransformationMatrix(s * Math.cos(a), -s * Math.sin(a), s * Math.sin(a), s * Math.cos(a), (o.x - region.x) * s, H - (o.y - region.y) * s), setLineJoin(LineJoinStyle.Round))
      if (o.tilt || !(await vector(o))) {
        if (o.type === 'text') rasterText.add(`“${o.text.replace(/\s+/g, ' ').slice(0, 24)}”`)
        const pad = padOf(o)
        p.drawImage(await bake(o), { x: -pad, y: -(o.height + pad), width: o.width + pad * 2, height: o.height + pad * 2, opacity: o.opacity })
      }
      p.pushOperators(popGraphicsState())
    }
  }
  return { blob: new Blob([(await pdf.save()) as BlobPart], { type: 'application/pdf' }), rasterText: [...rasterText] }
}
