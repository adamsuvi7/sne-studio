import type { DesignObject, Page, TextObj } from '../types'
import type { GradeParams } from '../engines/colorGrading/types'
import { boxOf } from '../engine/geometry'
import type { PageSize } from '../engine/size'
import { contrast, luminance, readable } from '../lib/contrast'

export interface Style { id: string; name: string; paper: string; ink: string; accent: string; soft: string; head: string; body: string; grade: string }
export const STYLES: Style[] = [
  { id: 'editorial', name: 'Editorial Tenang', paper: '#F3EFE7', ink: '#1F1B16', accent: '#8C4A2F', soft: '#DCD2C2', head: 'Instrument Serif', body: 'DM Sans', grade: 'film' },
  { id: 'city', name: 'Malam Kota', paper: '#E8EDF5', ink: '#0C1220', accent: '#3D6BFF', soft: '#B9C6DE', head: 'Space Grotesk', body: 'Inter', grade: 'neon' },
  { id: 'garden', name: 'Kebun Pagi', paper: '#F2F5EA', ink: '#16241A', accent: '#2F6B43', soft: '#CBD9BE', head: 'Fraunces', body: 'Figtree', grade: 'forest' },
  { id: 'poster', name: 'Poster Tegas', paper: '#FFF8E6', ink: '#111111', accent: '#D9321E', soft: '#F3D27A', head: 'Anton', body: 'Work Sans', grade: 'teal-orange' },
  { id: 'soft', name: 'Pastel Lembut', paper: '#FBF1F1', ink: '#3A2530', accent: '#B1567A', soft: '#EBCBD3', head: 'Cormorant Garamond', body: 'Nunito', grade: 'pastel' },
]
export const VARIANTS = ['Terang', 'Gelap', 'Aksen'] as const
export interface Keep { color: boolean; font: boolean; background: boolean }

/** Warna polos yang berada di belakang titik tengah sebuah elemen; null = foto atau gradasi. */
export function backdrop(objects: DesignObject[], i: number, page: string | null): string | null {
  const b = boxOf(objects[i]), x = b.x + b.w / 2, y = b.y + b.h / 2
  for (let j = i - 1; j >= 0; j--) {
    const o = objects[j], c = boxOf(o)
    if (o.hidden || o.opacity < 0.5 || (o.type !== 'shape' && o.type !== 'image') || x < c.x || y < c.y || x > c.x + c.w || y > c.y + c.h) continue
    if (o.type === 'image') return null
    if (o.fill.kind === 'solid' && o.fill.color.length === 7) return o.fill.color
    return null
  }
  return page
}

/**
 * Terapkan satu gaya ke salinan halaman. Elemen terkunci tidak disentuh, dan setiap teks di atas warna polos
 * dijamin terbaca (kontras minimal 4,5). `fit` mengecilkan huruf bila font baru lebih lebar.
 */
export function restyle(page: Page, size: PageSize, s: Style, variant: number, keep: Keep, opt: { fit?: (t: TextObj, maxH: number) => number; grade?: GradeParams } = {}): Page {
  const [bg, text, accent, soft] = [[s.paper, s.ink, s.accent, s.soft], [s.ink, s.paper, s.soft, s.accent], [s.accent, readable(s.accent, [s.paper, s.ink]), s.soft, s.ink]][variant]
  const was = page.background?.kind === 'solid' ? page.background.color.slice(0, 7) : null
  const dark = was !== null && luminance(was) < 0.2
  /** Warna lama -> perannya: menyatu dengan latar, sewarna teks, atau pemanis */
  const role = (c: string) => {
    const l = luminance(c), far = was ? contrast(c, was) : 5
    if (far < 1.12) return bg
    if (far < 2) return soft
    return (dark ? l > 0.6 : l < 0.03) ? text : accent
  }
  const big = Math.min(size.slideW ?? size.width, size.height) * 0.045
  const out = page.objects.map((o): DesignObject => {
    if (o.locked) return o
    if (o.type === 'image') return opt.grade && o.originalSrc ? { ...o, gradeParams: opt.grade } : o
    if (keep.color) return o
    if (o.type === 'shape') return o.fill.kind === 'solid' ? { ...o, fill: { kind: 'solid', color: role(o.fill.color.slice(0, 7)) + o.fill.color.slice(7) }, stroke: text } : o // gradasi biasanya bayangan di atas foto
    if (o.type === 'text') return o
    return { ...o, ...(o.type === 'icon' ? { color: accent } : { stroke: accent }) } as DesignObject
  })
  const pageColor = keep.background ? was : bg
  const objects = out.map((o, i): DesignObject => {
    if (o.type !== 'text' || o.locked) return o
    const n = { ...o }
    if (!keep.font) {
      n.fontFamily = o.fontSize >= big ? s.head : s.body
      if (n.fontFamily !== o.fontFamily && opt.fit) n.fontSize = opt.fit(n, o.height)
    }
    if (!keep.color) {
      const behind = backdrop(out, i, pageColor)
      // Di atas foto: warna terang/gelapnya dipertahankan, hanya disesuaikan ke palet. Gelap = semua teks lembut, Aksen = judulnya saja
      const light = variant === 1 || (variant === 2 && o.fontSize >= big) ? s.soft : s.paper
      n.color = behind ? readable(behind, [role(o.color.slice(0, 7)), text, bg]) : luminance(o.color) > 0.4 ? light : s.ink
      if (n.effect !== 'none') n.effectColor = n.effect === 'background' ? readable(n.color, [accent, soft, bg]) : n.effectColor
    }
    return n
  })
  return { ...page, background: keep.background || !page.background ? page.background : { kind: 'solid', color: bg }, objects }
}
