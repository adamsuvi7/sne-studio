import type { DesignDoc, ImageObj, Page } from '../types'

// Subjek di depan teks adalah potongan dari foto induknya. Ia disamakan setelah setiap edit, jadi menggeser,
// memotong, atau mewarnai foto induk tidak pernah membuat potongannya meleset.
const SYNC = ['x', 'y', 'width', 'height', 'rotation', 'opacity', 'hidden', 'crop', 'flipX', 'flipY', 'mask', 'cornerRadius', 'gradeParams', 'depthSrc', 'naturalW', 'naturalH'] as const

function syncPage(p: Page): Page {
  if (!p.objects.some((o) => o.type === 'image' && o.followId)) return p
  let changed = false
  const objects = p.objects.flatMap((o) => {
    if (o.type !== 'image' || !o.followId) return [o]
    const host = p.objects.find((x): x is ImageObj => x.id === o.followId && x.type === 'image')
    if (!host || host.originalSrc !== o.originalSrc) { changed = true; return [] } // foto induk dihapus atau diganti
    if (SYNC.every((k) => o[k] === host[k])) return [o]
    changed = true
    return [{ ...o, ...Object.fromEntries(SYNC.map((k) => [k, host[k]])) } as ImageObj]
  })
  return changed ? { ...p, objects } : p
}

export function syncFollowers(d: DesignDoc): DesignDoc {
  const pages = d.pages.map(syncPage)
  return pages.some((p, i) => p !== d.pages[i]) ? { ...d, pages } : d
}
