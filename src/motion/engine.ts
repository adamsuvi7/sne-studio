import {
  AmbientLight, AnimationMixer, BackSide, Box3, BoxGeometry, BufferGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, Color, ConeGeometry, CustomBlending, CylinderGeometry, DirectionalLight, DoubleSide, ExtrudeGeometry,
  Fog, Group, HalfFloatType, InstancedMesh, LatheGeometry, LinearFilter, Material, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshToonMaterial, NeutralToneMapping, Object3D, OctahedronGeometry, OneFactor, OrthographicCamera, PCFShadowMap, PMREMGenerator, PerspectiveCamera,
  PlaneGeometry, PointLight, Quaternion, Raycaster, RepeatWrapping, Scene as World, ShaderMaterial, ShadowMaterial, Shape, SphereGeometry, SplineCurve, SpotLight, SRGBColorSpace, Texture, TextureLoader, TorusGeometry, TorusKnotGeometry, TubeGeometry, Vector2, Vector3, WebGLRenderTarget, WebGLRenderer, type AnimationClip, type Light as ThreeLight,
} from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { TexturePass } from 'three/addons/postprocessing/TexturePass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { VideoReader } from '../lib/media'
import { ease, hash, track, type InOut, type Light, type Material as Look, type Obj, type Scene, type Vec3 } from './scene'
import { textPieces } from './text3d'

/** Berkas foto, video, atau model yang disebut adegan. */
export type Resolve = (src: string) => Promise<Blob>

const RAD = Math.PI / 180
const PRESET: Record<Look['type'], { roughness: number; metalness: number; [k: string]: unknown }> = {
  clay: { roughness: 0.92, metalness: 0, sheen: 0.4, sheenRoughness: 0.6 }, matte: { roughness: 1, metalness: 0 }, plastic: { roughness: 0.42, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.3 },
  glossy: { roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 }, metal: { roughness: 0.32, metalness: 1 }, chrome: { roughness: 0.03, metalness: 1 }, gold: { roughness: 0.16, metalness: 1 },
  glass: { roughness: 0.02, metalness: 0, transmission: 1, ior: 1.45, thickness: 0.6 }, frosted: { roughness: 0.38, metalness: 0, transmission: 1, ior: 1.35, thickness: 0.8 }, neon: { roughness: 0.6, metalness: 0 }, holo: { roughness: 0.15, metalness: 0.6, iridescence: 1, iridescenceIOR: 1.6 }, toon: { roughness: 1, metalness: 0 },
}
function makeMaterial(m: Look, color: string): MeshPhysicalMaterial | MeshToonMaterial {
  const c = m.color ?? (m.type === 'gold' && color === '#F4F4F5' ? '#F2B84B' : color)
  if (m.type === 'toon') return new MeshToonMaterial({ color: c })
  const p = PRESET[m.type], out = new MeshPhysicalMaterial({ ...p, color: c, roughness: m.roughness ?? p.roughness, metalness: m.metalness ?? p.metalness })
  const glow = m.glow ?? (m.type === 'neon' ? 4 : 0)
  if (glow) { out.emissive = new Color(c); out.emissiveIntensity = glow }
  return out
}

// ---- Bentuk ----
function roundedShape(w: number, h: number, r: number): Shape {
  const s = new Shape(), k = Math.min(r, w / 2, h / 2), x = -w / 2, y = -h / 2
  s.moveTo(x + k, y); s.lineTo(x + w - k, y); s.absarc(x + w - k, y + k, k, -Math.PI / 2, 0); s.lineTo(x + w, y + h - k); s.absarc(x + w - k, y + h - k, k, 0, Math.PI / 2)
  s.lineTo(x + k, y + h); s.absarc(x + k, y + h - k, k, Math.PI / 2, Math.PI); s.lineTo(x, y + k); s.absarc(x + k, y + k, k, Math.PI, Math.PI * 1.5)
  return s
}
function slab(w: number, h: number, d: number, r: number, bevel = Math.min(d * 0.35, 0.03)): BufferGeometry {
  const g = new ExtrudeGeometry(roundedShape(w - bevel * 2, h - bevel * 2, Math.max(0.001, r - bevel)), { depth: Math.max(0.001, d - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 16 })
  g.translate(0, 0, -Math.max(0.001, d - bevel * 2) / 2)
  return g
}
/** Bidang bersudut bulat dengan UV 0..1; `bend` derajat melengkungkannya seperti layar melingkar. */
function sheet(w: number, h: number, r: number, bend = 0): BufferGeometry {
  const g = new PlaneGeometry(w, h, 64, 24), p = g.attributes.position
  if (bend) { const R = w / (bend * RAD); for (let i = 0; i < p.count; i++) { const a = p.getX(i) / R; p.setXYZ(i, Math.sin(a) * R, p.getY(i), (Math.cos(a) - 1) * R) } g.computeVertexNormals() }
  g.userData.corner = [w, h, r]
  return g
}
/** Sudut membulat dipotong di shader, jadi tetap mulus walau bidangnya melengkung. */
function cutCorners(m: Material, [w, h, r]: Vec3) {
  m.transparent = true; m.userData.clear = true
  m.onBeforeCompile = (s) => {
    s.uniforms.corner = { value: new Vector3(w, h, Math.min(r, w / 2, h / 2)) }
    s.vertexShader = `varying vec2 cUv;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\ncUv = uv;')
    s.fragmentShader = `uniform vec3 corner; varying vec2 cUv;\n${s.fragmentShader}`.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      { vec2 q = abs((cUv - .5) * corner.xy) - corner.xy * .5 + corner.z; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - corner.z; float e = max(fwidth(d), 1e-5); gl_FragColor.a *= 1. - smoothstep(-e, 0., d); if (gl_FragColor.a < .003) discard; }`)
  }
}
const outline = (pts: [number, number][]) => { const s = new Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s }
const star = (n: number, r: number) => outline(Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / n, k = i % 2 ? r * 0.45 : r; return [Math.cos(a) * k, Math.sin(a) * k] }))
function heart(r: number) { const s = new Shape(), k = r / 0.95; s.moveTo(0, -0.9 * k); s.bezierCurveTo(-1.25 * k, -0.1 * k, -0.95 * k, 0.95 * k, -0.45 * k, 0.8 * k); s.bezierCurveTo(-0.2 * k, 0.78 * k, 0, 0.6 * k, 0, 0.4 * k); s.bezierCurveTo(0, 0.6 * k, 0.2 * k, 0.78 * k, 0.45 * k, 0.8 * k); s.bezierCurveTo(0.95 * k, 0.95 * k, 1.25 * k, -0.1 * k, 0, -0.9 * k); return s }
const puffy = (s: Shape, d: number) => { const b = Math.min(0.12, d * 0.45), g = new ExtrudeGeometry(s, { depth: Math.max(0.001, d - b * 2), bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.8, bevelSegments: 6, curveSegments: 24 }); g.center(); return g }

function shapeOf(o: Obj): BufferGeometry {
  const [x, y, z] = o.size, r = o.radius
  switch (o.type) {
    case 'box': return r ? slab(x, y, z, Math.min(r, x / 2, y / 2), Math.min(r, x / 2, y / 2, z / 2)) : new BoxGeometry(x, y, z)
    case 'sphere': return new SphereGeometry(r, 64, 48)
    case 'cylinder': return new CylinderGeometry(r, r, o.depth, 64)
    case 'cone': return new ConeGeometry(r, o.depth, 64)
    case 'capsule': return new CapsuleGeometry(r, o.depth, 16, 48)
    case 'torus': return new TorusGeometry(r, o.tube, 32, 96)
    case 'knot': return new TorusKnotGeometry(r, o.tube, 240, 32)
    case 'ring': return puffy((() => { const s = new Shape(); s.absarc(0, 0, r, 0, Math.PI * 2); const h = new Shape(); h.absarc(0, 0, Math.max(0.01, r - o.tube), 0, Math.PI * 2, true); s.holes.push(h); return s })(), Math.min(o.depth, 0.2))
    case 'lathe': return new LatheGeometry(new SplineCurve(o.path.map(([a, b]) => new Vector2(Math.max(0, a), b))).getPoints(o.path.length * 8), 64)
    case 'gem': return new LatheGeometry([[0, -0.95], [0.98, 0.12], [0.98, 0.18], [0.6, 0.52], [0, 0.52]].map(([a, b]) => new Vector2(a * r, b * r)), 8).toNonIndexed()
    case 'star': return puffy(star(o.points, r), Math.min(o.depth, r * 0.6))
    case 'heart': return puffy(heart(r), Math.min(o.depth, r * 0.7))
    case 'plane': return new PlaneGeometry(x, y)
    default: return new BufferGeometry()
  }
}

// ---- Satu objek ----
/** Bagian yang bergerak dengan jeda sendiri: huruf, atau salinan `repeat`. */
interface Part { node: Object3D; home: Vector3; delay: number; mats: Material[]; base: number[] }
interface Node {
  o: Obj
  root: Group
  body: Group
  parts: Part[]
  mats: Material[]
  base: number[]
  tint?: { color: Color }[]
  tick?: (t: number, local: number) => void
  prepare?: (t: number) => Promise<void>
  free?: () => void
}

/** Salinan dengan material sendiri, supaya tiap bagian bisa memudar pada waktunya masing-masing. */
function dup(n: Object3D): Object3D {
  const out = n.clone(), copy = (m: Material) => Object.assign(m.clone(), { onBeforeCompile: m.onBeforeCompile })
  out.traverse((c) => { const m = c as Mesh; if (m.material && !(m instanceof InstancedMesh)) m.material = Array.isArray(m.material) ? m.material.map(copy) : copy(m.material) })
  return out
}
const mats = (n: Object3D) => { const s = new Set<Material>(); n.traverse((c) => { const m = (c as Mesh).material; if (m) for (const x of Array.isArray(m) ? m : [m]) s.add(x) }); return [...s] }
const fade = (list: Material[], base: number[], k: number) => list.forEach((m, i) => { const a = base[i] * k; m.opacity = a; const clear = a < 0.999 || !!m.userData.clear; if (m.transparent !== clear) { m.transparent = clear; m.needsUpdate = true } })

/** Peralihan masuk/keluar pada kemajuan p (0 = belum tampil, 1 = selesai). */
function enter(kind: InOut['type'], p: number, how: InOut['ease'], n: Object3D): number {
  if (p >= 1 || kind === 'none') return 1
  if (p <= 0) { n.scale.setScalar(1e-4); return 0 }
  const e = ease(how ?? (kind === 'pop' ? 'back' : kind === 'drop' ? 'bounce' : 'out'), p), a = Math.min(1, p * 2.5)
  switch (kind) {
    case 'pop': n.scale.multiplyScalar(Math.max(1e-4, e)); return 1
    case 'rise': n.position.y -= (1 - e) * 1.4; return a
    case 'drop': n.position.y += (1 - e) * 5; return 1
    case 'left': n.position.x -= (1 - e) * 4; return a
    case 'right': n.position.x += (1 - e) * 4; return a
    case 'zoom': n.position.z += (1 - e) * 5; return a
    case 'spin': n.rotation.y -= (1 - e) * Math.PI * 1.5; n.scale.multiplyScalar(Math.max(1e-4, e)); return a
    case 'flip': n.rotation.x -= (1 - e) * Math.PI * 0.6; return a
    default: return e
  }
}

const loader = new TextureLoader()
async function textureOf(blob: Blob): Promise<Texture> {
  const url = URL.createObjectURL(blob)
  try { const t = await loader.loadAsync(url); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t } catch { throw new Error('Gambar tidak bisa dibaca') } finally { URL.revokeObjectURL(url) }
}
const imageSize = (t: Texture) => { const i = t.image as { width: number; height: number }; return [i.width, i.height] as const }
/** Tampilkan bagian tengah tekstur supaya memenuhi bidang berrasio lain tanpa gepeng. */
function cover(t: Texture, ratio: number) { const [w, h] = imageSize(t), r = w / h; t.repeat.set(Math.min(1, ratio / r), Math.min(1, r / ratio)); t.offset.set((1 - t.repeat.x) / 2, (1 - t.repeat.y) / 2) }

type Pic = { map: Texture; prepare?: (t: number) => Promise<void>; free?: () => void }
async function picture(o: Obj, resolve: Resolve): Promise<Pic> {
  const blob = await resolve(o.src)
  if (o.type !== 'video' && !blob.type.startsWith('video/')) return { map: await textureOf(blob) }
  const reader = await VideoReader.open(blob), c = document.createElement('canvas')
  c.width = reader.width; c.height = reader.height
  const map = new CanvasTexture(c), ctx = c.getContext('2d')!
  map.colorSpace = SRGBColorSpace; map.anisotropy = 8
  const prepare = async (t: number) => {
    const f = await reader.at(((Math.max(0, t - o.from) * o.speed + o.start) % Math.max(0.05, reader.duration)))
    if (f) { ctx.drawImage(f, 0, 0, c.width, c.height); map.needsUpdate = true }
  }
  await prepare(o.from)
  return { map, prepare, free: () => reader.close() }
}
/** Layar atau foto: warnanya tampil apa adanya, tidak digelapkan lampu. */
const screenMaterial = (map: Texture) => { const m = new MeshBasicMaterial({ map }); m.userData.clear = true; return m }

async function makeNode(o: Obj, resolve: Resolve): Promise<Node> {
  const root = new Group(), body = new Group()
  root.add(body)
  let one: () => Object3D, tick: Node['tick'], pic: Pic | undefined
  const cast = (m: Object3D) => { m.traverse((c) => { if (c instanceof Mesh) { c.castShadow = o.shadow; c.receiveShadow = o.shadow } }); return m }
  const pieces: { node: Object3D; x: number; y: number; order: number }[] = []

  if (o.type === 'text') {
    const m = makeMaterial(o.material, o.color)
    for (const [i, p] of (await textPieces(o)).entries()) pieces.push({ node: cast(new Mesh(p.geometry, m.clone())), x: p.x, y: p.y, order: i })
    one = () => new Group()
  } else if (o.type === 'svg') {
    const { SVGLoader } = await import('three/addons/loaders/SVGLoader.js')
    const data = new SVGLoader().parse(o.d ? `<svg xmlns="http://www.w3.org/2000/svg"><path d="${o.d.replace(/[<>"&]/g, '')}"/></svg>` : await (await resolve(o.src)).text()), g = new Group()
    for (const [i, path] of data.paths.entries()) for (const s of SVGLoader.createShapes(path)) {
      const look = !o.d && o.color === '#F4F4F5' && path.color ? `#${path.color.getHexString()}` : o.color
      const geo = new ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 16 }), mesh = new Mesh(geo, makeMaterial(o.material, look))
      mesh.position.z = i * 0.002; g.add(mesh)
    }
    const b = new Box3().setFromObject(g), sz = b.getSize(new Vector3())
    if (!sz.x || !sz.y) throw new Error(`"${o.id}": SVG tidak berisi bidang terisi`)
    const k = (o.width || 2) / sz.x, inner = new Group()
    g.position.set(-(b.min.x + sz.x / 2), -(b.min.y + sz.y / 2), -0.5); inner.add(g); inner.scale.set(k, -k, o.depth)
    // Skala y negatif membalik sisi depan
    inner.traverse((c) => { if (c instanceof Mesh) (c.material as Material).side = DoubleSide })
    one = () => cast(inner)
  } else if (o.type === 'image' || o.type === 'video') {
    pic = await picture(o, resolve)
    const [iw, ih] = imageSize(pic.map), w = o.width || 2.4, h = (w * ih) / iw, face = screenMaterial(pic.map), geo = sheet(w, h, o.radius, o.curve)
    cutCorners(face, geo.userData.corner as Vec3)
    if (o.curve) face.side = DoubleSide
    one = () => {
      const g = new Group(), front = new Mesh(geo, face)
      if (o.depth && !o.curve) { front.position.z = o.depth / 2 + 0.002; g.add(cast(new Mesh(slab(w, h, o.depth, o.radius), makeMaterial(o.material, o.color)))) }
      g.add(front)
      if (!o.curve) { const back = new Mesh(geo, face); back.rotation.y = Math.PI; back.position.z = -o.depth / 2 - 0.002; g.add(back) }
      return g
    }
  } else if (o.type === 'phone' || o.type === 'laptop') {
    pic = o.src ? await picture(o, resolve) : undefined
    const phone = o.type === 'phone', w = phone ? 1 : 3, h = phone ? 2.06 : 1.9, d = phone ? 0.11 : 0.06, r = phone ? 0.16 : 0.08, edge = phone ? 0.035 : 0.06
    const frame = makeMaterial(o.material.type === 'plastic' ? { type: 'metal', roughness: 0.28 } : o.material, o.color === '#F4F4F5' ? '#2A2A2E' : o.color)
    const g = new Group(), lid = new Group(), sw = w - edge * 2, sh = h - edge * 2, geo = sheet(sw, sh, r - edge)
    if (pic) cover(pic.map, sw / sh)
    const face: Material = pic ? screenMaterial(pic.map) : new MeshBasicMaterial({ color: '#0A0A0C' })
    cutCorners(face, geo.userData.corner as Vec3)
    lid.add(new Mesh(slab(w, h, d, r), frame))
    const glass = new Mesh(sheet(w - 0.012, h - 0.012, r), new MeshBasicMaterial({ color: '#050506' }))
    cutCorners(glass.material, [w - 0.012, h - 0.012, r]); glass.position.z = d / 2 + 0.002
    const show = new Mesh(geo, face); show.position.z = d / 2 + 0.004
    lid.add(glass, show)
    if (phone) {
      const isle = new Mesh(sheet(0.27, 0.075, 0.04), new MeshBasicMaterial({ color: '#000000' })); cutCorners(isle.material, [0.27, 0.075, 0.04]); isle.position.set(0, h / 2 - 0.12, d / 2 + 0.006); lid.add(isle)
      const bump = new Mesh(slab(0.44, 0.44, 0.05, 0.12), frame); bump.position.set(w / 2 - 0.3, h / 2 - 0.3, -d / 2 - 0.02); lid.add(bump)
      for (const [x, y] of [[-0.1, 0.1], [0.1, -0.1], [-0.1, -0.1]]) { const lens = new Mesh(new CylinderGeometry(0.075, 0.075, 0.04, 40), makeMaterial({ type: 'glossy' }, '#0B0B10')); lens.rotation.x = Math.PI / 2; lens.position.set(w / 2 - 0.3 + x, h / 2 - 0.3 + y, -d / 2 - 0.05); lid.add(lens) }
      g.add(lid)
    } else {
      lid.position.set(0, h / 2, 0); const hinge = new Group(); hinge.add(lid); hinge.rotation.x = -14 * RAD; hinge.position.set(0, 0.04, -1)
      const base = new Mesh(slab(w, 2, 0.09, 0.08), frame); base.rotation.x = -Math.PI / 2
      const keys = new Mesh(slab(w * 0.86, 0.86, 0.012, 0.04), makeMaterial({ type: 'matte' }, '#111114')); keys.rotation.x = -Math.PI / 2; keys.position.set(0, 0.048, -0.36)
      const pad = new Mesh(slab(1, 0.62, 0.012, 0.05), makeMaterial({ type: 'metal', roughness: 0.45 }, '#3A3A40')); pad.rotation.x = -Math.PI / 2; pad.position.set(0, 0.046, 0.55)
      g.add(hinge, base, keys, pad); g.position.y = -0.9
    }
    const holder = new Group(); holder.add(g); if (o.width) holder.scale.setScalar(o.width / w)
    one = () => cast(holder)
  } else if (o.type === 'model') {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { DRACOLoader } = await import('three/addons/loaders/DRACOLoader.js'), { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js')
    const gltf = await new GLTFLoader().setDRACOLoader(new DRACOLoader()).setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(await (await resolve(o.src)).arrayBuffer(), '').catch((e: Error) => { throw new Error(`"${o.id}": model tidak bisa dibaca (pakai .glb). ${e.message}`) })
    const m = gltf.scene, b = new Box3().setFromObject(m), sz = b.getSize(new Vector3()), c = b.getCenter(new Vector3()), k = (o.width || 2) / Math.max(sz.x, sz.y, sz.z, 1e-6), holder = new Group()
    m.position.sub(c); holder.add(m); holder.scale.setScalar(k)
    if (gltf.animations.length) {
      const mixer = new AnimationMixer(m), clip = (o.clip && gltf.animations.find((a) => a.name === o.clip)) || (gltf.animations[0] as AnimationClip)
      mixer.clipAction(clip).play()
      tick = (_, local) => mixer.setTime(Math.max(0, local) * o.speed)
    }
    one = () => cast(holder)
  } else if (o.type === 'tube') {
    const curve = new CatmullRomCurve3(o.path.map((p) => new Vector3(...p))), seg = Math.min(1200, o.path.length * 24), geo = new TubeGeometry(curve, seg, o.tube, 16), n = geo.index!.count
    const m = new Mesh(geo, makeMaterial(o.material, o.color)), caps = [0, 1].map((u) => { const s = new Mesh(new SphereGeometry(o.tube, 24, 16), m.material); s.position.copy(curve.getPoint(u)); return s })
    if (o.draw) { const d = o.draw; tick = (t) => { const p = ease(d.ease ?? 'inOut', (t - (d.at ?? 0)) / d.dur); geo.setDrawRange(0, Math.floor((p * n) / 96) * 96); caps[1].position.copy(curve.getPoint(p)); caps[0].visible = caps[1].visible = p > 0 } }
    const g = new Group(); g.add(m, ...caps)
    one = () => cast(g)
  } else if (o.type === 'particles') {
    const geo = o.points === 5 ? new SphereGeometry(o.radius === 0.5 ? 0.03 : o.radius, 12, 8) : new OctahedronGeometry(o.radius === 0.5 ? 0.04 : o.radius, 0)
    const m = new InstancedMesh(geo, makeMaterial(o.material, o.color), o.count), M = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), [ax, ay, az] = o.area
    m.frustumCulled = false
    const wrap = (v: number, size: number) => ((v % size) + size) % size - size / 2
    tick = (t, local) => {
      const v = local * o.speed
      for (let i = 0; i < o.count; i++) {
        const a = hash(i), b = hash(i + 1000), c = hash(i + 2000), e = hash(i + 3000), size = 0.4 + e * 1.2
        if (o.drift === 'burst') {
          const u = a * Math.PI * 2, w = Math.acos(2 * b - 1), r = (1 - Math.exp(-Math.max(0, v) * 2.4)) * (0.35 + c * 0.65)
          p.set(Math.sin(w) * Math.cos(u) * r * ax, Math.cos(w) * r * ay - Math.max(0, v) ** 2 * 0.35, Math.sin(w) * Math.sin(u) * r * az)
          s.setScalar(size * Math.max(1e-4, Math.min(1, v * 8)) * Math.max(1e-4, 1 - Math.max(0, v - 1.4 - e) / 1.2))
        } else if (o.drift === 'orbit') { const u = a * Math.PI * 2 + v * (0.15 + b * 0.35), r = 0.35 + c * 0.65; p.set(Math.cos(u) * r * ax * 0.5, (b - 0.5) * ay, Math.sin(u) * r * az * 0.5); s.setScalar(size) } else {
          const dy = o.drift === 'snow' ? -v * (0.35 + e * 0.5) : o.drift === 'rise' ? v * (0.25 + e * 0.6) : Math.sin(v * 0.5 + a * 9) * 0.25
          p.set(wrap(a * ax + Math.sin(v * 0.6 + b * 20) * 0.22 + ax / 2, ax), wrap(b * ay + dy + ay / 2, ay), wrap(c * az + Math.cos(v * 0.5 + a * 20) * 0.22 + az / 2, az)); s.setScalar(size)
        }
        q.setFromAxisAngle(new Vector3(a - 0.5, b - 0.5, c - 0.5).normalize(), t * o.speed * (0.3 + e))
        m.setMatrixAt(i, M.compose(p, q, s))
      }
      m.instanceMatrix.needsUpdate = true
    }
    one = () => { m.castShadow = false; return m }
  } else if (o.type === 'group') one = () => new Group()
  else {
    const g = shapeOf(o), m = makeMaterial(o.material, o.color)
    if (o.type === 'gem') { g.computeVertexNormals(); (m as MeshPhysicalMaterial).flatShading = true }
    if (o.type === 'plane') m.side = DoubleSide
    one = () => cast(new Mesh(g, m))
  }

  // Salinan berjajar atau melingkar; anak grup tidak ikut disalin
  const parts: Part[] = [], add = (node: Object3D, home: Vector3, delay: number) => { const g = new Group(); g.add(node); body.add(g); const m = mats(node); parts.push({ node: g, home, delay, mats: m, base: m.map((x) => x.opacity) }) }
  const [nx, ny, nz] = o.repeat?.count ?? [1, 1, 1], total = nx * ny * nz, gap = o.repeat?.gap ?? [0, 0, 0]
  const first = one()
  for (let i = 0; i < total; i++) {
    const ix = i % nx, iy = Math.floor(i / nx) % ny, iz = Math.floor(i / (nx * ny)), late = i * (o.repeat?.stagger ?? 0), home = new Vector3()
    let turn = 0
    if (o.repeat?.circle) { const a = (i / total) * Math.PI * 2; home.set(Math.sin(a) * o.repeat.circle, 0, Math.cos(a) * o.repeat.circle); turn = a } else home.set((ix - (nx - 1) / 2) * gap[0], (iy - (ny - 1) / 2) * gap[1], (iz - (nz - 1) / 2) * gap[2])
    if (pieces.length) for (const p of pieces) add(i ? dup(p.node) : p.node, home.clone().add(new Vector3(p.x, p.y, 0)), late + p.order * o.stagger)
    else { const n = i ? dup(first) : first, g = new Group(); g.add(n); g.rotation.y = turn; add(g, home, late) }
  }
  const all = mats(body)
  return { o, root, body, parts, mats: all, base: all.map((m) => m.opacity), tick, prepare: pic?.prepare, free: pic?.free, tint: o.keys.some((k) => k.color) ? (all as unknown as { color: Color }[]).filter((m) => m.color) : undefined }
}

const v3 = new Vector3()
/** Susun satu objek pada waktu t. Hasilnya hanya bergantung pada t. */
function pose(n: Node, t: number, sceneEnd: number) {
  const { o, root, body, parts } = n, end = Math.min(o.to, sceneEnd), local = t - o.from
  const hidden = t < o.from || (o.to < sceneEnd && t >= o.to)
  body.visible = !hidden // anak objek ini punya jadwal sendiri
  const p = track(o.keys, (k) => k.pos, o.pos, t), r = track(o.keys, (k) => k.rot, o.rot, t), s = track(o.keys, (k) => k.scale, o.scale, t)
  root.position.set(...p); root.rotation.set(r[0] * RAD, r[1] * RAD, r[2] * RAD); root.scale.set(...(s.map((v) => v || 1e-4) as Vec3))
  if (hidden) return
  body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); body.scale.set(1, 1, 1)
  if (o.loop && o.loop.type !== 'none') {
    const { type, speed, amount } = o.loop, w = local * speed
    if (type === 'spin') body.rotation.y = w * Math.PI * 0.5 * amount
    else if (type === 'float') { body.position.y = Math.sin(w * 1.8) * 0.12 * amount; body.rotation.z = Math.sin(w * 1.1) * 0.03 * amount; body.rotation.x = Math.cos(w * 0.9) * 0.03 * amount } else if (type === 'pulse') body.scale.setScalar(1 + Math.sin(w * 4) * 0.05 * amount)
    else if (type === 'swing') body.rotation.z = Math.sin(w * 2) * 0.16 * amount
    else { body.position.set(Math.cos(w) * amount, 0, Math.sin(w) * amount) }
  }
  const alpha = track(o.keys, (k) => k.opacity, o.opacity, t)
  const start = o.in?.at ?? o.from
  for (const q of parts) {
    q.node.position.copy(q.home); q.node.rotation.set(0, 0, 0); q.node.scale.set(1, 1, 1)
    let a = 1
    if (o.in) a *= enter(o.in.type, (t - start - q.delay) / o.in.dur, o.in.ease, q.node)
    if (o.out) { const at = o.out.at ?? end - o.out.dur; if (t > at) a *= enter(o.out.type, 1 - (t - at) / o.out.dur, o.out.ease ?? 'inOut', q.node) }
    fade(q.mats, q.base, a * alpha)
  }
  if (n.tint) {
    const keys = o.keys.filter((k) => k.color), next = keys.findIndex((k) => k.t > t), a = new Color(next === 0 ? o.color : keys.at(next < 0 ? -1 : next - 1)!.color), b = next < 0 ? a : new Color(keys[next].color), at = next > 0 ? keys[next - 1].t : 0
    a.lerp(b, next < 0 ? 0 : ease(keys[next].ease, (t - at) / Math.max(1e-6, keys[next].t - at)))
    for (const m of n.tint) { m.color.copy(a); const e = m as unknown as MeshPhysicalMaterial; if (e.emissiveIntensity && e.emissive?.getHex()) e.emissive.copy(a) }
  }
  n.tick?.(t, local)
}

// ---- Dunia ----
function environment(kind: Scene['world']['env'], gl: WebGLRenderer): Texture | null {
  if (kind === 'none') return null
  const gen = new PMREMGenerator(gl)
  const w = new World(), panel = (color: string, power: number, x: number, y: number, z: number, sx: number, sy: number) => { const m = new Mesh(new PlaneGeometry(sx, sy), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); w.add(m) }
  const sky = { studio: ['#5A5C63', '#26272B'], soft: ['#FFFFFF', '#C9CEDA'], sunset: ['#4B4F86', '#FF9A5C'], night: ['#05060F', '#141A3A'] }[kind]
  w.add(new Mesh(new SphereGeometry(20, 32, 16), new ShaderMaterial({ side: BackSide, uniforms: { a: { value: new Color(sky[0]) }, b: { value: new Color(sky[1]) } }, vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 a, b; varying vec3 p; void main(){ gl_FragColor = vec4(mix(b, a, smoothstep(-.1, .7, p.y)), 1.); }' })))
  // Studio foto: ruang redup dengan kotak cahaya besar, supaya logam dan kaca punya pantulan yang jelas
  if (kind === 'studio') { panel('#FFFFFF', 9, 0, 9, 1, 9, 6); panel('#FFF3E2', 7, 9, 2.5, 4, 2.4, 9); panel('#E4EEFF', 5, -9, 2, 3, 2, 9); panel('#FFFFFF', 5, 2, 7, -8, 7, 1.4); panel('#FFFFFF', 4.5, -2.5, 4.5, 9, 9, 2.6); panel('#FFFFFF', 1.5, 1.5, 0.4, 10, 11, 2.2); panel('#FFFFFF', 2.2, 4, -3.5, 9, 5, 1.4) } else if (kind === 'soft') { panel('#FFFFFF', 5, 6, 8, 4, 8, 8); panel('#EAF1FF', 2.5, -9, 3, 2, 5, 10) } else if (kind === 'sunset') { panel('#FFB070', 14, 9, 1.5, -5, 5, 3); panel('#7C8CFF', 2, -8, 7, 4, 8, 6) } else { panel('#4D7CFF', 9, -8, 5, 3, 3, 9); panel('#FF3DA5', 7, 8, 2, 4, 2, 8); panel('#FFFFFF', 3, 0, 10, 0, 5, 2) }
  return gen.fromScene(w, 0.04).texture
}
const isSoft = (l: Light) => l.type === 'sky' || (l.shadow && l.soft > 0)
function lamp(l: Light): ThreeLight {
  let out: DirectionalLight | SpotLight | PointLight
  if (l.type === 'sky') { out = new DirectionalLight(l.color, l.intensity * 2); out.shadow.camera = new OrthographicCamera(-6, 6, 6, -6, 0.5, 40) } else if (l.type === 'sun') { out = new DirectionalLight(l.color, l.intensity); out.shadow.camera = new OrthographicCamera(-8, 8, 8, -8, 0.5, 60) } else if (l.type === 'spot') { out = new SpotLight(l.color, l.intensity * 32, 0, l.angle * RAD, 0.7) } else out = new PointLight(l.color, l.intensity * 12)
  out.position.set(...l.pos)
  if (l.shadow || l.type === 'sky') { out.castShadow = true; out.shadow.mapSize.setScalar(l.type === 'sky' ? 1024 : 2048); out.shadow.radius = 6; out.shadow.bias = -0.0004; out.shadow.normalBias = 0.02 }
  return out
}

const FINISH = {
  uniforms: { tDiffuse: { value: null }, vignette: { value: 0 }, grain: { value: 0 }, chroma: { value: 0 }, seed: { value: 0 }, size: { value: new Vector2() } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float vignette, grain, chroma, seed; uniform vec2 size; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
    void main(){ vec2 d = vUv - .5; vec3 c = texture2D(tDiffuse, vUv).rgb; if (chroma > 0.) { vec2 o = d * dot(d, d) * chroma * .06; c.r = texture2D(tDiffuse, vUv + o).r; c.b = texture2D(tDiffuse, vUv - o).b; }
      c *= 1. - vignette * .8 * smoothstep(.35, 1.05, length(d) * 1.35); c += (h(floor(vUv * size / 1.5)) - .5) * grain * .22; gl_FragColor = vec4(c, 1.); }`,
}
const ADD = {
  uniforms: { map: { value: null as Texture | null }, k: { value: 1 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: 'uniform sampler2D map; uniform float k; varying vec2 vUv; void main(){ vec4 c = texture2D(map, vUv); gl_FragColor = vec4(min(c.rgb, vec3(60.)) * k, k); }',
}

/** Titik lingkaran yang tersebar rata (sudut emas) untuk lensa dan tepi halus. */
const disc = (i: number, n: number): [number, number] => { const r = Math.sqrt((i + 0.5) / n), a = i * 2.39996323; return [Math.cos(a) * r, Math.sin(a) * r] }

export class Stage {
  readonly gl: WebGLRenderer
  private readonly world = new World()
  private readonly camera = new PerspectiveCamera(35, 1, 0.05, 500)
  private nodes = new Map<string, Node>()
  private scene!: Scene
  private floor: Mesh | null = null
  private lamps: { l: Light; x: ThreeLight }[] = []
  private rt!: WebGLRenderTarget
  private sum!: WebGLRenderTarget
  private composer!: EffectComposer
  private bloom!: UnrealBloomPass
  private finish!: ShaderPass
  private readonly quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ ...ADD, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, transparent: true, depthTest: false, depthWrite: false }))
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

  constructor(readonly canvas: HTMLCanvasElement) {
    this.gl = new WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    this.gl.toneMapping = NeutralToneMapping // warna foto, layar, dan latar tetap seperti aslinya
    this.gl.setClearColor(0, 0)
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = PCFShadowMap
    this.gl.setPixelRatio(1)
  }

  /** Bangun seluruh adegan. Dipanggil sekali per perubahan; sesudahnya `render(t)` murah. */
  async load(scene: Scene, resolve: Resolve, note?: (s: string) => void) {
    const nodes = new Map<string, Node>()
    try { for (const [i, o] of scene.objects.entries()) { note?.(`Menyiapkan objek ${i + 1} dari ${scene.objects.length}`); nodes.set(o.id, await makeNode(o, resolve).catch((e: Error) => { throw new Error(e.message.startsWith(`"${o.id}"`) ? e.message : `Objek "${o.id}": ${e.message}`) })) } } catch (e) { nodes.forEach((n) => n.free?.()); throw e }
    const back = scene.background.image ? await textureOf(await resolve(scene.background.image)) : gradient(scene.background.from, scene.background.to)
    this.clear()
    const w = this.world
    this.scene = scene; this.nodes = nodes
    for (const n of nodes.values()) (n.o.parent ? nodes.get(n.o.parent)!.root : w).add(n.root)
    if (scene.background.image) cover(back, scene.width / scene.height)
    w.background = back
    w.fog = scene.world.fog ? new Fog(scene.world.fog.color, scene.world.fog.near, scene.world.fog.far) : null
    w.environment = environment(scene.world.env, this.gl)
    w.environmentIntensity = scene.world.strength
    w.add(new AmbientLight('#FFFFFF', scene.world.env === 'none' ? 0.35 : 0.08))
    this.lamps = scene.lights.map((l) => ({ l, x: lamp(l) }))
    for (const { l, x } of this.lamps) { w.add(x); if (x instanceof DirectionalLight || x instanceof SpotLight) { x.target.position.set(...l.look); w.add(x.target) } }
    if (scene.floor.mode !== 'none') {
      const { mode, color, y } = scene.floor, m = mode === 'shadow' ? new ShadowMaterial({ opacity: 0.38 }) : new MeshPhysicalMaterial({ color, roughness: mode === 'glossy' ? 0.34 : 0.95, metalness: mode === 'glossy' ? 0.3 : 0, clearcoat: 0 })
      if (m instanceof MeshPhysicalMaterial) { m.envMap = w.environment; m.envMapIntensity = scene.world.strength * 0.22 } // pantulan penuh menyilaukan
      // Lantai larut ke latar di kejauhan, tanpa garis cakrawala
      m.transparent = true
      m.onBeforeCompile = (x) => {
        x.vertexShader = `varying vec2 far;\n${x.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nfar = position.xy;')
        x.fragmentShader = `varying vec2 far;\n${x.fragmentShader}`.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= 1. - smoothstep(3., 13., length(far));').replace('gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );', 'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) * ( 1. - smoothstep(3., 13., length(far)) ) );')
      }
      const f = new Mesh(new CircleGeometry(16, 96), m); f.renderOrder = -1; f.rotation.x = -Math.PI / 2; f.position.y = y; f.receiveShadow = true; w.add(f); this.floor = f
    }
    this.gl.toneMappingExposure = scene.world.exposure
  }

  resize(width: number, height: number) {
    if (this.rt?.width === width && this.rt.height === height) return
    this.gl.setSize(width, height, false)
    for (const x of [this.rt, this.sum]) x?.dispose()
    this.composer?.dispose()
    this.rt = new WebGLRenderTarget(width, height, { type: HalfFloatType, samples: 4 })
    this.sum = new WebGLRenderTarget(width, height, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false })
    this.composer = new EffectComposer(this.gl, new WebGLRenderTarget(width, height, { type: HalfFloatType }))
    this.composer.addPass(new TexturePass(this.sum.texture))
    this.composer.addPass((this.bloom = new UnrealBloomPass(new Vector2(width, height), 0, 0.45, 1)))
    this.composer.addPass(new OutputPass())
    this.composer.addPass((this.finish = new ShaderPass(FINISH)))
  }

  /** Siapkan bingkai video yang tampil pada waktu t. */
  async prepare(t: number) { await Promise.all([...this.nodes.values()].map((n) => (n.prepare && t >= n.o.from && t < n.o.to ? n.prepare(t) : undefined))) }

  /** Gambar satu bingkai. `samples` = banyaknya potret lensa yang dijumlahkan: 1 untuk pratinjau, 12 atau lebih untuk hasil akhir. */
  render(t: number, samples = 1) {
    const s = this.scene, { gl } = this, shutter = (s.post.motionBlur / 100) * (1 / s.fps), quad = this.quad.material as ShaderMaterial
    const auto = gl.autoClear
    gl.autoClear = false
    for (let i = 0; i < samples; i++) {
      const at = samples > 1 ? t + ((i + 0.5) / samples - 0.5) * shutter : t
      if (samples > 1) { const { width: w, height: h } = this.rt; this.camera.setViewOffset(w, h, hash(i + 1) - 0.5, hash(i + 99) - 0.5, w, h) } else this.camera.clearViewOffset()
      this.place(Math.max(0, Math.min(s.duration, at)), samples > 1 ? disc((i * 7) % samples, samples) : [0, 0])
      // Bayangan cukup sekali per bingkai, kecuali lampunya lebar: tiap potret menyinari dari titik lain, jumlahnya menjadi bayangan lembut
      gl.shadowMap.autoUpdate = i === 0 || this.lamps.some(({ l, x }) => x.visible && isSoft(l))
      for (const { l, x } of this.lamps) if (isSoft(l)) { if (samples > 1) this.spread(l, x, i, samples); else x.position.set(...l.pos) }
      gl.setRenderTarget(this.rt); gl.clear(); gl.render(this.world, this.camera)
      quad.uniforms.map.value = this.rt.texture; quad.uniforms.k.value = 1 / samples
      gl.setRenderTarget(this.sum)
      if (!i) { gl.setClearColor(0, 0); gl.clear() } // peta bayangan meninggalkan warna hapus putih
      gl.render(this.quad, this.flat)
    }
    gl.setRenderTarget(null)
    gl.autoClear = auto
    this.bloom.strength = s.post.bloom / 110; this.bloom.enabled = s.post.bloom > 0
    Object.assign(this.finish.uniforms.vignette, { value: s.post.vignette / 100 }); Object.assign(this.finish.uniforms.grain, { value: s.post.grain / 100 }); Object.assign(this.finish.uniforms.chroma, { value: s.post.chroma / 100 })
    this.finish.uniforms.seed.value = Math.round(t * s.fps) % 997; (this.finish.uniforms.size.value as Vector2).set(this.rt.width, this.rt.height)
    this.composer.render()
  }

  private spread(l: Light, x: ThreeLight, i: number, n: number) {
    const [a, b] = disc(i, n)
    if (l.type !== 'sky') { x.position.set(l.pos[0] + a * l.soft, l.pos[1] + b * l.soft, l.pos[2]); return }
    const axis = v3.set(...l.pos).sub(new Vector3(...l.look)), far = axis.length(), up = 1 - a * a - b * b // sebaran rata di setengah bola
    x.position.set(a * Math.sqrt(1 + up), b * Math.sqrt(1 + up), up).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), axis.normalize())).multiplyScalar(far).add(new Vector3(...l.look))
  }

  private place(t: number, lens: [number, number]) {
    const s = this.scene, c = s.camera, cam = this.camera
    for (const { l, x } of this.lamps) x.visible = t >= l.from && t < l.to
    for (const n of this.nodes.values()) pose(n, t, s.duration)
    let pos: Vec3 = [0, 0.6, 8], look: Vec3 = [0, 0, 0]
    if (c.orbit) { const { center: o, radius, height, from, to } = c.orbit, a = (from + (to - from) * ease('inOut', t / s.duration)) * RAD; pos = [o[0] + Math.sin(a) * radius, o[1] + height, o[2] + Math.cos(a) * radius]; look = o }
    pos = track(c.keys, (k) => k.pos, pos, t); look = track(c.keys, (k) => k.look, look, t)
    if (c.shake) { const k = c.shake / 100, w = (f: number, n: number) => Math.sin(t * f + n) * 0.6 + Math.sin(t * f * 2.3 + n * 7) * 0.4; pos = [pos[0] + w(1.7, 1) * 0.1 * k, pos[1] + w(1.3, 4) * 0.08 * k, pos[2]]; look = [look[0] + w(1.9, 9) * 0.06 * k, look[1] + w(1.5, 2) * 0.05 * k, look[2]] }
    if (this.floor) this.floor.position.set(look[0], s.floor.y, look[2]) // lantai polos ikut kamera, jadi adegan boleh berpindah jauh
    cam.fov = track(c.keys, (k) => k.fov, c.fov, t); cam.aspect = this.rt.width / this.rt.height
    cam.position.set(...pos); cam.up.set(0, 1, 0); cam.lookAt(...look); cam.rotateZ(track(c.keys, (k) => k.roll, 0, t) * RAD)
    cam.updateProjectionMatrix(); cam.updateMatrixWorld()
    if (c.blur && (lens[0] || lens[1])) {
      // Lensa digeser tanpa memutar; bidang fokus ditahan di tempat dengan menggeser bingkainya
      const node = typeof c.focus === 'string' ? this.nodes.get(c.focus) : undefined, f = node ? node.root.getWorldPosition(v3) : v3.set(...((c.focus as Vec3 | undefined) ?? look))
      const depth = Math.max(0.05, -f.clone().applyMatrix4(cam.matrixWorldInverse).z), r = (c.blur / 100) * 0.06 * Math.sqrt(depth), dx = lens[0] * r, dy = lens[1] * r
      cam.translateX(dx); cam.translateY(dy); cam.updateMatrixWorld()
      const half = Math.tan((cam.fov * RAD) / 2), e = cam.projectionMatrix.elements
      e[8] -= dx / (depth * half * cam.aspect); e[9] -= dy / (depth * half)
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    }
    for (const n of this.nodes.values()) if (n.o.face) { n.root.parent!.updateMatrixWorld(); n.root.lookAt(cam.position) }
  }

  /** Objek di titik layar ini (0..1), untuk dipilih dengan klik. */
  async pick(x: number, y: number): Promise<string | null> {
    const ray = new Raycaster()
    ray.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), this.camera)
    const own = new Map<Object3D, string>()
    for (const n of this.nodes.values()) if (n.body.visible) n.body.traverse((o) => own.set(o, n.o.id))
    return own.get(ray.intersectObjects([...own.keys()].filter((o) => o instanceof Mesh), false)[0]?.object) ?? null
  }

  private clear() {
    this.floor = null; this.lamps = []
    for (const n of this.nodes.values()) n.free?.()
    this.world.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); for (const x of mats(o)) { (x as MeshBasicMaterial).map?.dispose(); x.dispose() } })
    this.world.environment?.dispose()
    if (this.world.background instanceof Texture) this.world.background.dispose()
    this.world.clear()
  }
  dispose() { this.clear(); this.gl.dispose() }
}

function gradient(from: string, to: string): Texture {
  const c = document.createElement('canvas'); c.width = 4; c.height = 512
  const x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 0, 512)
  g.addColorStop(0, from); g.addColorStop(1, to); x.fillStyle = g; x.fillRect(0, 0, 4, 512)
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.wrapS = RepeatWrapping
  return t
}
