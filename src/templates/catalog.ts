import type { DesignObject } from '../types'
import { BLUE, calendar, chatBubble, cup, dashedArrow, loopArrow, markerOval, markerUnderline, noInternet, pin, RED, runner, smiley, WHITE, YELLOW } from './stickers'
import * as k from './kit'

// Elemen siap pakai berukuran dasar `u`: dipakai panel Elemen dan alat MCP (design_edit kit).
/** Stiker seukuran u; warnanya putih seperti di template, kecuali yang memang berwarna. */
export const STICKERS: [string, (u: number) => DesignObject[]][] = [
  ['Gelembung chat putih', (u) => chatBubble('Tulis pesan', 0, 0, u * 1.5, u * 0.16, 'L', WHITE, '#0A0A0A')], ['Gelembung chat biru', (u) => chatBubble('Tulis balasan', 0, 0, u * 1.5, u * 0.16, 'R', BLUE, WHITE)],
  ['Kalender kaca', (u) => { const d = new Date(); return calendar(0, 0, u * 1.5, d.getFullYear(), d.getMonth(), d.getDate()) }], ['Dino No Internet', (u) => noInternet(0, 0, u * 0.8)],
  ['Oval sorotan', (u) => [markerOval(0, 0, u * 1.4, u * 0.6, YELLOW, u * 0.035)]], ['Garis bawah coretan', (u) => [markerUnderline(0, 0, u * 1.4, RED, u * 0.035)]],
  ['Panah putus-putus', (u) => [dashedArrow(0, 0, u)]], ['Panah melingkar', (u) => [loopArrow(0, 0, u)]], ['Figur berlari', (u) => [runner(0, 0, u)]], ['Wajah tersenyum', (u) => [smiley(0, 0, u * 0.8)]], ['Sketsa cangkir', (u) => [cup(0, 0, u)]], ['Pin lokasi', (u) => [pin(0, 0, u * 0.5)]],
]
/** Kartu bergaya antarmuka ponsel dan peramban; foto di dalamnya frame kosong yang siap diisi. */
export const CARDS: [string, (u: number) => DesignObject[]][] = [
  ['Jendela teks', (u) => k.windowCard(0, 0, u * 1.6, u * 0.95)], ['Kartu pengingat', (u) => k.alertCard(0, 0, u * 2)], ['Kartu bagikan foto', (u) => k.shareCard(0, 0, u * 1.2)], ['Pemutar musik', (u) => k.player(0, 0, u * 1.1)],
  ['Kartu kutipan', (u) => k.quoteCard(0, 0, u * 1.3, u * 1.3, 'Tulis kalimat\nyang paling\nkamu ingat.')], ['Balon kata', (u) => k.speech(0, 0, u * 1.9, u * 0.5, 'Tulis isi hatimu di sini')], ['Notifikasi kaca', (u) => k.notification(0, 0, u * 2.2, 'Waktu terbaik itu bukan soal momen,\ntapi soal keberanian memulai.')], ['Widget jam', (u) => k.clockCard(0, 0, u * 1.6)],
  ['Jam analog', (u) => k.analog(0, 0, u * 0.7, 10, 8)], ['Widget baterai', (u) => k.battery(0, 0, u * 0.8, 68)], ['Widget cuaca', (u) => k.weather(0, 0, u * 0.7, '20', k.SKY)], ['Kartu rentang', (u) => k.rangeCard(0, 0, u * 1.8)],
  ['Kartu profil', (u) => k.profileStats(0, 0, u * 1.8)], ['Chip profil', (u) => k.profileChip(0, 0, u * 1.2)], ['Bingkai postingan', (u) => k.postFrame(0, 0, u * 1.8)], ['Foto profil bulat', (u) => [k.avatar(undefined, 0, 0, u * 0.6)]],
  ['Kolom pencarian', (u) => k.search('Cari tempat', 0, 0, u * 1.6, u * 0.24, { fill: '#FFFFFF', color: k.K })], ['Bilah peramban', (u) => k.browserBar('Judul halaman', 0, 0, u * 2.2)], ['Bilah gaya', (u) => k.toolBar(0, 0, u * 1.6)], ['Nomor halaman', (u) => k.pager(0, 0, u * 1.5)],
]
/** Navigasi, label, dan lambang. */
export const DECOR: [string, (u: number) => DesignObject[]][] = [
  ['Menu teks', (u) => k.nav(['Feed', 'Reels', 'Journey'], 0, 0, u * 0.1)], ['Menu dengan pil', (u) => k.nav(['Feed', 'Reels', 'Live'], 0, 0, u * 0.1, { look: 'pill' })], ['Menu bergaris', (u) => k.nav(['FEED', 'REELS', 'LIVE'], 0, 0, u * 0.09, { look: 'line', italic: true, font: 'Montserrat' })], ['Label pil', (u) => k.pill('JAWA TENGAH', 0, 0, u, u * 0.2)],
  ['Tanggal', (u) => k.dateChip('04', 'JULI', 0, 0, u * 0.26)], ['Label elips', (u) => k.ellipseTag('Sharing Inspiration', 0, 0, u * 1.2)], ['Garis keterangan', (u) => k.tagline('VISUAL JOURNEY', 'NAMA TEMPAT', 0, 0, u * 0.1)], ['Kaki halaman', (u) => k.footer(0, 0, u * 2)],
  ['Tombol panah', (u) => k.button('next', 0, 0, u * 0.25)], ['Geser dengan jari', (u) => k.swipeHand(0, 0, u * 0.4)], ['Panah lengkung', (u) => [k.curveArrow(0, 0, u * 0.6)]], ['Tab samping', (u) => k.sideTab('Geser lanjut', 0, 0, u * 0.25, u * 2)],
  ['Garis gunung', (u) => [k.mountain(0, 0, u)]], ['Puncak gunung', (u) => [k.peaks(0, 0, u * 0.6)]], ['Kilau', (u) => [k.sparkle(0, 0, u * 0.3)]], ['Asterisk', (u) => [k.asterisk(0, 0, u * 0.3)]],
  ['Tanda kutip', (u) => [k.quoteMark(0, 0, u * 0.3)]], ['Centang biru', (u) => k.verified(0, 0, u * 0.25)], ['Lambang nama', (u) => k.brandMark(0, 0, u * 0.6)], ['Contoh warna', (u) => k.swatches(0, 0, u)],
]
