import { memo } from 'react'
import { Shape } from 'react-konva'
import type Konva from 'konva'
import type { DesignObject, ImageObj } from '../types'
import { useUI } from '../stores/uiStore'
import { fillImage } from './crop'
import { drawObject, type Drawable } from './draw'
import { useGraded, useMasked, useOriginal } from './useObjectImage'

export const nodes = new Map<string, Konva.Shape>()

const native = (c: Konva.Context) => c._context as CanvasRenderingContext2D

function Base({ o, img, before, split, dim }: { o: DesignObject; img: Drawable | null; before?: Drawable | null; split?: number | null; dim?: boolean }) {
  return (
    <Shape
      ref={(n) => { if (n) nodes.set(o.id, n); else nodes.delete(o.id) }}
      x={o.x} y={o.y} width={o.width} height={o.height} rotation={o.rotation}
      sceneFunc={(c) => {
        const ctx = native(c)
        if (dim) ctx.globalAlpha *= 0.3
        drawObject(ctx, o, img)
        if (split != null && before) {
          ctx.save()
          ctx.beginPath(); ctx.rect(0, 0, o.width * split, o.height); ctx.clip()
          drawObject(ctx, o, before)
          ctx.restore()
        }
      }}
    />
  )
}

function ImageNode({ o, dim }: { o: ImageObj; dim?: boolean }) {
  const graded = useGraded(o), original = useMasked(useOriginal(o.originalSrc), o.maskSrc)
  // Potongan subjek ikut Compare dan Before/After foto induknya
  const active = useUI((s) => s.sel.includes(o.followId ?? o.id))
  const comparing = useUI((s) => s.comparing), split = useUI((s) => s.split)
  return <Base o={o} img={active && comparing ? original : graded} before={original} split={active ? split : null} dim={dim} />
}

/** `dim`: foto yang sedang diseret ke atas frame memudar, supaya pratinjau di framenya terlihat. */
export const ObjectNode = memo(function ObjectNode({ o, dim }: { o: DesignObject; dim?: boolean }) {
  return o.type === 'image' ? <ImageNode o={o} dim={dim} /> : <Base o={o} img={null} />
})

/** Pratinjau semi-transparan foto di dalam frame tujuan, dipotong persis seperti hasilnya nanti. */
export function DropGhost({ o, image }: { o: ImageObj; image: { src: string; w: number; h: number } }) {
  const img = useOriginal(image.src)
  if (!img) return null
  const filled: ImageObj = { ...o, ...fillImage(o, image.src, image.w, image.h), shadow: undefined, gradeParams: null, opacity: o.opacity * 0.75 }
  return <Shape listening={false} x={o.x} y={o.y} rotation={o.rotation} sceneFunc={(c) => drawObject(native(c), filled, img)} />
}
