import { spawn, type ChildProcess } from 'node:child_process'
import { createInterface } from 'node:readline'
import { afterAll, beforeAll, expect, test } from 'vitest'
// @ts-expect-error berkas JavaScript biasa
import { antigravityJson, codexToml } from '../mcp/install.mjs'
// @ts-expect-error berkas JavaScript biasa
import { GUIDES, TOOLS } from '../mcp/tools.mjs'
import { TEMPLATES } from './motion/templates'
import { parseScene, track } from './motion/scene'
import { untangle } from './motion/text3d'
import { ShapeUtils, Vector2 } from 'three'

const PORT = 5971, HOST = `127.0.0.1:${PORT}`
let p: ChildProcess
const wait = new Map<number, (v: { result?: Record<string, unknown>; error?: { code: number } }) => void>()
let id = 0
const rpc = (method: string, params: object = {}) => new Promise<{ result?: Record<string, unknown>; error?: { code: number } }>((r) => { wait.set(++id, r); p.stdin!.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`) })

beforeAll(() => {
  p = spawn(process.execPath, ['mcp/server.mjs'], { env: { ...process.env, CRAVTO_PORT: String(PORT) }, stdio: ['pipe', 'pipe', 'ignore'] })
  createInterface({ input: p.stdout! }).on('line', (l) => { const m = JSON.parse(l) as { id: number; error?: { code: number } }; wait.get(m.id)?.(m) })
})
afterAll(() => { p.kill() })

test('protokol MCP: jabat tangan, daftar alat, panduan, metode asing', async () => {
  const init = await rpc('initialize', { protocolVersion: '2025-06-18' })
  expect(init.result).toMatchObject({ protocolVersion: '2025-06-18', serverInfo: { name: 'cravto' } })
  const tools = (await rpc('tools/list')).result!.tools as { name: string; inputSchema: { type: string }; page?: string }[]
  expect(tools).toHaveLength((TOOLS as unknown[]).length)
  expect(tools.every((t) => t.inputSchema.type === 'object' && !t.page && /^[a-z_]+$/.test(t.name))).toBe(true)
  for (const topic of Object.keys(GUIDES as object)) expect(JSON.stringify(await rpc('tools/call', { name: 'cravto_guide', arguments: { topic } }))).toContain('"type":"text"')
  expect((await rpc('tidak/ada')).error?.code).toBe(-32601)
})
test('situs lain tidak bisa memberi perintah atau membaca berkas', async () => {
  const post = (headers: Record<string, string>) => fetch(`http://${HOST}/rpc`, { method: 'POST', headers, body: '{"tool":"cravto_guide","args":{"topic":"photo"}}' }).then((r) => r.status)
  expect(await post({ 'x-cravto': 'mcp' })).toBe(200)
  expect(await post({})).toBe(403)
  expect(await post({ 'x-cravto': 'mcp', origin: 'https://contoh.com' })).toBe(403)
  const get = (path: string, headers: Record<string, string> = {}) => fetch(`http://${HOST}${path}`, { headers }).then((r) => r.status)
  expect(await get('/bridge/events?page=studio', { 'sec-fetch-site': 'cross-site' })).toBe(403)
  expect(await get(`/bridge/read?path=${encodeURIComponent(process.cwd() + '/package.json')}`)).toBe(404) // tidak pernah disebut alat
  expect(await get('/..%2f..%2fpackage.json')).toBe(404)
})
test('pemasang hanya menyentuh bagian cravto', () => {
  const old = 'model = "x"\n\n[mcp_servers.lain]\ncommand = "a"\n\n[mcp_servers.cravto]\ncommand = \'lama\'\n\n[projects.\'D:\\a\']\ntrust_level = "trusted"\n'
  const next = codexToml(old, true, 'D:\\b c\\server.mjs', 'C:\\node.exe') as string
  expect(next.match(/\[mcp_servers\.cravto\]/g)).toHaveLength(1)
  expect(next).toContain("args = ['D:\\b c\\server.mjs']")
  expect(next).toContain('[mcp_servers.lain]\ncommand = "a"')
  expect(next).toContain("[projects.'D:\\a']")
  expect(codexToml(next, true, 'D:\\b c\\server.mjs', 'C:\\node.exe')).toBe(next)
  expect(codexToml(next, false)).not.toContain('cravto')
  expect(JSON.parse(antigravityJson('{"mcpServers":{"a":{"command":"b"}},"z":1}', true, 'S', 'N') as string)).toEqual({ mcpServers: { a: { command: 'b' }, cravto: { command: 'N', args: ['S'] } }, z: 1 })
})
test('semua template 3D sah, dan salah tulis ditolak dengan petunjuk', () => {
  for (const t of TEMPLATES) expect(() => parseScene(t.scene), t.id).not.toThrow()
  expect(() => parseScene({ objects: [{ type: 'box', warna: '#FFF' }] })).toThrow('"warna" tidak dikenal')
  expect(() => parseScene({ objects: [{ id: 'a', type: 'box', parent: 'b' }, { id: 'b', type: 'box', parent: 'a' }] })).toThrow('berputar')
  expect(() => parseScene({ objects: [{ type: 'image' }] })).toThrow('src')
  expect(() => parseScene({ objects: [{ type: 'lathe' }] })).toThrow('path')
  expect(parseScene({ lights: [{ type: 'sky', from: 2, to: 4 }] }).lights[0]).toMatchObject({ type: 'sky', from: 2, to: 4, soft: 0 })
})
test('kunci gerak: menahan di ujung, bergerak di tengah, cut melompat', () => {
  const keys = [{ t: 1, v: 0, ease: 'linear' as const }, { t: 3, v: 10, ease: 'linear' as const }, { t: 4, v: 50, ease: 'linear' as const, cut: true }], at = (t: number) => track(keys, (k) => k.v, 0, t)
  expect([at(0), at(1), at(2), at(3), at(3.9), at(4), at(9)]).toEqual([0, 0, 5, 10, 10, 50, 50])
})
test('huruf yang garisnya memotong diri sendiri dipecah tanpa mengubah luasnya', () => {
  const W = [[206, 0], [11, 745], [179, 745], [326, 121], [281, 121], [436, 745], [596, 745], [751, 121], [706, 121], [853, 745], [1021, 745], [826, 0], [646, 0], [490, 600], [542, 600], [386, 0]].map(([x, y]) => new Vector2(x, y)), area = (p: Vector2[]) => Math.abs(ShapeUtils.area(p))
  const loops = untangle(W)
  expect(loops.length).toBeGreaterThan(1)
  expect(loops.every((l) => untangle(l).length === 1)).toBe(true)
  // Semua segitiga pengisinya utuh: jumlah luasnya sama dengan luas tiap pecahan
  for (const l of loops) expect(ShapeUtils.triangulateShape(l, []).reduce((s, t) => s + area(t.map((i) => l[i])), 0)).toBeCloseTo(area(l), 3)
  const square = [[0, 0], [2, 0], [2, 2], [0, 2]].map(([x, y]) => new Vector2(x, y))
  expect(untangle(square)).toEqual([square])
})
