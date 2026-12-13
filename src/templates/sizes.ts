export interface SizePreset { id: string; name: string; w: number; h: number; dpi: number }
export const SIZES: SizePreset[] = [
  { id: 'ig-post', name: 'Instagram Post', w: 1080, h: 1080, dpi: 96 },
  { id: 'ig-portrait', name: 'Instagram Portrait', w: 1080, h: 1350, dpi: 96 },
  { id: 'story', name: 'Story / Reels', w: 1080, h: 1920, dpi: 96 },
  { id: 'a4', name: 'Poster A4', w: 1240, h: 1754, dpi: 150 },
  { id: 'youtube', name: 'YouTube Thumbnail', w: 1280, h: 720, dpi: 96 },
  { id: 'slides', name: 'Presentation 16:9', w: 1920, h: 1080, dpi: 144 },
  { id: 'card', name: 'Business Card', w: 1050, h: 600, dpi: 300 },
]
/** Resolusi cetak untuk PDF: ukuran kertas preset dipertahankan, sisanya 96 dpi. */
export const dpiFor = (w: number, h: number) => SIZES.find((s) => (s.w === w && s.h === h) || (s.w === h && s.h === w))?.dpi ?? 96
