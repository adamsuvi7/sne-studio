import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { autoMap, fillPages, parseCsv, slotsOf } from './automate/batch'
import { harmonize } from './automate/harmonize'
import { restyle, STYLES, VARIANTS } from './automate/mood'
import { fillImage } from './engine/crop'
import { makeDoc, makeFrame, makeImage, makePage, makeShape, makeText } from './engine/factory'
import { frameNear, isBackdrop } from './engine/frames'
import { syncFollowers } from './engine/follow'
import { tilted } from './engine/geometry'
import { resizePage } from './engine/resize'
import { snapMove } from './engine/snapping'
import { outline, roundedBox, splitColor, svgPath } from './engines/canvaExport/geometry'
import { finishSlide, place } from './engines/canvaExport/pptx'
import { byPage, framesOf } from './export/frames'
import { parseProject } from './export/project'
import { contrast } from './lib/contrast'
import fontData from './lib/fontData.json'
import { detachImage, duplicateSelected, splitFrame } from './stores/actions'
import { useDoc } from './stores/documentStore'
import { useUI } from './stores/uiStore'
import { editorialPage } from './templates/editorial'
import { INSTAGRAM } from './templates/instagram'
import { TITLES } from './templates/kit'
import { STARTERS } from './templates/starter'
import type { AssetRecord, ImageObj, TextObj } from './types'

const pano = (n = 3) => makePage({ width: 1080 * n, height: 1350, slideW: 1080 })

describe('carousel', () => {
  it('potongan menutup panorama tepat tanpa celah atau tumpang tindih', () => {
    const doc = makeDoc('a', 1080, 1350, [pano(4)])
    const f = framesOf(doc, doc.pages, { split: true })
    expect(f.map((x) => x.name)).toEqual(['slide-01', 'slide-02', 'slide-03', 'slide-04'])
    f.forEach((x, i) => expect(x.region).toEqual({ x: i * 1080, y: 0, w: 1080, h: 1350 }))
    expect(framesOf(doc, doc.pages, { split: true, slides: [1, 3] }).map((x) => x.name)).toEqual(['slide-02', 'slide-04'])
    expect(framesOf(doc, doc.pages, { split: false })[0].region.w).toBe(4320)
  })
  it('nama file unik untuk halaman campuran, dan potongan dikelompokkan per halaman', () => {
    const doc = makeDoc('a', 1080, 1080, [makePage(), pano(2)])
    const f = framesOf(doc, doc.pages, { split: true })
    expect(f.map((x) => x.name)).toEqual(['halaman-01', 'halaman-02-slide-01', 'halaman-02-slide-02'])
    expect(byPage(f).map((g) => g.length)).toEqual([1, 2])
  })
  it('snap ke tengah dan batas tiap slide', () => {
    expect(snapMove({ x: 1617 - 50, y: 20, w: 100, h: 100 }, [], 3240, 1350, 6, 1080).dx).toBe(3)
    expect(snapMove({ x: 2157, y: 20, w: 100, h: 100 }, [], 3240, 1350, 6, 1080).dx).toBe(3)
  })
  it('resize panorama: elemen tetap di slidenya, yang menyambung tetap menyambung', () => {
    const a = makeText({ x: 1180, y: 600, width: 400, height: 80, fontSize: 60 }), cross = makeShape('rect', { x: 980, y: 300, width: 200, height: 200 })
    const r = resizePage({ ...pano(3), objects: [a, cross] }, { width: 3240, height: 1350, slideW: 1080 }, { width: 3240, height: 1920, slideW: 1080 })
    expect(r.objects[0].x).toBeGreaterThanOrEqual(1080)
    expect(r.objects[0].x + r.objects[0].width).toBeLessThanOrEqual(2160)
    expect(r.objects[1].x).toBeLessThan(1080)
    expect(r.objects[1].x + r.objects[1].width).toBeGreaterThan(1080)
  })
  it('subjek mengikuti foto induknya dan hilang bila fotonya diganti', () => {
    const host = makeImage('asset:a', 100, 100, { x: 0 }), sub = makeImage('asset:a', 100, 100, { x: 0, followId: host.id, maskSrc: 'asset:m' })
    const doc = makeDoc('a', 100, 100, [makePage({ objects: [{ ...host, x: 40 }, sub] })])
    expect(syncFollowers(doc).pages[0].objects[1].x).toBe(40)
    const swapped = makeDoc('a', 100, 100, [makePage({ objects: [{ ...host, originalSrc: 'asset:b' } as ImageObj, sub] })])
    expect(syncFollowers(swapped).pages[0].objects).toHaveLength(1)
  })
  it('file proyek: ukuran slide yang tidak membagi habis ditolak atau dibuang', () => {
    const pack = (p: object) => JSON.stringify({ app: 'cravto-studio', version: 1, doc: makeDoc('a', 1080, 1350, [{ ...pano(), ...p }]), assets: [] })
    expect(parseProject(pack({})).doc.pages[0].slideW).toBe(1080)
    const bad = () => parseProject(pack({ slideW: 1000 })).doc.pages[0].slideW
    let v: unknown = 'ditolak'
    try { v = bad() } catch { /* ditolak juga sah */ }
    expect(v).not.toBe(1000)
  })
})

describe('automate', () => {
  it('CSV: pemisah, kutip ganda, baris baru di dalam sel, BOM', () => {
    expect(parseCsv('﻿judul;harga\r\nKopi;"Rp 10,000"\n\n')).toEqual([['judul', 'harga'], ['Kopi', 'Rp 10,000']])
    expect(parseCsv('a,b\n"baris 1\nbaris 2","kata ""kutip"""')).toEqual([['a', 'b'], ['baris 1\nbaris 2', 'kata "kutip"']])
    expect(parseCsv('satu kolom\ndua')).toEqual([['satu kolom'], ['dua']])
  })
  it('batch: kolom dipetakan, halaman baru mandiri, foto yang tidak ada dilaporkan', () => {
    const title = makeText({ text: 'Judul', fontSize: 80 }), price = makeText({ text: 'Harga', fontSize: 30, name: 'harga' }), img = makeImage('', 1, 1, { isFrame: true, width: 100, height: 100 })
    const page = makePage({ objects: [title, price, img] }), slots = slotsOf(page)
    const map = autoMap(['Nama', 'harga', 'foto'], page, slots)
    expect(map).toEqual([title.id, price.id, img.id])
    const asset = { id: 'x1', name: 'Kopi.jpg', width: 200, height: 100 } as AssetRecord
    const r = fillPages(page, [['Kopi', '10', 'kopi.jpg'], ['Teh', '8', 'teh.png']], map, [asset], [], () => 44, null)
    expect(r.pages.map((p) => (p.objects[0] as TextObj).text)).toEqual(['Kopi', 'Teh'])
    expect((r.pages[0].objects[0] as TextObj).fontSize).toBe(44)
    expect((r.pages[0].objects[2] as ImageObj).originalSrc).toBe('asset:x1')
    expect(r.missing).toEqual(['teh.png'])
    expect(new Set([page, ...r.pages].flatMap((p) => p.objects.map((o) => o.id))).size).toBe(9)
    expect((page.objects[0] as TextObj).text).toBe('Judul')
  })
  it('gaya: teks di atas warna polos selalu terbaca, elemen terkunci tidak berubah', () => {
    const card = makeShape('rect', { x: 0, y: 0, width: 500, height: 500, fill: { kind: 'solid', color: '#CC2222' } })
    const t = makeText({ x: 50, y: 50, width: 300, height: 60, color: '#FFFFFF' }), free = makeText({ x: 600, y: 700, width: 300, height: 60, color: '#222222' }), lock = makeText({ color: '#123456', locked: true })
    const page = makePage({ background: { kind: 'solid', color: '#FFFFFF' }, objects: [card, t, free, lock] })
    for (const s of STYLES) VARIANTS.forEach((_, v) => {
      const r = restyle(page, { width: 1080, height: 1080 }, s, v, { color: false, font: false, background: false })
      const fill = (o: unknown) => (o as { fill: { color: string } }).fill.color
      expect(contrast((r.objects[1] as TextObj).color, fill(r.objects[0]))).toBeGreaterThanOrEqual(4.5)
      expect(contrast((r.objects[2] as TextObj).color, fill({ fill: r.background }))).toBeGreaterThanOrEqual(4.5)
      expect(r.objects[3]).toBe(page.objects[3])
    })
  })
  it('rapiin: tepi yang nyaris sejajar diluruskan, jarak disamakan, kontras diperbaiki', () => {
    const at = (x: number, y: number, p: object = {}) => makeText({ x, y, width: 400, height: 60, ...p })
    const objs = [at(100, 200), at(106, 290), at(97, 392, { color: '#EEEEEE', fontSize: 20 }), at(100, 484), at(700, 900, { locked: true })]
    const r = harmonize(makePage({ objects: objs }), { width: 1080, height: 1080 }, new Map([[objs[2].id, '#FFFFFF']]))
    const o = r.page.objects
    expect(new Set(o.slice(0, 4).map((x) => Math.round(x.x))).size).toBe(1)
    const gaps = [1, 2, 3].map((i) => o[i].y - o[i - 1].y - 60)
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1)
    expect(contrast((o[2] as TextObj).color, '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
    expect(o[4]).toMatchObject({ x: 700, y: 900 })
    expect(harmonize(r.page, { width: 1080, height: 1080 }, new Map()).moved).toBe(0)
  })
})

describe('ekspor Canva', () => {
  it('PPTX memutar terhadap pusat: pusat objek tidak bergeser', () => {
    const p = place({ x: 100, y: 100, rotation: 90 }, 0, 0, 200, 50) // sudut kiri atas di (100,100), berputar 90 derajat
    expect([p.x + 100, p.y + 25]).toEqual([expect.closeTo(75), expect.closeTo(200)])
    expect(place({ x: 5, y: 6, rotation: -30 }, 0, 0, 10, 10).rotate).toBe(330)
  })
  it('perekam jalur: kotak bersudut bulat dan segitiga', () => {
    const box = roundedBox(100, 60, 10)
    expect(box.filter((s) => s[0] === 'C')).toHaveLength(4)
    const xs = box.flatMap((s) => (s[0] === 'Z' ? [] : [s.at(-2) as number]))
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([expect.closeTo(0), expect.closeTo(100)])
    expect(svgPath(outline(makeShape('triangle', { width: 10, height: 10, cornerRadius: 0 })))).toMatch(/^M [\d. ]+ L [\d. ]+ L [\d. ]+ .*Z$/)
    // Lengkung `arch` digambar dari pi ke 0 searah jarum jam: harus lewat atas
    expect(svgPath(outline(makeShape('arch', { width: 100, height: 100 })))).toMatch(/ 50 0 /)
  })
  it('gradasi disisipkan hanya ke bentuk bertanda, garis tepinya tetap', () => {
    const sp = (n: string) => `<p:sp><p:cNvPr name="${n}"/><a:prstGeom prst="rect"></a:prstGeom><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:ln></p:sp>`
    const out = finishSlide(sp('Kotak') + sp('cravto-grad-0'), new Map([['cravto-grad-0', '<a:gradFill/>']]))
    expect(out.match(/<a:gradFill\/>/g)).toHaveLength(1)
    expect(out.startsWith(sp('Kotak'))).toBe(true)
    expect(out).toContain('<a:ln><a:solidFill><a:srgbClr val="000000"/>')
    expect(out).not.toContain('cravto-grad')
  })
  it('warna beralfa', () => {
    expect(splitColor('#aabbcc80')).toEqual({ hex: 'AABBCC', alpha: 128 / 255 })
  })
})

describe('smart frame', () => {
  const open = (...objects: ImageObj[]) => {
    const page = makePage({ width: 3240, height: 1440, slideW: 1080, objects })
    useDoc.getState().open(makeDoc('a', 1080, 1440, [page]))
    useUI.getState().set({ pageId: page.id, sel: [objects[0].id] })
    return () => useDoc.getState().doc!.pages[0].objects as ImageObj[]
  }
  it('bidikan: di dalam bingkai, hampir masuk, dan kartu di atas latar', () => {
    const back = makeFrame('none', 1080, 1440, { x: 0, y: 0, locked: true }), card = makeFrame('none', 300, 300, { x: 400, y: 400 })
    const objs = [back, card], at = (x: number, y: number) => frameNear(objs, x, y, 20)?.id
    expect(at(500, 500)).toBe(card.id)
    expect(at(385, 500)).toBe(card.id) // meleset 15 px dari kartu, masih di atas latar
    expect(at(370, 500)).toBe(back.id)
    expect(at(1095, 500)).toBe(back.id)
    expect(at(1200, 500)).toBeUndefined()
    expect(frameNear([card, back], 500, 500, 20)?.id).toBe(back.id) // yang tertutup tidak menang
    expect(isBackdrop(back, { width: 3240, height: 1440, slideW: 1080 })).toBe(true)
    expect(isBackdrop(card, { width: 3240, height: 1440, slideW: 1080 })).toBe(false)
  })
  it('foto masuk tanpa gepeng: rasio potongan sama dengan rasio bingkai', () => {
    for (const [w, h] of [[660, 400], [560, 560], [2700, 1440]]) {
      const f = fillImage(makeFrame('none', w, h), 'asset:x', 3000, 4000)
      expect((f.crop!.w * 3000) / (f.crop!.h * 4000)).toBeCloseTo(w / h, 5)
    }
  })
  it('Detach: bingkai kosong di tempat yang sama, foto kembali utuh di tengahnya', () => {
    const f = makeFrame('none', 400, 400, { x: 100, y: 200, slot: { n: 3 } }), objs = open({ ...f, ...fillImage(f, 'asset:x', 2000, 1000) })
    detachImage()
    const [frame, photo] = objs()
    expect(frame).toMatchObject({ x: 100, y: 200, width: 400, height: 400, originalSrc: null, name: 'Slot Foto 03' })
    expect(photo).toMatchObject({ isFrame: false, originalSrc: 'asset:x', crop: { x: 0, y: 0, w: 1, h: 1 } })
    expect(photo.width / photo.height).toBeCloseTo(2)
    expect([photo.x + photo.width / 2, photo.y + photo.height / 2]).toEqual([300, 400])
  })
  it('bingkai panorama dipecah tepat di batas slide, nomor slot tetap unik', () => {
    const objs = open(makeFrame('none', 2700, 1440, { x: 540, y: 0, slot: { n: 1 } }))
    splitFrame()
    expect(objs().map((o) => [o.x, o.width, o.slot!.n])).toEqual([[540, 540, 1], [1080, 1080, 2], [2160, 1080, 3]])
    useUI.getState().set({ sel: [objs()[0].id] })
    duplicateSelected()
    expect(objs()[3].slot!.n).toBe(4)
  })
  it('template 13 slide: ukuran, slot kosong berurutan, dan latar tanpa celah', () => {
    const p = editorialPage(), frames = p.objects.filter((o): o is ImageObj => o.type === 'image' && o.isFrame), slots = frames.filter((o) => !o.originalSrc)
    expect([p.width, p.height, p.slideW]).toEqual([14040, 1440, 1080])
    expect(slots.map((o) => o.slot!.n)).toEqual(slots.map((_, i) => i + 1))
    const full = slots.filter((o) => o.y === 0 && o.height >= 720).sort((a, b) => a.x - b.x)
    let end = 0
    for (const f of full) { expect(f.x).toBe(end); end = f.x + f.width }
    expect(end).toBe(14040)
    const doc = makeDoc('a', 1080, 1440, [p])
    expect(framesOf(doc, [p], { split: true }).map((f) => f.name)).toEqual(Array.from({ length: 13 }, (_, i) => `slide-${String(i + 1).padStart(2, '0')}`))
    expect(p.objects.every((o) => o.x >= 0 && o.y >= 0 && (o.rotation ? true : o.x + o.width <= 14040 && o.y + o.height <= 1440))).toBe(true)
  })
})

describe('template Instagram', () => {
  const all = STARTERS.filter((x) => x.category === INSTAGRAM)
  const slides = { 'ig-savana': 9, 'ig-sindoro': 10, 'ig-papandayan': 7, 'ig-danau': 8, 'ig-kebun-teh': 6, 'ig-resep': 5, 'ig-kaca': 5, 'ig-kenangan': 10, 'ig-panel': 5, 'ig-berdua': 5 }
  it('jumlah slide sesuai, dan file proyeknya bisa diimpor lagi', () => {
    expect(Object.fromEntries(all.map((x) => [x.id, x.pages[0].width! / x.pages[0].slideW!]))).toEqual(slides)
    for (const x of all) {
      const doc = makeDoc(x.name, x.width, x.height, x.pages)
      expect(parseProject(JSON.stringify({ app: 'cravto-studio', version: 1, doc, assets: [] })).doc.pages[0].objects.length, x.id).toBe(x.pages[0].objects.length)
    }
  })
  it('semua foto, potongan subjek, dan font benar-benar ada', () => {
    const fonts = new Set(Object.values(fontData).flatMap((s) => s.split('|').map((f) => f.split(';')[0]))), objs = [...STARTERS.flatMap((x) => x.pages.flatMap((p) => p.objects)), ...TITLES.flatMap(([, make]) => make(100))]
    const files = objs.flatMap((o) => (o.type === 'image' ? [o.originalSrc, o.maskSrc] : [])).filter((s) => s?.startsWith('/samples/'))
    expect(files.filter((s) => !existsSync(`public${s}`))).toEqual([])
    expect([...new Set(objs.flatMap((o) => (o.type === 'text' ? [o.fontFamily, ...(o.spans ?? []).flatMap((s) => s.fontFamily ?? [])] : [])))].filter((f) => !fonts.has(f))).toEqual([])
  })
})

describe('kemiringan panel', () => {
  it('miring lalu kembali ke nol mengembalikan letak semula', () => {
    const objs = [makeShape('rect', { x: 0, y: 10, width: 100, height: 50 }), makeShape('rect', { x: 300, y: 40, width: 100, height: 50 })]
    const there = tilted(objs, 20), back = tilted(there, 0)
    expect(there[0].y).toBeLessThan(10)
    expect(there[1].y - 40).toBeCloseTo(10 - there[0].y)
    back.forEach((o, i) => { expect(o.y).toBeCloseTo(objs[i].y); expect(o.tilt).toBeUndefined() })
  })
})
