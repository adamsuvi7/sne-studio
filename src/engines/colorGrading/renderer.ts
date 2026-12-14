import { LUT_SIZE, type Area } from './lut'
import type { CameraParams, GradeParams } from './types'

// Renderer WebGL2 lepas dari kanvas desain: menerima TexImageSource apa pun, termasuk <video> dan VideoFrame.
// Alur: sumber -> kamera (bersihkan noise, tonal lokal, bokeh, tajam) -> LUT 3D -> (terang diburamkan untuk halation/bloom) -> gabung, vignette, grain, Master Blend.

const VERT = `#version 300 es
uniform float flip; out vec2 uv;
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); uv = p; gl_Position = vec4(p.x * 2. - 1., (p.y * 2. - 1.) * flip, 0., 1.); }`

const HEAD = `#version 300 es
precision highp float; precision highp sampler3D; in vec2 uv; out vec4 o;
`
const GRADE = `${HEAD}uniform sampler2D src; uniform sampler3D lut;
void main(){ vec4 c = texture(src, uv); o = vec4(texture(lut, c.rgb * ${((LUT_SIZE - 1) / LUT_SIZE).toFixed(8)} + ${(0.5 / LUT_SIZE).toFixed(8)}).rgb, c.a); }`

const BRIGHT = `${HEAD}uniform sampler2D img;
void main(){ vec4 c = texture(img, uv); float l = dot(c.rgb, vec3(.2126, .7152, .0722)); o = vec4(c.rgb * smoothstep(.5, .9, l) * c.a, 1.); }`

const COPY = `${HEAD}uniform sampler2D img; void main(){ o = texture(img, uv); }`
const BLUR = `${HEAD}uniform sampler2D img; uniform vec2 dir;
void main(){ vec3 s = vec3(0.); float w = 0.; for (int i = -12; i <= 12; i++) { float k = exp(-float(i * i) / 60.); s += texture(img, uv + dir * float(i)).rgb * k; w += k; } o = vec4(s / w, 1.); }`

// ---- Simulasi kamera. Semua radius relatif terhadap sisi panjang foto, jadi pratinjau dan ekspor sama. ----
const LUMA = 'const vec3 W = vec3(.2126, .7152, .0722);'
/** Bilateral: noise warna dibersihkan lebih kuat daripada noise terang, tepi tetap utuh. */
const DENOISE = `${HEAD}${LUMA} uniform sampler2D img; uniform vec2 px; uniform float k;
void main(){ vec4 c = texture(img, uv); float l = dot(c.rgb, W), yl = 0., wl = 0., wc = 0.; vec3 ch = vec3(0.);
  for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
    vec3 s = texture(img, uv + vec2(x, y) * px).rgb; float sl = dot(s, W), d = sl - l, g = exp(-float(x * x + y * y) / 9.);
    float a = g * exp(-d * d / (.0004 + .0035 * k)), b = g * exp(-d * d / (.002 + .02 * k)); yl += sl * a; wl += a; ch += (s - sl) * b; wc += b; }
  float m = min(1., k * 1.4); o = vec4(mix(l, yl / wl, m) + mix(c.rgb - l, ch / wc, m), c.a); }`
/** Kabut, HDR, dan clarity: tiap titik dibandingkan dengan terang rata-rata di sekitarnya. */
const TONE = `${HEAD}${LUMA} uniform sampler2D img, near, far; uniform float clarity, dehaze, hdr;
void main(){ vec4 s = texture(img, uv); vec3 c = s.rgb, n = texture(near, uv).rgb, f = texture(far, uv).rgb;
  if (dehaze != 0.) { float veil = min(min(f.r, f.g), f.b) * .55 + min(min(n.r, n.g), n.b) * .35; float t = 1. - dehaze * .75 * veil; c = (c - .93 * (1. - t)) / t; }
  float l = dot(c, W), g = l;
  if (hdr > 0.) { float a = dot(mix(n, f, .5), W); g = mix(g, g * pow(clamp(.5 / max(a, .06), .35, 2.4), .55), hdr * smoothstep(0., .12, g)); g = mix(g, g + (l - a) * .25, hdr); }
  if (clarity != 0.) { float d = l - dot(n, W); g += d * clarity * .75 * (1. - pow(abs(2. * clamp(l, 0., 1.) - 1.), 3.)); }
  o = vec4(clamp(c * (max(g, 0.) / max(l, .004)), 0., 1.), s.a); }`
/** Lingkar buram tiap titik dari peta jarak: 0 di bidang fokus, 1 di latar terjauh. */
const COC = `float coc(vec2 p){ float d = texture(depth, p).r - focus; float away = max(0., abs(d) - range); return smoothstep(0., 1., away / (d > 0. ? .55 : max(.25, focus - range))); }`
const BOKEH = `${HEAD}${LUMA} uniform sampler2D img, depth; uniform vec2 size; uniform float focus, range, radius, glow, oval;
${COC}
void main(){ vec4 s = texture(img, uv); float c = coc(uv), R = radius * max(size.x, size.y), dc = texture(depth, uv).r; vec3 sum = s.rgb; float w = 1.;
  vec2 stretch = vec2(1. - oval * .45, 1. + oval * .25); float lod = max(0., log2(R / 9.));
  if (R > .5) for (int i = 1; i <= 120; i++) {
    float r = sqrt(float(i) / 120.), a = float(i) * 2.39996323; vec2 q = uv + vec2(cos(a), sin(a)) * r * R * stretch / size;
    // Titik tajam tidak boleh bocor ke latar; yang buram di depan boleh menutupi yang tajam
    float sc = coc(q), sd = texture(depth, q).r, reach = sd > dc + .04 ? sc : min(sc, c);
    float k = smoothstep(r - .12, r + .06, reach); if (k <= 0.) continue;
    vec3 t = textureLod(img, q, lod * reach).rgb; float l = dot(t, W); k *= 1. + glow * 14. * smoothstep(.72, 1., l) * l; sum += t * k; w += k; }
  o = vec4(sum / w, s.a); }`
const SHARPEN = `${HEAD}${LUMA} uniform sampler2D img, depth; uniform vec2 px; uniform float k, focus, range, masked;
${COC}
void main(){ vec4 c = texture(img, uv); vec3 b = c.rgb * 4.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i < 2 ? 1 : 0, i < 2 ? 0 : 1) * (i % 2 == 0 ? 1. : -1.); b += texture(img, uv + d * px).rgb * 2.; }
  for (int i = 0; i < 4; i++) b += texture(img, uv + vec2(i < 2 ? 1 : -1, i % 2 == 0 ? 1 : -1) * px).rgb; b /= 16.;
  float d = dot(c.rgb - b, W), m = masked > 0. ? 1. - coc(uv) : 1.;
  if (k < 0.) o = vec4(mix(c.rgb, b, -k * m), c.a); else o = vec4(clamp(c.rgb + clamp(d * k * 2.2, -.14, .14) * m * smoothstep(.004, .02, abs(d)), 0., 1.), c.a); }`

const FINAL = `${HEAD}uniform sampler2D raw, src, img, tight, wide; uniform vec2 size; uniform vec4 crop;
uniform float halation, bloom, vignette, grain, cell, blend, seed, split;
float hash(ivec2 p){ uvec2 q = uvec2(p) * uvec2(1597334677u, 3812015801u); uint n = (q.x ^ q.y) * 1597334677u; return float(n ^ (n >> 16)) / 4294967295.; }
float noise(vec2 p){ ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + ivec2(1, 0)), f.x), mix(hash(i + ivec2(0, 1)), hash(i + ivec2(1, 1)), f.x), f.y); }
void main(){
  vec4 s = texture(src, uv); vec3 c = texture(img, uv).rgb;
  if (bloom > 0.) { vec3 b = texture(wide, uv).rgb * bloom * 1.3; c = 1. - (1. - c) * (1. - b); c = mix(c, texture(wide, uv).rgb * .4 + c * .75, bloom * .12); }
  if (halation > 0.) { vec3 t = texture(tight, uv).rgb; float g = dot(t, vec3(.4, .4, .2)) * (1. - smoothstep(.75, 1., dot(c, vec3(.333)))); c = 1. - (1. - c) * (1. - vec3(1., .3, .08) * g * halation * 1.1); }
  if (vignette > 0.) { vec2 d = (uv - crop.xy - crop.zw * .5) / (crop.zw * .5); c *= 1. - vignette * .85 * smoothstep(.45, 1.4, length(d)); }
  if (grain > 0.) { vec2 p = uv * size / cell + seed * 61.7; float n = noise(p) * .65 + noise(p * 2.1 + 17.) * .35 - .5; float l = dot(c, vec3(.2126, .7152, .0722)); c += n * grain * .5 * (.35 + 2.6 * l * (1. - l)); }
  c = uv.x < split ? texture(raw, uv).rgb : mix(s.rgb, clamp(c, 0., 1.), blend);
  o = vec4(c * s.a, s.a);
}`

const GLOW = 384 // sisi panjang buffer buram: tetap, supaya pratinjau dan ekspor punya glow yang sama
type Canvas = HTMLCanvasElement | OffscreenCanvas
interface Target { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number }
export interface FrameOptions {
  /** Area foto yang terlihat; vignette berpusat di sini */
  crop?: Area
  /** Ganti tiap frame video supaya grain bergerak */
  seed?: number
  /** Before/After: 0..1, bagian kiri menampilkan sumber asli */
  split?: number
}

export class GradeRenderer {
  readonly gl: WebGL2RenderingContext
  readonly maxSize: number
  private programs = new Map<string, { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> }>()
  private targets = new Map<string, Target>()
  private source: WebGLTexture
  private depth: WebGLTexture
  private hasDepth = false
  private lut: WebGLTexture

  constructor(readonly canvas: Canvas) {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' }) as WebGL2RenderingContext | null
    if (!gl) throw new Error('WebGL2 tidak tersedia')
    this.gl = gl
    this.maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE)
    gl.bindVertexArray(gl.createVertexArray())
    this.source = this.texture(gl.LINEAR)
    this.depth = this.texture(gl.LINEAR)
    this.lut = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_3D, this.lut)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v)
  }

  setLut(lut: Float32Array) {
    const { gl } = this, N = LUT_SIZE
    gl.bindTexture(gl.TEXTURE_3D, this.lut)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    const rgba = new Float32Array(N ** 3 * 4)
    for (let i = 0; i < N ** 3; i++) { rgba[i * 4] = lut[i * 3]; rgba[i * 4 + 1] = lut[i * 3 + 1]; rgba[i * 4 + 2] = lut[i * 3 + 2]; rgba[i * 4 + 3] = 1 }
    // Setengah presisi: LUT 8-bit membuat langit bergaris
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, N, N, N, 0, gl.RGBA, gl.FLOAT, rgba)
  }

  setSource(image: TexImageSource, depth?: TexImageSource) {
    const { gl } = this
    this.hasDepth = !!depth
    if (depth) { gl.bindTexture(gl.TEXTURE_2D, this.depth); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, depth) }
    gl.bindTexture(gl.TEXTURE_2D, this.source)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image)
  }

  /** Gambar sumber terakhir ke `canvas` dengan ukuran w x h. */
  render(w: number, h: number, g: GradeParams, opt: FrameOptions = {}) {
    const { gl } = this, f = g.film
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h }
    const base = g.camera ? this.shoot(w, h, g.camera) : this.source
    const graded = this.target('graded', w, h, true)
    this.pass(GRADE, graded, { src: base })
    let tight = graded.tex, wide = graded.tex
    if (f.halation || f.bloom) {
      gl.bindTexture(gl.TEXTURE_2D, graded.tex)
      gl.generateMipmap(gl.TEXTURE_2D)
      const k = GLOW / Math.max(w, h), gw = Math.max(1, Math.round(w * k)), gh = Math.max(1, Math.round(h * k))
      const bright = this.target('bright', gw, gh)
      this.pass(BRIGHT, bright, { img: graded.tex })
      tight = this.blur('tight', bright, gw, gh, 0.6)
      wide = this.blur('wide', bright, gw, gh, 2.4)
    }
    const c = opt.crop ?? { x: 0, y: 0, w: 1, h: 1 }
    this.pass(FINAL, null, { raw: this.source, src: base, img: graded.tex, tight, wide }, {
      size: [w, h], crop: [c.x, c.y, c.w, c.h], halation: [f.halation / 100], bloom: [f.bloom / 100], vignette: [f.vignette / 100], grain: [f.grain / 100],
      cell: [Math.max(1, (Math.max(w, h) / 1400) * (0.6 + f.grainSize / 50))], blend: [g.intensity / 100], seed: [opt.seed ?? 0], split: [opt.split ?? 0],
    }, w, h)
  }

  private shoot(w: number, h: number, c: CameraParams): WebGLTexture {
    const { gl } = this, side = Math.max(w, h), px = [Math.max(1, side / 2400) / w, Math.max(1, side / 2400) / h]
    const bokeh = c.bokeh > 0 && this.hasDepth, lens = { focus: [c.focus / 100], range: [(c.range / 100) * 0.4 + 0.02] }
    let img = this.source
    const step = (name: string, frag: string, tex: Record<string, WebGLTexture>, u: Record<string, number[]>) => { const t = this.target(name, w, h, true); this.pass(frag, t, { img, ...tex }, u); img = t.tex; return t }
    const mips = () => { gl.bindTexture(gl.TEXTURE_2D, img); gl.generateMipmap(gl.TEXTURE_2D) }
    if (c.denoise) step('cam1', DENOISE, {}, { px, k: [c.denoise / 100] })
    if (c.clarity || c.dehaze || c.hdr) {
      if (img !== this.source) mips()
      const k = GLOW / side, gw = Math.max(1, Math.round(w * k)), gh = Math.max(1, Math.round(h * k)), small = this.target('small', gw, gh)
      this.pass(COPY, small, { img })
      const near = this.blur('near', small, gw, gh, 1), far = this.blur('far', { ...small, tex: near }, gw, gh, 4)
      step('cam2', TONE, { near, far }, { clarity: [c.clarity / 100], dehaze: [c.dehaze / 100], hdr: [c.hdr / 100] })
    }
    if (bokeh) {
      if (img === this.source) step('cam1', COPY, {}, {}) // sumber tidak punya mipmap
      mips()
      step('cam3', BOKEH, { depth: this.depth }, { size: [w, h], radius: [(c.bokeh / 100) ** 1.3 * 0.032], glow: [c.highlight / 100], oval: [c.oval / 100], ...lens })
    }
    if (c.sharpen) step('cam4', SHARPEN, { depth: this.depth }, { px, k: [c.sharpen / 100], masked: [bokeh ? 1 : 0], ...lens })
    return img
  }

  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext() }

  private blur(name: string, from: Target, w: number, h: number, step: number): WebGLTexture {
    const a = this.target(name + 'A', w, h), b = this.target(name + 'B', w, h)
    this.pass(BLUR, a, { img: from.tex }, { dir: [step / w, 0] })
    this.pass(BLUR, b, { img: a.tex }, { dir: [0, step / h] })
    return b.tex
  }

  private texture(min: number) {
    const { gl } = this, t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }

  private target(name: string, w: number, h: number, mip = false): Target {
    const { gl } = this, old = this.targets.get(name)
    if (old && old.w === w && old.h === h) return old
    if (old) { gl.deleteTexture(old.tex); gl.deleteFramebuffer(old.fbo) }
    const tex = this.texture(mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR), fbo = gl.createFramebuffer()
    gl.texStorage2D(gl.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA8, w, h)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    const t = { tex, fbo, w, h }
    this.targets.set(name, t)
    return t
  }

  private program(frag: string) {
    let e = this.programs.get(frag)
    if (e) return e
    const { gl } = this, p = gl.createProgram()
    for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(type)!
      gl.shaderSource(s, code); gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`Shader: ${gl.getShaderInfoLog(s)}`)
      gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    this.programs.set(frag, (e = { p, u: new Map() }))
    return e
  }

  private pass(frag: string, to: Target | null, tex: Record<string, WebGLTexture>, uniforms: Record<string, number[]> = {}, w = to!.w, h = to!.h) {
    const { gl } = this, { p, u } = this.program(frag)
    const loc = (n: string) => { if (!u.has(n)) u.set(n, gl.getUniformLocation(p, n)); return u.get(n)! }
    gl.useProgram(p)
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.fbo ?? null)
    gl.viewport(0, 0, w, h)
    Object.entries(tex).forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc(n), i) })
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_3D, this.lut); gl.uniform1i(loc('lut'), 7)
    gl.activeTexture(gl.TEXTURE0)
    gl.uniform1f(loc('flip'), to ? 1 : -1) // baris pertama foto = v 0; hanya layar yang perlu dibalik
    for (const [n, v] of Object.entries(uniforms)) (v.length === 1 ? gl.uniform1fv : v.length === 2 ? gl.uniform2fv : gl.uniform4fv).call(gl, loc(n), v)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
