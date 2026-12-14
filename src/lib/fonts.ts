import type { AssetRecord } from '../types'

/** Pilihan utama di daftar font; seluruh katalog Google Fonts ada di fontData.json. */
export const FONT_GROUPS: Record<string, string[]> = {
  Sans: ['Inter', 'Inter Tight', 'Plus Jakarta Sans', 'Poppins', 'Montserrat', 'DM Sans', 'Manrope', 'Outfit', 'Sora', 'Space Grotesk', 'Work Sans', 'Raleway', 'Lato', 'Open Sans', 'Roboto', 'Nunito', 'Rubik', 'Urbanist', 'Lexend', 'Figtree', 'Archivo', 'Syne', 'Josefin Sans', 'Quicksand', 'Barlow', 'Karla', 'Bricolage Grotesque', 'Hanken Grotesk', 'Instrument Sans', 'Onest'],
  Serif: ['Playfair Display', 'Cormorant Garamond', 'DM Serif Display', 'Lora', 'Merriweather', 'EB Garamond', 'Libre Baskerville', 'Libre Caslon Text', 'Newsreader', 'Fraunces', 'Bodoni Moda', 'Cinzel', 'Cinzel Decorative', 'Marcellus', 'Instrument Serif', 'Prata', 'Gilda Display', 'Crimson Text', 'Spectral', 'Italiana', 'Gloock', 'Young Serif'],
  Display: ['Anton', 'Bebas Neue', 'Oswald', 'Archivo Black', 'Abril Fatface', 'Alfa Slab One', 'Unbounded', 'Righteous', 'Monoton', 'Bungee', 'Staatliches', 'Big Shoulders Display', 'Teko', 'Fjalla One', 'Carter One', 'Luckiest Guy', 'Bangers', 'Limelight', 'Rubik Mono One', 'Titan One', 'Dela Gothic One', 'Climate Crisis', 'Smokum', 'Emilys Candy', 'Chango'],
  Script: ['Great Vibes', 'Dancing Script', 'Pacifico', 'Allura', 'Sacramento', 'Caveat', 'Caveat Brush', 'Shantell Sans', 'Satisfy', 'Parisienne', 'Kaushan Script', 'Lobster', 'Permanent Marker', 'Shadows Into Light', 'Homemade Apple', 'Yellowtail', 'Pinyon Script', 'Mr Dafoe', 'Mrs Saint Delafield', 'Oleo Script Swash Caps', 'Playball', 'Rock Salt', 'Reenie Beanie', 'Nothing You Could Do', 'Covered By Your Grace', 'Lavishly Yours', 'Monsieur La Doulaise', 'Square Peg', 'Knewave'],
  Mono: ['Space Mono', 'JetBrains Mono', 'IBM Plex Mono', 'DM Mono', 'Courier Prime'],
}

/** Ketebalan yang ada: rentang (font variabel) atau daftar; `italic` = daftar ketebalan miringnya, true = sama dengan yang tegak. */
export interface FontMeta { range?: [number, number]; list?: number[]; italic?: true | number[] }
const digits = (s: string) => s.split(',').map((d) => Number(d) * 100)
export function parseMeta(entry: string): [string, FontMeta] {
  const [name, w, it] = entry.split(';'), [lo, hi] = w.split('..').map(Number)
  return [name, { ...(hi ? { range: [lo, hi] as [number, number] } : { list: digits(w) }), ...(it ? { italic: it === 'i' ? true : digits(it.slice(1)) } : {}) }]
}
interface Catalog { groups: Record<string, string[]>; meta: Map<string, FontMeta> }
let catalog: Promise<Catalog> | null = null
/** Katalog lengkap, diunduh saat pertama dibutuhkan. Diurutkan dari yang paling populer. */
export const loadCatalog = () => (catalog ??= import('./fontData.json').then(({ default: d }) => {
  const meta = new Map<string, FontMeta>()
  const groups = Object.fromEntries(Object.entries(d as Record<string, string>).map(([g, s]) => [g, s.split('|').map((e) => { const [n, m] = parseMeta(e); meta.set(n, m); return n })]))
  return { groups, meta }
}).catch((e) => { catalog = null; throw e }))

const css = new Map<string, Promise<void>>()
const ready = new Set<string>()
const listeners = new Set<() => void>()
/** Dipanggil setiap ada font baru yang siap: ukuran teks perlu dihitung ulang. */
export const onFontReady = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

/** Alamat CSS dengan tepat ketebalan yang dimiliki font ini: API menolak (400) ketebalan yang tidak ada. */
export function cssHref(family: string, m: FontMeta | undefined): string {
  const base = `https://fonts.googleapis.com/css2?display=swap&family=${encodeURIComponent(family).replace(/%20/g, '+')}`
  if (!m || (!m.range && m.list!.join() === '400' && !m.italic)) return base
  const axis = (v: FontMeta['italic']) => (Array.isArray(v) ? v.map(String) : m.range ? [m.range.join('..')] : m.list!.map(String))
  const up = axis(true)
  return m.italic ? `${base}:ital,wght@${[...up.map((w) => `0,${w}`), ...axis(m.italic).map((w) => `1,${w}`)].join(';')}` : `${base}:wght@${up.join(';')}`
}
const addCss = async (family: string) => {
  const meta = await loadCatalog().then((c) => c.meta.get(family), () => undefined)
  await new Promise<void>((res, rej) => {
    const l = document.createElement('link')
    l.rel = 'stylesheet'
    l.href = cssHref(family, meta)
    l.onload = () => res()
    l.onerror = () => { l.remove(); rej(new Error('font')) }
    document.head.append(l)
  })
}

/**
 * Muat font dan tunggu sampai bisa dipakai di canvas. `key` = "Nama" atau "Nama|ketebalan|i".
 * Offline: pakai font cadangan, tanpa melempar error.
 */
export async function ensureFont(key: string): Promise<void> {
  if (ready.has(key)) return
  const [family, weight, italic] = key.split('|')
  try {
    if (family !== 'Inter') {
      if (!css.has(family)) css.set(family, addCss(family))
      await css.get(family)
    }
    const name = family === 'Inter' ? 'Inter Variable' : family
    await Promise.all((weight ? [`${italic ? 'italic ' : ''}${weight}`] : ['400', '700', 'italic 400']).map((w) => document.fonts.load(`${w} 40px "${name}"`)))
    if (!ready.has(key)) {
      ready.add(key)
      listeners.forEach((fn) => fn())
    }
  } catch {
    css.delete(family) // boleh dicoba lagi nanti
  }
}

/** Font milik pengguna (TTF, OTF, WOFF) dari Unggahan; namanya = nama file. */
export async function registerFont(a: AssetRecord): Promise<void> {
  const face = new FontFace(a.name, await a.blob.arrayBuffer())
  document.fonts.add(await face.load())
  css.set(a.name, Promise.resolve())
  listeners.forEach((fn) => fn())
}

export const cssFamily = (family: string) => `"${family}", ${family === 'Inter' ? '"Inter Variable", ' : ''}"Inter Variable", sans-serif`
