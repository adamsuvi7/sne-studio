/**
 * Jembatan ke server MCP lokal (`mcp/server.mjs`). Hanya hidup bila halaman disajikan server itu
 * (ditandai `window.__CRAVTO_MCP__`); situs live tidak pernah menyambung ke mana pun.
 */
export type Note = (text: string) => void
export interface Reply {
  /** Teks atau data yang dibaca alatnya */
  text?: unknown
  /** Gambar yang dilihat langsung oleh alatnya */
  images?: Blob[]
  /** Berkas yang disimpan ke disk */
  files?: [name: string, blob: Blob][]
}
export type Handler = (args: never, note: Note) => Promise<Reply | string>

const build = () => (typeof window === 'undefined' ? undefined : (window as { __CRAVTO_MCP__?: string }).__CRAVTO_MCP__)
export const viaMcp = () => !!build()

const base64 = (b: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader()
  r.onload = () => res((r.result as string).slice((r.result as string).indexOf(',') + 1))
  r.onerror = () => rej(r.error)
  r.readAsDataURL(b)
})
async function send(path: string, body: BodyInit): Promise<Response> {
  const r = await fetch(`/bridge/${path}`, { method: 'POST', body })
  if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? 'Server Cravto menolak berkas')
  return r
}

const tab = crypto.randomUUID()
const names = new Map<string, Promise<File>>()
/** Berkas di komputer yang disebut dalam perintah. */
export function readLocal(path: string): Promise<File> {
  let f = names.get(path)
  if (!f) {
    f = fetch(`/bridge/read?path=${encodeURIComponent(path)}`).then(async (r) => {
      if (!r.ok) throw new Error(`Berkas tidak ditemukan: ${path}`)
      return new File([await r.blob()], path.split(/[\\/]/).at(-1)!, { type: r.headers.get('content-type') ?? '' })
    })
    names.set(path, f)
    void f.catch(() => {}).then(() => setTimeout(() => names.delete(path), 60_000)) // berkas bisa berubah di disk
  }
  return f
}

export function connect(page: 'studio' | 'video' | 'motion', handlers: Record<string, Handler>) {
  if (!viaMcp()) return
  let queue: Promise<void> = Promise.resolve()
  const events = new EventSource(`/bridge/events?page=${page}&build=${build()}&tab=${tab}`)
  events.addEventListener('reload', () => { events.close(); location.reload() })
  // Dua jendela dari halaman yang sama akan saling merebut perintah: yang terbaru dipakai, yang lama berhenti menyambung.
  const twins = new BroadcastChannel(`cravto-${page}`)
  const born = Date.now() + tab
  twins.onmessage = (e) => { if (e.data > born) events.close() }
  twins.postMessage(born)
  events.onmessage = (e) => {
    const { id, tool, args } = JSON.parse(e.data as string) as { id: string; tool: string; args: never }
    queue = queue.then(async () => {
      let last = 0
      const note: Note = (t) => { if (Date.now() - last > 400) { last = Date.now(); void send(`progress?job=${id}`, t).catch(() => {}) } }
      let out: { text?: string; images?: { data: string; mime: string }[]; error?: true }
      try {
        const h = handlers[tool]
        if (!h) throw new Error(`Halaman ini belum mengenal ${tool}. Muat ulang jendela Cravto.`)
        const r = await h(args, note), reply: Reply = typeof r === 'string' ? { text: r } : r
        for (const [name, blob] of reply.files ?? []) await send(`file?job=${id}&name=${encodeURIComponent(name)}`, blob)
        out = {
          text: reply.text === undefined ? undefined : typeof reply.text === 'string' ? reply.text : JSON.stringify(reply.text),
          images: await Promise.all((reply.images ?? []).map(async (b) => ({ data: await base64(b), mime: b.type }))),
        }
      } catch (err) { out = { text: err instanceof Error ? err.message : String(err), error: true } }
      for (let i = 0; i < 5; i++) { // jaringan lokal bisa putus sesaat sesudah komputer tidur
        if (await send(`result?job=${id}`, JSON.stringify(out)).then(() => true, () => false)) break
        await new Promise((r) => setTimeout(r, 1000))
      }
    })
  }
}

/** Kecilkan kanvas untuk dilihat alatnya; gambar besar hanya menghabiskan jatah token. */
export function look(c: HTMLCanvasElement | OffscreenCanvas, max = 1280): Promise<Blob> {
  const k = Math.min(1, max / Math.max(c.width, c.height)), s = document.createElement('canvas')
  s.width = Math.max(1, Math.round(c.width * k)); s.height = Math.max(1, Math.round(c.height * k))
  const x = s.getContext('2d')!
  x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, s.width, s.height)
  x.imageSmoothingQuality = 'high'
  x.drawImage(c, 0, 0, s.width, s.height)
  return new Promise((res, rej) => s.toBlob((b) => (b ? res(b) : rej(new Error('Pratinjau gagal'))), 'image/jpeg', 0.85))
}
