#!/usr/bin/env node
// Server MCP Cravto (stdio). Dipakai Claude Code, Codex, dan Antigravity.
// Proses pertama menjadi pusat: menyajikan aplikasinya di 127.0.0.1 dan meneruskan perintah ke halaman yang terbuka.
// Proses berikutnya (alat lain) hanya meneruskan perintah ke pusat itu, jadi ketiganya melihat proyek yang sama.
import { createServer } from 'node:http'
import { spawn, spawnSync } from 'node:child_process'
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, extname, isAbsolute, join, normalize, resolve, sep } from 'node:path'
import { homedir } from 'node:os'
import { pipeline } from 'node:stream/promises'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { TOOLS, INSTRUCTIONS, GUIDES } from './tools.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), DIST = join(ROOT, 'dist')
const PORT = Number(process.env.CRAVTO_PORT) || 5188, HOST = `127.0.0.1:${PORT}`
const OUT = process.env.CRAVTO_OUT || join(homedir(), 'Cravto')
const WAIT = (Number(process.env.CRAVTO_WAIT) || 45) * 1000 // Codex membatalkan alat sesudah 60 detik
const PAGES = { studio: '/', video: '/video', motion: '/motion' }
const log = (...a) => console.error('[cravto]', ...a) // stdout hanya untuk protokol MCP
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.heic': 'image/heic', '.heif': 'image/heif',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mkv': 'video/x-matroska',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.flac': 'audio/flac',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
}
const typeOf = (f) => TYPES[extname(f).toLowerCase()] ?? 'application/octet-stream'

// ---- Pusat: halaman yang tersambung dan pekerjaannya ----
const pages = new Map() // nama halaman -> aliran SSE
const tabs = new Map() // nama halaman -> tanda jendelanya
const jobs = new Map()
function drop(page) { for (const j of jobs.values()) if (j.page === page && j.sent) j.finish(fail('Jendela Cravto tertutup atau dimuat ulang saat bekerja. Ulangi perintahnya.')) }
const readable = new Set() // berkas yang disebut alat; hanya ini yang boleh dibaca halaman
let seq = 0

/** Berkas di dalam argumen (di kedalaman mana pun) yang benar-benar ada menjadi boleh dibaca halaman. */
function collectFiles(v) {
  if (typeof v === 'string') { if (v.length < 1000 && isAbsolute(v) && existsSync(v) && statSync(v).isFile()) readable.add(normalize(v)) }
  else if (v && typeof v === 'object') Object.values(v).forEach(collectFiles)
}

function newest(dir) {
  let t = 0
  for (const e of readdirSync(dir, { withFileTypes: true })) t = Math.max(t, e.isDirectory() ? newest(join(dir, e.name)) : statSync(join(dir, e.name)).mtimeMs)
  return t
}
const buildId = () => String(Math.round(statSync(join(DIST, 'index.html')).mtimeMs))
/** Bangun ulang bila belum ada atau kodenya lebih baru daripada hasil build. */
function ensureBuild() {
  const built = join(DIST, 'motion.html')
  if (existsSync(built)) {
    const t = statSync(built).mtimeMs
    if (['src', 'public'].every((d) => newest(join(ROOT, d)) < t) && ['index.html', 'video.html', 'motion.html', 'vite.config.ts'].every((f) => statSync(join(ROOT, f)).mtimeMs < t)) return
  }
  const vite = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
  if (!existsSync(vite)) throw new Error(`Jalankan "npm install" dulu di ${ROOT}`)
  log('membangun aplikasi')
  const r = spawnSync(process.execPath, [vite, 'build', '--logLevel', 'error'], { cwd: ROOT, encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`Build gagal:\n${(r.stderr || r.stdout || '').slice(-1500)}`)
}

function browser() {
  const { env, platform } = process
  const list = platform === 'win32'
    ? [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean).flatMap((d) => [join(d, 'Google/Chrome/Application/chrome.exe'), join(d, 'Microsoft/Edge/Application/msedge.exe')])
    : platform === 'darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
      : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge']
  return [env.CRAVTO_BROWSER, ...list.filter((p) => /chrome/i.test(p)), ...list].find((p) => p && existsSync(p))
}

/** Jendela berprofil sendiri: proyeknya tetap ada, dan rendernya tidak melambat saat jendela tertutup jendela lain. */
function launch(page) {
  const exe = browser(), url = `http://${HOST}${PAGES[page]}`
  if (!exe) throw new Error(`Chrome atau Edge tidak ditemukan. Buka ${url} sendiri, lalu ulangi.`)
  const args = [
    `--app=${url}`, `--user-data-dir=${join(process.env.CRAVTO_PROFILE || join(homedir(), '.cravto', 'browser'), process.env.CRAVTO_HEADLESS ? page : '')}`, '--no-first-run', '--no-default-browser-check', '--window-size=1440,900',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required',
    ...(process.env.CRAVTO_HEADLESS ? ['--headless=new'] : []), // tanpa layar, jendela kedua tidak diteruskan ke Chrome yang sudah jalan: profilnya dipisah
  ]
  const p = spawn(exe, args, { detached: true, stdio: 'ignore' })
  p.on('error', (e) => log('browser gagal dibuka:', e.message))
  p.unref()
}

const opening = new Map()
async function ensurePage(page) {
  if (pages.has(page)) return
  if (!opening.has(page)) {
    opening.set(page, (async () => {
      ensureBuild()
      // Halaman yang masih terbuka dari pusat sebelumnya menyambung sendiri dalam dua detik
      for (let i = 0; i < 12 && !pages.has(page); i++) await sleep(200)
      if (!pages.has(page)) launch(page)
      for (let i = 0; i < 200 && !pages.has(page); i++) await sleep(200)
      if (!pages.has(page)) throw new Error(`Halaman Cravto tidak tersambung. Buka http://${HOST}${PAGES[page]} di Chrome atau Edge.`)
    })().finally(() => opening.delete(page)))
  }
  await opening.get(page)
}

const text = (t) => ({ content: [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t) }] })
const fail = (m) => ({ ...text(m), isError: true })

/** Tunggu hasil paling lama WAIT; lewat dari itu alatnya mendapat nomor pekerjaan untuk ditunggu lagi. */
async function settle(job) {
  const r = await Promise.race([job.done, sleep(WAIT).then(() => null)])
  if (!r) return text(`Masih berjalan (pekerjaan ${job.id}): ${job.note || 'diproses'}. Panggil cravto_wait dengan job="${job.id}" sampai selesai.`)
  setTimeout(() => jobs.delete(job.id), 600_000).unref()
  return r
}

async function run(tool, args) {
  if (tool === 'cravto_guide') return text(GUIDES[args.topic] ?? `Topik: ${Object.keys(GUIDES).join(', ')}`)
  if (tool === 'cravto_wait') { const j = jobs.get(String(args.job)); return j ? settle(j) : fail('Pekerjaan itu tidak ada atau sudah lama selesai.') }
  const def = TOOLS.find((t) => t.name === tool)
  if (!def) return fail(`Alat tidak dikenal: ${tool}`)
  const page = tool === 'cravto_open' ? args.view : def.page
  if (!PAGES[page]) return fail(`Halaman tidak dikenal: ${page}`)
  const missing = (def.inputSchema.required ?? []).filter((k) => args[k] === undefined)
  if (missing.length) return fail(`Argumen wajib belum diisi: ${missing.join(', ')}`)
  collectFiles(args)
  const job = { id: `${Date.now().toString(36)}${(++seq).toString(36)}`, page, args, note: 'membuka Cravto', files: [] }
  job.done = new Promise((r) => { job.finish = r })
  jobs.set(job.id, job)
  ensurePage(page).then(() => {
    if (tool === 'cravto_open') return job.finish(text(`Cravto ${page} terbuka di http://${HOST}${PAGES[page]}`))
    job.note = 'diproses'; job.sent = true
    pages.get(page).write(`data: ${JSON.stringify({ id: job.id, tool, args })}\n\n`)
  }).catch((e) => job.finish(fail(e.message)))
  return settle(job)
}

// ---- HTTP lokal ----
/** Hanya permintaan dari halaman kita sendiri: situs lain di browser tidak boleh ikut memberi atau mencuri perintah. */
const ours = (req) => req.headers.host === HOST && ['same-origin', undefined].includes(req.headers['sec-fetch-site']) && (!req.headers.origin || req.headers.origin === `http://${HOST}`)
const body = async (req) => { const a = []; for await (const c of req) a.push(c); return Buffer.concat(a).toString('utf8') }
const json = (res, code, v) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)) }

/** Nama yang belum dipakai: hasil lama tidak pernah ditimpa. */
function freePath(p) {
  const e = extname(p), b = p.slice(0, p.length - e.length)
  let out = p
  for (let i = 2; existsSync(out); i++) out = `${b}-${i}${e}`
  return out
}
function outPath(job, name) {
  const safe = basename(name).replace(/[<>:"/\\|?*\x00-\x1f]+/g, '-').slice(0, 120) || 'hasil', want = job.args.out
  if (!want) return freePath(join(OUT, safe))
  if (!isAbsolute(want)) throw new Error('"out" harus alamat lengkap')
  // `out` berekstensi = nama berkas; selain itu folder. Hasil banyak (slide) tetap memakai nama masing-masing.
  const one = extname(want) && !job.args.many
  return freePath(one && !job.files.length ? want : join(one ? dirname(want) : want, safe))
}

function sendFile(req, res, file) {
  const { size } = statSync(file), r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '')
  const from = r ? Number(r[1]) : 0, to = r && r[2] ? Math.min(Number(r[2]), size - 1) : size - 1
  if (r && from >= size) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end() }
  res.writeHead(r ? 206 : 200, { 'content-type': typeOf(file), 'content-length': to - from + 1, 'accept-ranges': 'bytes', ...(r ? { 'content-range': `bytes ${from}-${to}/${size}` } : {}) })
  if (size) createReadStream(file, { start: from, end: to }).on('error', () => res.destroy()).pipe(res)
  else res.end()
}

function serveApp(req, res, path) {
  const p = Object.values(PAGES).includes(path) ? (path === '/' ? '/index.html' : `${path}.html`) : path === '/classic' ? '/classic.html' : path
  const file = normalize(join(DIST, p))
  if (!file.startsWith(DIST + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); return res.end() }
  if (!p.endsWith('.html')) return sendFile(req, res, file)
  res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' })
  // Tanda inilah yang menyalakan jembatan; situs live tidak punya
  res.end(readFileSync(file, 'utf8').replace('<head>', `<head><script>window.__CRAVTO_MCP__="${buildId()}"</script>`))
}

async function handle(req, res) {
  const url = new URL(req.url, `http://${HOST}`), path = decodeURIComponent(url.pathname)
  if (path === '/rpc') {
    // Dari proses MCP lain di komputer ini. Browser selalu mengirim Origin pada POST, jadi ditolak.
    if (req.headers.host !== HOST || req.headers.origin || req.headers['x-cravto'] !== 'mcp') return json(res, 403, {})
    const { tool, args } = JSON.parse(await body(req))
    return json(res, 200, await run(tool, args))
  }
  if (path === '/health') return json(res, 200, { app: 'cravto-mcp' })
  if (!path.startsWith('/bridge/')) {
    if (req.headers.host !== HOST) { res.writeHead(403); return res.end() }
    return serveApp(req, res, path)
  }
  if (!ours(req)) return json(res, 403, {})
  if (path === '/bridge/events') {
    const page = url.searchParams.get('page')
    if (!PAGES[page]) return json(res, 400, {})
    if (url.searchParams.get('build') !== buildId()) { // jendela lama, aplikasinya sudah dibangun ulang
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
      return res.end('event: reload\ndata: 1\n\n')
    }
    pages.get(page)?.end() // jendela terbaru yang dipakai
    const tab = url.searchParams.get('tab')
    if (tabs.get(page) !== tab) drop(page) // jendela lain: pekerjaan jendela lama tidak akan selesai
    tabs.set(page, tab)
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' })
    res.write('retry: 1500\n\n')
    pages.set(page, res)
    const beat = setInterval(() => res.write(': \n\n'), 20_000)
    req.on('close', () => {
      clearInterval(beat)
      if (pages.get(page) !== res) return
      pages.delete(page)
      // Komputer yang baru bangun dari tidur menyambung lagi; pekerjaannya masih jalan di halaman yang sama
      setTimeout(() => { if (!pages.has(page)) drop(page) }, 10_000).unref()
    })
    return
  }
  if (path === '/bridge/read') {
    const f = normalize(url.searchParams.get('path') ?? '')
    return readable.has(f) && existsSync(f) ? sendFile(req, res, f) : json(res, 404, {})
  }
  const job = jobs.get(url.searchParams.get('job') ?? '')
  if (req.method !== 'POST' || !job) return json(res, 404, {})
  if (path === '/bridge/progress') { job.note = (await body(req)).slice(0, 300); return json(res, 200, {}) }
  if (path === '/bridge/file') {
    const out = outPath(job, url.searchParams.get('name') ?? 'hasil')
    mkdirSync(dirname(out), { recursive: true })
    await pipeline(req, createWriteStream(out, { flags: 'wx' }))
    job.files.push(out)
    readable.add(normalize(out)) // hasil 3D bisa langsung diimpor ke Cravto Video
    return json(res, 200, { path: out })
  }
  if (path === '/bridge/result') {
    const r = JSON.parse(await body(req))
    const content = [...(r.text ? [{ type: 'text', text: r.text }] : []), ...(r.images ?? []).map((i) => ({ type: 'image', data: i.data, mimeType: i.mime }))]
    if (job.files.length) content.push({ type: 'text', text: `Tersimpan:\n${job.files.join('\n')}` })
    job.finish({ content: content.length ? content : [{ type: 'text', text: 'Selesai' }], ...(r.error ? { isError: true } : {}) })
    return json(res, 200, {})
  }
  json(res, 404, {})
}

const listen = () => new Promise((ok, no) => {
  const s = createServer((req, res) => { handle(req, res).catch((e) => { log(e.message); if (!res.headersSent) json(res, 500, { error: e.message }); else res.destroy() }) })
  s.requestTimeout = 0 // unggahan video besar
  s.once('error', no)
  s.listen(PORT, '127.0.0.1', () => { s.off('error', no); s.on('error', (e) => log(e.message)); ok(s) })
})

let hub = false
async function call(tool, args) {
  for (let i = 0; i < 3; i++) {
    if (hub) return run(tool, args)
    try {
      const r = await fetch(`http://${HOST}/rpc`, { method: 'POST', headers: { 'x-cravto': 'mcp', 'content-type': 'application/json' }, body: JSON.stringify({ tool, args }) })
      if (r.status !== 200) return fail(`Port ${PORT} dipakai aplikasi lain. Setel CRAVTO_PORT ke angka lain di konfigurasi MCP.`)
      return await r.json()
    } catch { // pusatnya belum ada atau baru ditutup: gantikan
      try { await listen(); hub = true } catch (e) { if (e.code !== 'EADDRINUSE') return fail(e.message); await sleep(300) }
    }
  }
  return fail('Pusat Cravto tidak bisa dihubungi. Ulangi perintahnya.')
}

// ---- MCP lewat stdio: satu pesan JSON-RPC per baris ----
const send = (m) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`)
const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
async function onMessage({ id, method, params }) {
  if (id === undefined) return // pemberitahuan
  if (method === 'initialize') {
    const v = params?.protocolVersion
    return send({ id, result: { protocolVersion: VERSIONS.includes(v) ? v : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: 'cravto', version: '1.0.0' }, instructions: INSTRUCTIONS } })
  }
  if (method === 'ping') return send({ id, result: {} })
  if (method === 'tools/list') return send({ id, result: { tools: TOOLS.map(({ page: _page, ...t }) => t) } })
  if (method === 'tools/call') return send({ id, result: await call(params.name, params.arguments ?? {}).catch((e) => fail(e.message)) })
  send({ id, error: { code: -32601, message: `Metode tidak dikenal: ${method}` } })
}
const lines = createInterface({ input: process.stdin })
lines.on('line', (l) => {
  if (!l.trim()) return
  let m
  try { m = JSON.parse(l) } catch { return send({ id: null, error: { code: -32700, message: 'JSON tidak terbaca' } }) }
  void onMessage(m)
})
lines.on('close', () => process.exit(0)) // alatnya ditutup
