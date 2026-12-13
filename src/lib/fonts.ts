export const FONT_GROUPS: Record<string, string[]> = {
  Sans: ['Inter', 'Plus Jakarta Sans', 'Poppins', 'Montserrat', 'DM Sans', 'Manrope', 'Outfit', 'Sora', 'Space Grotesk', 'Work Sans', 'Raleway', 'Lato', 'Open Sans', 'Roboto', 'Nunito', 'Rubik', 'Urbanist', 'Lexend', 'Figtree', 'Archivo', 'Syne', 'Josefin Sans', 'Quicksand', 'Barlow', 'Karla'],
  Serif: ['Playfair Display', 'Cormorant Garamond', 'DM Serif Display', 'Lora', 'Merriweather', 'EB Garamond', 'Libre Baskerville', 'Fraunces', 'Bodoni Moda', 'Cinzel', 'Marcellus', 'Instrument Serif', 'Prata', 'Crimson Text', 'Spectral', 'Italiana'],
  Display: ['Anton', 'Bebas Neue', 'Oswald', 'Archivo Black', 'Abril Fatface', 'Alfa Slab One', 'Unbounded', 'Righteous', 'Monoton', 'Bungee', 'Staatliches', 'Big Shoulders Display', 'Teko', 'Fjalla One', 'Carter One', 'Luckiest Guy', 'Bangers', 'Limelight', 'Rubik Mono One', 'Titan One'],
  Script: ['Great Vibes', 'Dancing Script', 'Pacifico', 'Allura', 'Sacramento', 'Caveat', 'Caveat Brush', 'Shantell Sans', 'Satisfy', 'Parisienne', 'Kaushan Script', 'Lobster', 'Permanent Marker', 'Shadows Into Light', 'Homemade Apple', 'Yellowtail', 'Pinyon Script'],
  Mono: ['Space Mono', 'JetBrains Mono', 'IBM Plex Mono', 'DM Mono', 'Courier Prime'],
}
export const ALL_FONTS = Object.values(FONT_GROUPS).flat()

const requested = new Set<string>()
const ready = new Set<string>()
const listeners = new Set<() => void>()
/** Dipanggil setiap ada font baru yang siap: ukuran teks perlu dihitung ulang. */
export const onFontReady = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

function addCss(family: string): Promise<void> {
  // Banyak font hanya punya satu ketebalan. API menolak (400) ketebalan yang tidak ada, jadi ada cadangan polos.
  const q = family.replace(/ /g, '+')
  const tryHref = (href: string) => new Promise<void>((res, rej) => {
    const l = document.createElement('link')
    l.rel = 'stylesheet'
    l.href = href
    l.onload = () => res()
    l.onerror = () => { l.remove(); rej(new Error('font')) }
    document.head.append(l)
  })
  const base = `https://fonts.googleapis.com/css2?display=swap&family=${q}`
  return tryHref(`${base}:ital,wght@0,400;0,700;1,400;1,700`)
    .catch(() => tryHref(`${base}:wght@400;700`))
    .catch(() => tryHref(base))
}

/** Muat font dan tunggu sampai bisa dipakai di canvas. Offline: pakai font cadangan, tanpa melempar error. */
export async function ensureFont(family: string): Promise<void> {
  if (ready.has(family)) return
  try {
    if (family !== 'Inter' && !requested.has(family)) {
      requested.add(family)
      await addCss(family)
    }
    const name = family === 'Inter' ? 'Inter Variable' : family
    await Promise.all(['400', '700', 'italic 400'].map((w) => document.fonts.load(`${w} 40px "${name}"`)))
    if (!ready.has(family)) {
      ready.add(family)
      listeners.forEach((fn) => fn())
    }
  } catch {
    requested.delete(family) // boleh dicoba lagi nanti
  }
}

export const cssFamily = (family: string) => `"${family}", ${family === 'Inter' ? '"Inter Variable", ' : ''}"Inter Variable", sans-serif`
