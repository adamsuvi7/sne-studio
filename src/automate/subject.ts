import type { DesignObject, ImageObj, TextObj } from '../types'
import { makeImage } from '../engine/factory'
import { boxOf, intersects } from '../engine/geometry'
import { editPage } from '../stores/actions'
import { findPage, useDoc } from '../stores/documentStore'
import { useUI } from '../stores/uiStore'
import { maskFor, withBusy } from './vision'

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
  const { notify, pageId } = useUI.getState()
  const isCut = (o: { type: string; followId?: string }) => o.type === 'image' && o.followId === photo.id
  if (findPage(useDoc.getState().doc!, pageId).objects.some((o) => isCut(o as ImageObj))) return editPage((p) => { p.objects = p.objects.filter((o) => !isCut(o as ImageObj)) })
  await withBusy('Menyiapkan pemisah subjek', async () => {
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
  })
}

/** Hapus latar foto ini, atau kembalikan bila sudah dihapus. Foto aslinya tidak berubah: hanya mask yang dipasang. */
export async function toggleBackground(photo: ImageObj) {
  const { notify, pageId } = useUI.getState(), src = photo.originalSrc!
  const put = (maskSrc: string | undefined) => useDoc.getState().edit((d) => {
    const o = d.pages.find((p) => p.id === pageId)?.objects.find((x) => x.id === photo.id)
    if (o?.type === 'image' && o.originalSrc === src) o.maskSrc = maskSrc
  })
  if (photo.maskSrc) return put(undefined)
  await withBusy('Menyiapkan penghapus background', async () => {
    put(await maskFor(src))
    notify('Background dihapus. Pakai "Rapikan tepi" bila ada bagian yang kurang pas.')
  })
}
