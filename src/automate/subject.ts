import type { DesignObject, ImageObj, TextObj } from '../types'
import { makeImage } from '../engine/factory'
import { boxOf, intersects } from '../engine/geometry'
import { loadImage } from '../lib/images'
import { uid } from '../lib/util'
import { editPage } from '../stores/actions'
import { useAssets } from '../stores/assetStore'
import { findPage, useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'

interface Reply { progress?: number; mb?: number; working?: boolean; mask?: Blob; coverage?: number; error?: string }
let worker: Worker | null = null

function segment(bitmap: ImageBitmap): Promise<{ mask: Blob; coverage: number }> {
  worker ??= new Worker(new URL('./subject.worker.ts', import.meta.url), { type: 'module' })
  const w = worker, busy = (t: string) => useUI.getState().set({ busy: t })
  return new Promise((res, rej) => {
    const fail = (m: string) => { w.terminate(); worker = null; rej(new Error(m)) }
    w.onerror = () => fail('Mesin pemisah subjek gagal dimuat')
    w.onmessage = ({ data: d }: MessageEvent<Reply>) => {
      if (d.error) fail(d.error)
      else if (d.mask) res({ mask: d.mask, coverage: d.coverage! })
      else if (d.working) busy('Memisahkan subjek dari latar')
      else busy(`Mengunduh model pemisah subjek, sekali saja: ${Math.round(d.progress! * 100)}% dari ${d.mb} MB`)
    }
    w.postMessage(bitmap, [bitmap])
  })
}

/** Mask disimpan per foto, jadi foto yang sama tidak diproses dua kali. */
async function maskFor(src: string): Promise<string> {
  const { assets, addRecord } = useAssets.getState()
  const old = assets.find((a) => a.kind === 'mask' && a.name === src)
  if (old) return `asset:${old.id}`
  const img = await loadImage(src), k = Math.min(1, 2048 / Math.max(img.width, img.height))
  const width = Math.max(1, Math.round(img.width * k)), height = Math.max(1, Math.round(img.height * k))
  const { mask, coverage } = await segment(await createImageBitmap(img, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' }))
  if (coverage < 0.005 || coverage > 0.985) throw new Error('Subjek foto tidak ditemukan. Coba foto dengan orang atau benda yang jelas terpisah dari latar.')
  const id = uid()
  await addRecord({ id, name: src, kind: 'mask', width, height, blob: mask, addedAt: Date.now() })
  return `asset:${id}`
}

/** Foto teratas di bawah teks ini, dan potongan subjeknya bila sudah ada. */
export function subjectOf(objects: DesignObject[], text: TextObj) {
  const at = objects.findIndex((o) => o.id === text.id), b = boxOf(text)
  const photo = objects.slice(0, at).findLast((o): o is ImageObj => o.type === 'image' && !o.followId && !!o.originalSrc && !o.hidden && intersects(boxOf(o), b))
  const cut = photo ? objects.findIndex((o) => o.type === 'image' && o.followId === photo.id) : -1
  return { at, photo, cut, behind: cut > at }
}
/** Pindahkan teks ke belakang atau ke depan subjek fotonya; potongan subjek dibuat bila belum ada. */
export async function toggleBehind(text: TextObj) {
  const objects = () => findPage(useDoc.getState().doc!, useUI.getState().pageId).objects
  const { photo, cut, behind } = subjectOf(objects(), text)
  if (!photo) return useUI.getState().notify('Isi dulu bingkai foto di bawah teks ini', true)
  if (cut < 0) await toggleSubject(photo)
  editPage((p) => {
    const now = subjectOf(p.objects as DesignObject[], text)
    if (now.cut < 0 || now.behind !== behind) return // pemisahan gagal, atau posisinya sudah benar
    const [t] = p.objects.splice(now.at, 1), c = p.objects.findIndex((o) => o.type === 'image' && o.followId === photo.id)
    p.objects.splice(behind ? c + 1 : c, 0, t)
  })
}

/** Nyalakan/matikan salinan subjek yang berdiri di depan teks. */
export async function toggleSubject(photo: ImageObj) {
  const { set, notify, pageId } = useUI.getState()
  const isCut = (o: { type: string; followId?: string }) => o.type === 'image' && o.followId === photo.id
  if (findPage(useDoc.getState().doc!, pageId).objects.some((o) => isCut(o as ImageObj))) return editPage((p) => { p.objects = p.objects.filter((o) => !isCut(o as ImageObj)) })
  set({ busy: 'Menyiapkan pemisah subjek' })
  try {
    const maskSrc = await maskFor(photo.originalSrc!)
    let hasText = false
    useDoc.getState().edit((d) => {
      const p = d.pages.find((x) => x.id === pageId), host = p?.objects.find((o) => o.id === photo.id)
      if (!p || host?.type !== 'image' || host.originalSrc !== photo.originalSrc) return // foto berubah selama diproses
      const b = boxOf(host), at = p.objects.indexOf(host)
      // Cukup di depan judul (teks terbesar): harga dan keterangan kecil tetap terbaca di depan subjek
      const title = p.objects.filter((o, i) => i > at && o.type === 'text' && !o.hidden && intersects(boxOf(o), b)).reduce<TextObj | null>((a, o) => (o.type === 'text' && (!a || o.fontSize >= a.fontSize) ? o : a), null)
      const text = title ? p.objects.indexOf(title) : -1
      hasText = text >= 0
      const { width, height, crop } = host
      p.objects.splice(hasText ? text + 1 : p.objects.length, 0, makeImage(host.originalSrc, host.naturalW, host.naturalH, { name: 'Subjek di depan teks', width, height, crop: { ...crop }, maskSrc, followId: host.id, locked: true }))
    })
    notify(hasText ? 'Teks sekarang berada di belakang subjek' : 'Subjek terpisah. Taruh teks di atas foto, lalu turunkan ke bawah lapisan "Subjek di depan teks".')
  } catch (e) { notify(e instanceof Error ? e.message : 'Subjek gagal dipisahkan', true) } finally { set({ busy: null }) }
}
