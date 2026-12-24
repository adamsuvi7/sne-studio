import { canvasBlob, clamp, safeName, uid } from '../lib/util'
import { apply, exportVideo, loadList, openMotion, still, travel, useMotion, QUALITY, type Quality, type RawScene } from '../motion/store'
import { TEMPLATES } from '../motion/templates'
import { connect, look, type Handler, type Note } from './bridge'

const st = () => useMotion.getState()
const TOP = ['name', 'width', 'height', 'fps', 'duration', 'background', 'world', 'floor', 'camera', 'lights', 'post', 'sounds']

/** Beberapa saat dalam satu gambar, supaya alatnya melihat gerakannya tanpa menghabiskan token. */
async function sheet(times: number[], samples: number): Promise<Blob> {
  const { scene } = st(), n = times.length, wide = scene!.width > scene!.height, cols = n < 4 ? (wide && n < 3 ? 1 : n) : Math.ceil(Math.sqrt(n * (wide ? 0.7 : 1.6))), rows = Math.ceil(n / cols)
  const cell = Math.min(n === 1 ? 1280 : 640, Math.round(1900 / Math.max(cols * Math.min(1, scene!.width / scene!.height), rows * Math.min(1, scene!.height / scene!.width)))), k = Math.min(1, cell / Math.max(scene!.width, scene!.height)), w = Math.round(scene!.width * k), h = Math.round(scene!.height * k)
  const c = document.createElement('canvas'), x = c.getContext('2d')!
  c.width = cols * w + (cols - 1) * 6; c.height = rows * h + (rows - 1) * 6
  for (const [i, t] of times.entries()) {
    const px = (i % cols) * (w + 6), py = Math.floor(i / cols) * (h + 6)
    x.drawImage(await still(t, samples, k), px, py)
    if (n > 1) { x.font = '600 15px sans-serif'; x.fillStyle = '#000A'; x.fillRect(px + 6, py + 6, 54, 22); x.fillStyle = '#FFF'; x.fillText(`${t.toFixed(1)} dtk`, px + 11, py + 22) }
  }
  return look(c, 1900)
}
const about = () => { const { id, scene } = st(); return { id, name: scene!.name, size: `${scene!.width}x${scene!.height}`, duration: scene!.duration, fps: scene!.fps, objects: scene!.objects.map((o) => o.id) } }
const spread = () => { const d = st().scene!.duration; return [0.08, 0.28, 0.5, 0.72, 0.92].map((p) => p * d) }

const handlers = {
  motion_list: async () => { await loadList(); return { text: { animations: st().list, templates: TEMPLATES.map((t) => ({ id: t.id, name: t.name, note: t.note })) } } },
  motion_get: async ({ id, template }: { id?: string; template?: string }, note: Note) => {
    if (template) { const t = TEMPLATES.find((x) => x.id === template); if (!t) throw new Error(`Template: ${TEMPLATES.map((x) => x.id).join(', ')}`); return { text: t.scene } }
    if (id) await openMotion(id, note)
    if (!st().scene) throw new Error('Belum ada animasi. Pakai motion_set.')
    return { text: { id: st().id, scene: st().raw } }
  },
  motion_set: async ({ scene, template, view = true }: { scene?: RawScene; template?: string; view?: boolean }, note: Note) => {
    const raw = template ? TEMPLATES.find((x) => x.id === template)?.scene : scene
    if (!raw || typeof raw !== 'object') throw new Error(template ? `Template: ${TEMPLATES.map((x) => x.id).join(', ')}` : 'scene harus objek adegan')
    await apply(raw, { id: uid(), note })
    return { text: about(), images: view ? [await sheet(spread(), 2)] : undefined }
  },
  motion_edit: async (a: { set?: Record<string, unknown>; add?: Record<string, unknown>[]; update?: Record<string, unknown>[]; remove?: string[]; undo?: boolean; view?: boolean; times?: number[] }, note: Note) => {
    const { raw, scene } = st()
    if (!raw || !scene) throw new Error('Belum ada animasi. Pakai motion_set.')
    if (a.undo) { if (!st().past.length) throw new Error('Tidak ada yang bisa diurungkan'); const to = st().past.at(-1)!; travel('past'); await still(0, 1, 0.1); if (st().raw !== to && st().error) throw new Error(st().error!) } else {
      const next = structuredClone(raw)
      for (const [k, v] of Object.entries(a.set ?? {})) {
        if (!TOP.includes(k)) throw new Error(`set.${k} tidak dikenal. Yang ada: ${TOP.join(', ')}`)
        // Bagian berisi (camera, post, world, floor) digabung; daftar dan nilai tunggal diganti
        const old = next[k]
        next[k] = v && old && typeof v === 'object' && typeof old === 'object' && !Array.isArray(v) && !Array.isArray(old) ? Object.fromEntries(Object.entries({ ...old, ...v }).filter(([, x]) => x !== null)) : v
        if (v === null) delete next[k]
      }
      const idOf = (o: Record<string, unknown>, i: number) => String(o.id ?? `${String(o.type)}-${i + 1}`), list = next.objects ?? []
      list.forEach((o, i) => { o.id = idOf(o, i) }) // id bawaan mengikuti urutan: tetapkan sebelum ada yang dihapus
      for (const u of a.update ?? []) { const o = list.find((x) => x.id === u.id); if (!o) throw new Error(`Objek tidak ada: ${String(u.id)}. Yang ada: ${list.map((x) => x.id).join(', ')}`); for (const [k, v] of Object.entries(u)) if (v === null) delete o[k]; else o[k] = v }
      next.objects = [...list.filter((o) => !a.remove?.includes(String(o.id))), ...(a.add ?? [])]
      await apply(next, { note })
    }
    return { text: about(), images: a.view === false ? undefined : [await sheet(a.times?.length ? a.times.slice(0, 12) : spread(), 2)] }
  },
  motion_view: async ({ times, quality = 'good' }: { times?: number[]; quality?: Quality }) => { if (!st().scene) throw new Error('Belum ada animasi'); return { images: [await sheet(times?.length ? times.slice(0, 12) : spread(), QUALITY[quality] ?? 8)] } },
  motion_export: async (a: { quality?: Quality; scale?: number; from?: number; to?: number; frame?: number }, note: Note) => {
    const { scene } = st()
    if (!scene) throw new Error('Belum ada animasi')
    if (a.quality && !(a.quality in QUALITY)) throw new Error('quality: draft, good, best')
    const name = safeName(scene.name), scale = clamp(a.scale ?? 1, 0.1, 2)
    if (a.frame !== undefined) return { files: [[`${name}.png`, await canvasBlob(await still(a.frame, 32, scale), 'image/png')]] }
    return { files: [[`${name}.mp4`, await exportVideo({ ...a, scale, note })]] }
  },
}

export const start = () => connect('motion', handlers as unknown as Record<string, Handler>)
