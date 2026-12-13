// Tier 2: kirim PPTX langsung ke akun Canva lewat Connect API (OAuth 2 + PKCE, lalu Design Import).
// Client secret dan token tidak pernah sampai ke browser: keduanya dipegang fungsi server di /api/canva.
// Aktif bila CANVA_CLIENT_ID dan CANVA_REDIRECT_URI diisi saat build, dan CANVA_CLIENT_SECRET ada di server.
const CLIENT_ID = import.meta.env.CANVA_CLIENT_ID as string | undefined
const REDIRECT_URI = import.meta.env.CANVA_REDIRECT_URI as string | undefined
export const canvaReady = !!CLIENT_ID && !!REDIRECT_URI
/** Batas isi permintaan Vercel Function adalah 4,5 MB */
const DIRECT_LIMIT = 4.4e6

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const random = () => b64url(crypto.getRandomValues(new Uint8Array(48)))

async function api<T>(path: string, init: RequestInit): Promise<T> {
  const r = await fetch(`/api/canva/${path}`, init)
  const body = (await r.json().catch(() => ({}))) as T & { error?: string }
  if (!r.ok) throw Object.assign(new Error(body.error ?? `Canva menolak permintaan (${r.status})`), { status: r.status })
  return body
}

/** Minta izin Canva di jendela yang sudah dibuka dari klik pengguna. */
async function authorize(popup: Window | null): Promise<void> {
  if (!popup) throw new Error('Jendela izin Canva diblokir browser. Izinkan pop-up untuk situs ini.')
  const verifier = random(), state = random()
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  popup.location.href = `https://www.canva.com/api/oauth/authorize?${new URLSearchParams({ code_challenge: challenge, code_challenge_method: 'S256', scope: 'design:content:write', response_type: 'code', client_id: CLIENT_ID!, state, redirect_uri: REDIRECT_URI! })}`
  const code = await new Promise<string>((res, rej) => {
    const ch = new BroadcastChannel('cravto-canva')
    const done = (fn: () => void) => { ch.close(); clearTimeout(t); fn() }
    const t = setTimeout(() => done(() => rej(new Error('Izin Canva tidak selesai dalam 5 menit'))), 300_000)
    ch.onmessage = ({ data }: MessageEvent<{ code?: string; state?: string }>) => {
      if (data.state !== state) return // balasan dari percobaan lain
      done(() => (data.code ? res(data.code) : rej(new Error('Izin Canva dibatalkan'))))
    }
  })
  await api('token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, verifier }) })
}

interface Job { id: string; status: 'in_progress' | 'success' | 'failed'; edit_url?: string; error?: string }

/** Impor PPTX menjadi desain Canva; mengembalikan tautan edit. `popup` dipakai untuk izin bila belum tersambung. */
export async function sendToCanva(file: Blob, title: string, popup: Window | null, step: (t: string) => void): Promise<string> {
  if (!canvaReady) throw new Error('Sambungan Canva belum dikonfigurasi')
  if (file.size > DIRECT_LIMIT) throw new Error(`File ${(file.size / 1e6).toFixed(1)} MB melebihi batas kirim langsung 4,4 MB. Unduh PPTX-nya, lalu impor di Canva.`)
  const start = () => { step('Mengirim ke Canva'); return api<Job>('imports', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Design-Title': encodeURIComponent(title.slice(0, 50)) }, body: file }) }
  let job: Job
  try { job = await start() } catch (e) {
    if ((e as { status?: number }).status !== 401) throw e
    step('Menunggu izin di jendela Canva')
    await authorize(popup)
    job = await start()
  }
  for (let wait = 1500; job.status === 'in_progress'; wait = Math.min(wait * 1.4, 6000)) {
    step('Canva sedang mengimpor')
    await new Promise((r) => setTimeout(r, wait))
    job = await api<Job>(`imports?id=${encodeURIComponent(job.id)}`, {})
  }
  if (job.status !== 'success' || !job.edit_url) throw new Error(job.error ?? 'Canva gagal mengimpor file ini')
  return job.edit_url
}
