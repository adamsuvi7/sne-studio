import { useState } from 'react'
import { Cloud, CloudAlert, CloudOff, LoaderCircle, LogOut, RefreshCw } from 'lucide-react'
import { cloudConfigured, sendLoginLink, signOut, useCloud } from '../lib/cloud'
import { syncNow } from '../stores/sync'
import { Popover } from './ui'

const time = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' })

function SignIn() {
  const [email, setEmail] = useState(''), [sent, setSent] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  if (sent) return <div className="stack"><h4>Cek email kamu</h4><p className="muted">Link masuk sudah dikirim ke {sent}. Buka link itu di browser ini, lalu proyekmu mulai tersimpan di akun.</p><button type="button" className="btn ghost" onClick={() => setSent('')}>Pakai email lain</button></div>
  const send = async () => {
    setBusy(true); setErr('')
    try { await sendLoginLink(email.trim()); setSent(email.trim()) } catch (e) { setErr(e instanceof Error ? e.message : 'Link gagal dikirim') } finally { setBusy(false) }
  }
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); void send() }}>
      <h4>Simpan ke akun</h4>
      <p className="muted">Masuk supaya proyek, foto, template, dan preset tersimpan online dan muncul di perangkat lain.</p>
      <input className="field" type="email" required placeholder="email@contoh.com" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      <button className="btn primary" disabled={busy || !email.includes('@')}>{busy ? <LoaderCircle size={15} className="spin" /> : null}Kirim link masuk</button>
      {err && <p className="muted" role="alert">{err}</p>}
      <p className="muted">Tanpa masuk, semuanya tetap tersimpan di browser ini seperti biasa.</p>
    </form>
  )
}

function SignedIn({ close }: { close: () => void }) {
  const { user, status, lastSync, error } = useCloud()
  const line = status === 'syncing' ? 'Menyinkronkan...' : status === 'offline' ? 'Sedang offline. Perubahan dikirim saat tersambung lagi.' : status === 'error' ? `Gagal sinkron: ${error ?? 'coba lagi'}` : lastSync ? `Tersinkron pukul ${time.format(lastSync)}` : 'Tersinkron'
  return (
    <div className="stack">
      <h4>{user?.email ?? 'Akun'}</h4>
      <p className="muted" role="status">{line}</p>
      <button type="button" className="menu-item" disabled={status === 'syncing'} onClick={() => void syncNow()}><RefreshCw size={15} />Sinkronkan sekarang</button>
      <button type="button" className="menu-item" onClick={() => { close(); void signOut() }}><LogOut size={15} />Keluar</button>
      <p className="muted">Sesudah keluar, salinan di browser ini tetap ada.</p>
    </div>
  )
}

/** Tombol akun di bilah atas. Tidak tampil bila Supabase belum diatur. */
export function AccountButton() {
  const user = useCloud((s) => s.user), status = useCloud((s) => s.status)
  if (!cloudConfigured) return null
  const icon = !user ? <CloudOff size={17} /> : status === 'syncing' ? <LoaderCircle size={17} className="spin" /> : status === 'error' || status === 'offline' ? <CloudAlert size={17} /> : <Cloud size={17} />
  return (
    <Popover label={user ? 'Akun dan sinkronisasi' : 'Masuk untuk menyimpan online'} align="end" width={280} trigger={icon}>
      {(close) => (user ? <SignedIn close={close} /> : <SignIn />)}
    </Popover>
  )
}
