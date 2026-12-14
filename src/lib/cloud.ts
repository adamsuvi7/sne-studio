import { create } from 'zustand'

// Dua nilai publik (aman di browser): alamat proyek Supabase dan kunci publishable/anon.
// Kosong = fitur akun mati dan aplikasi bekerja seperti dulu, hanya di browser.
const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
export const cloudConfigured = !!(URL_ && KEY)

const make = () => import('@supabase/supabase-js').then(({ createClient }) => createClient(URL_!, KEY!, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
}))
let cp: ReturnType<typeof make> | null = null
/** Pustaka Supabase baru diunduh bila fitur akun aktif. */
export const client = () => (cp ??= make())
export type Supabase = Awaited<ReturnType<typeof make>>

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

/** Kirim link masuk ke email. Akun dibuat otomatis saat pertama kali masuk. */
export async function sendLoginLink(email: string) {
  const sb = await client()
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/` } })
  if (error) throw error
}

export async function signOut() {
  const sb = await client()
  await sb.auth.signOut()
}
