import { memo } from 'react'
import { Shape } from 'react-konva'
import type Konva from 'konva'
import type { DesignObject, ImageObj } from '../types'
import { useUI } from '../stores/uiStore'
import { drawObject, type Drawable } from './draw'
import { useGraded, useMasked, useOriginal } from './useObjectImage'

export const nodes = new Map<string, Konva.Shape>()

const native = (c: Konva.Context) => c._context as CanvasRenderingContext2D

function Base({ o, img, before, split }: { o: DesignObject; img: Drawable | null; before?: Drawable | null; split?: number | null }) {
  return (
    <Shape
      ref={(n) => { if (n) nodes.set(o.id, n); else nodes.delete(o.id) }}
      x={o.x} y={o.y} width={o.width} height={o.height} rotation={o.rotation}
      sceneFunc={(c) => {
        const ctx = native(c)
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

function ImageNode({ o }: { o: ImageObj }) {
  const graded = useGraded(o), original = useMasked(useOriginal(o.originalSrc), o.maskSrc)
  // Potongan subjek ikut Compare dan Before/After foto induknya
  const active = useUI((s) => s.sel.includes(o.followId ?? o.id))
  const comparing = useUI((s) => s.comparing), split = useUI((s) => s.split)
  return <Base o={o} img={active && comparing ? original : graded} before={original} split={active ? split : null} />
}

export const ObjectNode = memo(function ObjectNode({ o }: { o: DesignObject }) {
  return o.type === 'image' ? <ImageNode o={o} /> : <Base o={o} img={null} />
})
