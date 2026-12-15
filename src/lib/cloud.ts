import { create } from 'zustand'

// Dua alamat publik dari Neon (aman di browser): Neon Auth dan Data API.
// Kosong = fitur akun mati dan aplikasi bekerja seperti dulu, hanya di browser.
const AUTH_URL = import.meta.env.VITE_NEON_AUTH_URL as string | undefined
const DATA_URL = import.meta.env.VITE_NEON_DATA_API_URL as string | undefined
export const cloudConfigured = !!(AUTH_URL && DATA_URL)

// API gaya Supabase dari SDK Neon: auth.signInWithPassword, auth.onAuthStateChange, from(), rpc()
const make = () => import('@neon/neon-js/supabase').then(({ createClient }) => createClient({ auth: { url: AUTH_URL! }, dataApi: { url: DATA_URL! } }))
let cp: ReturnType<typeof make> | null = null
/** Pustaka Neon baru diunduh bila fitur akun aktif. */
export const client = () => (cp ??= make())
export type Neon = Awaited<ReturnType<typeof make>>

export type CloudStatus = 'off' | 'idle' | 'syncing' | 'error' | 'offline'
export interface CloudUser { id: string; email?: string }

interface CloudState {
  user: CloudUser | null
  status: CloudStatus
  error: string | null
  lastSync: number | null
  /** Naik setiap ada proyek yang berubah dari perangkat lain (Beranda memuat ulang daftarnya). */
  rev: number
  set: (p: Partial<CloudState>) => void
}

export const useCloud = create<CloudState>((set) => ({
  user: null, status: 'off', error: null, lastSync: null, rev: 0,
  set: (p) => set(p),
}))

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'Email atau kata sandi salah',
  user_already_exists: 'Email ini sudah terdaftar. Pilih Masuk.',
  email_exists: 'Email ini sudah terdaftar. Pilih Masuk.',
  weak_password: 'Kata sandi terlalu lemah',
  email_address_invalid: 'Alamat email tidak valid',
  over_request_rate_limit: 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.',
}
const fail = (e: { code?: string; message?: string }) => new Error((e.code && MESSAGES[e.code]) || e.message || 'Gagal masuk')

/** Masuk, atau buat akun baru, dengan email dan kata sandi. */
export async function signInWithPassword(email: string, password: string, isNew: boolean) {
  const db = await client()
  const { error } = isNew
    ? await db.auth.signUp({ email, password, options: { data: { displayName: email.split('@')[0] } } })
    : await db.auth.signInWithPassword({ email, password })
  if (error) throw fail(error)
}

export async function signOut() {
  const db = await client()
  await db.auth.signOut()
}
