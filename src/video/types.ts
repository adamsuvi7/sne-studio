import type { GradeParams } from '../engines/colorGrading/types'

/** Bagian `window.SNEVideo` (public/video-editor.js) yang dipakai modul TypeScript. */
export interface Media { id: string; kind: 'video' | 'image' | 'audio'; name: string; blob: Blob; duration: number; w: number; h: number; hasAudio?: boolean; img?: HTMLImageElement; thumb: string }
export interface ClipKey { t: number; x?: number; y?: number; scale?: number; rot?: number; opacity?: number; ease?: 'linear' | 'in' | 'out' | 'inOut' }
export interface Clip {
  id: string; type: 'video' | 'image' | 'audio' | 'text'; mediaId: string | null; track: string | null; start: number; dur: number; in: number; speed: number; reverse: boolean; mute: boolean; volume: number
  x: number; y: number; scale: number; trans: string; transDur: number; fx: string; fxAmt: number
  keys?: ClipKey[]; kb?: Record<string, number>; grade?: { id: string; amount: number }
  [k: string]: unknown
}
export interface Project { aspect: string; w: number; h: number; bg: { type: string; color: string }; tracks: { id: string; kind: string }[]; clips: Clip[]; markers: number[]; grades?: Record<string, { name: string; config: GradeParams }> }
type Pair = [string, string, ...unknown[]]
export interface Editor {
  readonly project: Project
  readonly selected: Clip | undefined
  media: Map<string, Media>
  duration(): number
  beginFastExport(): boolean
  endFastExport(): unknown
  prepareFrame(t: number): Promise<void>
  renderFrame(ctx: CanvasRenderingContext2D, t: number, w: number, h: number): void
  fontsReady(): Promise<unknown>
  projectReady: Promise<void>
  pause(): void
  setT(t: number): void
  showToast(s: string, ms?: number): void
  commit(): void
  undo(): void
  redo(): void
  requestRender(): void
  renderMediaBin(): void
  renderInspector(): void
  importFile(f: File, kind?: string): Promise<Media | null>
  decodeMedia(id: string): Promise<AudioBuffer | null>
  newClip(type: Clip['type'], media: string | null, track: string | null, start: number, dur: number, extra?: Partial<Clip>): Clip
  newTextClip(start: number, style?: unknown, text?: string): Clip
  ensureTrack(kind: string, start: number, dur: number, except?: string): string
  splitAt(c: Clip, t: number): Clip | null
  clipById(id: string): Clip | undefined
  mainClips(): Clip[]
  loadFont(name: string): Promise<void>
  addCaptions(s: { start: number; end: number; text: string }[], style?: unknown): number
  setAspect(a: string): void
  setProject(p: Partial<Project>): void
  catalog: { ASPECTS: Record<string, [number, number]>; LOOKS: Pair[]; EFFECTS: Pair[]; TRANSITIONS: Pair[]; ANIM_IN: Pair[]; ANIM_OUT: Pair[]; ANIM_LOOP: Pair[]; VOICES: Pair[]; BLENDS: Pair[]; TEXT_STYLES: { n: string; font: string }[] }
}
declare global {
  interface Window {
    SNEVideo: Editor
    SNEExport: { exportRange(a: number, b: number, cfg: { W: number; H: number; fps: number; bitrate: number }, ui: { stage(s: string): void; progress(p: number, s: string): void }, signal: AbortSignal): Promise<{ blob: Blob; ext: string; method: string }> }
    SNECaptions: { run(): Promise<void> }
    CravtoKit: typeof import('./kit').kit
  }
}
