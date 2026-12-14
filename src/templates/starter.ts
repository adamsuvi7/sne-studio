import type { DesignObject, Fill, ImageObj, Page, TemplateDef, TextObj } from '../types'
import { makeFrame, makeImage, makeLine, makePage, makeShape, makeText } from '../engine/factory'
import { coverCrop } from '../engine/crop'
import { editorialPage, HEIGHT, SLIDE } from './editorial'
import { INSTAGRAM, instagramTemplates } from './instagram'
import { newGrade } from '../engines/colorGrading/types'

// Template = data JSON berskema TemplateDef. Fungsi pendek di bawah hanya menyingkat penulisan objeknya.
const INK = '#0A0A0A', PAPER = '#FAFAFA', STONE = '#E7E5E1', GREY = '#A1A1AA'
const solid = (color: string): Fill => ({ kind: 'solid', color })
const fade = (from: string, to: string, angle = 180): Fill => ({ kind: 'linear', from, to, angle })

const t = (text: string, x: number, y: number, width: number, fontSize: number, p: Partial<TextObj> = {}) =>
  makeText({ text, name: text.split('\n')[0].slice(0, 24), x, y, width, fontSize, lineHeight: 1.15, ...p })
const box = (x: number, y: number, width: number, height: number, fill: string | Fill, cornerRadius = 0) =>
  makeShape('rect', { x, y, width, height, fill: typeof fill === 'string' ? solid(fill) : fill, cornerRadius, name: 'Kotak' })
const oval = (x: number, y: number, d: number, fill: string) => makeShape('ellipse', { x, y, width: d, height: d, fill: solid(fill), name: 'Lingkaran' })
const rule = (x: number, y: number, width: number, stroke: string, strokeWidth = 2) => makeLine({ x, y: y - 12, width, stroke, strokeWidth })

const SAMPLES = { cafe: [595, 1066], night: [595, 1066], latte: [500, 500], gym: [500, 500] } as const
const pic = (s: keyof typeof SAMPLES, x: number, y: number, width: number, height: number, p: Partial<ImageObj> = {}) => {
  const [w, h] = SAMPLES[s]
  return makeImage(`/samples/${s}.jpg`, w, h, { name: 'Foto contoh', x, y, width, height, crop: coverCrop(w, h, width, height), isFrame: true, ...p })
}
const page = (background: string | Fill, ...objects: DesignObject[]): Page => makePage({ background: typeof background === 'string' ? solid(background) : background, objects })
const tpl = (id: string, name: string, category: string, width: number, height: number, ...pages: Page[]): TemplateDef => ({ id, name, category, width, height, pages })

const POST = 'Instagram Post', STORY = 'Story / Reels', A4 = 'Poster A4', YT = 'YouTube Thumbnail', DECK = 'Presentation 16:9', CARD = 'Business Card', CAROUSEL = 'Seamless Carousel'
export const CATEGORIES = [INSTAGRAM, CAROUSEL, POST, STORY, A4, YT, DECK, CARD]
/** Satu kanvas panorama yang dipotong menjadi beberapa slide. */
const pano = (slides: number, w: number, h: number, background: string, ...objects: DesignObject[]): Page => ({ ...page(background, ...objects), width: w * slides, height: h, slideW: w })

export const STARTERS: TemplateDef[] = [
  ...instagramTemplates(),
  tpl('editorial-13', 'Editorial Story Carousel (13 Slides — 3:4)', CAROUSEL, SLIDE, HEIGHT, editorialPage()),
  tpl('pano-trip', 'Panorama Perjalanan', CAROUSEL, 1080, 1350, pano(3, 1080, 1350, STONE,
    t('Tiga hari di kota tanpa rencana', 70, 60, 3100, 190, { fontFamily: 'Instrument Serif', color: INK, lineHeight: 1 }),
    pic('cafe', 70, 330, 760, 950),
    pic('night', 905, 460, 720, 690),
    pic('latte', 1700, 330, 830, 500, { mask: 'arch' }),
    t('Hari pertama habis untuk mencari kopi.', 1150, 1180, 460, 40, { color: INK, lineHeight: 1.3 }),
    box(1700, 870, 1470, 3, INK),
    t('Geser pelan-pelan.\nFotonya menyambung.', 1700, 910, 440, 56, { fontFamily: 'Instrument Serif', color: INK, lineHeight: 1.1 }),
    pic('gym', 2610, 330, 560, 500),
    t('Simpan dulu, berangkat nanti.', 2610, 910, 560, 44, { bold: true, color: INK, lineHeight: 1.25 }),
  )),
  tpl('pano-steps', 'Lima Langkah', CAROUSEL, 1080, 1350, pano(5, 1080, 1350, INK,
    makeLine({ x: 0, y: 800, width: 5400, stroke: '#3F3F46', strokeWidth: 4, name: 'Garis waktu' }),
    t('Dari ide\nke unggahan', 80, 220, 920, 168, { fontFamily: 'Anton', color: PAPER, lineHeight: 1.1 }),
    t('Empat langkah yang kami pakai setiap minggu', 80, 900, 760, 48, { color: GREY, lineHeight: 1.35 }),
    ...(['Pilih satu pesan', 'Ambil foto dulu', 'Samakan warnanya', 'Unggah, lalu catat'] as const).flatMap((h, i) => {
      const x = 1080 * (i + 1)
      return [
        oval(x + 80, 776, 72, PAPER),
        t(String(i + 1), x + 80, 789, 72, 40, { bold: true, color: INK, align: 'center' }),
        t(h, x + 80, 320, 900, 116, { fontFamily: 'Anton', color: PAPER, lineHeight: 1.15 }),
        t('Ganti kalimat ini dengan penjelasan singkat untuk pembaca.', x + 80, 920, 820, 44, { color: GREY, lineHeight: 1.4 }),
      ]
    }),
    pic('latte', 740, 1080, 680, 230, { mask: 'rounded' }),
  )),
  tpl('quote', 'Kutipan Editorial', POST, 1080, 1080, page(STONE,
    t('“', 84, 60, 300, 320, { fontFamily: 'Playfair Display', color: INK, lineHeight: 1 }),
    t('Yang sederhana\nsering paling sulit\ndilupakan.', 96, 356, 900, 108, { fontFamily: 'Playfair Display', color: INK, lineHeight: 1.12 }),
    rule(96, 868, 140, INK, 3),
    t('CATATAN PAGI, NO. 12', 96, 912, 700, 26, { fontFamily: 'Inter', bold: true, letterSpacing: 5, color: INK }),
  )),
  tpl('product', 'Menu Baru', POST, 1080, 1080, page(INK,
    pic('latte', 0, 0, 1080, 1080),
    box(0, 460, 1080, 620, fade('#0A0A0A00', '#0A0A0AF2')),
    t('Es kopi susu,\ntanpa gula tambahan.', 72, 700, 940, 88, { fontFamily: 'DM Serif Display', color: PAPER, lineHeight: 1.06 }),
    t('Rp24.000', 72, 932, 400, 46, { bold: true, color: PAPER }),
    t('Setiap hari, 08.00–21.00', 560, 944, 448, 30, { color: '#D4D4D8', align: 'right' }),
  )),
  tpl('sale', 'Diskon Akhir Pekan', POST, 1080, 1080, page(INK,
    t('50%', 40, 170, 1000, 484, { fontFamily: 'Anton', color: PAPER, align: 'center', lineHeight: 1.1 }),
    box(72, 790, 936, 3, PAPER),
    t('Sabtu dan Minggu saja', 72, 826, 700, 54, { bold: true, color: PAPER }),
    t('Semua koleksi, di toko dan online', 72, 902, 700, 34, { color: GREY }),
    makeShape('arrow', { x: 888, y: 846, width: 120, height: 84, fill: solid(PAPER), name: 'Panah' }),
  )),
  tpl('story-cafe', 'Cerita Tempat', STORY, 1080, 1920, page(INK,
    pic('cafe', 0, 0, 1080, 1920),
    box(0, 0, 1080, 760, fade('#0A0A0ACC', '#0A0A0A00')),
    t('Rumah Beton', 90, 230, 900, 168, { fontFamily: 'Great Vibes', color: PAPER, align: 'center', lineHeight: 1.1 }),
    t('KOPI, ROTI, DAN TEDUHNYA POHON', 90, 440, 900, 30, { bold: true, letterSpacing: 6, color: PAPER, align: 'center' }),
    t('Buka Selasa sampai Minggu', 90, 1660, 900, 40, { color: PAPER, align: 'center', effect: 'shadow', effectColor: '#000000' }),
  )),
  tpl('story-collage', 'Kolase Tiga Foto', STORY, 1080, 1920, page(PAPER,
    pic('night', 60, 60, 960, 900),
    makeFrame('none', 468, 560, { x: 60, y: 984 }),
    pic('gym', 552, 984, 468, 560),
    t('Akhir pekan\ndi luar kota', 60, 1596, 700, 104, { fontFamily: 'Cormorant Garamond', bold: true, color: INK, lineHeight: 0.98 }),
    t('24—26\nAPRIL', 760, 1612, 260, 44, { bold: true, color: INK, align: 'right' }),
  )),
  tpl('story-hiring', 'Lowongan Kerja', STORY, 1080, 1920, page(STONE,
    t('Kami\nmencari\nbarista.', 80, 200, 920, 204, { fontFamily: 'Archivo Black', color: INK, lineHeight: 0.98 }),
    box(80, 930, 920, 620, INK, 36),
    t('Senang bertemu orang\nBisa kerja sif pagi\nPengalaman tidak wajib', 140, 1000, 800, 52, { color: PAPER, list: 'bullet', lineHeight: 1.55 }),
    t('Penempatan: Padang', 140, 1430, 800, 36, { color: GREY }),
    t('Kirim CV ke halo@contoh.id', 80, 1650, 920, 46, { bold: true, color: INK }),
  )),
  tpl('poster-expo', 'Pameran Seni', A4, 1240, 1754, page(PAPER,
    makeFrame('arch', 760, 980, { x: 400, y: 84 }),
    t('RUANG\nSUNYI', 80, 860, 1080, 270, { fontFamily: 'Bodoni Moda', color: INK, lineHeight: 0.92 }),
    rule(80, 1420, 1080, INK, 3),
    t('Pameran tunggal fotografi hitam putih', 80, 1456, 520, 40, { color: INK, lineHeight: 1.3 }),
    t('3–28 Mei 2027\nGaleri Utara, Lantai 2\nMasuk gratis', 720, 1456, 440, 34, { color: INK, align: 'right', lineHeight: 1.45 }),
  )),
  tpl('poster-music', 'Malam Musik', A4, 1240, 1754, page(INK,
    pic('night', 0, 0, 1240, 1754),
    box(0, 0, 1240, 1754, '#0A0A0A99'),
    oval(330, 330, 580, PAPER),
    t('MALAM\nMUSIK', 60, 420, 1120, 330, { fontFamily: 'Anton', color: PAPER, align: 'center', lineHeight: 1, effect: 'outline', effectColor: INK, effectAmount: 30 }),
    t('Tebing Selatan, Sabtu 14 Juni', 60, 1370, 1120, 52, { bold: true, color: PAPER, align: 'center' }),
    t('Pintu dibuka 18.30. Tiket di tempat.', 60, 1452, 1120, 36, { color: '#D4D4D8', align: 'center' }),
  )),
  tpl('yt-bold', 'Judul Besar', YT, 1280, 720, page(PAPER,
    pic('gym', 700, 0, 580, 720),
    t('JALAN\nKAKI\n30 HARI', 48, 44, 760, 204, { fontFamily: 'Anton', color: INK, lineHeight: 1.04, effect: 'outline', effectColor: PAPER, effectAmount: 45 }),
    makeShape('ellipse', { x: 1060, y: 500, width: 180, height: 180, fill: solid(INK), name: 'Lencana' }),
    t('HARI 1', 1060, 566, 180, 40, { bold: true, color: PAPER, align: 'center' }),
  )),
  tpl('yt-split', 'Sebelum dan Sesudah', YT, 1280, 720, page(INK,
    pic('cafe', 0, 0, 634, 720),
    pic('cafe', 646, 0, 634, 720, {
      gradeParams: { ...newGrade(), adjust: { ...newGrade().adjust, exposure: 4, contrast: 45, highlights: -15, shadows: -20, temperature: 45, tint: 6, saturation: 12, vibrance: 25, fade: 12 }, film: { ...newGrade().film, vignette: 35, grain: 15, halation: 30 } },
    }),
    box(250, 548, 780, 130, PAPER, 65),
    t('Warnai foto 1 menit', 250, 572, 780, 70, { bold: true, color: INK, align: 'center' }),
  )),
  tpl('deck', 'Presentasi Minimal', DECK, 1920, 1080,
    page(INK,
      t('Rencana tahun depan', 120, 350, 1300, 168, { fontFamily: 'Instrument Serif', color: PAPER, lineHeight: 1 }),
      rule(120, 800, 1680, '#3F3F46', 2),
      t('Rapat tim, Januari 2027', 120, 840, 900, 40, { color: GREY }),
    ),
    page(PAPER,
      t('Tiga hal yang kami jaga', 120, 110, 1400, 92, { fontFamily: 'Instrument Serif', color: INK }),
      ...['Mutu', 'Waktu', 'Biaya'].flatMap((h, i) => [
        box(120 + i * 570, 340, 540, 560, i === 1 ? INK : STONE, 24),
        t(h, 164 + i * 570, 640, 452, 72, { bold: true, color: i === 1 ? PAPER : INK }),
        t('Tulis satu kalimat yang menjelaskan targetnya.', 164 + i * 570, 748, 452, 32, { color: i === 1 ? GREY : '#52525B', lineHeight: 1.4 }),
      ]),
    ),
    page(STONE,
      pic('cafe', 1060, 0, 860, 1080),
      t('Terima kasih.', 120, 420, 860, 150, { fontFamily: 'Instrument Serif', color: INK }),
      t('halo@contoh.id', 120, 640, 800, 40, { color: INK }),
    )),
  tpl('card', 'Kartu Nama', CARD, 1050, 600,
    page(INK, t('Nadia Putri', 70, 220, 910, 108, { fontFamily: 'Cormorant Garamond', color: PAPER, align: 'center' }), t('ARSITEK', 70, 352, 910, 24, { color: GREY, align: 'center', letterSpacing: 10 })),
    page(PAPER,
      t('Nadia Putri', 70, 70, 600, 52, { fontFamily: 'Cormorant Garamond', bold: true, color: INK }),
      t('Arsitek', 70, 136, 600, 26, { color: '#52525B' }),
      rule(70, 400, 910, INK, 2),
      t('0800 0000 0000\nnadia@contoh.id', 70, 440, 450, 27, { color: INK, lineHeight: 1.5 }),
      t('Jalan Contoh 8\nPadang', 530, 440, 450, 27, { color: INK, align: 'right', lineHeight: 1.5 }),
    )),
]
