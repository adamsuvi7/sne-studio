import type { RawScene } from './store'

/** Contoh adegan: titik awal untuk pengguna, dan contoh penulisan untuk alat AI. */
export const TEMPLATES: { id: string; name: string; note: string; scene: RawScene }[] = [
  {
    id: 'judul-emas', name: 'Judul emas', note: 'Huruf 3D jatuh satu per satu, kamera mengitar',
    scene: {
      name: 'Judul emas', width: 1080, height: 1920, duration: 6, background: { from: '#2A1B12', to: '#0B0705' }, world: { env: 'studio', strength: 0.9 }, floor: { y: -1.1, mode: 'glossy', color: '#1A100A' },
      camera: { fov: 32, orbit: { center: [0, 0.1, 0], radius: 7.6, height: 1, from: -26, to: 22 }, blur: 18, focus: 'judul' },
      objects: [
        { id: 'judul', type: 'text', text: 'CRAVTO', font: 'Anton', width: 2.1, depth: 0.4, bevel: 0.03, material: 'gold', by: 'letter', stagger: 0.09, pos: [0, 0.35, 0], in: { type: 'drop', at: 0.2, dur: 1 } },
        { id: 'sub', type: 'text', text: 'dibuat dengan rasa', font: 'Playfair Display', weight: 500, width: 1.6, depth: 0.06, bevel: 0.005, color: '#F6E3C5', pos: [0, -0.55, 0.4], in: { type: 'rise', at: 1.9, dur: 0.9 } },
        { id: 'debu', type: 'particles', count: 240, area: [7, 6, 6], radius: 0.014, color: '#FFD48A', material: { type: 'neon', glow: 3 }, speed: 0.5 },
      ],
      post: { bloom: 26, vignette: 30, grain: 5, motionBlur: 50 },
    },
  },
  {
    id: 'mockup-hp', name: 'Mockup HP', note: 'HP berputar dengan desainmu di layarnya',
    scene: {
      name: 'Mockup HP', width: 1080, height: 1920, duration: 7, background: { from: '#EDEFF5', to: '#C6CCDA' }, world: { env: 'soft', strength: 1 }, floor: { y: -1.75, mode: 'shadow' },
      camera: { fov: 30, keys: [{ t: 0, pos: [0, 0.5, 9.4], look: [0, 0.35, 0] }, { t: 7, pos: [0, 0.25, 7.8], look: [0, 0.25, 0], ease: 'inOut' }], blur: 14, focus: 'hp' },
      objects: [
        { id: 'judul', type: 'text', text: 'Desain\njadi hidup', font: 'Bricolage Grotesque', width: 2.1, depth: 0.12, bevel: 0.012, color: '#15161C', material: 'matte', pos: [0, 1.7, -0.6], by: 'word', stagger: 0.12, in: { type: 'rise', at: 0.2, dur: 0.9 } },
        { id: 'hp', type: 'phone', src: '/samples/lakeman.jpg', width: 1.35, pos: [0, -0.35, 0], in: { type: 'zoom', at: 0, dur: 1.2 }, keys: [{ t: 0, rot: [6, -58, 4] }, { t: 2.6, rot: [2, 16, -2], ease: 'expo' }, { t: 7, rot: [-3, -20, 3] }], loop: { type: 'float' } },
        { id: 'bola', type: 'sphere', radius: 0.32, material: 'glossy', color: '#FF6A3D', pos: [0.72, -1.15, 0.7], in: { type: 'pop', at: 1, dur: 0.8 }, loop: { type: 'float', speed: 0.7 } },
        { id: 'cincin', type: 'torus', radius: 0.3, tube: 0.1, material: 'holo', pos: [-0.82, 0.5, 0.4], rot: [40, 30, 0], in: { type: 'pop', at: 1.2, dur: 0.8 }, loop: { type: 'spin', speed: 0.5 } },
      ],
      post: { bloom: 6, vignette: 10, grain: 2 },
    },
  },
  {
    id: 'galeri-melingkar', name: 'Galeri melingkar', note: 'Foto berputar mengelilingi kamera',
    scene: {
      name: 'Galeri melingkar', width: 1080, height: 1350, duration: 8, background: { from: '#14161B', to: '#050608' }, world: { env: 'night', strength: 0.8 }, floor: { y: -1.35, mode: 'glossy', color: '#0C0E13' },
      camera: { fov: 34, keys: [{ t: 0, pos: [0, 0.9, 8.6], look: [0, -0.05, 0] }, { t: 8, pos: [0, 0.35, 7], look: [0, 0, 0] }], blur: 26, focus: [0, 0, 2.1] },
      objects: [
        { id: 'roda', type: 'group', keys: [{ t: 0, rot: [0, -70, 0] }, { t: 8, rot: [0, 220, 0], ease: 'inOut' }] },
        ...['meadow', 'denim', 'seaside', 'climber', 'cuddle', 'hat'].map((n, i) => { const a = (i / 6) * Math.PI * 2; return { id: `foto-${i + 1}`, type: 'image', src: `/samples/${n}.jpg`, width: 1.5, radius: 0.09, depth: 0.05, parent: 'roda', pos: [+(Math.sin(a) * 2.3).toFixed(3), 0, +(Math.cos(a) * 2.3).toFixed(3)], rot: [0, i * 60, 0], in: { type: 'rise', at: 0.1 + i * 0.12, dur: 0.9 } } }),
      ],
      post: { bloom: 8, vignette: 34, grain: 4 },
    },
  },
  {
    id: 'panggung-produk', name: 'Panggung produk', note: 'Podium, cahaya senja, benda kaca',
    scene: {
      name: 'Panggung produk', width: 1080, height: 1350, duration: 6, background: { from: '#F6C9A8', to: '#E58F6B' }, world: { env: 'sunset', strength: 0.55, exposure: 1.05 }, floor: { y: -1.1, mode: 'solid', color: '#E9A17C' },
      camera: { fov: 30, orbit: { center: [0, -0.05, 0], radius: 8.4, height: 1.5, from: 24, to: -18 }, blur: 16, focus: 'produk' },
      lights: [{ type: 'spot', pos: [4, 6, 4], intensity: 5, color: '#FFE3C8', shadow: true, angle: 34 }, { type: 'point', pos: [-4, 2, 3], intensity: 1.4, color: '#FF9FB0' }],
      objects: [
        { id: 'podium-1', type: 'cylinder', radius: 1.45, depth: 0.32, pos: [0, -0.94, 0], color: '#F7D3BB', material: 'clay', in: { type: 'rise', at: 0, dur: 0.7 } },
        { id: 'podium-2', type: 'cylinder', radius: 1.02, depth: 0.32, pos: [0, -0.62, 0], color: '#FBE3D2', material: 'clay', in: { type: 'rise', at: 0.15, dur: 0.7 } },
        { id: 'produk', type: 'gem', radius: 0.72, pos: [0, 0.42, 0], material: { type: 'glass', color: '#FFE6DA' }, in: { type: 'spin', at: 0.5, dur: 1.2 }, loop: { type: 'spin', speed: 0.35 } },
        { id: 'pilar', type: 'box', size: [0.5, 2.6, 0.5], radius: 0.06, color: '#F3BE9F', material: 'clay', pos: [0, 0.2, -1.8], repeat: { count: 5, gap: [1.15, 0, 0], stagger: 0.08 }, in: { type: 'rise', at: 0.1, dur: 1 } },
        { id: 'nama', type: 'text', text: 'Koleksi Baru', font: 'DM Serif Display', weight: 400, width: 2.2, depth: 0.08, bevel: 0.008, color: '#7A2E1D', material: 'plastic', pos: [0, -0.9, 1.62], in: { type: 'fade', at: 1.5, dur: 0.8 } },
      ],
      post: { bloom: 10, vignette: 14, grain: 3 },
    },
  },
  {
    id: 'neon', name: 'Neon malam', note: 'Garis cahaya tergambar, lalu kata menyala',
    scene: {
      name: 'Neon malam', width: 1080, height: 1920, duration: 6, background: { from: '#0B0720', to: '#020106' }, world: { env: 'night', strength: 0.7, fog: { color: '#050212', near: 7, far: 18 } }, floor: { y: -1.5, mode: 'glossy', color: '#070512' },
      camera: { fov: 34, keys: [{ t: 0, pos: [-1.6, 0.2, 9.4], look: [0, 0.2, 0] }, { t: 6, pos: [1.2, 0.5, 8.6], look: [0, 0.2, 0], ease: 'inOut' }], shake: 18, blur: 14 }, lights: [{ type: 'point', pos: [0, 1, 3], color: '#8B5CFF', intensity: 1.2 }],
      objects: [
        { id: 'garis', type: 'tube', path: [[-1.35, -0.75, 0], [-1.35, 1.5, 0], [0, 2.15, 0], [1.35, 1.5, 0], [1.35, -0.75, 0], [0, -1.15, 0], [-1.33, -0.75, 0]], tube: 0.03, color: '#FF3DA5', material: { type: 'neon', glow: 5 }, draw: { at: 0.1, dur: 2 } },
        { id: 'kata', type: 'text', text: 'MALAM\nINI', font: 'Bebas Neue', weight: 400, width: 1.9, lineHeight: 0.86, depth: 0.08, bevel: 0.01, color: '#7DF9FF', material: { type: 'neon', glow: 2.4 }, by: 'letter', stagger: 0.07, pos: [0, 0.35, 0], in: { type: 'fade', at: 1.6, dur: 0.4 }, loop: { type: 'pulse', speed: 0.6, amount: 0.3 } },
        { id: 'hujan', type: 'particles', count: 500, area: [8, 8, 8], radius: 0.01, drift: 'snow', speed: 2.4, color: '#9FB4FF', material: { type: 'neon', glow: 1.2 } },
      ],
      post: { bloom: 55, vignette: 36, grain: 8, chroma: 22 },
    },
  },
  {
    id: 'lautan-balok', name: 'Lautan balok', note: 'Pembuka modern: balok tumbuh, lalu kata muncul',
    scene: {
      name: 'Lautan balok', width: 1920, height: 1080, duration: 6, background: { from: '#1D2BFF', to: '#0A12A8' }, world: { env: 'studio', strength: 0.55 },
      camera: { fov: 30, keys: [{ t: 0, pos: [6, 6.5, 8], look: [0, -0.4, 0] }, { t: 6, pos: [-3.4, 4.4, 9.4], look: [0, 0, 0], ease: 'inOut' }], blur: 18, focus: 'kata' },
      objects: [
        { id: 'balok', type: 'box', size: [0.62, 0.62, 0.62], radius: 0.08, color: '#2F3DFF', material: 'glossy', pos: [0, -1.1, 0], repeat: { count: [15, 1, 11], gap: [0.72, 0, 0.72], stagger: 0.008 }, in: { type: 'pop', at: 0, dur: 0.7 } },
        { id: 'kata', type: 'text', text: 'Mulai dari ide', font: 'Bricolage Grotesque', width: 5.4, depth: 0.36, bevel: 0.03, color: '#FFFFFF', material: 'plastic', by: 'word', stagger: 0.18, pos: [0, 0.25, 0.4], in: { type: 'drop', at: 1.3, dur: 0.9 } },
      ],
      post: { bloom: 6, vignette: 20, grain: 2 },
    },
  },
]
