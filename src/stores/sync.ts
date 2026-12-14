import type { AssetRecord, BrandKit, DesignDoc, TemplateDef } from '../types'
import type { GradePreset } from '../engines/colorGrading/types'
import { idb, onLocalChange, quiet, type Store } from '../lib/idb'
import { client, cloudConfigured, useCloud, type CloudUser, type Neon } from '../lib/cloud'
import { registerAsset } from '../lib/images'
import { registerFont } from '../lib/fonts'
import { upgradeDoc, upgradePreset } from '../engine/migrate'
import { thumbnail } from '../export/render'
import { useAssets } from './assetStore'
import { useDoc } from './documentStore'
import { useUI } from './uiStore'

/*
 * Sinkronisasi cloud (Neon: Neon Auth + Data API). IndexedDB tetap sumber utama: editor, autosave,
 * dan kerja tanpa internet tidak berubah. Setiap tulisan lokal dicatat di "pending" lalu dikirim;
 * perubahan dari perangkat lain diambil lewat kolom synced_at. Bila dua perangkat mengubah hal yang
 * sama, versi dengan updated_at terbaru menang (dijaga juga oleh trigger di database). Isi foto
 * disimpan sebagai potongan base64 di tabel cravto_chunks (skema di neon/schema.sql).
 */

export type Kind = 'project' | 'asset' | 'template' | 'preset' | 'brand'
const STORE_OF: Record<Kind, Store> = { project: 'projects', asset: 'assets', template: 'templates', preset: 'presets', brand: 'kv' }
const KIND_OF: Partial<Record<Store, Kind>> = { projects: 'project', assets: 'asset', templates: 'template', presets: 'preset' }
const TABLE = 'cravto_items', CHUNKS = 'cravto_chunks', PAGE = 200
/** 768 KB per potong (~1 MB setelah base64). */
const CHUNK = 768 * 1024
/** Batas foto/font yang ikut disimpan online; yang lebih besar tetap ada di browser ini. */
export const MAX_CLOUD_FILE = 25 * 1024 * 1024
/** Jumlah potongan untuk file sebesar ini (minimal 1, juga untuk file kosong). */
export const chunkCount = (size: number) => Math.max(1, Math.ceil(size / CHUNK))

export const kindOf = (store: Store, key: string): Kind | null => (store === 'kv' ? (key === 'brand' ? 'brand' : null) : KIND_OF[store] ?? null)

/** Versi cloud dipakai hanya bila lebih baru dari yang sudah dikenal dan dari perubahan lokal yang belum terkirim. */
export const shouldApply = (remoteAt: number, knownAt = 0, pendingAt = 0) => remoteAt > knownAt && remoteAt > pendingAt

interface Row { kind: Kind; id: string; data: unknown; updated_at: number; deleted: boolean; synced_at: string }
interface AssetMeta { name: string; kind: AssetRecord['kind']; width: number; height: number; addedAt: number; type?: string; chunks?: number }
interface UserState { cursor: string | null; known: Record<string, number> }

let pending: Record<string, number> = {}
let user: CloudUser | null = null
let state: UserState = { cursor: null, known: {} }
let running: Promise<void> | null = null, again = false, pushTimer = 0, lastPull = 0
let firstSync: Promise<void> | null = null

const asUser = (u?: { id: string; email?: string | null } | null): CloudUser | null => (u ? { id: u.id, email: u.email ?? undefined } : null)
const split = (key: string) => { const i = key.indexOf(':'); return [key.slice(0, i) as Kind, key.slice(i + 1)] as const }
const say = (p: Parameters<ReturnType<typeof useCloud.getState>['set']>[0]) => useCloud.getState().set(p)

async function persist() {
  await quiet.put('kv', pending, 'cloud:pending').catch(() => {})
  if (user) await quiet.put('kv', state, `cloud:user:${user.id}`).catch(() => {})
}

/** Dikirim paling lambat 4 detik sesudah perubahan pertama, walau pengguna terus mengedit. */
function schedulePush() {
  if (pushTimer) return
  pushTimer = window.setTimeout(() => { pushTimer = 0; void syncNow() }, 4000)
}

// ---------------- Kirim ----------------
const toData = (kind: Kind, v: unknown): unknown => {
  if (kind !== 'asset') return v
  const a = v as AssetRecord
  return { name: a.name, kind: a.kind, width: a.width, height: a.height, addedAt: a.addedAt, type: a.blob.type || undefined } satisfies AssetMeta
}

const toB64 = (b: Blob) => new Promise<string>((resolve, reject) => {
  const r = new FileReader()
  r.onload = () => { const url = String(r.result); resolve(url.slice(url.indexOf(',') + 1)) }
  r.onerror = () => reject(r.error ?? new Error('Foto tidak bisa dibaca'))
  r.readAsDataURL(b)
})
const fromB64 = (s: string) => {
  const bin = atob(s), out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return new Blob([out])
}

async function uploadFile(db: Neon, id: string, at: number, blob: Blob) {
  const n = chunkCount(blob.size)
  for (let i = 0; i < n; i++) {
    const body = await toB64(blob.slice(i * CHUNK, (i + 1) * CHUNK))
    const { error } = await db.rpc('cravto_put_chunk', { p_asset: id, p_at: at, p_idx: i, p_total: n, p_body: body })
    if (error) throw error
  }
  return n
}

async function push(db: Neon) {
  const rows: { key: string; at: number; row: Record<string, unknown> }[] = []
  for (const key of Object.keys(pending)) {
    const at = pending[key], [kind, id] = split(key)
    const value = await idb.get<unknown>(STORE_OF[kind], id)
    let data = value ? toData(kind, value) : null
    if (kind === 'asset' && value) {
      const a = value as AssetRecord
      if (a.blob.size > MAX_CLOUD_FILE) {
        // Tetap ada di browser ini, hanya tidak ikut disimpan online
        delete pending[key]
        useUI.getState().notify(`"${a.name}" terlalu besar untuk disimpan online (maks. 25 MB); tetap ada di browser ini`, true)
        continue
      }
      data = { ...(data as AssetMeta), chunks: await uploadFile(db, id, at, a.blob) } satisfies AssetMeta
    }
    rows.push({ key, at, row: { kind, id, data, deleted: !value, updated_at: at } })
  }
  for (let i = 0; i < rows.length; i += 50) {
    const chunk = rows.slice(i, i + 50)
    const { error } = await db.rpc('cravto_push', { items: chunk.map((r) => r.row) })
    if (error) throw error
    for (const r of chunk) {
      state.known[r.key] = Math.max(state.known[r.key] ?? 0, r.at)
      if (pending[r.key] === r.at) delete pending[r.key]
    }
  }
}

/** Ambil isi foto. null = belum lengkap (dicoba lagi pada sinkron berikutnya). */
async function download(db: Neon, id: string, at: number, n: number): Promise<Blob[] | null> {
  const parts: Blob[] = []
  for (let i = 0; i < n; i += 4) {
    const end = Math.min(n, i + 4)
    const { data, error } = await db.from(CHUNKS).select('idx,body').eq('asset_id', id).eq('at', at).gte('idx', i).lt('idx', end).order('idx')
    if (error) throw error
    const got = (data ?? []) as unknown as { idx: number; body: string }[]
    if (got.length !== end - i) return null
    for (const c of got) parts.push(fromB64(c.body))
  }
  return parts
}

// ---------------- Ambil ----------------
async function apply(db: Neon, r: Row, changed: DesignDoc[]) {
  r.updated_at = Number(r.updated_at)
  const key = `${r.kind}:${r.id}`
  if (!shouldApply(r.updated_at, state.known[key], pending[key])) return
  const open = useDoc.getState()
  if (r.kind === 'project' && open.doc?.id === r.id && (r.deleted || open.save !== 'saved')) return // proyek yang sedang diedit tidak ditimpa
  const assets = useAssets.getState()
  if (r.deleted) {
    await quiet.del(STORE_OF[r.kind], r.id)
    if (r.kind === 'project') { await quiet.del('kv', `thumb:${r.id}`); changed.push({ id: r.id } as DesignDoc) }
    if (r.kind === 'asset') useAssets.setState({ assets: assets.assets.filter((a) => a.id !== r.id) })
    if (r.kind === 'template') useAssets.setState({ templates: assets.templates.filter((t) => t.id !== r.id) })
    if (r.kind === 'preset') useAssets.setState({ presets: assets.presets.filter((p) => p.id !== r.id) })
  } else if (r.kind === 'project') {
    const doc = r.data as DesignDoc
    await quiet.put('projects', doc)
    if (open.doc?.id === doc.id) {
      const pageId = useUI.getState().pageId
      open.open(doc)
      if (!doc.pages.some((p) => p.id === pageId)) useUI.getState().set({ pageId: doc.pages[0].id, sel: [] })
      useUI.getState().notify('Proyek ini diperbarui dari perangkat lain')
    }
    changed.push(doc)
  } else if (r.kind === 'asset') {
    const meta = r.data as AssetMeta
    const parts = await download(db, r.id, r.updated_at, meta.chunks ?? 1)
    if (!parts) return // belum lengkap; tidak dicatat sebagai dikenal, jadi diambil lagi nanti
    const rec: AssetRecord = { id: r.id, name: meta.name, kind: meta.kind, width: meta.width, height: meta.height, addedAt: meta.addedAt, blob: new Blob(parts, { type: meta.type ?? '' }) }
    await quiet.put('assets', rec)
    registerAsset(rec)
    if (rec.kind === 'font') void registerFont(rec).catch(() => {})
    useAssets.setState((s) => ({ assets: [rec, ...s.assets.filter((a) => a.id !== rec.id)].sort((a, b) => b.addedAt - a.addedAt) }))
  } else if (r.kind === 'template') {
    const t = r.data as TemplateDef
    await quiet.put('templates', t)
    useAssets.setState((s) => ({ templates: [upgradeDoc(t), ...s.templates.filter((x) => x.id !== t.id)] }))
  } else if (r.kind === 'preset') {
    const p = r.data as GradePreset
    await quiet.put('presets', p)
    useAssets.setState((s) => ({ presets: [upgradePreset(p), ...s.presets.filter((x) => x.id !== p.id)] }))
  } else {
    await quiet.put('kv', r.data, 'brand')
    useAssets.setState({ brand: r.data as BrandKit })
  }
  state.known[key] = r.updated_at
  if ((pending[key] ?? 0) <= r.updated_at) delete pending[key]
}

async function pull(db: Neon) {
  // Mundur 5 detik supaya baris yang selesai ditulis bersamaan tidak terlewat; yang sudah dikenal dilewati
  let from = state.cursor ? new Date(Date.parse(state.cursor) - 5000).toISOString() : '1970-01-01T00:00:00Z'
  const changed: DesignDoc[] = []
  for (;;) {
    const { data, error } = await db.from(TABLE).select('kind,id,data,updated_at,deleted,synced_at').gt('synced_at', from).order('synced_at').limit(PAGE)
    if (error) throw error
    const rows = (data ?? []) as unknown as Row[]
    // Foto lebih dulu supaya thumbnail proyek yang memakainya bisa langsung digambar
    for (const r of [...rows].sort((a, b) => Number(b.kind === 'asset') - Number(a.kind === 'asset'))) await apply(db, r, changed)
    if (rows.length) state.cursor = from = rows[rows.length - 1].synced_at
    if (rows.length < PAGE) break
  }
  lastPull = Date.now()
  if (!changed.length) return
  say({ rev: useCloud.getState().rev + 1 })
  await Promise.all(changed.filter((d) => d.pages).map((d) => thumbnail(d, d.pages[0], 480).then((t) => quiet.put('kv', t, `thumb:${d.id}`)).catch(() => {})))
  say({ rev: useCloud.getState().rev + 1 })
}

/** Kirim perubahan lokal lalu ambil perubahan dari perangkat lain. */
export function syncNow(): Promise<void> {
  if (!user) return Promise.resolve()
  if (running) { again = true; return running }
  const uid = user.id
  running = (async () => {
    say({ status: 'syncing', error: null })
    try {
      const db = await client()
      do { again = false; await push(db); await pull(db) } while (again && user?.id === uid)
      say({ status: 'idle', lastSync: Date.now() })
    } catch (e) {
      say({ status: navigator.onLine ? 'error' : 'offline', error: e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e) })
    } finally {
      running = null
      await persist()
    }
  })()
  return running
}

/** Pertama kali masuk di browser ini: semua yang sudah ada ikut disimpan ke akun. Waktunya memakai waktu aslinya, jadi versi cloud yang lebih baru tetap menang. */
async function adoptLocal() {
  const [projects, assets, templates, presets, brand] = await Promise.all([
    idb.all<DesignDoc>('projects'), idb.all<AssetRecord>('assets'), idb.all<TemplateDef>('templates'), idb.all<GradePreset>('presets'), idb.get<BrandKit>('kv', 'brand'),
  ])
  const add = (key: string, at: number) => { pending[key] = Math.max(pending[key] ?? 0, at) }
  projects.forEach((p) => add(`project:${p.id}`, p.updatedAt || 1))
  assets.forEach((a) => add(`asset:${a.id}`, a.addedAt || 1))
  templates.forEach((t) => add(`template:${t.id}`, 1))
  presets.forEach((p) => add(`preset:${p.id}`, 1))
  if (brand) add('brand:brand', 1)
}

async function signedIn(u: CloudUser | null) {
  if ((u?.id ?? null) === (user?.id ?? null)) return
  user = u
  if (!u) { say({ user: null, status: 'off', lastSync: null, error: null }); firstSync = Promise.resolve(); return }
  say({ user: u, status: 'syncing' })
  const saved = await idb.get<UserState>('kv', `cloud:user:${u.id}`).catch(() => undefined)
  state = saved ?? { cursor: null, known: {} }
  if (!saved) await adoptLocal()
  firstSync = syncNow()
  await firstSync
}

/** Tunggu sinkron pertama (maks. 8 detik). true = sedang masuk, jadi layak dicari lagi di penyimpanan. */
export async function waitFirstSync(): Promise<boolean> {
  if (!cloudConfigured || !firstSync) return false
  await Promise.race([firstSync, new Promise((r) => setTimeout(r, 8000))])
  return !!user
}

/** Mulai sinkronisasi bila Neon sudah diatur. Tanpa pengaturan, tidak melakukan apa-apa. */
export function startCloud(): () => void {
  if (!cloudConfigured) return () => {}
  let stopped = false
  const cleanups: (() => void)[] = []
  firstSync = (async () => {
    pending = (await idb.get<Record<string, number>>('kv', 'cloud:pending').catch(() => undefined)) ?? {}
    cleanups.push(onLocalChange((store, key) => {
      const kind = kindOf(store, key)
      if (!kind) return
      pending[`${kind}:${key}`] = Date.now()
      void quiet.put('kv', pending, 'cloud:pending').catch(() => {})
      if (user) schedulePush()
    }))
    const db = await client()
    const { data } = await db.auth.getSession()
    if (stopped) return
    // Tunda sebentar supaya tidak memanggil layanan akun dari dalam callback-nya sendiri
    const { data: { subscription } } = db.auth.onAuthStateChange((_e, session) => { setTimeout(() => void signedIn(asUser(session?.user)), 0) })
    cleanups.push(() => subscription.unsubscribe())
    await signedIn(asUser(data.session?.user))
  })().catch(() => { say({ status: 'error', error: 'Layanan akun tidak bisa dihubungi' }) })

  const wake = () => { if (user && document.visibilityState === 'visible' && Date.now() - lastPull > 20_000) void syncNow() }
  const online = () => { if (user) void syncNow() }
  const timer = window.setInterval(wake, 60_000)
  window.addEventListener('focus', wake)
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('online', online)
  cleanups.push(() => { clearInterval(timer); clearTimeout(pushTimer); pushTimer = 0; window.removeEventListener('focus', wake); document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', online) })
  return () => { stopped = true; cleanups.forEach((f) => f()) }
}
