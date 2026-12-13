import type { AssetRecord } from '../types'

const assetUrls = new Map<string, string>()
const cache = new Map<string, HTMLImageElement>()
const pending = new Map<string, Promise<HTMLImageElement>>()

export function registerAsset(a: AssetRecord) {
  if (!assetUrls.has(a.id)) assetUrls.set(a.id, URL.createObjectURL(a.blob))
}
export function unregisterAsset(id: string) {
  const u = assetUrls.get(id)
  if (u) URL.revokeObjectURL(u)
  assetUrls.delete(id)
  cache.delete('asset:' + id)
}

export const srcUrl = (src: string): string | undefined => (src.startsWith('asset:') ? assetUrls.get(src.slice(6)) : src)
export const peekImage = (src: string) => cache.get(src)

export function loadImage(src: string): Promise<HTMLImageElement> {
  const hit = cache.get(src)
  if (hit) return Promise.resolve(hit)
  let p = pending.get(src)
  if (!p) {
    p = new Promise<HTMLImageElement>((res, rej) => {
      const url = srcUrl(src)
      if (!url) return rej(new Error('Gambar tidak ditemukan di penyimpanan'))
      const img = new Image()
      img.onload = () => { cache.set(src, img); res(img) }
      img.onerror = () => rej(new Error('Gambar tidak bisa dibaca'))
      img.src = url
    }).finally(() => pending.delete(src))
    pending.set(src, p)
  }
  return p
}

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|svg|avif|bmp|hei[cf])$/i
export const isImageFile = (f: File) => f.type.startsWith('image/') || IMAGE_EXT.test(f.name)

/** Ubah file pengguna menjadi blob yang pasti bisa digambar browser, beserta ukurannya. */
export async function prepareImageFile(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  let blob: Blob = file
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) blob = await sizedSvg(file)
  else if (/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) {
    const { heicTo } = await import('heic-to')
    blob = await heicTo({ blob: file, type: 'image/jpeg', quality: 0.95 })
  }
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode().catch(() => { throw new Error(`"${file.name}" bukan gambar yang didukung`) })
    return { blob, width: img.naturalWidth, height: img.naturalHeight }
  } finally {
    URL.revokeObjectURL(url)
  }
}

// SVG tanpa width/height berukuran 0 di sebagian browser dan tidak bisa digambar ke canvas
async function sizedSvg(file: Blob): Promise<Blob> {
  const doc = new DOMParser().parseFromString(await file.text(), 'image/svg+xml')
  const el = doc.documentElement
  const vb = el.getAttribute('viewBox')?.split(/[\s,]+/).map(Number)
  const w = parseFloat(el.getAttribute('width') ?? ''), h = parseFloat(el.getAttribute('height') ?? '')
  const pct = /%/.test((el.getAttribute('width') ?? '') + (el.getAttribute('height') ?? ''))
  let W = !pct && w ? w : vb?.[2] || 512, H = !pct && h ? h : vb?.[3] || 512
  if (!vb) el.setAttribute('viewBox', `0 0 ${W} ${H}`)
  // Naikkan ikon kecil supaya tetap tajam saat dibesarkan
  const k = Math.max(1, 1024 / Math.max(W, H))
  W *= k; H *= k
  el.setAttribute('width', String(Math.round(W)))
  el.setAttribute('height', String(Math.round(H)))
  return new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' })
}
