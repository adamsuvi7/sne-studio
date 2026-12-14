export const uid = () => crypto.randomUUID().slice(0, 13)
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** Layar sempit (HP): panel jadi lembar bawah yang menutupi kanvas. Sama dengan breakpoint 820px di styles.css. */
export const isNarrow = () => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 820px)').matches
export const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d
export const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.tagName === 'INPUT' && !/^(range|checkbox|color|button)$/.test((t as HTMLInputElement).type)))

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000)
}

export const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'desain'

export function canvasBlob(c: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Kanvas terlalu besar untuk diekspor'))), type, quality))
}
