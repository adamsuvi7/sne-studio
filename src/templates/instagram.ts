import type { DesignObject, Page, TemplateDef, TextObj } from '../types'
import { makePage, makeShape } from '../engine/factory'
import { tilted } from '../engine/geometry'
import { scaleObject } from '../engine/resize'
import * as k from './kit'
import { back, behind, cut, pic } from './photos'

// Sepuluh carousel bergaya postingan Instagram. Tiap templat satu panorama, jadi foto dan judulnya bisa menyeberang antar-slide.
// Semua angka memakai satuan 480 per lebar slide supaya mudah diukur dari gambar, lalu diperbesar sekaligus di `carousel`.
const U = 480, SCALE = 1080 / U
const { t, box, oval, ring, glass, icon, button, fade, seg, vert, nav, pill, search, K, W, LEMON, RED } = k
const OPEN = 'Open Sans', MONT = 'Montserrat', TIGHT = 'Inter Tight', GROT = 'Hanken Grotesk', SERIF = 'Newsreader'

export const INSTAGRAM = 'Carousel Instagram'
type Items = (DesignObject | DesignObject[])[]
function carousel(id: string, name: string, slides: number, items: Items, h = 600, background = '#111111'): TemplateDef {
  const objects = items.flat().map((o) => ({ ...scaleObject(o, SCALE), x: o.x * SCALE, y: o.y * SCALE }) as DesignObject)
  const page: Page = makePage({ background: k.solid(background), objects, width: slides * 1080, height: h * SCALE, slideW: 1080 })
  return { id, name, category: INSTAGRAM, width: 1080, height: h * SCALE, pages: [page] }
}
/** Tepi kiri slide ke-n, mulai 1. */
const S = (n: number) => (n - 1) * U
/** Lapisan warna di atas foto. Terkunci, jadi klik tetap sampai ke elemen yang bisa diubah. */
const veil = (x: number, y: number, w: number, h: number, fill: Parameters<typeof box>[4], blur = 0) => box(x, y, w, h, fill, 0, { name: blur ? 'Latar buram' : 'Lapisan warna', locked: true, ...(blur ? { blur } : {}) })
const dark = (x: number, y: number, w: number, h: number, to = '#000000CC') => veil(x, y, w, h, fade('#00000000', to))
const bold = (s: string): [string, { weight: number }] => [s, { weight: 700 }]
const center = { align: 'center' as const }, right = { align: 'right' as const }

// 1. Savana: judul Cinzel, kolom pencarian yang menyeberang, kartu foto berjajar
function savana(): TemplateDef {
  const m = 'savana', menu = (x: number, y: number, w = 'Journey') => nav(['Feed', 'Reels', w, 'Typography'], x, y, 11.6, { on: 2, gap: 6 })
  const tall = (s: string, x: number, y: number, w: number, h: number, at?: [number, number], zoom = 1) => pic(s, x, y, w, h, { cornerRadius: 10, mood: m, at, zoom })
  const strip = (s: string, x: number, y: number, h: number, at: [number, number], zoom: number, a: string, b: string, tx: number, ty: number) => [
    pic(s, x, y, U, h, { mood: m, at, zoom }), dark(x, y, U, h, '#00000059'), t([bold(a), `\n${b}`], x + tx, y + ty, 330, 15.6, { fontFamily: OPEN, lineHeight: 1.42 }),
  ]
  const by = (x: number, y: number) => k.credit('Archive by', 'Nama Kamu', x, y, 120, 6.6)
  return carousel('ig-savana', 'Cerita Savana (9 Slide)', 9, [
    back('ridge', 0, 0, U, 600, { mood: m, at: [0.5, 0.46], zoom: 1.2 }), veil(0, 0, U, 260, fade('#1B241999', '#1B241900')), menu(128, 44),
    t('MY JOURNEY', 0, 114, U, 14.5, { fontFamily: 'Cinzel', ...center }), t('MOUNT ARGOPURO', 0, 134, U, 26, { fontFamily: 'Cinzel', weight: 700, ...center }),
    dark(0, 430, U, 170, '#1A120A99'), by(36, 543), t('Baderan - Bremi', 120, 541, 240, 11, { fontFamily: 'Cinzel', ...center }), t('4D3N', 120, 555, 240, 17, { fontFamily: 'Cinzel', weight: 700, ...center }), button('next', 421, 539, 28),

    back('dusk', S(2), 0, U * 2, 600, { mood: m, at: [0.5, 0.42] }), dark(S(2), 280, U * 2, 320, '#000000F2'), menu(526, 64, 'Savanna'), search('Mount Argopuro', 816, 40, 287, 40, { fs: 23 }), menu(1148, 64, 'Savanna'),
    tall('hills', 532, 207, 124, 186), tall('meadow', 688, 189, 148, 221, [0.47, 0.55], 1.7), tall('turquoise', 867, 161, 185, 277, [0.4, 0.4]), tall('climber', 1084, 189, 148, 221), tall('pines', 1264, 207, 124, 186),
    cut('beanie', 846, 298, 302, { mood: m }),
    t([['A', { fontFamily: 'Cinzel Decorative' }], 'RGOPURO'], 532, 441, 300, 19.5, { fontFamily: 'Cinzel', weight: 700 }), t('Gunung setinggi 3.088 mdpl ini dikenal punya jalur pendakian\nterpanjang di Pulau Jawa. Siapkan empat sampai lima hari\ndan nikmati setiap sabananya pelan-pelan.', 532, 468, 340, 10.4, { fontFamily: OPEN, lineHeight: 1.45 }), k.tagline('Journey', 'Argopuro', 535, 555, 6.2),
    t([['S', { fontFamily: 'Cinzel Decorative' }], 'AVANNA'], 1084, 441, 300, 19.5, { fontFamily: 'Cinzel', weight: 700 }), t('Sepanjang jalan terbentang padang rumput yang luas, dari sabana kecil, sabana besar, sampai tempat berkemah di ujungnya.', 1084, 468, 304, 10.4, { fontFamily: OPEN, lineHeight: 1.45, align: 'justify' }), by(1084, 551),

    back('trail', S(4), 0, U * 2, 600, { mood: m, at: [0.5, 0.6] }), veil(S(4), 0, U * 2, 600, '#15100AB3'), dark(S(4), 300, U * 2, 300), menu(1494, 42), search('Mount Argopuro', 1776, 61, 287, 40, { fs: 23 }), menu(2098, 50),
    t([['M', { fontFamily: 'Cinzel Decorative' }], 'Y HIKING STORY ', ['A', { fontFamily: 'Cinzel Decorative' }], 'RGOPURO'], 1492, 151, 340, 17.2, { fontFamily: 'Cinzel', weight: 700 }),
    t('Perjalanan ini salah satu yang paling membekas buat saya. Empat hari tiga malam berjalan bersama teman lama dan teman baru, lengkap dengan lelah, tawa, dan sedikit drama di tengah jalan.\n\nKaki terus melangkah, mata terus melihat, dan telinga belajar mendengar. Pelan-pelan kami paham kapan harus bicara dan kapan cukup diam.\n\nBadan memang remuk, tetapi tidak ada yang benar-benar ingin pulang lebih cepat. Selalu ada alasan untuk satu tanjakan lagi.\n\nDari gunung ini saya pulang membawa rasa sabar, ikhlas, dan syukur yang tidak muat di ransel.', 1492, 187, 318, 10.5, { fontFamily: OPEN, lineHeight: 1.46, align: 'justify' }),
    k.tagline('Journey', 'Argopuro', 1497, 566, 6.2), cut('coat', 1838, 128, 472),
    tall('ridge', 2189, 95, 148, 222, [0.5, 0.55], 1.9), tall('rest', 2189, 335, 148, 222), ...['PUNCAK ARGOPURO', 'PUNCAK RENGGANIS'].map((s, i) => vert(s, 2171, 271 + i * 244, 150, 10.4, { fontFamily: 'Cinzel' })), by(2272, 567),

    strip('trail', S(6), 0, 150, [0.5, 0.75], 1, 'Di setiap tanjakan,', 'ada sabar yang dilatih.', 26, 29), strip('hills', S(6), 150, 150, [0.5, 0.45], 1, 'Di setiap langkah,', 'ada lelah yang diterima.', 272, 39),
    strip('trio', S(6), 300, 150, [0.5, 0.62], 1.6, 'Di setiap kebaikan,', 'ada teman yang menemani.', 26, 29), strip('dusk', S(6), 450, 150, [0.5, 0.36], 1, 'Dan di setiap puncak,', 'ada syukur yang ikut tumbuh.', 133, 60),
    strip('emerald', S(7), 0, 200, [0.5, 0.55], 1, 'Danau di tengah hutan', 'tempat kami berhenti lama.', 232, 31), strip('seaside', S(7), 200, 199, [0.6, 0.6], 1.5, 'Sendiri juga seru', 'asal tahu cara menikmatinya.', 36, 27), strip('ferris', S(7), 399, 201, [0.5, 0.75], 1, 'Sahabat & keluarga', 'cerita terbaik dibuat bersama.', 214, 18), by(S(7) + 36, 545),

    back('rest', S(8), 0, U, 600, { mood: m, at: [0.5, 0.45] }), veil(S(8), 0, U, 300, fade('#1B2A2BCC', '#1B2A2B00')),
    t(['Maka jangan cuma menaklukkan jalurnya,\ntaklukkan juga ', bold('ego, takut, dan diri sendiri.'), '\n\nKarena pendakian paling jauh bukan\ndari basecamp ke puncak. ', bold('Tapi dari diri yang\nrapuh menuju diri yang lebih teguh.')], S(8) + 48, 52, 390, 16, { fontFamily: OPEN, lineHeight: 1.38 }), by(S(8) + 36, 546),

    back('pines', S(9), 0, U, 600, { mood: 'puncak' }), dark(S(9), 350, U, 250, '#0B1A14CC'), t('....', S(9) + 48, 30, 60, 12, { weight: 700 }), t('....', S(9) + 372, 30, 60, 12, { weight: 700, ...right }), t('A MOUNTAIN JOURNEY', S(9), 27, U, 12, { fontFamily: OPEN, weight: 700, ...center }),
    t([['T', { fontFamily: 'Cinzel Decorative' }], 'HANKS YOU'], S(9), 118, U, 41, { fontFamily: 'Cinzel', weight: 700, ...center }), t('See you on another journey', S(9) + 236, 163, 200, 12.4, { fontFamily: OPEN, weight: 700 }), t(['Archive by ', bold('Nama Kamu')], S(9), 574, U, 7.6, { fontFamily: OPEN, ...center }),
  ])
}

// 2. Sindoro: lambang emas, kutipan grotesk, kartu zaitun, kata raksasa di belakang orang
function sindoro(): TemplateDef {
  const m = 'urban', menu = (x: number, y: number, color = W) => nav(['STORY', 'FEED', 'REELS', 'LIVE'], x, y, 7.2, { on: 1, gap: 2, look: 'line', font: MONT, italic: true, color })
  const sign = (x: number, y: number) => k.group(t('CREATIVE POST BY', x, y + 4, 90, 5.4, { fontFamily: MONT, italic: true }), t('Nama Kamu', x + 58, y, 90, 13, { fontFamily: 'Mr Dafoe' }))
  const quote = (x: number, y: number, small: string, head: string, body: string, gap = 34) => [
    k.quoteMark(x, y, 18), t(small, x + 31, y + 3, 90, 6.5, { fontFamily: MONT, lineHeight: 1.3 }), t(head, x - 3, y + gap, 320, 26.5, { fontFamily: GROT, weight: 700, lineHeight: 1.02, letterSpacing: -1 }),
    ...(body ? [t(body, x - 2, y + gap + 14 + head.split('\n').length * 27, 152, 7.9, { fontFamily: MONT, lineHeight: 1.17 })] : []),
  ]
  const round = (s: string, x: number, y: number, at?: [number, number], zoom = 1) => pic(s, x, y, 141, 140, { cornerRadius: 25, mood: m, at, zoom })
  const hand = (s: string, x: number, y: number) => t(s, x, y, 120, 27, { fontFamily: 'Reenie Beanie', rotation: -19, lineHeight: 0.72 })
  const ghost = (s: string, x: number, y: number) => t(s, x, y, 330, 57, { fontFamily: TIGHT, weight: 700, letterSpacing: -2, lineHeight: 1.085, color: '#FFFFFF61', ...right })
  const foot = (x: number, name = 'NAMAKAMU') => t(['©ARCHIVED BY   |   ', bold(name)], x, 571, 200, 7.2, { fontFamily: MONT, ...center })
  return carousel('ig-sindoro', 'Puncak Sindoro (10 Slide)', 10, [
    back('plaid', 0, 0, U, 600, { mood: m }), veil(0, 0, U, 330, fade('#E4E4E8B3', '#E4E4E800')), menu(176, 49, '#8F8631'), k.lockup(118, 108, 250, { color: '#A0943A' }),
    t('BUKAN TENTANG SEBERAPA KUAT KITA MENGEJAR PUNCAK,\nTAPI TENTANG SIAPA YANG TETAP KITA TUNGGU\nDI SEPANJANG JALAN', 80, 484, 320, 7.1, { fontFamily: MONT, letterSpacing: 0.6, lineHeight: 1.24, ...center }), sign(184, 544),

    back('cascade', S(2), 0, U, 600, { mood: 'noir', at: [0.45, 0.6] }), veil(S(2), 0, U, 600, '#8E9396A6'), menu(S(2) + 176, 31), quote(S(2) + 172, 134, 'Antara lelah dan perasaan\nserba salah', 'Aku yang\nHampir Kalah\nOleh Egoku\nSendiri', 'Jalur yang terjal menguras tenaga, dan pelan-pelan ikut menguras isi kepala.\n\nDi tengah lelah aku serba salah: menyusul rombongan di depan, atau berhenti menunggu teman di belakang. Di situ aku sadar, yang paling berat dibawa ternyata ego sendiri.', 36), sign(S(2) + 188, 544),

    back('emerald', S(3), 0, U, 600, { mood: m }), back('plaid', S(4), 0, U, 600, { mood: m, at: [0.6, 0.6] }), veil(S(3), 0, U * 2, 260, fade('#A9ABB2CC', '#A9ABB200')), dark(S(3), 420, U * 2, 180, '#00000080'), menu(S(3) + 27, 27), menu(S(4) + 23, 23),
    box(S(3) + 38, 119, 290, 153, '#A79D5CE6', 13, { name: 'Kartu zaitun' }), pic('cafe', S(3) + 285, 84, 176, 222, { cornerRadius: 27, mood: m }), hand('Basecamp\nAlang-alang\n   Sewu', S(3) + 262, 92),
    t('Mari Memulai\nPerjalanan', S(3) + 62, 144, 220, 22.5, { fontFamily: MONT, weight: 700, lineHeight: 1 }), t('Semuanya berawal dari basecamp kecil\ndi kaki gunung. Tempatnya nyaman,\nparkirnya luas, dan ada ojek yang siap\nmengantar sampai pintu rimba.', S(3) + 62, 199, 215, 8.9, { fontFamily: MONT, lineHeight: 1.33 }),
    k.mountain(S(3) + 64, 402, 130), pill('WONOSOBO', S(3) + 371, 347, 92, 17, { fs: 9.6 }), t('-', S(3) + 466, 352, 30, 12, center), pill('JAWA TENGAH', S(4) + 20, 347, 92, 17, { fs: 9.6 }), t('MOUNTAIN\nSINDORO', S(4) - 220, 384, 440, 49, { fontFamily: MONT, weight: 700, lineHeight: 1.02, letterSpacing: -0.6, ...center }), t('3136 MDPL', S(4) - 100, 494, 200, 10.5, { fontFamily: MONT, weight: 500, ...center }),
    t([['02', { weight: 800, scale: 2 }], '   CREATIVE MULTIPLEPOST'], S(3) + 31, 572, 200, 7.6, { fontFamily: MONT }), t(['CREATIVE MULTIPLEPOST   ', ['03', { weight: 800, scale: 2 }]], S(4) + 247, 572, 200, 7.6, { fontFamily: MONT, ...right }), foot(S(4) - 100),
    t('Variasi\nJalur\nPendakian', S(4) + 30, 127, 200, 22.5, { fontFamily: MONT, weight: 700, lineHeight: 0.97 }), t('Jalurnya mirip dengan rute sebelah,\nkarena letak keduanya memang\nberdekatan.', S(4) + 30, 202, 190, 9, { fontFamily: MONT, lineHeight: 1.33 }), icon('dotsV', S(4) + 219, 121, 20, W, 3), box(S(4) + 32, 293, 53, 1.2, W), round('hills', S(4) + 310, 79), round('rest', S(4) + 310, 229, [0.5, 0.6]), round('turquoise', S(4) + 310, 380),

    behind(back('coat', S(5), 0, U, 600, { mood: 'studio', at: [0.5, 0.42] }), veil(S(5), 0, U, 600, '#26262ACC'), ghost('TENTANG\nPENDAKIAN\nGUNUNG', S(5) + 112, 90)), veil(S(5), 0, U, 600, fade('#00000000', '#000000D9', 250)), menu(S(5) + 56, 31), quote(S(5) + 65, 261, 'Sindoro dan belajar\ndari kesalahan', 'Pendakian Gunung\nadalah tempat\nrefleksi', 'Naik gunung bukan ajang adu kuat. Justru sebaliknya, di sana kita diam sebentar, menimbang lagi apa yang penting, dan merasa kecil di hadapan alam.\n\nTiap perjalanan meninggalkan satu pelajaran: tentang ego, tanggung jawab, dan kebersamaan.', 43), sign(S(5) + 66, 544),

    ...(['sunset', 'climber', 'road', 'trio'] as const).map((s, i) => back(s, S(6), i * 150, U, 150, { mood: i ? m : undefined, at: [0.5, [0.8, 0.28, 0.72, 0.35][i]] })), veil(S(6), 0, U, 600, '#0000004D'), menu(S(6) + 26, 27),
    t('Cuaca\nyang nggak\nnentu', S(6) + 67, 236, 200, 22.5, { fontFamily: MONT, weight: 700, lineHeight: 0.98 }), t('Dari langit penuh bintang,\nlampu kota, matahari terbit,\nlautan awan, sampai kabut\nlagi.', S(6) + 67, 310, 140, 8.9, { fontFamily: MONT, lineHeight: 1.33 }), round('night', S(6) + 280, 79), round('denim', S(6) + 280, 229, [0.5, 0.4], 1.4), round('tent', S(6) + 280, 380), hand('Citylight', S(6) + 270, 86), hand('Kabut', S(6) + 280, 238), hand('Bintang', S(6) + 274, 391),
    t([['05', { weight: 800, scale: 2 }], '   CREATIVE MULTIPLEPOST'], S(6) + 31, 572, 200, 7.6, { fontFamily: MONT }), foot(S(6) + 240), k.sideTab('Slide for More!', S(6) + 438, 0, 42, 600, '#B3A960'),

    veil(S(7), 0, U, 600, W), pic('dusk', S(7), 19, 423, 562, { mood: m }), dark(S(7), 330, 423, 251, '#00000099'), t('MENITI LANGKAH ADVENTURE', S(7), 58, 423, 7.2, { fontFamily: MONT, ...center }), k.lockup(S(7) + 110, 118, 206), t('DALAM HIDUP, KITA TIDAK LUPUT DARI TANGGUNG JAWAB,\nDAN ORANG BAIK ADALAH YANG BERANI MEMIKULNYA\nUNTUK DIRINYA DAN ORANG LAIN', S(7), 464, 423, 7.2, { fontFamily: MONT, lineHeight: 1.26, ...center }), t(['©ARCHIVED BY   |   ', bold('NAMAKAMU')], S(7), 534, 423, 7.4, { fontFamily: MONT, ...center }),
    vert('SINDORO ARCHIVE', S(7) + 449, 104, 100, 7, { fontFamily: MONT, color: K }), vert(['Shot on ', bold('PONSEL KAMU')], S(7) + 441, 572, 200, 10.4, { fontFamily: MONT, color: K }), vert('64 MP TRIPLE CAMERA', S(7) + 455, 572, 200, 7, { fontFamily: MONT, color: K }),

    back('sunset', S(8), 0, U, 600, { mood: m }), veil(S(8), 0, U, 600, '#00000040'), dark(S(8), 250, U, 350, '#000000F2'), menu(S(8) + 176, 31), quote(S(8) + 62, 317, 'Pemulihan terbaik adalah\nberkunjung ke alam', 'Kaki yang lelah melangkah,\nakan kalah oleh hati yang\nterlanjur patah', '', 54), sign(S(8) + 62, 482),

    pic('hat', S(9), 0, U, 330, { mood: m, at: [0.55, 0.3] }), pic('dusk', S(9), 330, U, 270, { mood: m, at: [0.5, 0.4] }), dark(S(9), 400, U, 200, '#000000B3'), t('Sindoro', S(9) - 10, 262, 520, 176, { fontFamily: 'Mrs Saint Delafield', rotation: -7, lineHeight: 1, ...center }), t('Perjalanan yang melelahkan, tetapi\nsemoga lain waktu diberi kesempatan\nuntuk kembali lagi', S(9), 496, U, 8.4, { fontFamily: MONT, ...center }), sign(S(9) + 184, 553),

    back('cascade', S(10), 0, U, 600, { mood: 'noir' }), veil(S(10), 0, U, 600, '#A4A4A8D9'), ghost('CUKUP\nSEKIAN\nMATUR\nNUWUN', S(10) + 122, 57), cut('denim', S(10) + 120, 138, 462, { mood: m }), menu(S(10) + 56, 57), veil(S(10), 250, U, 350, fade('#3F3F4600', '#3F3F4699')), quote(S(10) + 66, 309, 'Semoga bermanfaat ya,\nkawan semua', 'Sekian postingan\nSindoro kali ini', 'Jangan lupa ramaikan kolom komentar, dan ikuti untuk konten menarik selanjutnya!', 47), sign(S(10) + 66, 540),
  ])
}

// 3. Papandayan: foto gelap penuh, satu kalimat di bawah
function papandayan(): TemplateDef {
  const m = 'puncak', it = (s: string): [string, { italic: boolean }] => [s, { italic: true }]
  const slide = (n: number, s: string, copy: k.Copy, at?: [number, number], zoom = 1) => [
    back(s, S(n), 0, U, 600, { mood: m, at, zoom }), dark(S(n), 330, U, 270, '#000000E6'), t(copy, S(n), 474, U, 14.8, { fontFamily: 'DM Sans', lineHeight: 1.45, ...center }), t('-3726mdpl', S(n), 525, U, 10, { fontFamily: 'DM Sans', ...center }),
  ]
  const brush = { fontFamily: 'Rock Salt' }
  return carousel('ig-papandayan', 'Visual Journey Gelap (7 Slide)', 7, [
    back('trail', 0, 0, U, 600, { mood: m }), dark(0, 330, U, 270, '#000000D9'), k.tagline('VISUAL JOURNEY', 'MOUNT PAPANDAYAN', 46, 511, 8.6),
    t('nikmati', 310, 464, 160, 25, { ...brush, rotation: -3, ...center }), t('sementara', 310, 497, 160, 16, { ...brush, rotation: -3, ...center }), t(['Yang ', ['Ada', { scale: 1.25 }]], 310, 526, 160, 20, { ...brush, rotation: -3, ...center }),
    slide(2, 'dusk', [bold('di bumi,'), ' selalu ada hal yang\n', bold('tidak'), ' ', it('mudah'), ' ', ['dilupakan', { weight: 700, italic: true }]]), slide(3, 'beanie', ['untuk yang ', bold('menyenangkan,'), '\nsemoga ', bold('tidak'), ' pernah ', bold('berubah')]), slide(4, 'ridge', ['dunia tidak perlu tahu siapa dia,\ncukup tahu dia ', bold('istimewa')], [0.5, 0.56], 1.35),
    slide(5, 'climber', ['bagaimanapun ', bold('akhirnya,'), '\n', bold('senang'), ' bisa ', bold('mengenalmu')]), slide(6, 'emerald', [bold('terima kasih'), ' sudah datang\nsebagai tawa, ', bold('senang'), ' dan ', bold('suka')]),
    pic('trail', S(7), 0, U, 198, { mood: m, at: [0.5, 0.75] }), pic('cascade', S(7), 198, U, 204, { mood: m, at: [0.5, 0.4] }), pic('beanie', S(7), 402, U, 198, { mood: m, at: [0.5, 0.62] }),
  ])
}

// 4. Danau: judul serif di belakang kepala, kartu kaca, jajaran kartu bertumpuk
function danau(): TemplateDef {
  const m = 'danau', by = (x: number, y: number) => t('Nama Kamu | @namakamu', x, y, 160, 8.8, { fontFamily: TIGHT, letterSpacing: -0.15 })
  const card = (s: string, x: number, y: number, w: number, h: number, at?: [number, number], zoom = 1) => pic(s, x, y, w, h, { cornerRadius: 36, stroke: W, strokeWidth: 1.4, mood: 'puncak', at, zoom })
  const round = (s: string, x: number, y: number, w: number, h: number, at?: [number, number]) => pic(s, x, y, w, h, { cornerRadius: 24, stroke: W, strokeWidth: 0.8, at })
  return carousel('ig-danau', 'Danau Gunung Tujuh (8 Slide)', 8, [
    behind(back('lakeman', 0, 0, U, 600, { mood: m, at: [0.5, 0.48] }), t('Danau', 188, 104, 120, 30, { fontFamily: SERIF, italic: true, letterSpacing: -1.6 }), t('Gunung\nTujuh', 60, 124, 360, 88, { fontFamily: SERIF, weight: 400, letterSpacing: -5, lineHeight: 0.76, effect: 'lift', effectAmount: 22, ...center })),
    nav(['STORY', 'FEED', 'REELS'], 58, 69, 7, { on: 1, gap: 8, look: 'pill', font: 'Inter' }), t('Explore #TNKS', 350, 68, 72, 8.8, { fontFamily: TIGHT, ...right }), by(58, 523), t('swipe\nfor more', 310, 513, 92, 9.6, { fontFamily: TIGHT, weight: 700, lineHeight: 0.92, ...right }), button('next', 405, 513, 14),

    back('emerald', S(2), 0, U, 600, { mood: 'puncak', at: [0.6, 0.6] }), back('turquoise', S(3), 0, U * 2, 600, { mood: m, at: [0.5, 0.35] }), veil(S(3), 0, U * 2, 600, fade('#16404D26', '#0F2E36B3')),
    k.dateChip('04', 'JULI', 510, 36, 22), pill('JAMBI', 860, 38, 52, 13, { fs: 7.4 }), t('Salah satu danau tertinggi\ndi Asia Tenggara.', 600, 171, 312, 20.5, { fontFamily: TIGHT, weight: 600, lineHeight: 1.04, ...right }), t('Permukaan airnya berada\ndi ketinggian sekitar 1.950 mdpl', 650, 215, 262, 12.4, { fontFamily: TIGHT, letterSpacing: -0.5, lineHeight: 1.12, ...right }), by(524, 559), button('next', 908, 556, 13),
    glass(922, 80, 306, 460, 20, fade('#D9F2EC66', '#6FA39A99'), { strokeWidth: 1 }), round('trail', 940, 101, 270, 274, [0.5, 0.75]), round('moss', 940, 392, 270, 131),
    t('Gunung\n  Tujuh', 1330, 112, 220, 66, { fontFamily: 'Yesteryear', rotation: -8, lineHeight: 0.8, effect: 'lift', effectAmount: 20, ...center }), k.curveArrow(1334, 412, 92), t('DILIHAT DARI\nPUNCAK SEBELAH', 1300, 511, 130, 8.2, { fontFamily: TIGHT, weight: 600, lineHeight: 1.04, ...center }),
    box(1677, 59, 300, 481, '#FFFFFF0D', 26, { name: 'Panel kaca', stroke: '#FFFFFFB3', strokeWidth: 0.8, blur: 2 }), t('pertemuan,\nsingkat.', 1694, 92, 230, 45, { fontFamily: TIGHT, weight: 300, letterSpacing: -1.2, lineHeight: 0.72 }), t('AWALNYA CUMA SATU TENDA DI TEMPAT\nBERKEMAH, SEKARANG JADI TEMAN\nPALING SERU SELAMA DI SINI.', 1697, 171, 210, 7.9, { fontFamily: TIGHT, lineHeight: 1.04, letterSpacing: -0.1 }), pic('trio', 1693, 212, 213, 259, { cornerRadius: 14, at: [0.5, 0.65], zoom: 1.5 }), k.dateChip('04', 'JULI', 1700, 481, 23), button('plus', 1840, 477, 30), button('forward', 1874, 477, 30),

    back('ferris', S(5), 0, U, 600, { mood: m }), k.dateChip('04', 'JULI', S(5) + 43, 36, 24), pill('JAMBI', S(5) + 354, 37, 78, 16, { fs: 8, color: '#26343A', stroke: '#26343A' }), by(S(5) + 43, 560), button('next', S(5) + 408, 556, 14),

    back('trail', S(6), 0, U * 2, 600, { mood: 'puncak', at: [0.5, 0.35] }), veil(S(6), 0, U * 2, 600, '#0A0D0BBF'), ...['MAKE YOUR STORY', 'HEALING JOURNEY', 'EXPLORE THE NATURE'].map((s, i) => t(s, 2660 + i * 152 - 14, 63, 160, 11.4, { fontFamily: MONT, weight: 700, letterSpacing: -0.4, ...center })),
    card('denim', 2568, 162, 130, 206, [0.45, 0.45]), card('boots', 2652, 151, 140, 240), card('pines', 3062, 162, 130, 206), card('gym', 2967, 151, 140, 240), card('climber', 2761, 116, 249, 287, [0.58, 0.35]), button('prev', 2504, 252, 28), button('next', 3227, 252, 28),
    t('Puncaknya setinggi 2.732 mdpl. Letaknya\nmasih di dalam taman nasional, dan tidak\njauh dari gunung tertinggi di Sumatra.', 2452, 456, 290, 11.2, { fontFamily: MONT, lineHeight: 1.05, letterSpacing: -0.3 }), t('#capturemoment #backtonature', 2452, 521, 290, 11.2, { fontFamily: MONT, weight: 700, letterSpacing: -0.3 }), t('PENGETAHUAN', S(7) - 200, 462, 400, 56, { fontFamily: 'Stint Ultra Condensed', weight: 400, effect: 'outline', effectColor: W, effectAmount: 8, ...center }), t('Sedikit cerita tentang yang saya tahu', S(7) - 140, 513, 280, 10.8, { fontFamily: MONT, letterSpacing: -0.4, ...center }),
    t('Untuk sampai ke danau kita melewati\ntiga pos. Perjalanannya dua sampai\nempat jam, menanjak sejak awal lalu\nsedikit menurun setelah pos ketiga.', 2994, 430, 300, 11.2, { fontFamily: MONT, lineHeight: 1.05, letterSpacing: -0.3, ...right }), k.swipeHand(3252, 512, 42),

    back('beanie', S(8), 0, U, 600, { mood: 'lumut' }), nav(['NATURE SCENERY', 'CALM SOUL', 'REFRESH MIND'], S(8) + 132, 41, 6, { on: -1, gap: 18, font: MONT }), t('Jangan\nLupa\nFollow!', S(8) + 61, 96, 200, 27.5, { fontFamily: MONT, weight: 700, letterSpacing: -1.6, lineHeight: 0.98 }), k.profileChip(S(8) + 26, 538, 114, { photo: pic('coat', 0, 0, 10, 10, { at: [0.5, 0.35], zoom: 2 }) }), t('see you\nnext\nchapter!', S(8) + 408, 546, 70, 10, { fontFamily: TIGHT, lineHeight: 0.86 }),
  ])
}

// 5. Kebun teh: Inter rapat dengan satu huruf sambung, lambang kecil di atas, kaki halaman seragam
function kebun(): TemplateDef {
  const m = 'kebun-teh', sw = (s: string, p = {}): [string, object] => [s, { fontFamily: 'Mr Dafoe', scale: 1.25, weight: 400, ...p }], title = { fontFamily: TIGHT, letterSpacing: -2.2 }
  const name = (x: number, y: number, fs: number, p: Partial<TextObj> = {}) => t(['Gunung\n', sw('G', { scale: 1.2 }), 'ambir'], x, y, fs * 5, fs, { ...title, letterSpacing: -fs * 0.06, weight: 600, lineHeight: 0.92, ...center, ...p })
  const logo = (x: number) => k.group(k.peaks(x + 221, 27, 38), name(x + 240 - 37.5, 45, 15, { weight: 400 }))
  const base = (n: number, s: string, at?: [number, number], zoom = 1) => [back(s, S(n), 0, U, 600, { mood: m, at, zoom }), dark(S(n), 380, U, 220, '#14180A8C')]
  const foot = (n: number, o = {}) => k.footer(S(n) + 120, 528, 232, o), small = (s: string, x: number, y: number, p: Partial<TextObj> = {}) => t(s, x, y, 230, 8, { fontFamily: 'Inter', lineHeight: 1.16, letterSpacing: 0.1, ...p })
  return carousel('ig-kebun-teh', 'Kebun Teh Gambir (6 Slide)', 6, [
    base(1, 'meadow', [0.47, 0.56], 1.3), k.peaks(221, 27, 38), t('Sumberbaru, Jember, Jawa Timur', 0, 48, U, 6.8, { fontFamily: TIGHT, ...center }), t('Tempat melamun di Jember', 0, 443, U, 9, { fontFamily: TIGHT, ...center }), name(140, 456, 40), k.footer(120, 541, 232, { left: ' ', tag: ' ' }), t('Capture moment', 64, 484, 100, 8.6, { fontFamily: TIGHT, letterSpacing: -0.3 }), t('#selfhealing', 333, 485, 100, 9.4, { fontFamily: TIGHT, letterSpacing: -0.3 }),
    base(2, 'stroll', [0.45, 0.6]), logo(S(2)), t([sw('S', { scale: 1.35 }), 'enang'], S(2) + 230, 298, 240, 46, title), t([['yang', { fontFamily: SERIF, scale: 1.05 }], ' kucari'], S(2) + 228, 336, 240, 38, { ...title, weight: 500 }), small('Pulih itu berdamai dengan diri sendiri,\nmenikmati yang ada, lalu berjalan lagi\ntanpa terburu-buru.', S(2) + 187, 386), foot(2),
    base(3, 'ridge', [0.5, 0.5]), logo(S(3)), t(['Ré-', sw('f', { scale: 1.1 }), ['resh', { weight: 700 }]], S(3) + 78, 303, 200, 32, title), t('Kalau masalah tidak\npunya jalan keluar', S(3) + 258, 284, 150, 9.6, { fontFamily: TIGHT, lineHeight: 1 }), t('berarti kita yang perlu keluar jalan-jalan.', S(3) + 150, 343, 230, 9.8, { fontFamily: TIGHT }), foot(3),
    base(4, 'lakeman', [0.5, 0.55]), logo(S(4)), t('Life\nwith', S(4) + 80, 341, 128, 33, { ...title, lineHeight: 0.82, ...right }), t('happiness', S(4) + 270, 398, 200, 33, title), foot(4),
    base(5, 'rest', [0.6, 0.5]), logo(S(5)), t(['Merenung\n', ['di', { fontFamily: SERIF, italic: true }], 'pelukan\nalam'], S(5) + 12, 338, 200, 29, { ...title, letterSpacing: -1.5, lineHeight: 0.86, ...right }), small('Batu dan pepohonan mungkin diam, tetapi\nmereka menyimpan cerita lebih lama dari kita.', S(5) + 203, 461), foot(5),
    base(6, 'denim', [0.5, 0.42]), logo(S(6)), t('Sejauh apa pun jalannya', S(6) + 292, 134, 180, 14, { fontFamily: TIGHT, letterSpacing: -0.6 }), t('jangan lupa\npulang', S(6) + 294, 154, 180, 28, { ...title, weight: 600, letterSpacing: -1.4, lineHeight: 0.86 }), small('Dengan pulang, kita jadi tahu sejauh apa kaki sudah melangkah,\ndan betapa berharganya waktu yang kita punya.', S(6) + 72, 468, { width: 330 }), foot(6, { back: true }),
  ])
}

// 6. Poster kata: huruf potong tangan bertekstur, grotesk tebal menyala putih dan kuning
function resep(): TemplateDef {
  const big: Partial<TextObj> = { fontFamily: TIGHT, weight: 900, letterSpacing: -2.6, lineHeight: 0.9, effect: 'glow', effectColor: W, effectAmount: 26, ...center }, y = (s: string): [string, { color: string }] => [s, { color: LEMON }]
  const mark = (x: number, at: number, z = 1) => k.group(t('FROM A', x, at, 100 * z, 8.4 * z, { weight: 700, ...center }), t(['Creative ', ['FOR A', { fontFamily: 'Inter', scale: 0.46, color: RED, dy: -0.08 }], ' Creative'], x - 60 * z, at + 11 * z, 220 * z, 19 * z, { fontFamily: 'Playball', ...center }))
  const chalk = (s: string, x: number, at: number, w: number, fs: number, rotation: number, p: Partial<TextObj> = {}) => t(s, x, at, w, fs, { fontFamily: 'Londrina Solid', weight: 900, jitter: 42, rough: 45, letterSpacing: 2, lineHeight: 1, rotation, ...p })
  const at = (x: number, py: number) => t('@NAMAKAMU', x, py, 110, 6.4, { weight: 600, color: '#FFFFFFB3', ...center })
  return carousel('ig-resep', 'Poster Kata Menyala (5 Slide)', 5, [
    behind(back('ridge', 0, 0, U, 640, { mood: 'lumut', at: [0.503, 0.55], zoom: 1.5 }), veil(0, 0, U, 640, '#2B3A0A66'), chalk('THERE', 34, 128, 330, 112, 2), chalk('IS', 88, 222, 130, 112, 4), chalk('NO', 262, 208, 190, 106, 8, { effect: 'hollow', effectAmount: 16, color: '#E9EE4F', rough: 25 }), chalk('SECRET', 66, 312, 400, 128, -5), chalk('RECIPE.', 112, 428, 380, 116, -7)), at(120, 126),
    dark(0, 480, U, 160, '#0C1403D9'), t([['FEATURING\n', { color: RED, weight: 700 }], 'NAMA KAMU\n', ['EDISI 2026', { weight: 700 }]], 19, 595, 120, 7, { lineHeight: 1.4 }), mark(190, 594, 1.12), t('SAVE FOR LATER', 340, 613, 118, 6.4, { weight: 700, color: LEMON, ...right }),

    behind(back('meadow', S(2), 0, U, 640, { mood: 'lumut', at: [0.47, 0.353], zoom: 1.6 }), veil(S(2), 0, U, 640, '#1A260080'), t(['THE ', y('SECRET'), '\n', y('RECIPE'), ' IS JUST\nSHOWING UP.'], S(2) + 70, 236, 340, 47, { ...big, warp: { kind: 'bulge', amount: 22 } })), at(S(2) + 300, 388), dark(S(2), 500, U, 140, '#0C140399'), mark(S(2) + 190, 597),
    behind(back('lakeman', S(3), 0, U, 640, { mood: 'forest', at: [0.5, 0.52] }), veil(S(3), 0, U, 640, '#00000040'), t(['CONGRATS ON\nYOUR ', y('FAILURE')], S(3), 156, U, 34.5, { ...big, letterSpacing: -2 })), dark(S(3), 300, U, 340, '#0A0F04CC'), t(['MOST PEOPLE\n', y("DON'T EVEN TRY.")], S(3), 486, U, 34.5, { ...big, letterSpacing: -2 }), at(S(3) + 185, 132), mark(S(3) + 190, 597),
    back('trail', S(4), 0, U, 640, { mood: 'forest', at: [0.5, 0.4] }), veil(S(4), 0, U, 640, '#050A03B8'), t(["YOU'RE SO BUSY\nDOUBTING YOURSELF\n", y('WHILE SO MANY OTHERS\nARE INSPIRED BY YOUR\nPOTENTIAL.')], S(4), 258, U, 29.5, { ...big, weight: 800, letterSpacing: -1.3, effectAmount: 16 }), at(S(4) + 185, 105), mark(S(4) + 190, 597),
    back('seaside', S(5), 0, U, 640, { mood: 'cine800', at: [0.55, 0.62], zoom: 1.2 }), veil(S(5), 120, U, 520, fade('#00000000', '#000000F2')), mark(S(5) + 58, 148, 0.82), t(['ENJOY THE\nSPACE\nBETWEEN\nWHERE YOU\nARE ', y('AND\nWHERE YOU\nARE GOING.')], S(5) + 5, 178, 500, 81, { ...big, letterSpacing: -5, lineHeight: 0.82, align: 'left', effectAmount: 20 }),
  ], 640)
}

// 7. Kaca: semua elemen antarmuka ponsel di atas daun
function kaca(): TemplateDef {
  const m = 'lumut', leaf = (n: number, s: string, at?: [number, number], zoom = 1) => back(s, S(n), 0, U, 600, { mood: m, at, zoom }), soft = { strokeWidth: 0 }
  const G = fade('#8FA3626B', '#59683F99'), head = { weight: 700, letterSpacing: -0.5 }
  return carousel('ig-kaca', 'Antarmuka Kaca (5 Slide)', 5, [
    leaf(1, 'moss', [0.25, 0.4], 1.5), glass(113, 38, 254, 20, 3, G, soft), nav(['Typography', 'Inspiration', 'Digital Creative'], 137, 45, 8.6, { on: -1, gap: 14, font: MONT }),
    glass(21, 130, 85, 80, 13, G, soft), button('gear', 27, 139, 23, '#FFFFFFB3', '#3B452B'), t('About system', 27, 168, 90, 10.2, { fontFamily: MONT, letterSpacing: -0.3 }), glass(21, 219, 85, 82, 13, G, soft), icon('chip', 27, 231, 21, W, 1.6), t('AI generate', 27, 258, 90, 10.2, { fontFamily: MONT, letterSpacing: -0.3 }),
    glass(112, 129, 256, 342, 20, '#6C7A4A99', { ...soft, blur: 20 }), button('close', 121, 140, 15, '#FFFFFFB3', '#3B452B'), search('Search', 296, 142, 62, 20, { fill: '#FFFFFF80', stroke: '#FFFFFF00', color: K, fs: 7, font: MONT }), t('Nggak ada waktu\nterbaik selain saat ini\nuntuk memulai.', 125, 195, 240, 16.2, { ...head, fontFamily: MONT, lineHeight: 1.14 }),
    pic('turquoise', 208, 276, 84, 103, { cornerRadius: 12, mood: 'lumut' }), pic('emerald', 137, 274, 87, 103, { cornerRadius: 12, mood: m, shadow: { color: '#00000066', blur: 8, x: 2, y: 3 } }), button('right', 296, 320, 16, '#FFFFFF99', W), t(['Ujung-ujungnya...\n', bold('kamu nggak mulai-mulai.')], 125, 398, 240, 16, { fontFamily: MONT, lineHeight: 1.14, letterSpacing: -0.4 }),
    glass(376, 131, 79, 104, 19, '#1C2412CC', soft), box(384, 138, 62, 33, '#8FA362', 11), t('Menu', 391, 148, 40, 6.2, { fontFamily: MONT }), icon('menu', 426, 144, 12, W, 2), t('Discover\nInnovations', 384, 203, 70, 6.6, { fontFamily: MONT, lineHeight: 1 }), button('power', 402, 247, 27, '#4B5A38', W),
    box(113, 479, 156, 60, '#48543F', 12), t('Referensi', 122, 492, 140, 14, { fontFamily: MONT, weight: 500 }), t('By namakamu', 122, 508, 140, 7.4, { fontFamily: MONT }), box(276, 479, 92, 36, W, 10), t('Coba sekarang', 284, 487, 84, 9.6, { fontFamily: MONT, weight: 700, color: K, letterSpacing: -0.4 }), t('UI / UX DESIGN', 284, 499, 80, 6.6, { color: K }), t('Nama Kamu', 372, 556, 110, 19, { fontFamily: 'Mr Dafoe' }),

    leaf(2, 'emerald', [0.7, 0.75], 1.9), veil(S(2), 0, U, 600, '#0F1A0A73'), t('Pusat pemberitahuan', S(2) + 68, 119, 300, 22, head), k.notification(S(2) + 55, 162, 370, [bold('Waktu terbaik'), ' itu bukan soal ', bold('momen,'), '\ntapi soal ', bold('keberanian'), ' untuk\nmengambil ', bold('langkah awal.')], { time: '1 jam 3 menit yang lalu' }), box(S(2) + 198, 328, 84, 4, '#FFFFFF80', 2), button('close', S(2) + 415, 364, 19, '#B8C0AA', '#3B452B'),
    box(S(2) + 55, 377, 144, 93, '#7B8C4B', 24), k.avatar(pic('lakeman', 0, 0, 10, 10, { at: [0.52, 0.48], zoom: 3 }), S(2) + 64, 387, 44, '#FFFFFF00'), oval(S(2) + 120, 388, 43, '#D4D4D8'), icon('user', S(2) + 127, 393, 29, W, 1, { filled: true }), t('Hi there!', S(2) + 71, 445, 100, 12.4, { weight: 600, color: '#FFFFFFE6' }), k.clockCard(S(2) + 212, 377, 213),
    box(S(2) + 59, 478, 140, 74, '#5E6B3FE6', 26), ...[[10, 10, 0], [2, 40, 0], [7, 5, 0], [4, 50, 1]].map(([h, mi, d], i) => k.analog(S(2) + 78 + (i % 2) * 24.5, 491 + Math.floor(i / 2) * 24.5, 23, h, mi, !!d)), k.analog(S(2) + 132, 491, 47, 9, 3), k.battery(S(2) + 217, 477, 93, 68),

    leaf(3, 'moss', [0.75, 0.7], 1.8), k.browserBar('Glassmorphism Design', S(3) + 62, 57, 356), ring(S(3) + 60, 112, 361, 398, '#B7C4A1B3', 3.4, 22), button('dots', S(3) + 376, 130, 28, '#FFFFFF80', W), box(S(3) + 206, 337, 68, 3, W, 2), glass(S(3) + 62, 352, 357, 156, 16, fade('#7B9455B3', '#26381ACC'), { ...soft, blur: 16 }),
    t('Besok cuma alasan,\nsaat ini adalah langkah nyata.', S(3) + 74, 371, 330, 19.6, { ...head, lineHeight: 1.02, letterSpacing: -0.8 }), icon('refresh', S(3) + 391, 365, 14, W, 2.2), t('Mimpi itu tidak salah. Yang keliru, ketika\nkamu sudah punya kesempatan tetapi\nmasih enggan melangkah.', S(3) + 73, 421, 320, 11, { lineHeight: 1.04 }), t('namakamu Design | Cravto', S(3) + 79, 487, 200, 7.6), t('12 Maret 2026', S(3) + 300, 487, 104, 7.6, right), t(['Hope it\n', ['     Inspire', {}]], S(3) + 190, 538, 160, 22, { fontFamily: MONT, weight: 800, letterSpacing: -1.4, lineHeight: 0.8 }),

    back('stroll', S(4), 0, U, 600, { mood: 'studio', at: [0.52, 0.49] }), veil(S(4), 0, U, 330, fade('#E8E8EACC', '#E8E8EA00')), dark(S(4), 420, U, 180, '#000000D9'), t('Menunda\n=', S(4), 110, U, 30, { fontFamily: 'Gochi Hand', color: K, lineHeight: 1.25, ...center }), t('"Kehilangan waktu dan\nkesempatan"', S(4), 186, U, 25, { fontFamily: 'Gochi Hand', color: K, lineHeight: 1.12, ...center }),
    glass(S(4) + 26, 389, 144, 76, 12, '#A1A1AA80'), pic('stroll', S(4) + 29, 392, 74, 69, { cornerRadius: 9, at: [0.55, 0.62], zoom: 1.3 }), t('laut juga\nteman baik', S(4) + 108, 401, 70, 8.4), box(S(4) + 108, 432, 41, 15, W, 8), t('Check', S(4) + 108, 437.5, 41, 5, { color: K, weight: 600, ...center }), glass(S(4) + 26, 472, 139, 16, 8, '#71717A80', soft), t('Pandanwangi, pantai', S(4) + 35, 477, 110, 7), icon('search', S(4) + 152, 475, 10, W, 2.6),
    glass(S(4) + 322, 334, 110, 146, 20, '#A1A1AA66'), t('Font name', S(4) + 322, 360, 110, 11.4, { weight: 700, ...center }), pill('more sugar', S(4) + 341, 389, 72, 23, { fill: W, color: K, fs: 8, font: 'Gochi Hand' }), pill('montserrat', S(4) + 341, 417, 72, 23, { fs: 7.6, line: 0.8 }), pill('inter', S(4) + 341, 445, 72, 23, { fs: 7.6, line: 0.8, font: 'Inter' }), t('2026 | namakamu', S(4), 548, U, 8.4, center),

    leaf(5, 'falls', [0.5, 0.32], 1.35), veil(S(5), 0, U, 600, '#0000002E'), k.group(...(['See', 'You'] as const).map((s, i) => t(s, S(5) + 104 + i * 103, 144, 130, 66, { fontFamily: MONT, weight: 800, letterSpacing: -6, effect: 'lift', effectAmount: 60 })), t('In', S(5) + 146, 205, 80, 66, { fontFamily: MONT, weight: 800, letterSpacing: -5, effect: 'lift', effectAmount: 60 }), t('Next\nKonten', S(5) + 199, 210, 130, 26, { fontFamily: MONT, weight: 800, letterSpacing: -1.8, lineHeight: 0.72 })), t('Design by namakamu', S(5) + 184, 270, 160, 10.2, { fontFamily: MONT }),
    cut('lakeman', S(5) - 2, 330, 250, { mood: m, opacity: 0.96 }), cut('climber', S(5) + 148, 346, 254, { mood: m }), cut('beanie', S(5) + 296, 250, 350, { mood: m }), dark(S(5), 470, U, 130, '#00000099'),
  ])
}

// 8. Kenangan: aplikasi galeri, panel profil miring, bingkai postingan, layar streaming
function kenangan(): TemplateDef {
  const GREEN = '#7C8E5C', PINE = '#1F4D43', m = 'film', menu = (x: number, color = W, on = -1, look: 'pill' | 'bold' = 'bold') => nav(['Gallery', 'Memories', 'Journey'], x + 124, 51, 12, { on, gap: 32, font: OPEN, look, color })
  const shot = (s: string, x: number, y: number, w: number, h: number, r = 8, at?: [number, number], zoom = 1) => pic(s, x, y, w, h, { cornerRadius: r, mood: m, at, zoom }), by = (x: number, y: number, color = W) => t(['Archived by ', ['Nama Kamu', { weight: 700, italic: true }]], x, y, 200, 12, { fontFamily: OPEN, letterSpacing: -0.6, color })
  /** Panel profil hijau putih: menu di kiri, kisi foto di kanan. Satuan mengikuti lebar `w`. */
  const profile = (x: number, y: number, w: number, h: number, r: number) => {
    const u = w / 480, list = ['About me', 'Moment', 'Design', 'Photo'], g = (a: number, b: number, c: number, d: number, s: string, at?: [number, number], zoom = 1) => shot(s, x + a * u, y + b * u, c * u, d * u, 12 * u, at, zoom)
    return [
      box(x, y, w, h, '#FDFDFD', r, { name: 'Panel profil' }), ...(w === U ? [box(x, y, 40, h, '#3E4C29'), box(x + U - 40, y, 40, h, GREEN)] : []), box(x + 360 * u, y, 120 * u, h, GREEN, r), pic('emerald', x, y, 157 * u, h, { cornerRadius: r, mood: 'lumut', at: [0.7, 0.8], zoom: 2.5, name: 'Foto samping' }), box(x, y, 157 * u, h, '#3B4B2499', r, { blur: 10 * u }),
      box(x, y + 47 * u, 133 * u, 48 * u, '#33402999', 20 * u), icon('user', x + 12 * u, y + 61 * u, 18 * u, W, 2.2), t(['namakamu', ['\nCreative feed instagram', { scale: 0.62, weight: 400 }]], x + 34 * u, y + 64 * u, 110 * u, 12 * u, { fontFamily: OPEN, weight: 700, lineHeight: 1 }), k.verified(x + 106 * u, y + 64 * u, 11 * u),
      icon('folder', x + 40 * u, y + 212 * u, 52 * u, W, 1), box(x + 35 * u, y + 284 * u, 66 * u, 18 * u, '#333A26', 9 * u), ...list.map((s, i) => t(s, x + 43 * u, y + (289 + i * 31.5) * u, 100 * u, 12 * u, { fontFamily: OPEN, weight: i ? 400 : 700, letterSpacing: -0.4 * u })),
      ...(['user', 'bookmark', 'gear'] as const).flatMap((s, i) => [icon(s, x + 12 * u, y + (495 + i * 29) * u, 18 * u, W, 2, { filled: i === 1 }), t(['Profil', 'Simpan', 'Setelan'][i], x + 38 * u, y + (500 + i * 29) * u, 90 * u, 12 * u, { fontFamily: OPEN, weight: i ? 400 : 700 })]),
      t('My little profile.', x + 200 * u, y + 49 * u, 150 * u, 13 * u, { fontFamily: OPEN, weight: 700, color: PINE, letterSpacing: -0.3 * u, ...right }), button('next', x + 376 * u, y + 47 * u, 15 * u, W, GREEN),
      g(167, 71, 244, 156, 'trio', [0.5, 0.62], 1.7), icon('camera', x + 180 * u, y + 184 * u, 36 * u, W, 1.8), g(167, 238, 113, 168, 'hat'), g(297, 238, 114, 168, 'denim', [0.5, 0.45], 1.3), g(167, 418, 113, 169, 'coat', [0.5, 0.4]), g(297, 420, 114, 168, 'climber', [0.6, 0.4], 1.2),
    ]
  }
  const grid = (n: number) => [veil(S(n), 0, U, 600, W), ...Array.from({ length: 18 }, (_, i) => seg(S(n) + 13 + i * 26.6, 0, S(n) + 13 + i * 26.6, 600, '#0000000A', 0.6, { name: 'Kisi', locked: true })), ...Array.from({ length: 22 }, (_, i) => seg(S(n), 18 + i * 26.6, S(n) + U, 18 + i * 26.6, '#0000000A', 0.6, { name: 'Kisi', locked: true }))]
  const line = (s: 'grid' | 'search' | 'headphones' | 'home', label: string, y: number) => [t(label, S(8) + 20, y + 6, 78, 10.4, { fontFamily: OPEN, ...right }), icon(s, S(8) + 108, y, 22, W, 2)]
  return carousel('ig-kenangan', 'Galeri Kenangan (10 Slide)', 10, [
    back('couple', 0, 0, U, 404, { mood: m, at: [0.5, 0.3] }), dark(0, 180, U, 224, '#0A0F0899'), veil(0, 0, U, 110, fade('#0A0F0899', '#0A0F0800')), back('trail', 0, 404, U, 196, { mood: 'puncak', at: [0.5, 0.3] }), veil(0, 404, U, 196, '#10150DB3', 6), menu(-4, W, 0, 'pill'),
    t(['Four\nYears\nToge', ['th', {}]], 29, 172, 300, 52, { fontFamily: SERIF, italic: true, letterSpacing: -3.6, lineHeight: 0.9 }), t('er', 141, 265.5, 80, 52, { fontFamily: SERIF, italic: true, letterSpacing: -3.6, effect: 'hollow', effectAmount: 6 }), t('MOMEN YANG KAMI SIMPAN', 34, 312, 200, 8.6, { fontFamily: OPEN, letterSpacing: -0.4 }), by(34, 354),
    icon('user', 34, 430, 18, W, 2, { filled: true }), icon('gear', 34, 474, 18, W, 2), k.avatar(pic('denim', 0, 0, 10, 10, { at: [0.5, 0.36], zoom: 2.2 }), 57, 435, 48), t('MOMENTS\nJOURNEY\nMEMORIES\nTYPOGRAPHY', 37, 509, 90, 10, { fontFamily: OPEN, list: 'bullet', lineHeight: 1.72, letterSpacing: -0.3 }), shot('cuddle', 124, 420, 111, 163, 8, [0.6, 0.6]), shot('ferris', 242, 420, 111, 163), shot('denim', 360, 420, 110, 163, 8, [0.5, 0.4]), button('next', 230, 488, 19), button('next', 346, 488, 19),

    back('emerald', S(2), 0, U, 600, { mood: 'lumut', at: [0.7, 0.8], zoom: 1.6 }), veil(S(2), 0, U, 600, '#5E734026', 14), menu(S(2), W, 0), k.avatar(pic('denim', 0, 0, 10, 10, { at: [0.5, 0.36], zoom: 2.2 }), S(2) + 33, 97, 30), t('Remember this.', S(2), 103, U, 25, { fontFamily: 'Libre Caslon Text', weight: 400, letterSpacing: -1.5, ...center }), icon('link', S(2) + 394, 102, 21, W, 1.8), button('search', S(2) + 422, 101, 22),
    shot('trio', S(2) + 19, 138, 441, 248, 26, [0.5, 0.62], 1.4), veil(S(2) + 19, 138, 441, 248, '#00000000'), t([['K', { fontFamily: 'Pinyon Script', scale: 3.2, dy: 0.25 }], 'ita tidak akan berada'], S(2) + 100, 245, 340, 18.6, { fontFamily: 'Libre Caslon Text', letterSpacing: -1 }), t('di masa ini lagi.', S(2) + 181, 264, 220, 18.6, { fontFamily: 'Libre Caslon Text', letterSpacing: -1 }), t('Lakukan yang kamu suka, yang membuatmu merasa hidup.', S(2) + 181, 286, 240, 8, { fontFamily: OPEN, letterSpacing: -0.3 }),
    ring(S(2) + 19, 423, 276, 146, W, 1.4, 12), ...(['cuddle', 'ferris', 'stroll', 'meadow'] as const).map((s, i) => pic(s, S(2) + 20 + [0, 44, 91, 140][i], 424, 80, 144, { cornerRadius: 11, mood: m, stroke: W, strokeWidth: 1.2 })), t('1K+\nView...', S(2) + 249, 485, 60, 11.4, { fontFamily: OPEN }), glass(S(2) + 321, 452, 134, 82, 38, '#6F87514D', { stroke: W, strokeWidth: 1.4 }), icon('share', S(2) + 345, 477, 36, W, 2, { filled: true }), icon('map', S(2) + 388, 476, 40, W, 1.8),

    back('couple', S(3), 0, U * 2, 600, { mood: 'noir', at: [0.5, 0.3] }), veil(S(3), 0, U * 2, 600, '#0B0B0BD1'), icon('home', S(3) + 26, 58, 22, W, 2, { filled: true }), button('right', S(3) + 60, 62, 18, '#FFFFFF00', W, { stroke: W, strokeWidth: 1 }), icon('forward', S(3) + 90, 60, 20, W, 2.4), t('Creative Multiplepost.', S(4) - 200, 63, 400, 25, { fontFamily: OPEN, weight: 700, ...center }), t('Ikuti untuk konten lainnya', S(4) - 200, 88, 400, 9.4, { fontFamily: OPEN, ...center }), search('Search.....', S(4) + 261, 62, 171, 18, { fill: W, color: K, icon: 'left', mic: true, fs: 7.6 }),
    ...tilted(k.profileStats(S(3) + 33, 182, 250, { photo: pic('denim', 0, 0, 10, 10, { at: [0.5, 0.36], zoom: 2.2 }), app: 'Di TikTok', stats: [['964', 'mengikuti'], ['1.658', 'pengikut'], ['141 rb', 'suka']] }), 4), ...tilted(k.profileStats(S(4) + 204, 182, 250, { photo: pic('denim', 0, 0, 10, 10, { at: [0.5, 0.36], zoom: 2.2 }) }), -4),
    k.group(...profile(S(3) + 332, 115, 306, 370, 14)), t('Kreativitas selalu menemukan\ntempat di mana pun.', S(4) - 200, 506, 400, 19, { fontFamily: OPEN, weight: 700, lineHeight: 0.92, letterSpacing: -0.7, ...center }), box(S(4) - 24, 556, 46, 1.2, W), k.tagline('Klurak, Pacet', 'Jawa Timur', S(3) + 29, 533, 9, W), box(S(4) + 257, 532, 178, 27, '#52525B', 9), ...(['mapPin', 'camera', 'chart', 'idea', 'mail'] as const).map((s, i) => icon(s, S(4) + 284 + i * 26.5, 535.5, 20, W, 1.6)),

    veil(S(5), 0, U, 600, W), k.group(...profile(S(5), 0, U, 600, 22)),

    back('trail', S(6), 0, U, 600, { mood: 'portra' }), veil(S(6), 0, U, 600, fade('#FFFFFF8C', '#FFFFFF00', 140)), nav(['Memories', 'Feed', 'Moment'], S(6) + 122, 40, 13, { on: -1, gap: 24, font: OPEN }), k.postFrame(S(6) + 41, 60, 390, { photo: pic('trail', 0, 0, 340, 335, { mood: 'portra', at: [0.5, 0.4] }) }), box(S(6) + 66.4, 108.8, 339.2, 335.4, '#1B241966', 0, { name: 'Lapisan warna', locked: true }), cut('denim', S(6) + 66, 132, 312, { mood: 'portra' }), t('Softness', S(6) + 190, 138, 260, 41, { fontFamily: 'DM Serif Display', italic: true, letterSpacing: -1.4 }), t('Unfolded', S(6) + 208, 173, 200, 31, { fontFamily: 'Pinyon Script' }), by(S(6) + 180, 553), t('Swipe', S(6) + 440, 551, 60, 13, { fontFamily: OPEN, letterSpacing: -0.5 }),

    back('pines', S(7), 0, U, 600, { mood: 'forest' }), box(S(7), 0, 113, 600, '#141C12', 22), box(S(7), 0, 40, 600, '#141C12'), box(S(7) + 42, 77, 32, 153, GREEN, 16), vert([['Multiple', { weight: 700 }], 'post'], S(7) + 50, 219, 140, 20, { fontFamily: 'Libre Caslon Text', italic: true, letterSpacing: -0.6 }), vert('12/26', S(7) + 52, 278, 60, 12.6, { fontFamily: OPEN }), search('@namakamu._', S(7) + 106, 44, 198, 27, { icon: 'left', mic: true, fs: 11, fill: '#3B5E8C80', stroke: W, line: 1.2 }), k.verified(S(7) + 226, 50, 14), t('Des. 2026', S(7) + 366, 55, 80, 12.6, { fontFamily: OPEN }),
    t([['H', { fontFamily: 'Pinyon Script', scale: 2.6, weight: 400, dy: 0.12 }], 'eal\n', ['   & ', { fontFamily: 'Pinyon Script', weight: 400 }], 'explore.'], S(7) + 200, 268, 180, 25, { fontFamily: 'DM Serif Display', italic: true, lineHeight: 0.84 }), box(S(7) - 49, 436, 299, 85, '#6C8866', 24), t([['S', { fontFamily: 'Pinyon Script', scale: 3.2, dy: 0.1 }], 'etiap'], S(7) - 78, 451, 240, 31, { fontFamily: 'DM Serif Display', italic: true }), t(['kesulitan adalah ', bold('kesempatan'), '\nuntuk ', bold('menjadi'), ' lebih kuat.'], S(7) - 30, 486, 210, 13.4, { fontFamily: OPEN, lineHeight: 1.03, letterSpacing: -0.6 }), icon('camera', S(7) + 85, 396, 78, W, 1.8), t(['Friday blessed\n\nDaily\n', bold('Moment'), '\nMemories'], S(7) + 186, 464, 60, 7, { fontFamily: OPEN, lineHeight: 1.25 }), t([bold('Slow'), ' but ', bold('sure')], S(7) + 330, 551, 120, 13.4, { fontFamily: OPEN, letterSpacing: -0.6 }),

    back('trail', S(8), 0, U, 600, { mood: 'lumut', at: [0.6, 0.6], zoom: 1.5 }), veil(S(8), 0, U, 600, '#20281A40', 12), back('pines', S(8), 0, 170, 600, { mood: 'puncak' }), veil(S(8), 0, 170, 600, '#000000A6'), nav(['HOME', 'IMAGE', 'VIDEO', 'ABOUT'], S(8) + 13, 46, 7, { on: 0, gap: 11, font: OPEN }), box(S(8) + 13, 58, 144, 2.6, W), box(S(8) + 49, 58, 48, 2.6, RED), t('CRAVTO', S(8) + 384, 47, 80, 15, { fontFamily: 'Bebas Neue', color: RED, letterSpacing: 0.6 }),
    pic('emerald', S(8) + 80, 105, 270, 207, { cornerRadius: 8, stroke: W, strokeWidth: 1.6, mood: 'lumut', at: [0.5, 0.8] }), cut('denim', S(8) + 112, 82, 229.6, { mood: 'portra', until: 0.62 }), line('grid', 'app', 337), line('search', 'Search', 382), line('headphones', 'music', 429), line('home', 'Home', 478),
    search('Klurak, Pacet', S(8) + 268, 322, 112, 17, { align: 'center', fs: 9 }), icon('search', S(8) + 390, 322, 20, W, 2), t('A Quiet View', S(8) + 267, 351, 200, 24, { fontFamily: OPEN, weight: 700, letterSpacing: -1.6, effect: 'lift', effectAmount: 30 }), t('Pemandangan yang tenang, lagu yang\nakrab, dan tiba-tiba semuanya kembali.\n\nDi dalam hening, musik menjadi\nkenangan yang memutar lagi tempat\ndan rasa yang kita kira sudah hilang.', S(8) + 267, 386, 200, 9.4, { fontFamily: OPEN, lineHeight: 1.42 }), t(['COMING ', ['SOON', { color: RED }]], S(8) + 100, 514, 280, 14.6, { fontFamily: OPEN, weight: 700, letterSpacing: -0.8, ...center }), t('Sebuah dokumenter kecil oleh Nama Kamu.\nKadang satu lagu menyimpan kenangan yang\ntidak pernah kita rencanakan.', S(8) + 100, 533, 280, 6.8, { fontFamily: OPEN, weight: 600, lineHeight: 1.35, ...center }),

    grid(9), search('Search...', S(9) + 46, 47, 121, 18, { color: PINE, stroke: PINE, fs: 9, line: 1.6 }),
    pic('cuddle', S(9) + 48, 81, 384, 365, { cornerRadius: 24, mood: 'portra', at: [0.6, 0.6] }), box(S(9) + 406.7, -3.7, 140, 100, W, 22, { rotation: 45, name: 'Potongan sudut' }), ...['MEMORIES', 'EXIT'].flatMap((s, i) => [box(S(9) + 366, 31 + i * 21, 66, 16, PINE, 8), t(s, S(9) + 371, 36 + i * 21, 50, 7.6, { fontFamily: OPEN }), icon('corner', S(9) + 416, 34 + i * 21, 10, W, 2.4)]), box(S(9) + 350, 344, 90, 110, '#FDFDFD', 22, { name: 'Potongan sudut' }), k.weather(S(9) + 360, 81, 82), icon('sliders', S(9) + 70, 105, 26, W, 1.8),
    box(S(9) + 52, 304, 62, 178, PINE, 8, { name: 'Pemutar tegak' }), box(S(9) + 56, 427, 54, 51, W, 8), seg(S(9) + 70, 312, S(9) + 70, 420, '#7FB5A8', 0.8), oval(S(9) + 67.5, 392, 5, '#FFFFFF'), vert('01:10', S(9) + 76, 420, 30, 6, {}), vert('04:10', S(9) + 76, 328, 30, 6, {}), ...[338, 363, 389].map((y) => makeShape('triangle', { name: 'Tombol musik', x: S(9) + 90, y, width: 10, height: 9, fill: k.solid(W) })),
    k.swatches(S(9) + 360, 372, 68), t('2026', S(9) + 363, 403, 90, 29, { fontFamily: OPEN, weight: 700, color: PINE, letterSpacing: -1.6 }), t('Semoga lebih baik\nke depannya.', S(9) + 360, 432, 100, 9.4, { fontFamily: OPEN, color: PINE }), t('Call Name.', S(9) + 147, 461, 80, 8, { fontFamily: OPEN, italic: true, color: PINE }), t('Nama Kamu', S(9) + 144, 472, 120, 13, { fontFamily: OPEN, italic: true, color: PINE }), box(S(9) + 247, 480, 185, 1, PINE), t('Typography.', S(9) + 48, 503, 200, 29, { fontFamily: OPEN, weight: 700, color: PINE, letterSpacing: -1.4 }), ...(['plus', 'gear', 'grid', 'photos'] as const).map((s, i) => icon(s, S(9) + 247 + i * 29.5, 509, 22, PINE, 2.2)), k.avatar(pic('denim', 0, 0, 10, 10, { at: [0.5, 0.36], zoom: 2.2 }), S(9) + 387, 492, 45, GREEN), t('Tempel font, tempel elemen,\ntetapi hatinya senang.', S(9) + 53, 542, 180, 9.4, { fontFamily: OPEN, color: PINE }),

    grid(10), menu(S(10), '#6B5B3E'), t('Yang mau samaan\nlangsung DM saja.', S(10), 276, U, 27, { fontFamily: 'DM Serif Display', italic: true, color: GREEN, lineHeight: 1, ...center }), t(['Archived by ', ['Nama Kamu', { weight: 700, italic: true }]], S(10), 541, U, 11.4, { fontFamily: OPEN, letterSpacing: -0.5, color: '#6B5B3E', ...center }),
  ])
}

// 9. Panel melayang: kartu UI miring di samping subjek, sebelum dan sesudah grading
function panel(): TemplateDef {
  const LIME = '#D9DE3C', cap = { fontFamily: 'Inter' }
  /** Aplikasi mini: bilah gelap di kiri, catatan di tengah, foto di kanan. `w` = lebarnya. */
  const app = (x: number, y: number, w: number, deg: number, tail: boolean) => {
    const u = w / 250, menu = ['Capture', 'More About', 'Draft', 'Inspiration']
    return tilted(k.group(
      box(x, y, 250 * u, 262 * u, '#F7F7F7', 15 * u, { name: 'Panel aplikasi' }), box(x, y, 90 * u, 262 * u, '#55564FF2', 15 * u), box(x + 74 * u, y, 16 * u, 262 * u, '#F7F7F7', 14 * u),
      k.avatar(pic('lakeman', 0, 0, 10, 10, { at: [0.52, 0.48], zoom: 3 }), x + 9 * u, y + 20 * u, 14 * u), t([bold('namakamu'), ['\nUI/UX kreatif', { scale: 0.55 }]], x + 26 * u, y + 23 * u, 60 * u, 7.4 * u, cap), box(x + 5 * u, y + 94 * u, 66 * u, 17 * u, '#1177D6', 8 * u), icon('folder', x + 12 * u, y + 97 * u, 11 * u, W, 1.5, { filled: true }), ...menu.map((s, i) => t(s, x + (i === 2 ? 8 : 0) * u, y + (64 + i * 18.5) * u, 76 * u, 7.2 * u, { ...cap, ...center })), icon('gear', x + 10 * u, y + 237 * u, 13 * u, W, 2), t('Settings', x + 30 * u, y + 241 * u, 50 * u, 7 * u, cap),
      pill('←  Back to home', x + 84 * u, y + 15 * u, 55 * u, 15 * u, { color: K, stroke: K, line: 0.6 * u, fs: 5.8 * u, font: 'Inter' }), t('A journey', x + 82 * u, y + 79 * u, 80 * u, 14 * u, { ...cap, color: K, letterSpacing: -0.8 * u }), t('To learn about\nNature.', x + 82 * u, y + 98 * u, 80 * u, 9 * u, { ...cap, color: K, lineHeight: 1.05, letterSpacing: -0.3 * u }), t('Perjalanan panjang\nuntuk menemukan tempat\neksotis di negeri sendiri.\n\nBukan sekadar jalan-jalan,\ntetapi catatan kecil tentang\nhal yang patut dijaga.', x + 82 * u, y + 130 * u, 66 * u, 4.7 * u, { ...cap, color: K, lineHeight: 1.2 }), button('corner', x + 86 * u, y + 237 * u, 13 * u, '#FFFFFF00', K, { stroke: K, strokeWidth: 0.7 * u }), pill('Coba', x + 103 * u, y + 236 * u, 34 * u, 15 * u, { color: K, stroke: K, line: 0.7 * u, fs: 5.4 * u, font: 'Inter' }),
      pic('ridge', x + 154 * u, y + 6 * u, 92 * u, 112 * u, { cornerRadius: 8 * u, at: [0.5, 0.5], zoom: 1.2 }), t("YOU'RE NOT\nJUST A DESIGNER.\nYOU'RE A STORY.", x + 161 * u, y + 15 * u, 80 * u, 7.4 * u, { ...cap, weight: 800, lineHeight: 1.02, letterSpacing: -0.4 * u }), ...(['rest', 'turquoise', 'dusk', 'moss'] as const).map((s, i) => pic(s, x + (144 + (i % 2) * 53) * u, y + (126 + Math.floor(i / 2) * 60) * u, 48 * u, 54 * u, { cornerRadius: 8 * u })),
      ...(tail ? [box(x + 140 * u, y + 200 * u, 108 * u, 50 * u, fade('#F7F7F700', '#F7F7F7'))] : []),
    ), deg)
  }
  const mark = (x: number, y: number, c = W) => k.brandMark(x, y, 49, c), mood = 'air-terjun'
  const hero = (n: number, graded: boolean) => { const p = graded ? { mood } : {}; return [back('falls', S(n), 0, U, 600, { at: [0.5, 0.3], zoom: 1.45, ...p }), veil(S(n), 0, U, 300, fade('#0B1210A6', '#0B121000')), cut('lakeman', S(n) + 174, 214, 400, p)] }
  return carousel('ig-panel', 'Panel Melayang (5 Slide)', 5, [
    hero(1, true), dark(0, 440, U, 160, '#000000BF'), search('Mau bersantai? Cari tempat terbaik', 35, 48, 252, 28, { fill: '#DDE6E24D', stroke: '#FFFFFF00', blur: 10, fs: 8.8, font: 'Inter' }), box(234, 55, 44, 14, '#18181B', 7), t('Cari', 234, 59.5, 44, 5.8, { ...cap, ...center }), t('Sign Up', 372, 58.5, 60, 10, { ...cap, weight: 600 }), button('user', 415, 48, 27, '#FFFFFF40', '#27272A'),
    t([bold('Activity')], 322, 124, 100, 18, { ...cap, weight: 700, letterSpacing: -1.1 }), box(386, 126, 35, 11, LIME, 6), t('+++', 386, 128, 35, 8, { color: W, weight: 700, ...center }), t([['On ', { fontFamily: 'Playfair Display', italic: true, weight: 400 }], bold('Weekend')], 330, 141, 120, 18, { ...cap, letterSpacing: -1.1 }), button('close', 376, 174, 16, '#FFFFFF4D', W),
    app(66, 200, 131, 4, false), ...tilted(k.group(glass(296, 200, 84, 104, 8, '#7E8A74A6', { strokeWidth: 0 }), pic('moss', 299, 203, 78, 42, { cornerRadius: 6 }), t('Tumpak Sewu', 299, 252, 60, 7.4, cap), box(354, 251, 23, 7, '#27272A', 4), t('Dua air terjun besar dalam satu lembah, dengan jalur turun yang menantang tetapi sepadan.', 299, 264, 76, 4, { ...cap, lineHeight: 1.3 }), t('namakamu', 299, 294, 40, 4, { ...cap, weight: 700 })), -5),
    ...tilted(k.toolBar(68, 340, 127), -3), t([bold('Kapas Biru')], 288, 327, 120, 17.5, { ...cap, letterSpacing: -0.8 }), glass(282, 345, 124, 19, 9, '#7C9A6AB3', { strokeWidth: 0 }), t('Lumajang, Jawa Timur', 293, 351.5, 90, 8.4, cap), button('mapPin', 389, 348, 13), k.rangeCard(35, 408, 182), k.pager(267, 463, 178),
    t('Mencoba gaya yang berbeda dari biasanya,\nmemadukan tipografi dengan tampilan aplikasi', 34, 547, 260, 9.2, { ...cap, lineHeight: 1.08 }), mark(366, 545),

    veil(S(2), 0, U, 600, '#E9E9E9'), t(['The best ', ['work', { fontFamily: 'Playfair Display', italic: true, weight: 400, scale: 1.1 }]], S(2) + 33, 47, 220, 21, { ...cap, weight: 700, color: K, letterSpacing: -0.9 }), icon('globe', S(2) + 194, 48, 15, '#71717A', 1.2), t('Is your', S(2) + 58, 70, 100, 15.6, { ...cap, color: K }), t('Own work', S(2) + 115, 69, 130, 20.5, { ...cap, weight: 700, color: K, letterSpacing: -0.9 }), { ...seg(S(2) + 168, 90, S(2) + 208, 90, K, 2.4), name: 'Garis bawah' }, ring(S(2) + 330, 51, 114, 18, K, 0.8), t('Try UI / UX', S(2) + 330, 57, 94, 8, { ...cap, color: K, ...center }), button('corner', S(2) + 426, 54, 13, '#52525B', W),
    t('Memperkenalkan\nsebuah karya fiksi\natau rekayasa, yang\nmemadukan antara\ntipografi dan UI', S(2) + 33, 155, 130, 11.2, { ...cap, color: K, lineHeight: 0.94 }), oval(S(2) + 76, 215, 5, '#27272A'), seg(S(2) + 78.5, 217, S(2) + 78.5, 258, '#52525B', 1), seg(S(2) + 78, 258, S(2) + 136, 258, '#52525B', 1), oval(S(2) + 134, 255.5, 5, '#27272A'),
    makeShape('ellipse', { name: 'Bayangan panel', x: S(2) + 110, y: 455, width: 250, height: 50, fill: k.solid('#00000073'), shadow: { color: '#00000099', blur: 40, x: 0, y: 12 }, opacity: 0.55 }), veil(S(2) + 50, 430, 380, 110, '#E9E9E900', 14), app(S(2) + 159, 183, 250, 5, true), ...tilted(k.toolBar(S(2) + 16, 440, 227), 4), makeShape('cursor', { name: 'Panah geser', x: S(2) + 435, y: 286, width: 18, height: 27, fill: k.solid(K), cornerRadius: 1 }), mark(S(2) + 26, 547, K), t('Nama Design', S(2) + 162, 546, 190, 21, { ...cap, weight: 800, color: K, letterSpacing: -1 }), icon('corner', S(2) + 322, 546, 14, K, 2.4),

    hero(3, false), t([bold('Before ↗\ncolor grading')], S(3) + 48, 84, 180, 14, { ...cap, lineHeight: 1.2, letterSpacing: -0.4 }), t('Swipe to the result', S(3) + 290, 295, 140, 12, { ...cap, weight: 600 }), makeShape('cursor', { name: 'Panah geser', x: S(3) + 435, y: 286, width: 18, height: 27, fill: k.solid(W), cornerRadius: 1 }), hero(4, true),

    back('falls', S(5), 0, U, 600, { mood, at: [0.5, 0.5] }), veil(S(5), 0, U, 600, '#6B7F6B33', 22), t('CREATIVE\nMULTIPLEPOST', S(5) + 64, 124, 120, 10, { fontFamily: MONT, weight: 700, letterSpacing: -0.5, lineHeight: 1 }), k.ellipseTag('Sharing Inspiration', S(5) + 179, 119, 122), t('Thanks', S(5) + 140, 250, 260, 74, { fontFamily: 'Great Vibes' }), t('You', S(5) + 130, 310, 160, 66, { fontFamily: 'Great Vibes' }), t('Save this for ↗\nyour next project', S(5) + 256, 317, 130, 11, { ...cap, lineHeight: 1.05 }), t('JULY', S(5) + 67, 296, 60, 9.6, cap), t('2026', S(5) + 384, 296, 60, 9.6, cap), t('Creative feed', S(5) + 74, 469, 100, 10.2, cap), mark(S(5) + 215, 464), t(['Designed\nby ', bold('namakamu')], S(5) + 343, 457, 110, 10.2, { ...cap, lineHeight: 1.15 }),
  ])
}

// 10. Cerita berdua: jendela, pengingat, balon kata, pemutar musik, kartu kirim foto
function berdua(): TemplateDef {
  const m = 'romantis', song = () => pic('cuddle', 0, 0, 10, 10, { at: [0.6, 0.45], zoom: 1.6 })
  return carousel('ig-berdua', 'Cerita Berdua (5 Slide)', 5, [
    back('couple', 0, 0, U, 300, { mood: m, at: [0.5, 0.2] }), back('cuddle', 0, 300, U, 300, { mood: m, at: [0.5, 0.62] }), k.windowCard(120, 240, 240, 143, 'The Reality of Building\na Life Together\nwith Pasanganku', 18.2), cut('cuddle', 152, 366, 234, { mood: m }),
    back('cafe', S(2), 0, U, 600, { mood: m, at: [0.5, 0.75], zoom: 1.5 }), k.alertCard(S(2) + 136, 124, 317, { title: 'Reminder', ok: 'Okay' }), cut('denim', S(2) + 50, 232, 380, { mood: m }),
    back('moss', S(3), 0, U, 350, { mood: m, at: [0.5, 0.5] }), pic('emerald', S(3), 350, 320, 250, { mood: m, at: [0.6, 0.8] }), pic('ferris', S(3) + 320, 350, 320, 250, { mood: m, at: [0.5, 0.7] }), k.player(S(3) + 35, 157, 158, { photo: song() }), cut('hat', S(3) + 232, 84, 266, { mood: m }), k.speech(S(3) + 60, 102, 304, 68, 'Hubungan itu mirip lagu favorit', '🤭', { side: 'R', fs: 18 }), cut('denim', S(3) + 104, 408, 192, { mood: m }),
    back('cafe', S(4), 0, U, 350, { mood: m, at: [0.5, 0.2] }), pic('ferris', S(4), 350, 160, 250, { mood: m, at: [0.8, 0.7] }), pic('hills', S(4) + 160, 350, 320, 250, { mood: m, at: [0.5, 0.7] }), cut('couple', S(4) - 12, 34, 316, { mood: m }), k.quoteCard(S(4) + 190, 52, 174, 170, 'Bukan berarti kami\ntidak pernah\nberbeda, kami hanya\nselalu kembali.', { photo: song() }), k.quoteCard(S(4) + 309, 235, 152, 242, 'Jangan tidur\nsebelum berbaikan.\nCapek boleh, pergi\njangan. Kalau hari ini\nberat, besok kita\ncoba lagi, pelan-pelan,\nberdua.', { photo: song(), fs: 13 }), cut('seaside', S(4) + 262, 420, 180, { mood: m }),
    back('emerald', S(5), 0, U, 300, { mood: m }), back('moss', S(5), 300, U, 300, { mood: m }), k.shareCard(S(5) + 157, 7, 172, { photo: pic('emerald', 0, 0, 170, 160, { mood: m }) }), cut('coat', S(5) + 172, 84, 216), k.speech(S(5) + 14, 79, 200, 58, ['Bukan soal menghindari masalah,\ntetapi melewatinya bersama lewat\n', bold('obrolan yang jujur'), '.'], '😊', { fs: 11.4 }),
    k.shareCard(S(5) + 234, 320, 172, { photo: pic('moss', 0, 0, 170, 160, { mood: m }) }), cut('denim', S(5) + 258, 394, 206, { mood: m }), k.speech(S(5) + 32, 440, 218, 60, 'Momen biasa jadi luar biasa\nkarena dijalani bersama orang\nyang tepat', '😁', { fs: 11.4, up: true }),
  ])
}

export const instagramTemplates = (): TemplateDef[] => [savana(), sindoro(), papandayan(), danau(), kebun(), resep(), kaca(), kenangan(), panel(), berdua()]
