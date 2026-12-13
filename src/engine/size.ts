import type { DesignDoc, Page } from '../types'

export interface PageSize { width: number; height: number; slideW?: number }
/** Ukuran halaman: milik halamannya sendiri (panorama, hasil Cascade Resize), atau ukuran dokumen. */
export const sizeOf = (d: Pick<DesignDoc, 'width' | 'height'>, p: Page): PageSize => ({ width: p.width ?? d.width, height: p.height ?? d.height, slideW: p.slideW })
export const slideCount = (s: PageSize) => (s.slideW ? Math.round(s.width / s.slideW) : 1)
/** Ukuran satu layar yang dilihat orang: satu slide untuk panorama, selain itu seluruh halaman. */
export const frameOf = (s: PageSize) => ({ width: s.slideW ?? s.width, height: s.height })
