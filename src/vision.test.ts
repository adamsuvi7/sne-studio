import { beforeEach, expect, test, vi } from 'vitest'
import type { VisionReply, VisionRequest } from './automate/vision.worker'

vi.mock('./lib/images', () => ({ loadImage: async () => ({ width: 10, height: 10 }) }))

/** Model mana yang diminta, berurutan; `failWith` = galat model GPU. */
let asked: ('utama' | 'ringan')[], failWith: string | null
class FakeWorker {
  onmessage?: (e: { data: VisionReply }) => void
  terminate() {}
  postMessage({ lite }: VisionRequest) {
    asked.push(lite ? 'ringan' : 'utama')
    queueMicrotask(() => this.onmessage!({ data: !lite && failWith ? { error: failWith } : { result: new Blob(), coverage: 0.3 } }))
  }
}

beforeEach(() => {
  asked = []
  vi.resetModules()
  vi.stubGlobal('Worker', FakeWorker)
  vi.stubGlobal('createImageBitmap', async () => ({}))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
/** Potong a.jpg, lalu `next`. a.jpg sudah punya potongan buatan versi lama. */
async function cutTwo(next: string) {
  const { useAssets } = await import('./stores/assetStore'), { maskFor } = await import('./automate/vision')
  useAssets.setState({ assets: [{ id: 'lama', kind: 'mask', name: 'a.jpg' } as never], addRecord: (async (a: never) => { useAssets.setState((s) => ({ assets: [...s.assets, a] })) }) as never })
  await maskFor('a.jpg')
  await maskFor(next)
}

test('potongan versi lama dibuat ulang sekali, lalu dipakai terus', async () => {
  failWith = null
  await cutTwo('a.jpg')
  expect(asked).toEqual(['utama'])
})
test('unduhan terputus: model ringan dipakai sementara, lalu model utama dicoba lagi', async () => {
  failWith = 'TypeError: network error'
  await cutTwo('a.jpg')
  expect(asked).toEqual(['utama', 'ringan', 'utama', 'ringan'])
})
test('GPU tidak sanggup: model utama tidak dicoba lagi', async () => {
  failWith = 'Error: std::bad_alloc'
  await cutTwo('b.jpg')
  expect(asked).toEqual(['utama', 'ringan', 'ringan'])
})
