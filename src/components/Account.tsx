import { useState } from 'react'
import { Cloud, CloudAlert, CloudOff, LoaderCircle, LogOut, RefreshCw } from 'lucide-react'
import { cloudConfigured, signInWithPassword, signOut, useCloud } from '../lib/cloud'
import { syncNow } from '../stores/sync'
import { Popover } from './ui'

const time = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' })

function SignIn() {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [isNew, setIsNew] = useState(false)
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const submit = async () => {
    setBusy(true); setErr('')
    try { await signInWithPassword(email.trim(), password, isNew) } catch (e) { setErr(e instanceof Error ? e.message : 'Gagal masuk') } finally { setBusy(false) }
  }
  const stop = (e: React.KeyboardEvent) => e.stopPropagation()
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <h4>{isNew ? 'Buat akun' : 'Simpan ke akun'}</h4>
      <p className="muted">Masuk supaya proyek, foto, template, dan preset tersimpan online dan muncul di perangkat lain.</p>
      <input className="field" type="email" required autoComplete="email" placeholder="email@contoh.com" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={stop} />
      <input className="field" type="password" required minLength={8} autoComplete={isNew ? 'new-password' : 'current-password'} placeholder={isNew ? 'Kata sandi baru (min. 8 karakter)' : 'Kata sandi'} aria-label="Kata sandi" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={stop} />
      <button className="btn primary" disabled={busy || !email.includes('@') || password.length < 8}>{busy ? <LoaderCircle size={15} className="spin" /> : null}{isNew ? 'Buat akun' : 'Masuk'}</button>
      {err && <p className="muted" role="alert">{err}</p>}
      <button type="button" className="btn ghost" onClick={() => { setIsNew(!isNew); setErr('') }}>{isNew ? 'Sudah punya akun? Masuk' : 'Belum punya akun? Buat akun'}</button>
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

/** Tombol akun di bilah atas. Tidak tampil bila Neon belum diatur. */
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
