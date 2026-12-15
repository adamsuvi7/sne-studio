export const STORES = ['projects', 'assets', 'templates', 'presets', 'kv'] as const
export type Store = (typeof STORES)[number]

let dbp: Promise<IDBDatabase> | null = null
function db() {
  return (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('cravto-studio', 1)
    r.onupgradeneeded = () => STORES.forEach((s) => r.result.createObjectStore(s, s === 'kv' ? undefined : { keyPath: 'id' }))
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  }))
}

async function run<T>(store: Store, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const tx = (await db()).transaction(store, mode)
  const req = work(tx.objectStore(store))
  return new Promise((res, rej) => {
    tx.oncomplete = () => res(req.result as T)
    tx.onerror = tx.onabort = () => rej(tx.error)
  })
}

/** Tulis tanpa memberi tahu sinkronisasi cloud: dipakai untuk data yang justru datang dari cloud. */
export const quiet = {
  put: (s: Store, value: unknown, key?: string) => run<void>(s, 'readwrite', (o) => o.put(value, key)),
  del: (s: Store, key: string) => run<void>(s, 'readwrite', (o) => o.delete(key)),
}

type Listener = (store: Store, key: string) => void
const listeners = new Set<Listener>()
/** Dipanggil sesudah setiap perubahan lokal (lihat stores/sync.ts). */
export function onLocalChange(fn: Listener) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
const tell = (s: Store, key: string) => listeners.forEach((fn) => { try { fn(s, key) } catch { /* sinkronisasi tidak boleh menggagalkan penyimpanan */ } })

export const idb = {
  get: <T>(s: Store, key: string) => run<T | undefined>(s, 'readonly', (o) => o.get(key)),
  all: <T>(s: Store) => run<T[]>(s, 'readonly', (o) => o.getAll()),
  put: async (s: Store, value: unknown, key?: string): Promise<void> => { await quiet.put(s, value, key); tell(s, key ?? (value as { id: string }).id) },
  del: async (s: Store, key: string): Promise<void> => { await quiet.del(s, key); tell(s, key) },
}

/** Foto Galeri dari studio lama (IndexedDB "sne-studio"); hanya dibaca. */
export async function readLegacyGallery(): Promise<{ id: string; src: string; label?: string }[]> {
  const list = await indexedDB.databases?.()
  if (!list?.some((d) => d.name === 'sne-studio')) return []
  return new Promise((res) => {
    const r = indexedDB.open('sne-studio')
    r.onerror = () => res([])
    r.onsuccess = () => {
      const d = r.result
      const done = (v: { id: string; src: string }[]) => { d.close(); res(v) }
      if (!d.objectStoreNames.contains('gallery')) return done([])
      const q = d.transaction('gallery').objectStore('gallery').getAll()
      q.onsuccess = () => done(q.result)
      q.onerror = () => done([])
    }
  })
}
