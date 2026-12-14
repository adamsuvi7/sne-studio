import type { User } from '@supabase/supabase-js'
import type { AssetRecord, BrandKit, DesignDoc, TemplateDef } from '../types'
import type { GradePreset } from '../engines/colorGrading/types'
import { idb, onLocalChange, quiet, type Store } from '../lib/idb'
import { client, cloudConfigured, useCloud, type Supabase } from '../lib/cloud'
import { registerAsset } from '../lib/images'
import { registerFont } from '../lib/fonts'
import { upgradeDoc, upgradePreset } from '../engine/migrate'
import { thumbnail } from '../export/render'
import { useAssets } from './assetStore'
import { useDoc } from './documentStore'
import { useUI } from './uiStore'

/*
 * Sinkronisasi cloud (Supabase). IndexedDB tetap sumber utama: editor, autosave, dan kerja tanpa
 * internet tidak berubah. Setiap tulisan lokal dicatat di "pending" lalu dikirim; perubahan dari
 * perangkat lain diambil lewat kolom synced_at. Bila dua perangkat mengubah hal yang sama, versi
 * dengan updated_at terbaru menang (dijaga juga oleh trigger di database).
 */

export type Kind = 'project' | 'asset' | 'template' | 'preset' | 'brand'
const STORE_OF: Record<Kind, Store> = { project: 'projects', asset: 'assets', template: 'templates', preset: 'presets', brand: 'kv' }
const KIND_OF: Partial<Record<Store, Kind>> = { projects: 'project', assets: 'asset', templates: 'template', presets: 'preset' }
const TABLE = 'cravto_items', BUCKET = 'cravto-assets', PAGE = 200

export const kindOf = (store: Store, key: string): Kind | null => (store === 'kv' ? (key === 'brand' ? 'brand' : null) : KIND_OF[store] ?? null)

/** Versi cloud dipakai hanya bila lebih baru dari yang sudah dikenal dan dari perubahan lokal yang belum terkirim. */
export const shouldApply = (remoteAt: number, knownAt = 0, pendingAt = 0) => remoteAt > knownAt && remoteAt > pendingAt

interface Row { kind: Kind; id: string; data: unknown; updated_at: number; deleted: boolean; synced_at: string }
interface AssetMeta { name: string; kind: AssetRecord['kind']; width: number; height: number; addedAt: number; type?: string }
interface UserState { cursor: string | null; known: Record<string, number> }

let pending: Record<string, number> = {}
let user: User | null = null
let state: UserState = { cursor: null, known: {} }
let running: Promise<void> | null = null, again = false, pushTimer = 0, lastPull = 0
let firstSync: Promise<void> | null = null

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

const tooBig = (e: { message?: string; statusCode?: string | number; status?: number }) => /maximum allowed size|too large/i.test(e.message ?? '') || String(e.statusCode ?? e.status) === '413'

async function push(sb: Supabase, uid: string) {
  const rows: { key: string; at: number; row: Record<string, unknown> }[] = []
  for (const key of Object.keys(pending)) {
    const at = pending[key], [kind, id] = split(key)
    const value = await idb.get<unknown>(STORE_OF[kind], id)
    if (kind === 'asset') {
      if (value) {
        const a = value as AssetRecord
        const { error } = await sb.storage.from(BUCKET).upload(`${uid}/${id}`, a.blob, { upsert: true, contentType: a.blob.type || 'application/octet-stream' })
        if (error && tooBig(error as { message?: string; statusCode?: string | number; status?: number })) {
          // Foto di atas 50 MB tidak bisa disimpan online, tapi tetap ada di browser ini
          delete pending[key]
          useUI.getState().notify(`"${a.name}" terlalu besar untuk disimpan online (maks. 50 MB); tetap ada di browser ini`, true)
          continue
        }
        if (error) throw error
      } else await sb.storage.from(BUCKET).remove([`${uid}/${id}`])
    }
    rows.push({ key, at, row: { user_id: uid, kind, id, data: value ? toData(kind, value) : null, deleted: !value, updated_at: at } })
  }
  for (let i = 0; i < rows.length; i += 50) {
    const chunk = rows.slice(i, i + 50)
    const { error } = await sb.from(TABLE).upsert(chunk.map((r) => r.row), { onConflict: 'user_id,kind,id' })
    if (error) throw error
    for (const r of chunk) {
      state.known[r.key] = Math.max(state.known[r.key] ?? 0, r.at)
      if (pending[r.key] === r.at) delete pending[r.key]
    }
  }
}

// ---------------- Ambil ----------------
async function apply(sb: Supabase, uid: string, r: Row, changed: DesignDoc[]) {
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
    const { data, error } = await sb.storage.from(BUCKET).download(`${uid}/${r.id}`)
    if (error || !data) return // dicoba lagi saat foto ini berubah lagi
    const rec: AssetRecord = { id: r.id, name: meta.name, kind: meta.kind, width: meta.width, height: meta.height, addedAt: meta.addedAt, blob: meta.type ? new Blob([data], { type: meta.type }) : data }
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

async function pull(sb: Supabase, uid: string) {
  // Mundur 5 detik supaya baris yang selesai ditulis bersamaan tidak terlewat; yang sudah dikenal dilewati
  let from = state.cursor ? new Date(Date.parse(state.cursor) - 5000).toISOString() : '1970-01-01T00:00:00Z'
  const changed: DesignDoc[] = []
  for (;;) {
    const { data, error } = await sb.from(TABLE).select('kind,id,data,updated_at,deleted,synced_at').gt('synced_at', from).order('synced_at').limit(PAGE)
    if (error) throw error
    const rows = (data ?? []) as unknown as Row[]
    // Foto lebih dulu supaya thumbnail proyek yang memakainya bisa langsung digambar
    for (const r of [...rows].sort((a, b) => Number(b.kind === 'asset') - Number(a.kind === 'asset'))) await apply(sb, uid, r, changed)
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
      const sb = await client()
      do { again = false; await push(sb, uid); await pull(sb, uid) } while (again && user?.id === uid)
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

async function signedIn(u: User | null) {
  if ((u?.id ?? null) === (user?.id ?? null)) return
  user = u
  if (!u) { say({ user: null, status: 'off', lastSync: null, error: null }); firstSync = Promise.resolve(); return }
  say({ user: { id: u.id, email: u.email }, status: 'syncing' })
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

/** Mulai sinkronisasi bila Supabase sudah diatur. Tanpa pengaturan, tidak melakukan apa-apa. */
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
    const sb = await client()
    const { data } = await sb.auth.getSession()
    // Link masuk kembali dengan ?code=...; bersihkan alamatnya
    if (new URLSearchParams(location.search).has('code')) history.replaceState(null, '', location.pathname + location.hash)
    if (stopped) return
    // Jangan memanggil Supabase langsung di dalam callback ini (bisa macet); tunda sebentar
    const { data: { subscription } } = sb.auth.onAuthStateChange((_e, session) => { setTimeout(() => void signedIn(session?.user ?? null), 0) })
    cleanups.push(() => subscription.unsubscribe())
    await signedIn(data.session?.user ?? null)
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
