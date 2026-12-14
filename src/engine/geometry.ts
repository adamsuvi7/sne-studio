import type { DesignObject } from '../types'

export interface Box { x: number; y: number; w: number; h: number }

export function boxOf(o: Pick<DesignObject, 'x' | 'y' | 'width' | 'height' | 'rotation'>): Box {
  if (!o.rotation) return { x: o.x, y: o.y, w: o.width, h: o.height }
  const r = (o.rotation * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r)
  const xs = [0, o.width * c, -o.height * s, o.width * c - o.height * s]
  const ys = [0, o.width * s, o.height * c, o.width * s + o.height * c]
  const x0 = Math.min(...xs), y0 = Math.min(...ys)
  return { x: o.x + x0, y: o.y + y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 }
}

export function unionBox(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y))
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }
}

export const intersects = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

/** Titik halaman -> koordinat lokal objek (tanpa rotasi). */
export function toLocal(o: { x: number; y: number; rotation: number }, px: number, py: number) {
  const r = (-o.rotation * Math.PI) / 180, dx = px - o.x, dy = py - o.y
  return { x: dx * Math.cos(r) - dy * Math.sin(r), y: dx * Math.sin(r) + dy * Math.cos(r) }
}
export function toPage(o: { x: number; y: number; rotation: number }, lx: number, ly: number) {
  const r = (o.rotation * Math.PI) / 180
  return { x: o.x + lx * Math.cos(r) - ly * Math.sin(r), y: o.y + lx * Math.sin(r) + ly * Math.cos(r) }
}
export function hitObject(o: DesignObject, px: number, py: number) {
  const p = toLocal(o, px, py)
  return p.x >= 0 && p.y >= 0 && p.x <= o.width && p.y <= o.height
}

/** Miringkan sekelompok elemen sebagai satu panel: tiap elemen miring di porosnya sendiri, lalu digeser sesuai jaraknya dari tengah panel. Bisa diulang dari kemiringan sebelumnya. */
export function tilted(objs: DesignObject[], deg: number): DesignObject[] {
  const l = Math.min(...objs.map((o) => o.x)), r = Math.max(...objs.map((o) => o.x + o.width)), tan = (v = 0) => Math.tan((v * Math.PI) / 180)
  return objs.map((o) => ({ ...o, tilt: deg || undefined, y: o.y + (tan(deg) - tan(o.tilt)) * (o.x + o.width / 2 - (l + r) / 2) }))
}
