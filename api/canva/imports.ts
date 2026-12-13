// Vercel Function: meneruskan PPTX ke Canva Design Import API memakai token dari cookie.
const json = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const BASE = 'https://api.canva.com/rest/v1/imports'
const tokenOf = (r: Request) => /(?:^|;\s*)canva_token=([^;\s]+)/.exec(r.headers.get('cookie') ?? '')?.[1]

interface CanvaJob { job?: { id: string; status: string; error?: { message?: string }; result?: { designs?: { urls?: { edit_url?: string } }[] } }; message?: string }
async function reply(r: Response): Promise<Response> {
  const b = (await r.json().catch(() => ({}))) as CanvaJob
  if (r.status === 401) return json({ error: 'Izin Canva sudah habis' }, 401)
  if (!r.ok || !b.job) return json({ error: r.status === 429 ? 'Terlalu banyak permintaan ke Canva. Tunggu sebentar.' : b.message ?? 'Canva menolak file ini' }, 502)
  return json({ id: b.job.id, status: b.job.status, edit_url: b.job.result?.designs?.[0]?.urls?.edit_url, error: b.job.error?.message })
}

export async function POST(request: Request): Promise<Response> {
  const token = tokenOf(request)
  if (!token) return json({ error: 'Belum tersambung ke Canva' }, 401)
  let title = 'Desain Cravto'
  try { title = decodeURIComponent(request.headers.get('x-design-title') ?? '').slice(0, 50) || title } catch { /* judul rusak: pakai bawaan */ }
  const title_base64 = btoa(String.fromCharCode(...new TextEncoder().encode(title)))
  return reply(await fetch(BASE, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream',
      'Import-Metadata': JSON.stringify({ title_base64, mime_type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }),
    },
    body: await request.arrayBuffer(),
  }))
}

export async function GET(request: Request): Promise<Response> {
  const token = tokenOf(request), id = new URL(request.url).searchParams.get('id') ?? ''
  if (!token) return json({ error: 'Belum tersambung ke Canva' }, 401)
  if (!/^[\w-]{1,80}$/.test(id)) return json({ error: 'Permintaan tidak valid' }, 400)
  return reply(await fetch(`${BASE}/${id}`, { headers: { Authorization: `Bearer ${token}` } }))
}
