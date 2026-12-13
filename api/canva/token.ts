// Vercel Function: menukar kode OAuth Canva menjadi token. Token disimpan di cookie HttpOnly, tidak pernah dikirim ke JavaScript.
declare const process: { env: Record<string, string | undefined> }
const json = (body: object, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

export async function POST(request: Request): Promise<Response> {
  const { CANVA_CLIENT_ID: id, CANVA_CLIENT_SECRET: secret, CANVA_REDIRECT_URI: redirect } = process.env
  if (!id || !secret || !redirect) return json({ error: 'Sambungan Canva belum dikonfigurasi di server' }, 501)
  const { code, verifier } = (await request.json().catch(() => ({}))) as { code?: unknown; verifier?: unknown }
  if (typeof code !== 'string' || typeof verifier !== 'string' || code.length > 4096 || !/^[\w-]{43,128}$/.test(verifier)) return json({ error: 'Permintaan tidak valid' }, 400)
  const r = await fetch('https://api.canva.com/rest/v1/oauth/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${btoa(`${id}:${secret}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirect }),
  })
  const t = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number }
  if (!r.ok || !t.access_token) return json({ error: 'Canva menolak izin ini. Coba sambungkan lagi.' }, 502)
  // shortcut: tanpa refresh token, pengguna memberi izin lagi setelah token habis; simpan refresh token bila itu mengganggu
  return json({ ok: true }, 200, { 'Set-Cookie': `canva_token=${t.access_token}; Path=/api/canva; HttpOnly; Secure; SameSite=Strict; Max-Age=${Math.max(60, (t.expires_in ?? 3600) - 60)}` })
}
