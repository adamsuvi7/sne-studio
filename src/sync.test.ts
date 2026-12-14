import { describe, expect, it } from 'vitest'
import { kindOf, shouldApply } from './stores/sync'

describe('sinkronisasi cloud', () => {
  it('hanya data pengguna yang dikirim, bukan thumbnail atau catatan internal', () => {
    expect(kindOf('projects', 'a')).toBe('project')
    expect(kindOf('assets', 'a')).toBe('asset')
    expect(kindOf('templates', 'a')).toBe('template')
    expect(kindOf('presets', 'a')).toBe('preset')
    expect(kindOf('kv', 'brand')).toBe('brand')
    expect(kindOf('kv', 'thumb:a')).toBeNull()
    expect(kindOf('kv', 'cloud:pending')).toBeNull()
    expect(kindOf('kv', 'legacy-gallery')).toBeNull()
  })
  it('versi terbaru menang', () => {
    expect(shouldApply(10)).toBe(true) // belum pernah dilihat
    expect(shouldApply(10, 10)).toBe(false) // sudah dikenal (kiriman sendiri)
    expect(shouldApply(10, 5)).toBe(true)
    expect(shouldApply(10, 5, 12)).toBe(false) // perubahan lokal lebih baru, belum terkirim
    expect(shouldApply(20, 5, 12)).toBe(true) // perangkat lain mengubah sesudahnya
  })
})
