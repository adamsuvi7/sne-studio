import type { DesignObject, Fill, ImageObj, Mask, Page, TextObj } from '../types'
import { makeFrame, makeImage, makeLine, makePage, makeShape, makeText, slotLabel } from '../engine/factory'
import { BLUE, BUBBLE, calendar, chatBubble, cup, dashedArrow, loopArrow, markerOval, markerUnderline, noInternet, pin, RED, runner, smiley, WHITE } from './stickers'

// Editorial Story Carousel: 13 slide 3:4 dalam satu artboard 14040 x 1440. Semua foto berupa frame kosong bernomor.
// Frame latar sengaja bergeser setengah slide, jadi tiap geseran selalu memperlihatkan sambungan foto berikutnya.
export const SLIDE = 1080, HEIGHT = 1440, SLIDES = 13
/** Tepi kiri slide ke-n (mulai 1). */
const S = (n: number) => (n - 1) * SLIDE
const MARK = 'Permanent Marker', BRUSH = 'Caveat Brush', SANS = 'Plus Jakarta Sans', MONO = 'JetBrains Mono'

const fade = (from: string, to: string, angle: number): Fill => ({ kind: 'linear', from, to, angle })
const t = (text: string, x: number, y: number, width: number, fontSize: number, p: Partial<TextObj> = {}) =>
  makeText({ text, name: text.split('\n')[0].slice(0, 24), x, y, width, fontSize, color: WHITE, lineHeight: 1.05, fontFamily: MARK, ...p })
const meta = (text: string, x: number, y: number, width: number, p: Partial<TextObj> = {}) => t(text, x, y, width, 28, { fontFamily: MONO, lineHeight: 1.5, ...p })
/** Gradasi gelap supaya teks putih terbaca di atas foto apa pun. Terkunci: klik ganda tetap sampai ke fotonya. */
const shade = (x: number, y: number, width: number, height: number, angle: number, dark = '#0A0A0AB3') =>
  makeShape('rect', { name: 'Gradasi gelap', x, y, width, height, fill: fade('#0A0A0A00', dark, angle), locked: true })
const dashed = (x: number) => makeLine({ name: 'Garis tepi', x: x + 12, y: 60, width: HEIGHT - 120, rotation: 90, stroke: WHITE, strokeWidth: 4, dash: 'dashed', opacity: 0.85 })

export function editorialPage(): Page {
  let n = 0
  const slot = (x: number, y: number, width: number, height: number, p: Partial<ImageObj> = {}, mask: Mask = 'none') => {
    n++
    return makeFrame(mask, width, height, { x, y, name: slotLabel(n), slot: { n, dark: true }, stroke: WHITE, ...p })
  }
  const bleed = (from: number, to: number, at?: [number, number]) => slot(from, 0, to - from, HEIGHT, { locked: true, slot: { n: n + 1, dark: true, at } })
  const card = (y: number) => slot(S(3) - 330, y, 660, 400, { cornerRadius: 48, shadow: { color: '#00000073', blur: 48, x: 0, y: 20 } })

  const objects: DesignObject[] = [
    // Slide 1 dan 2: sampul menyambung
    bleed(S(1), S(3), [0.62, 0.5]),
    shade(S(1), 0, S(3), 620, 0, '#0A0A0A80'),
    shade(S(1), 1000, S(3), 440, 180),
    shade(S(2) + 380, 0, 700, HEIGHT, 90),
    dashed(40), dashed(S(2) - 40),
    t('LARI', 100, 130, 640, 240, { color: RED }),
    runner(740, 160, 210),
    t('pagi ke', 110, 400, 600, 112),
    t('Kota Tua', 110, 530, 900, 168, { color: RED }),
    markerOval(556, 512, 344, 226),
    pin(96, 1196, 52),
    t('Kota Tua, Jakarta', 168, 1200, 560, 40, { fontFamily: SANS, bold: true }),
    t('Collab with Teman Lari Pagi\nArchived by Nama Kamu', 100, 1276, 620, 26, { fontFamily: SANS, lineHeight: 1.5, color: '#E4E4E7' }),
    makeImage('/samples/qr.jpg', 496, 496, { name: 'QR Code', x: 826, y: 1186, width: 168, height: 168, isFrame: true, cornerRadius: 14 }),
    meta('05.42 WIB\nCerah, 26°C', S(2) + 90, 130, 480),
    meta('6.1352° S\n106.8133° E', S(2) + 90, 1270, 480),

    // Slide 3: latar, lalu tiga kartu yang melintasi batas 2-3
    bleed(S(3), S(4), [0.66, 0.92]),
    shade(S(3), 0, SLIDE, 620, 0, '#0A0A0A99'),
    card(80), card(520), card(960),
    t('Start\nFatahillah', S(3) + 390, 130, 660, 112),
    dashedArrow(S(3) + 640, 385, 260),
    slot(S(3) + 440, 660, 540, 540, { strokeWidth: 4 }),

    // Slide 4 dan 5
    bleed(S(4), S(5) + 540, [0.21, 0.52]),
    shade(S(4), 0, SLIDE + 540, 520, 0, '#0A0A0A80'),
    shade(S(4), 1060, SLIDE + 540, 380, 180, '#0A0A0A99'),
    slot(S(5) - 400, 400, 800, 900, { strokeWidth: 4 }),
    t('putar balik', S(4) + 90, 130, 560, 96, { fontFamily: BRUSH }),
    markerOval(S(4) + 54, 108, 480, 150),
    loopArrow(S(4) + 540, 110, 250),
    slot(S(4) + 80, 1220, 140, 140, { strokeWidth: 4 }, 'ellipse'),
    t('KM 3', S(4) + 244, 1262, 260, 44, { fontFamily: SANS, bold: true }),

    // Slide 5 ke 6: dua bingkai bertumpuk
    slot(S(5) + 540, 0, SLIDE, 720, { strokeWidth: 4 }),
    slot(S(5) + 540, 720, SLIDE, 720, { strokeWidth: 4 }),

    // Slide 6 ke 7: tipografi besar berlapis
    bleed(S(6) + 540, S(7) + 540, [0.5, 0.8]),
    t('NGOPI\ndulu!', S(6) + 580, 240, 1000, 280, { align: 'center', lineHeight: 0.98, effect: 'lift', effectAmount: 45 }),
    cup(S(7) + 270, 840, 190),

    // Slide 7 dan 8: kalender kaca dan gelembung chat
    bleed(S(7) + 540, S(9)),
    ...calendar(S(7) + 580, 420, 460, 2026, 11, 13),
    ...chatBubble('Besok lari lagi?', S(8) + 470, 130, 410, 42, 'L', WHITE, '#0A0A0A'),
    ...chatBubble('Gas, jam 5 ya', S(8) + 640, 252, 366, 42, 'R', BLUE, WHITE),
    ...chatBubble('Jam 5 itu masih malam', S(8) + 470, 374, 400, 42, 'L', BUBBLE, '#0A0A0A', 2),

    // Slide 9 dan 10
    bleed(S(9), S(10) + 540),
    shade(S(9), 0, SLIDE + 540, 640, 0, '#0A0A0A80'),
    ...noInternet(S(9) + 610, 140, 210),

    // Slide 10 ke 11: dua bingkai bertumpuk
    slot(S(10) + 540, 0, SLIDE, 720, { strokeWidth: 4 }),
    slot(S(10) + 540, 720, SLIDE, 720, { strokeWidth: 4 }),

    // Slide 11 sampai 13: satu foto panorama
    bleed(S(11) + 540, S(14)),
    shade(S(11) + 540, 0, S(14) - S(11) - 540, 620, 0, '#0A0A0A80'),
    shade(S(11) + 540, 1060, S(14) - S(11) - 540, 380, 180),
    t('Yang ini', S(11) + 590, 130, 440, 88),
    t('RANDOM', S(11) + 590, 224, 460, 104, { color: RED }),
    markerUnderline(S(11) + 594, 362, 420),
    t('Tidak semua rute\nharus ada tujuannya.', S(12) + 400, 150, 600, 64, { fontFamily: BRUSH, align: 'right', lineHeight: 1.15 }),
    smiley(S(12) + 830, 330, 170),
    t('Sampai ketemu\nhari Minggu!', S(13) + 340, 130, 660, 88, { align: 'right', lineHeight: 1.12 }),
    t('Archived by Nama Kamu', S(13) + 340, 1340, 660, 28, { fontFamily: SANS, bold: true, align: 'right' }),
  ]
  return makePage({ width: SLIDE * SLIDES, height: HEIGHT, slideW: SLIDE, background: { kind: 'solid', color: '#18181B' }, objects })
}
