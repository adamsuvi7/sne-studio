#!/usr/bin/env node
// Daftarkan server MCP Cravto di Claude Code, Codex, dan Antigravity untuk akun komputer ini.
// Aman diulang; berkas lama disalin ke .bak-cravto dulu. `--remove` mencabutnya lagi.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'

const server = join(dirname(fileURLToPath(import.meta.url)), 'server.mjs'), node = process.execPath

/** Blok TOML Codex: yang lama diganti, bagian lain tidak disentuh. */
export function codexToml(text, add, path = server, exe = node) {
  const kept = text.replace(/\r\n/g, '\n').split(/^(?=\[)/m).filter((b) => !/^\[mcp_servers\.cravto(\.|\])/.test(b)).join('')
  // String literal TOML (kutip tunggal): garis miring terbalik Windows tidak perlu digandakan
  return add ? `${kept.replace(/\n*$/, '\n\n')}[mcp_servers.cravto]\ncommand = '${exe}'\nargs = ['${path}']\nstartup_timeout_sec = 20\ntool_timeout_sec = 120\n` : kept
}
/** JSON Antigravity: hanya kunci cravto yang berubah. */
export function antigravityJson(text, add, path = server, exe = node) {
  const c = text.trim() ? JSON.parse(text) : {}
  c.mcpServers = { ...c.mcpServers }
  if (add) c.mcpServers.cravto = { command: exe, args: [path] }
  else delete c.mcpServers.cravto
  return `${JSON.stringify(c, null, 2)}\n`
}

function change(name, file, fn) {
  if (!existsSync(dirname(file))) return console.log(`- ${name}: tidak terpasang di komputer ini, dilewati`)
  try {
    const old = existsSync(file) ? readFileSync(file, 'utf8') : '', next = fn(old)
    if (next === old) return console.log(`- ${name}: sudah sesuai`)
    if (old) copyFileSync(file, `${file}.bak-cravto`)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, next)
    console.log(`- ${name}: selesai (${file})`)
  } catch (e) { console.log(`- ${name}: gagal, berkasnya tidak diubah. ${e.message}`) }
}
function claude(add) {
  const run = (...a) => spawnSync('claude', ['mcp', ...a], { encoding: 'utf8' })
  if (run('--help').error) return console.log(`- Claude Code: perintah "claude" tidak ditemukan. Jalankan sendiri: claude mcp add -s user cravto -- "${node}" "${server}"`)
  run('remove', '-s', 'user', 'cravto')
  if (!add) return console.log('- Claude Code: dicabut')
  const r = run('add', '-s', 'user', 'cravto', '--', node, server)
  console.log(r.status === 0 ? '- Claude Code: selesai' : `- Claude Code: gagal. ${(r.stderr || r.stdout).trim()}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const add = !process.argv.includes('--remove')
  claude(add)
  change('Codex', join(homedir(), '.codex', 'config.toml'), (t) => codexToml(t, add))
  change('Antigravity', join(homedir(), '.gemini', 'config', 'mcp_config.json'), (t) => antigravityJson(t, add))
  console.log(add ? 'Tutup lalu buka lagi ketiga aplikasinya supaya alat Cravto muncul.' : 'Selesai dicabut.')
}
