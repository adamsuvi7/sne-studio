export interface SizePreset { id: string; name: string; w: number; h: number; dpi: number }
export const SIZES: SizePreset[] = [
  { id: 'ig-post', name: 'Instagram Post', w: 1080, h: 1080, dpi: 96 },
  { id: 'ig-portrait', name: 'Instagram Portrait', w: 1080, h: 1350, dpi: 96 },
  { id: 'ig-tall', name: 'Instagram 3:4', w: 1080, h: 1440, dpi: 96 },
  { id: 'story', name: 'Story / Reels', w: 1080, h: 1920, dpi: 96 },
  { id: 'a4', name: 'Poster A4', w: 1240, h: 1754, dpi: 150 },
  { id: 'youtube', name: 'YouTube Thumbnail', w: 1280, h: 720, dpi: 96 },
  { id: 'slides', name: 'Presentation 16:9', w: 1920, h: 1080, dpi: 144 },
  { id: 'card', name: 'Business Card', w: 1050, h: 600, dpi: 300 },
]
/** Ukuran satu slide untuk Seamless Carousel */
export const SLIDE_SIZES = [
  { id: 'ig45', name: 'Instagram 4:5', w: 1080, h: 1350 },
  { id: 'ig11', name: 'Instagram 1:1', w: 1080, h: 1080 },
  { id: 'ig34', name: 'Instagram 3:4', w: 1080, h: 1440 },
  { id: 'tt916', name: 'TikTok 9:16', w: 1080, h: 1920 },
  { id: 'tt45', name: 'TikTok 4:5', w: 1080, h: 1350 },
]
/** Resolusi cetak untuk PDF: ukuran kertas preset dipertahankan, sisanya 96 dpi. */
export const dpiFor = (w: number, h: number) => SIZES.find((s) => (s.w === w && s.h === h) || (s.w === h && s.h === w))?.dpi ?? 96
