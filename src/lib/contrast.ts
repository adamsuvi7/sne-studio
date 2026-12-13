import { toLinear } from '../engines/colorGrading/lab'

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
export const luminance = (hex: string) => { const [r, g, b] = rgb(hex).map(toLinear); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
/** Rasio kontras WCAG, 1..21 */
export const contrast = (a: string, b: string) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
/** Warna pertama yang cukup terbaca di atas `bg`; bila tidak ada, yang kontrasnya paling tinggi. */
export function readable(bg: string, options: string[], min = 4.5): string {
  const all = [...options, '#000000', '#FFFFFF'] // salah satu dari hitam dan putih murni selalu mencapai 4,58
  return all.find((c) => contrast(c, bg) >= min) ?? all.reduce((a, c) => (contrast(c, bg) > contrast(a, bg) ? c : a))
}
