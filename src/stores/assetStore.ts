import { create } from 'zustand'
import type { AssetRecord, BrandKit, DesignDoc, TemplateDef } from '../types'
import type { GradePreset } from '../engines/colorGrading/types'
import { idb, readLegacyGallery } from '../lib/idb'
import { isImageFile, prepareImageFile, registerAsset, unregisterAsset } from '../lib/images'
import { registerFont } from '../lib/fonts'
import { uid } from '../lib/util'
import { upgradeDoc, upgradePreset } from '../engine/migrate'
import { useUI } from './uiStore'

interface AssetState {
  ready: boolean
  assets: AssetRecord[]
  templates: TemplateDef[]
  presets: GradePreset[]
  brand: BrandKit
  load: () => Promise<void>
  upload: (files: Iterable<File>, kind?: AssetRecord['kind']) => Promise<AssetRecord[]>
  uploadFonts: (files: Iterable<File>) => Promise<AssetRecord[]>
  addRecord: (a: AssetRecord) => Promise<void>
  removeAsset: (id: string) => Promise<void>
  saveTemplate: (t: TemplateDef) => Promise<void>
  removeTemplate: (id: string) => Promise<void>
  savePreset: (p: GradePreset) => Promise<void>
  removePreset: (id: string) => Promise<void>
  setBrand: (p: Partial<BrandKit>) => void
}

const DEFAULT_BRAND: BrandKit = { colors: ['#0A0A0A', '#FFFFFF', '#A1A1AA'], headingFont: 'Inter', bodyFont: 'Inter' }

/** Simpan ke IndexedDB; gagal (kuota/mode privat) tidak menghentikan kerja, tapi pengguna diberi tahu. */
async function persist(work: Promise<unknown>) {
  try { await work } catch { useUI.getState().notify('Penyimpanan browser penuh atau diblokir: perubahan ini hilang saat tab ditutup', true) }
}

async function importLegacyGallery(add: (a: AssetRecord) => Promise<void>) {
  if (await idb.get('kv', 'legacy-gallery')) return
  for (const g of await readLegacyGallery()) {
    try {
      const raw = await (await fetch(g.src)).blob()
      const { blob, width, height } = await prepareImageFile(new File([raw], g.label ?? 'Foto', { type: raw.type }))
      await add({ id: uid(), name: g.label ?? 'Foto', kind: 'image', blob, width, height, addedAt: Date.now() })
    } catch { /* satu foto rusak tidak boleh menggagalkan sisanya */ }
  }
  await idb.put('kv', true, 'legacy-gallery')
}

let loading: Promise<void> | null = null

export const useAssets = create<AssetState>((set, get) => ({
  ready: false, assets: [], templates: [], presets: [], brand: DEFAULT_BRAND,
  load: () => (loading ??= (async () => {
    try {
      const [assets, templates, presets, brand] = await Promise.all([
        idb.all<AssetRecord>('assets'), idb.all<TemplateDef>('templates'), idb.all<GradePreset>('presets'), idb.get<BrandKit>('kv', 'brand'),
      ])
      assets.forEach(registerAsset)
      for (const a of assets) if (a.kind === 'font') void registerFont(a).catch(() => {})
      set({ assets: assets.sort((a, b) => b.addedAt - a.addedAt), templates: templates.map(upgradeDoc), presets: presets.map(upgradePreset), brand: brand ?? DEFAULT_BRAND, ready: true })
      void importLegacyGallery(get().addRecord).catch(() => {})
      void navigator.storage?.persist?.().catch(() => {})
    } catch {
      set({ ready: true })
      useUI.getState().notify('Penyimpanan browser tidak tersedia: pekerjaan tidak akan tersimpan', true)
    }
  })()),
  addRecord: async (a) => {
    registerAsset(a)
    set((s) => ({ assets: [a, ...s.assets.filter((x) => x.id !== a.id)] }))
    await persist(idb.put('assets', a))
  },
  upload: async (files, kind = 'image') => {
    const out: AssetRecord[] = []
    for (const f of files) {
      if (!isImageFile(f)) { useUI.getState().notify(`"${f.name}" bukan gambar`, true); continue }
      try {
        const p = await prepareImageFile(f)
        const rec: AssetRecord = { id: uid(), name: f.name.replace(/\.\w+$/, ''), kind, addedAt: Date.now(), ...p }
        await get().addRecord(rec)
        out.push(rec)
      } catch (e) { useUI.getState().notify(e instanceof Error ? e.message : 'Gagal membaca gambar', true) }
    }
    return out
  },
  uploadFonts: async (files) => {
    const out: AssetRecord[] = []
    for (const f of files) {
      // Nama ini masuk ke CSS dan file ekspor, jadi hanya huruf, angka, spasi, dan tanda hubung
      const name = f.name.replace(/\.\w+$/, '').replace(/[^\p{L}\p{N} -]+/gu, ' ').trim() || 'Font saya'
      const rec: AssetRecord = { id: uid(), name, kind: 'font', width: 0, height: 0, blob: f, addedAt: Date.now() }
      try { await registerFont(rec); await get().addRecord(rec); out.push(rec) } catch { useUI.getState().notify(`"${f.name}" bukan file font yang bisa dibaca`, true) }
    }
    return out
  },
  removeAsset: async (id) => {
    set((s) => ({ assets: s.assets.filter((a) => a.id !== id) }))
    unregisterAsset(id)
    await persist(idb.del('assets', id))
    // Mask subjek milik foto ini ikut dibuang
    for (const m of get().assets.filter((a) => (a.kind === 'mask' || a.kind === 'depth') && a.name.startsWith(`asset:${id}`))) await get().removeAsset(m.id)
  },
  saveTemplate: async (t) => { set((s) => ({ templates: [t, ...s.templates] })); await persist(idb.put('templates', t)) },
  removeTemplate: async (id) => { set((s) => ({ templates: s.templates.filter((t) => t.id !== id) })); await persist(idb.del('templates', id)) },
  savePreset: async (p) => { set((s) => ({ presets: [p, ...s.presets] })); await persist(idb.put('presets', p)) },
  removePreset: async (id) => { set((s) => ({ presets: s.presets.filter((p) => p.id !== id) })); await persist(idb.del('presets', id)) },
  setBrand: (p) => { const brand = { ...get().brand, ...p }; set({ brand }); void persist(idb.put('kv', brand, 'brand')) },
}))

/** Foto yang masih dipakai proyek atau template mana pun tidak boleh dihapus dari penyimpanan. */
export async function assetInUse(id: string, current: DesignDoc | null): Promise<boolean> {
  const needle = `"asset:${id}"`
  if (current && JSON.stringify(current).includes(needle)) return true
  const all = [...(await idb.all<DesignDoc>('projects')), ...useAssets.getState().templates]
  return all.some((d) => JSON.stringify(d).includes(needle))
}
