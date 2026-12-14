import type { GradeParams } from './engines/colorGrading/types'

export type Fill =
  | { kind: 'solid'; color: string }
  | { kind: 'linear'; from: string; to: string; angle: number }

export interface Shadow { color: string; blur: number; x: number; y: number }

/** Posisi x,y = sudut kiri-atas kotak objek; rotasi (derajat) berporos di titik itu, sama dengan Konva. */
interface Base {
  id: string
  name: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  locked: boolean
  hidden: boolean
  groupId?: string
  shadow?: Shadow
  /** Panel miring seperti tampilan 3D: sisi kanan turun (+) atau naik (-), dalam derajat, berporos di tengah */
  tilt?: number
}

export const TEXT_EFFECTS = ['none', 'shadow', 'lift', 'glow', 'neon', 'hollow', 'outline', 'splice', 'extrude', 'echo', 'glitch', 'background'] as const
export type TextEffect = (typeof TEXT_EFFECTS)[number]

/** Gaya sebagian huruf, `from` sampai sebelum `to`. Yang kosong mengikuti gaya teksnya. */
export interface TextSpan {
  from: number
  to: number
  fontFamily?: string
  weight?: number
  italic?: boolean
  color?: string
  /** Ukuran terhadap huruf dasarnya, 1 = sama */
  scale?: number
  /** Naik (negatif) atau turun, dalam em */
  dy?: number
}
export const WARPS = ['arch', 'wave', 'flag', 'bulge', 'rise', 'side'] as const
export type WarpKind = (typeof WARPS)[number]

export interface TextObj extends Base {
  type: 'text'
  text: string
  fontFamily: string
  fontSize: number
  bold: boolean
  italic: boolean
  underline: boolean
  strike: boolean
  color: string
  align: 'left' | 'center' | 'right' | 'justify'
  list: 'none' | 'bullet' | 'number'
  letterSpacing: number
  lineHeight: number
  effect: TextEffect
  effectColor: string
  /** 0..100 */
  effectAmount: number
  /** -100..100; 0 = lurus */
  curve: number
  /** Ketebalan 100..1000; kosong = ikut `bold` */
  weight?: number
  spans?: TextSpan[]
  /** Isi huruf bergradasi; `color` tetap dipakai sebagai warna cadangan */
  fill?: Fill
  /** Huruf acak-acakan 0..100: tiap huruf beda miring, ukuran, dan tinggi */
  jitter?: number
  /** Tepi kasar seperti cetakan atau kuas, 0..100 */
  rough?: number
  /** Kemiringan mendatar dalam derajat */
  skew?: number
  warp?: { kind: WarpKind; /** -100..100 */ amount: number }
}

export const SHAPES = ['rect', 'ellipse', 'triangle', 'diamond', 'pentagon', 'hexagon', 'star', 'burst', 'heart', 'arch', 'bubble', 'chatL', 'chatR', 'arrow', 'plus', 'blob', 'speech', 'cursor'] as const
export type ShapeKind = (typeof SHAPES)[number]

export interface ShapeObj extends Base {
  type: 'shape'
  shape: ShapeKind
  fill: Fill
  stroke: string
  strokeWidth: number
  cornerRadius: number
  /** Efek kaca: buramkan semua yang ada di belakang bentuk, dalam px halaman */
  blur?: number
}

export interface LineObj extends Base {
  type: 'line'
  stroke: string
  strokeWidth: number
  dash: 'solid' | 'dashed' | 'dotted'
  startArrow: boolean
  endArrow: boolean
}

export interface IconObj extends Base {
  type: 'icon'
  /** Data path SVG pada viewBox 24x24 */
  d: string
  color: string
  strokeWidth: number
  filled: boolean
}

export interface DrawObj extends Base {
  type: 'draw'
  /** x,y berurutan pada ruang baseW x baseH */
  points: number[]
  baseW: number
  baseH: number
  stroke: string
  strokeWidth: number
}

/** Potongan foto yang terlihat, pecahan 0..1 dari ukuran asli */
export interface Crop { x: number; y: number; w: number; h: number }
export type Mask = 'none' | 'ellipse' | 'rounded' | 'arch' | 'polaroid' | 'heart' | 'hexagon' | 'star'

export interface ImageObj extends Base {
  type: 'image'
  /** "asset:<id>" atau URL; null = frame kosong. Tidak pernah ditimpa hasil olahan. */
  originalSrc: string | null
  naturalW: number
  naturalH: number
  crop: Crop
  flipX: boolean
  flipY: boolean
  mask: Mask
  isFrame: boolean
  /** Nomor slot pada frame kosong; `dark` = placeholder gelap untuk template berteks terang, `at` = letak ikonnya (pecahan) bila tengahnya tertutup elemen lain */
  slot?: { n: number; dark?: boolean; at?: [number, number] }
  cornerRadius: number
  stroke: string
  strokeWidth: number
  /** Grading non-destruktif: hasilnya selalu dihitung ulang dari originalSrc */
  gradeParams: GradeParams | null
  /** Foto PNG yang kanal alfanya memotong foto ini (subjek di depan teks) */
  maskSrc?: string
  /** Peta jarak fotonya (terang = dekat) untuk bokeh kamera */
  depthSrc?: string
  /** Id foto induk: posisi, crop, dan grading selalu disamakan dengan induknya (lihat engine/follow.ts) */
  followId?: string
}

export type DesignObject = TextObj | ShapeObj | LineObj | IconObj | DrawObj | ImageObj

export interface Page {
  id: string
  name: string
  /** Ukuran sendiri; kosong = ikut ukuran dokumen */
  width?: number
  height?: number
  /** Halaman panorama: lebar satu slide. width selalu kelipatannya. */
  slideW?: number
  /** null = transparan */
  background: Fill | null
  objects: DesignObject[]
}

export interface DesignDoc {
  version: 1
  id: string
  name: string
  width: number
  height: number
  pages: Page[]
  updatedAt: number
}

export interface AssetRecord {
  id: string
  name: string
  /** 'mask' = potongan subjek buatan mesin; 'depth' = peta jarak; keduanya tidak tampil di Unggahan */
  kind: 'image' | 'logo' | 'mask' | 'font' | 'depth'
  width: number
  height: number
  blob: Blob
  addedAt: number
}

export interface BrandKit {
  colors: string[]
  headingFont: string
  bodyFont: string
}

/** Skema template: sama dengan dokumen, tanpa identitas proyek. */
export interface TemplateDef {
  id: string
  name: string
  category: string
  width: number
  height: number
  pages: Page[]
  custom?: boolean
}
