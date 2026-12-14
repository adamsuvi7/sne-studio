import type PptxGenJS from 'pptxgenjs'
import type { DesignObject, Fill, TextObj } from '../../types'
import type { Frame } from '../../export/frames'
import { renderObject } from '../../export/render'
import { sizeOf } from '../../engine/size'
import { fontKeys, isWarped, layoutText, pieces, weightOf } from '../../engine/textLayout'
import { ensureFont } from '../../lib/fonts'
import { canvasBlob } from '../../lib/util'
import { bakeScale, opaque, outline, padOf, solidOf, splitColor, visibleIn, type Seg } from './geometry'

// Tier 1: PPTX dengan teks dan bentuk asli, supaya setelah diimpor ke Canva masih bisa disunting per elemen.
const IN = 96 // px per inci: 1080 px = 11,25 inci
const MAX_IN = 56 // batas ukuran slide PowerPoint
const pct = (alpha: number) => Math.round((1 - alpha) * 100)
const dataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = () => rej(r.error); r.readAsDataURL(b) })

/** PPTX memutar objek terhadap pusatnya, kanvas terhadap sudut kiri atasnya. Kembalikan kotak PPTX (px) untuk bagian lokal dari objek. */
export function place(o: Pick<DesignObject, 'x' | 'y' | 'rotation'>, lx: number, ly: number, w: number, h: number) {
  const a = (o.rotation * Math.PI) / 180, cx = lx + w / 2, cy = ly + h / 2
  return { x: o.x + cx * Math.cos(a) - cy * Math.sin(a) - w / 2, y: o.y + cx * Math.sin(a) + cy * Math.cos(a) - h / 2, w, h, rotate: ((o.rotation % 360) + 360) % 360 }
}

function shadowOf(o: DesignObject, k: number): PptxGenJS.ShadowProps | undefined {
  if (!o.shadow) return
  const { hex, alpha } = splitColor(o.shadow.color), { x, y, blur } = o.shadow
  // Nilai 0 dianggap "pakai bawaan" oleh pustakanya
  return { type: 'outer', color: hex, opacity: Math.max(0.01, alpha * o.opacity), blur: Math.max(0.01, blur * 0.75 * k), offset: Math.max(0.01, Math.hypot(x, y) * 0.75 * k), angle: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360 || 0.01 }
}

function points(segs: Seg[], k: number) {
  const n = (v: number) => (v * k) / IN
  return segs.map((s) => (s[0] === 'Z' ? { close: true as const }
    : s[0] === 'C' ? { x: n(s[5]), y: n(s[6]), curve: { type: 'cubic' as const, x1: n(s[1]), y1: n(s[2]), x2: n(s[3]), y2: n(s[4]) } }
      : { x: n(s[1]), y: n(s[2]), moveTo: s[0] === 'M' }))
}

const gradXml = (f: Extract<Fill, { kind: 'linear' }>, opacity: number) => {
  const stop = (c: string, pos: number) => { const { hex, alpha } = splitColor(c); return `<a:gs pos="${pos}"><a:srgbClr val="${hex}"><a:alpha val="${Math.round(alpha * opacity * 100000)}"/></a:srgbClr></a:gs>` }
  return `<a:gradFill rotWithShape="1"><a:gsLst>${stop(f.from, 0)}${stop(f.to, 100000)}</a:gsLst><a:lin ang="${Math.round((((f.angle - 90) % 360) + 360) % 360 * 60000)}" scaled="0"/></a:gradFill>`
}

/** Yang belum dikenal pptxgenjs, disisipkan di XML slide: gradasi (bentuk bernama penanda) dan ujung bulat untuk coretan dan garis titik. */
export function finishSlide(xml: string, grads: Map<string, string>): string {
  return xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, (sp) => {
    if (/<\/a:custGeom><a:noFill\/>|val="sysDot"/.test(sp)) sp = sp.replace('<a:ln ', '<a:ln cap="rnd" ')
    const key = /name="(cravto-grad-\d+)"/.exec(sp)?.[1], g = key && grads.get(key)
    return g ? sp.replace(/(<\/a:(?:prstGeom|custGeom)>)\s*<a:solidFill>[\s\S]*?<\/a:solidFill>/, `$1${g}`).replace(key, 'Gradasi') : sp
  })
}

/** Semua bingkai harus seukuran: satu file PPTX hanya mengenal satu ukuran slide. */
export async function buildPptx(doc: { width: number; height: number }, frames: Frame[], title: string): Promise<Blob> {
  const { default: Pptx } = await import('pptxgenjs')
  const { w: W, h: H } = frames[0].region
  const k = Math.min(1, (MAX_IN * IN) / Math.max(W, H)) // px kanvas -> px slide
  const u = (v: number) => (v * k) / IN, pt = (v: number) => v * k * 0.75
  const deck = new Pptx()
  deck.title = title; deck.author = 'Cravto Studio'; deck.company = 'Cravto Studio'
  deck.defineLayout({ name: 'cravto', width: u(W), height: u(H) })
  deck.layout = 'cravto'
  await Promise.all([...new Set(frames.flatMap((f) => f.page.objects.flatMap((o) => (o.type === 'text' ? fontKeys(o) : []))))].map(ensureFont))

  const grads = new Map<string, string>()
  const gradient = (f: Fill, opacity: number) => { if (f.kind !== 'linear') return; const name = `cravto-grad-${grads.size}`; grads.set(name, gradXml(f, opacity)); return name }
  const baked = new Map<string, Promise<string>>() // elemen lintas slide cukup dipanggang sekali
  const bake = (o: DesignObject) => {
    let p = baked.get(o.id)
    if (!p) baked.set(o.id, (p = (async () => {
      const c = await renderObject({ ...o, opacity: 1 } as DesignObject, bakeScale(o), padOf(o))
      const data = await dataUrl(await (opaque(c) ? canvasBlob(c, 'image/jpeg', 0.95) : canvasBlob(c, 'image/png')))
      c.width = 0
      return data
    })()))
    return p
  }

  for (const { page, region } of frames) {
    const s = deck.addSlide()
    const at = (b: ReturnType<typeof place>) => ({ x: u(b.x - region.x), y: u(b.y - region.y), w: u(b.w), h: u(b.h), rotate: Math.round(b.rotate * 100) / 100 })
    const bg = page.background, solidBg = bg && solidOf(bg)
    if (solidBg) s.background = { color: solidBg.hex }
    // Gradasi latar membentang di seluruh panorama, jadi tiap slide memperlihatkan bagiannya sendiri
    else if (bg) s.addShape('rect', { ...at(place({ x: 0, y: 0, rotation: 0 }, 0, 0, sizeOf(doc, page).width, H)), fill: { color: 'FFFFFF' }, objectName: gradient(bg, 1) })

    const addText = (o: TextObj, name: string) => {
      const lay = layoutText(o), { hex, alpha } = splitColor(o.color), fs = o.fontSize, amt = o.effectAmount / 100
      if (o.effect === 'background') {
        const pad = fs * (0.1 + amt * 0.35), c = splitColor(o.effectColor), h = fs + pad * 1.2
        lay.lines.forEach((l, i) => { if (l.text) s.addShape('roundRect', { ...at(place(o, l.x - pad, (i + 0.5) * lay.lineH - h / 2, l.width + pad * 2, h)), fill: { color: c.hex, transparency: pct(c.alpha * o.opacity) }, rectRadius: u(Math.min(pad * 0.6, fs * 0.3)), objectName: `${name} (latar)` }) })
      }
      // Kotak dilonggarkan sedikit: beda pembulatan lebar huruf tidak boleh memindahkan kata terakhir ke baris baru
      const slack = Math.max(4, o.width * 0.012), dx = o.align === 'center' ? -slack / 2 : o.align === 'right' ? -slack : 0
      const shadow: PptxGenJS.ShadowProps | undefined = o.effect === 'shadow' ? { type: 'outer', color: splitColor(o.effectColor).hex, opacity: Math.max(0.01, o.opacity), blur: Math.max(0.01, pt(fs * 0.12 * amt)), offset: Math.max(0.01, pt(fs * 0.141 * amt)), angle: 45 }
        : o.effect === 'lift' ? { type: 'outer', color: '000000', opacity: (0.25 + amt * 0.5) * o.opacity, blur: pt(fs * (0.15 + amt * 0.35)), offset: pt(fs * 0.08), angle: 90 } : shadowOf(o, k)
      const line = o.effect === 'hollow' ? { color: hex, size: pt(fs * (0.02 + amt * 0.1)) / 2 } : o.effect === 'outline' ? { color: splitColor(o.effectColor).hex, size: pt(fs * (0.02 + amt * 0.28)) / 2 } : undefined
      const bullet = o.list === 'number' ? { type: 'number' as const, indent: pt(fs * 1.5) } : o.list === 'bullet' ? { indent: pt(fs * 0.9) } : undefined
      const face = (f: string) => f.replace(/[<>&"]/g, '')
      let start = 0
      const runs = o.text.split('\n').flatMap((para, i, all) => {
        const list = para ? pieces(o, para, start) : [{ text: ' ', style: {} as ReturnType<typeof pieces>[number]['style'] }]
        start += para.length + 1
        return list.map(({ text, style: t }, j) => ({ text, options: {
          breakLine: j === list.length - 1 && i < all.length - 1, ...(bullet && !j ? { bullet } : {}),
          ...(t.fontFamily ? { fontFace: face(t.fontFamily) } : {}), ...(t.weight ? { bold: t.weight >= 600 } : {}), ...(t.italic === undefined ? {} : { italic: t.italic }),
          ...(t.scale ? { fontSize: Math.round(pt(fs * t.scale) * 100) / 100 } : {}), ...(t.color ? { color: splitColor(t.color).hex } : {}),
        } }))
      })
      s.addText(runs, {
        ...at(place(o, dx, 0, o.width + slack, o.height)), objectName: name, margin: 0, valign: 'top', align: o.align, wrap: true, fit: 'none', isTextBox: true,
        fontFace: face(o.fontFamily), fontSize: Math.round(pt(fs) * 100) / 100, bold: weightOf(o) >= 600, italic: o.italic,
        ...(o.underline ? { underline: { style: 'sng' } } : {}), ...(o.strike ? { strike: 'sngStrike' } : {}), ...(line ? { outline: line } : {}), ...(shadow ? { shadow } : {}),
        color: hex, transparency: o.effect === 'hollow' ? 100 : pct(alpha * o.opacity), charSpacing: Math.round(pt(o.letterSpacing) * 100) / 100, lineSpacing: Math.round(pt(lay.lineH) * 100) / 100,
      })
    }

    for (const o of visibleIn(page.objects, region)) {
      const name = o.name.slice(0, 60)
      const picture = async () => {
        const pad = padOf(o)
        s.addImage({ data: await bake(o), ...at(place(o, -pad, -pad, o.width + pad * 2, o.height + pad * 2)), transparency: pct(o.opacity), objectName: name, altText: name })
      }
      if (o.tilt) await picture() // PPTX tidak mengenal kemiringan seperti ini
      else if (o.type === 'text' && !isWarped(o)) addText(o, name)
      else if (o.type === 'shape') {
        const solid = solidOf(o.fill), shadow = shadowOf(o, k)
        const opt = {
          ...at(place(o, 0, 0, o.width, o.height)), objectName: gradient(o.fill, o.opacity) ?? name, ...(shadow ? { shadow } : {}),
          fill: solid ? { color: solid.hex, transparency: pct(solid.alpha * o.opacity) } : { color: 'FFFFFF' },
          ...(o.strokeWidth ? { line: { color: splitColor(o.stroke).hex, width: pt(o.strokeWidth), transparency: pct(o.opacity) } } : {}),
        }
        if (o.shape === 'ellipse') s.addShape('ellipse', opt)
        else if (o.shape === 'rect') s.addShape(o.cornerRadius ? 'roundRect' : 'rect', { ...opt, ...(o.cornerRadius ? { rectRadius: u(Math.min(o.cornerRadius, o.width / 2, o.height / 2)) } : {}) })
        else s.addShape('custGeom' as PptxGenJS.SHAPE_NAME, { ...opt, points: points(outline(o), k) })
      } else if (o.type === 'line') {
        const shadow = shadowOf(o, k)
        s.addShape('line', {
          ...at(place(o, 0, o.height / 2, o.width, 0)), objectName: name, ...(shadow ? { shadow } : {}),
          line: {
            color: splitColor(o.stroke).hex, width: pt(o.strokeWidth), transparency: pct(o.opacity), dashType: ({ solid: 'solid', dashed: 'dash', dotted: 'sysDot' } as const)[o.dash],
            ...(o.startArrow ? { beginArrowType: 'triangle' } : {}), ...(o.endArrow ? { endArrowType: 'triangle' } : {}),
          },
        })
      } else if (o.type === 'draw') {
        const width = o.strokeWidth * Math.sqrt(Math.abs((o.width / o.baseW) * (o.height / o.baseH)))
        s.addShape('custGeom' as PptxGenJS.SHAPE_NAME, { ...at(place(o, 0, 0, o.width, o.height)), objectName: name, points: points(outline(o), k), line: { color: splitColor(o.stroke).hex, width: pt(width), transparency: pct(o.opacity) } })
      } else {
        // Foto (grading, crop, mask, bayangan), ikon, dan teks melengkung dipanggang menjadi gambar
        await picture()
      }
    }
  }

  const raw = (await deck.write({ outputType: 'blob' })) as Blob
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(await raw.arrayBuffer())
  for (const f of zip.file(/^ppt\/slides\/slide\d+\.xml$/)) zip.file(f.name, finishSlide(await f.async('string'), grads))
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' })
}
