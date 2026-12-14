import { useEffect, useMemo, useRef, useState } from 'react'
import type { ImageObj } from '../types'
import { isNeutral, type GradeParams } from '../engines/colorGrading/types'
import { gradeImage } from '../engines/colorGrading/gradeClient'
import { loadImage, peekImage } from '../lib/images'
import type { Drawable } from './draw'
import { composeMask } from './mask'

const PREVIEW = 720, FINE = 2000, SETTLE_MS = 300

export function useOriginal(src: string | null): HTMLImageElement | null {
  const [loaded, setLoaded] = useState<{ src: string; img: HTMLImageElement } | null>(null)
  useEffect(() => {
    if (!src) return
    let live = true
    loadImage(src).then((img) => { if (live) setLoaded({ src, img }) }, () => {})
    return () => { live = false }
  }, [src])
  return src ? (peekImage(src) ?? (loaded?.src === src ? loaded.img : null)) : null
}

/** Foto siap gambar: pratinjau kecil selagi slider digeser, versi tajam setelah berhenti. */
export function useGraded(o: ImageObj): Drawable | null {
  const original = useOriginal(o.originalSrc)
  const neutral = isNeutral(o.gradeParams)
  const [graded, setGraded] = useState<{ src: string; bmp: ImageBitmap } | null>(null)
  const job = useRef<{ busy: boolean; want: (() => Promise<void>) | null; n: number }>({ busy: false, want: null, n: 0 })
  const { originalSrc: src, gradeParams: cfg, crop, depthSrc } = o
  // Vignette mengikuti potongan; tanpa vignette, menggeser crop tidak perlu menghitung ulang
  const cropKey = cfg?.film.vignette ? `${crop.x},${crop.y},${crop.w},${crop.h}` : ''

  useEffect(() => {
    if (!src || !cfg || neutral || !original) return
    const j = job.current, n = ++j.n
    const render = (max: number) => async () => {
      const bmp = await gradeImage(src, cfg as GradeParams, crop, max, false, depthSrc)
      if (j.n < n) return bmp.close()
      setGraded((old) => { if (old) setTimeout(() => old.bmp.close(), 1000); return { src, bmp } })
    }
    // Hanya permintaan terakhir yang dikerjakan setelah yang sedang berjalan selesai
    const pump = async () => {
      if (j.busy) return
      j.busy = true
      while (j.want) { const w = j.want; j.want = null; await w().catch((e) => console.error('Grading gagal', e)) }
      j.busy = false
    }
    const big = Math.max(original.naturalWidth, original.naturalHeight) > PREVIEW
    j.want = render(PREVIEW)
    void pump()
    const t = big ? setTimeout(() => { j.want = render(FINE); void pump() }, SETTLE_MS) : 0
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- crop diwakili cropKey
  }, [src, cfg, neutral, original, cropKey, depthSrc])

  return useMasked(neutral || !graded || graded.src !== src ? original : graded.bmp, o.maskSrc)
}

/** Foto dipotong mask-nya; selama mask belum siap, potongan tidak digambar sama sekali. */
export function useMasked(photo: Drawable | null, maskSrc: string | undefined): Drawable | null {
  const mask = useOriginal(maskSrc ?? null)
  return useMemo(() => (!maskSrc ? photo : photo && mask ? composeMask(photo, mask, FINE) : null), [photo, mask, maskSrc])
}
