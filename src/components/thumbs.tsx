import { useEffect, useMemo, useRef, useState } from 'react'
import type { Crop, DesignDoc, Page, TemplateDef } from '../types'
import type { GradeParams } from '../engines/colorGrading/types'
import { gradeImage } from '../engines/colorGrading/gradeClient'
import { thumbnail } from '../export/render'
import { loadImage } from '../lib/images'
import { sizeOf } from '../engine/size'

export function PageThumb({ doc, page, max = 200 }: { doc: Pick<DesignDoc, 'width' | 'height'>; page: Page; max?: number }) {
  const [url, setUrl] = useState('')
  const first = useRef(true)
  const { width, height } = sizeOf(doc, page)
  useEffect(() => {
    let live = true
    const t = setTimeout(() => { first.current = false; thumbnail({ width, height }, page, max).then((u) => { if (live) setUrl(u) }, () => {}) }, first.current ? 0 : 450)
    return () => { live = false; clearTimeout(t) }
  }, [page, width, height, max])
  return <span className="thumb" style={{ aspectRatio: `${width} / ${height}` }}>{url && <img src={url} alt="" draggable={false} />}</span>
}

const cache = new Map<string, string>()
let queue: Promise<unknown> = Promise.resolve()
export function TemplateThumb({ t }: { t: TemplateDef }) {
  const [url, setUrl] = useState(cache.get(t.id) ?? '')
  // Panorama panjang hanya memperlihatkan tiga slide pertama; seluruhnya akan setipis garis
  const p = t.pages[0], cover = useMemo(() => (p.slideW && p.width! > p.slideW * 5 ? { ...p, width: p.slideW * 3 } : p), [p])
  useEffect(() => {
    let live = true
    // Antre satu per satu supaya membuka panel tidak membekukan editor
    queue = queue.then(async () => {
      if (!live) return
      if (!cache.has(t.id)) cache.set(t.id, await thumbnail(t, cover, 420))
      if (live) setUrl(cache.get(t.id)!)
    }).catch(() => {})
    return () => { live = false }
  }, [t, cover])
  const { width, height } = sizeOf(t, cover)
  return <span className="thumb" style={{ aspectRatio: `${width} / ${height}` }}>{url && <img src={url} alt="" draggable={false} />}</span>
}

/** Pratinjau preset: foto target itu sendiri dengan grading preset. */
export function GradeThumb({ src, config, crop }: { src: string; config: GradeParams | null; crop?: Crop }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let live = true
    const c = crop ?? { x: 0, y: 0, w: 1, h: 1 }
    void (async () => {
      const img = config ? await gradeImage(src, config, c, 220) : await loadImage(src)
      const cv = ref.current
      if (!live || !cv) return
      const sw = c.w * img.width, sh = c.h * img.height, k = Math.min(sw / cv.width, sh / cv.height)
      const w = cv.width * k, h = cv.height * k
      cv.getContext('2d')!.drawImage(img, c.x * img.width + (sw - w) / 2, c.y * img.height + (sh - h) / 2, w, h, 0, 0, cv.width, cv.height)
      if (img instanceof ImageBitmap) img.close()
    })().catch(() => {})
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- crop cukup dibaca saat foto/preset berganti
  }, [src, config])
  return <canvas ref={ref} width={132} height={100} className="grade-thumb" />
}
