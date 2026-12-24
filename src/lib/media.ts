import {
  ALL_FORMATS, AudioBufferSink, AudioBufferSource, BlobSource, BufferTarget, CanvasSink, CanvasSource, Input, Mp4OutputFormat, Output, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec, type InputVideoTrack,
} from 'mediabunny'

const open = (blob: Blob) => new Input({ source: new BlobSource(blob), formats: ALL_FORMATS })
async function videoTrack(input: Input): Promise<InputVideoTrack> {
  const track = await input.getPrimaryVideoTrack().catch(() => null)
  if (!track) throw new Error('Berkas ini tidak berisi gambar video yang bisa dibaca')
  if (!(await track.canDecode())) throw new Error('Codec video ini tidak bisa dibaca browser (biasanya HEVC). Ubah dulu ke MP4 H.264.')
  return track
}

/** Bingkai video pada waktu tertentu. Maju sedikit demi sedikit cepat karena dibaca berurutan. */
export class VideoReader {
  private frames: AsyncGenerator<{ canvas: HTMLCanvasElement | OffscreenCanvas; timestamp: number; duration: number }> | null = null
  private now: { canvas: HTMLCanvasElement | OffscreenCanvas; timestamp: number; duration: number } | null = null
  private next: typeof this.now = null
  private constructor(private readonly input: Input, private readonly sink: CanvasSink, readonly width: number, readonly height: number, readonly duration: number) {}

  static async open(blob: Blob, max = 1920): Promise<VideoReader> {
    const input = open(blob), track = await videoTrack(input), w = await track.getDisplayWidth(), h = await track.getDisplayHeight(), k = Math.min(1, max / Math.max(w, h))
    const width = Math.round(w * k), height = Math.round(h * k)
    return new VideoReader(input, new CanvasSink(track, { width, height, fit: 'fill', poolSize: 3 }), width, height, await input.computeDuration([track]))
  }
  async at(t: number): Promise<HTMLCanvasElement | OffscreenCanvas | null> {
    if (!this.frames || !this.now || t < this.now.timestamp - 1e-3 || t > this.now.timestamp + 2) {
      await this.frames?.return(undefined)
      this.frames = this.sink.canvases(Math.max(0, t)) as typeof this.frames
      this.now = (await this.frames!.next()).value ?? null
      this.next = (await this.frames!.next()).value ?? null
    }
    while (this.next && this.next.timestamp <= t + 1e-3) { this.now = this.next; this.next = (await this.frames!.next()).value ?? null }
    return this.now?.canvas ?? null
  }
  close() { void this.frames?.return(undefined); this.input.dispose() }
}

/** Bingkai kecil pada waktu-waktu tertentu (urut naik). Kanvasnya dipakai ulang: salin bila perlu disimpan. */
export async function* framesAt(blob: Blob, times: (end: number) => number[], width: number): AsyncGenerator<{ t: number; canvas: HTMLCanvasElement | OffscreenCanvas }> {
  const input = open(blob)
  try {
    const track = await videoTrack(input), list = times(await input.computeDuration([track])), h = Math.max(2, Math.round((width * (await track.getDisplayHeight())) / (await track.getDisplayWidth())))
    let i = 0
    for await (const f of new CanvasSink(track, { width, height: h, fit: 'fill', poolSize: 2 }).canvasesAtTimestamps(list)) { const t = list[i++]; if (f) yield { t, canvas: f.canvas } }
  } finally { input.dispose() }
}
export async function videoInfo(blob: Blob) {
  const input = open(blob)
  try {
    const v = await videoTrack(input), stats = await v.computePacketStats(120), a = await input.getPrimaryAudioTrack().catch(() => null)
    return { width: await v.getDisplayWidth(), height: await v.getDisplayHeight(), duration: await input.computeDuration(), fps: Math.round(stats.averagePacketRate * 100) / 100, audio: !!a }
  } finally { input.dispose() }
}

/** Suara berkas audio atau video, satu kanal per larik. Null bila tidak bersuara. */
export async function readAudio(blob: Blob): Promise<AudioBuffer | null> {
  const input = open(blob)
  try {
    const track = await input.getPrimaryAudioTrack().catch(() => null)
    if (!track || !(await track.canDecode())) return null
    const list: { buffer: AudioBuffer; timestamp: number }[] = []
    for await (const b of new AudioBufferSink(track).buffers()) list.push(b)
    if (!list.length) return null
    const { sampleRate, numberOfChannels } = list[0].buffer, end = Math.max(...list.map((b) => Math.max(0, b.timestamp) + b.buffer.duration))
    const out = new AudioBuffer({ sampleRate, numberOfChannels, length: Math.ceil(end * sampleRate) + 1 })
    for (const { buffer, timestamp } of list) { const at = Math.round(timestamp * sampleRate); for (let c = 0; c < numberOfChannels; c++) { const d = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1)); out.copyToChannel(at < 0 ? d.subarray(-at) : d, c, Math.max(0, at)) } }
    return out
  } finally { input.dispose() }
}

export interface EncodeOptions { canvas: HTMLCanvasElement; fps: number; frames: number; bitrate: number; audio?: AudioBuffer | null; draw: (i: number, t: number) => Promise<void> | void; progress?: (done: number) => void; signal?: AbortSignal }
/** MP4 bingkai demi bingkai: hasilnya tepat berapa pun lambatnya render. */
export async function encodeMp4({ canvas, fps, frames, bitrate, audio, draw, progress, signal }: EncodeOptions): Promise<Blob> {
  const { width, height } = canvas, codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'av1', 'vp9'], { width, height, bitrate })
  if (!codec) throw new Error('Browser ini tidak bisa membuat video. Pakai Chrome atau Edge terbaru.')
  const target = new BufferTarget(), output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target }), video = new CanvasSource(canvas, { codec, bitrate, keyFrameInterval: 2 })
  output.addVideoTrack(video, { frameRate: fps })
  const acodec = audio ? await getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: audio.numberOfChannels, sampleRate: audio.sampleRate, bitrate: 192_000 }) : null
  const sound = acodec ? new AudioBufferSource({ codec: acodec, bitrate: 192_000 }) : null
  if (sound) output.addAudioTrack(sound)
  try {
    await output.start()
    if (sound) { await sound.add(audio!); sound.close() }
    for (let i = 0; i < frames; i++) {
      if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError')
      await draw(i, i / fps)
      await video.add(i / fps, 1 / fps)
      progress?.((i + 1) / frames)
    }
    await output.finalize()
  } catch (e) { await output.cancel().catch(() => {}); throw e }
  return new Blob([target.buffer!], { type: 'video/mp4' })
}
