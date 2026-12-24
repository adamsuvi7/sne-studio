// Daftar alat MCP Cravto dan panduannya. `page` = halaman yang mengerjakannya.
// Keterangan dibuat ringkas: rinciannya di cravto_guide, supaya tidak membebani setiap percakapan.
const obj = (properties, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) })
const s = (description, extra = {}) => ({ type: 'string', description, ...extra })
const n = (description) => ({ type: 'number', description })
const b = (description) => ({ type: 'boolean', description })
const list = (items, description) => ({ type: 'array', items, description })
const any = (description) => ({ type: 'object', description, additionalProperties: true })
const OUT = s('Alamat lengkap berkas atau folder tujuan. Kosong = folder Cravto di folder pengguna. Berkas lama tidak pernah ditimpa.')

export const INSTRUCTIONS = `Cravto membuat dan mengedit desain, foto, video, dan animasi 3D di komputer pengguna, tanpa kredit AI. Hasilnya terlihat langsung di jendela Cravto dan bisa dilanjutkan pengguna dengan tangan.
Baca cravto_guide sesuai pekerjaannya dulu (design, photo, video, reference, motion). Alur: buat, lihat gambar yang dikembalikan, perbaiki, baru ekspor. Selalu nilai gambarnya sebelum menyatakan selesai.
Alamat berkas selalu lengkap (D:\\\\Foto\\\\a.jpg). Bila hasil berkata "Masih berjalan", panggil cravto_wait sampai selesai. Cravto tidak membuat gambar dari teks: bila butuh gambar baru, buat dengan alat gambarmu sendiri, simpan ke berkas, lalu pakai berkasnya di sini.`

export const TOOLS = [
  { name: 'cravto_guide', description: 'Panduan dan daftar lengkap nilai yang bisa dipakai. Baca sebelum memakai alat lain di topik itu.', inputSchema: obj({ topic: s('Topik', { enum: ['design', 'photo', 'video', 'reference', 'motion'] }) }, ['topic']), annotations: { readOnlyHint: true } },
  { name: 'cravto_open', description: 'Tampilkan jendela Cravto kepada pengguna. Alat lain membukanya sendiri bila perlu.', inputSchema: obj({ view: s('Halaman', { enum: ['studio', 'video', 'motion'] }) }, ['view']) },
  { name: 'cravto_wait', description: 'Tunggu pekerjaan yang masih berjalan (render, ekspor, unduh model).', inputSchema: obj({ job: s('Nomor pekerjaan') }, ['job']), annotations: { readOnlyHint: true } },

  // ---- Foto ----
  { name: 'photo_edit', page: 'studio', description: 'Edit satu foto dari berkas dan simpan hasilnya: hapus atau ganti latar, hapus objek, bokeh lensa kamera, color grading, tiru warna foto lain, potong. Mengembalikan pratinjau. Foto asli tidak diubah, dan hasilnya terbuka sebagai proyek di Studio. Lihat cravto_guide photo.', inputSchema: obj({ path: s('Alamat lengkap foto'), steps: list(any('Satu langkah, misalnya {"do":"remove_background"} atau {"do":"grade","look":"teal-orange"}'), 'Langkah berurutan'), format: s('Bawaan jpg, atau png bila latarnya transparan', { enum: ['jpg', 'png', 'webp'] }), width: n('Lebar akhir dalam px'), quality: n('10..100'), name: s('Nama hasil'), out: OUT }, ['path', 'steps']) },

  // ---- Desain ----
  { name: 'design_list', page: 'studio', description: 'Daftar yang tersedia: projects, templates, looks (mood, look film, lensa), kit (kartu, stiker, judul siap pakai), icons, fonts, photos.', inputSchema: obj({ what: s('Jenis', { enum: ['projects', 'templates', 'looks', 'kit', 'icons', 'fonts', 'photos'] }), find: s('Saring dengan kata') }), annotations: { readOnlyHint: true } },
  { name: 'design_new', page: 'studio', description: 'Buat desain baru, kosong atau dari template. slides > 1 membuat carousel yang menyambung.', inputSchema: obj({ name: s('Nama'), template: s('Id atau nama template'), width: n('Lebar halaman atau slide, px'), height: n('Tinggi, px'), slides: n('1..20'), background: s('Warna #RRGGBB') }) },
  { name: 'design_open', page: 'studio', description: 'Buka proyek tersimpan (id) atau berkas .cravto.json (path).', inputSchema: obj({ id: s('Id proyek'), path: s('Alamat berkas') }) },
  { name: 'design_get', page: 'studio', description: 'Isi desain yang terbuka sebagai data: halaman, elemen, id, letak, dan gayanya.', inputSchema: obj({ page: { description: 'Nomor halaman (mulai 1) atau id', type: ['number', 'string'] } }), annotations: { readOnlyHint: true } },
  { name: 'design_edit', page: 'studio', description: 'Ubah desain yang terbuka dengan beberapa perubahan sekaligus (semua berhasil atau tidak ada yang berubah), lalu mengembalikan pratinjaunya. op: add, set, delete, duplicate, order, photo, page_add, page_set, page_duplicate, page_delete, template, rename. Lihat cravto_guide design.', inputSchema: obj({ ops: list(any('{"op":"add","page":1,"object":{...}}'), 'Perubahan berurutan'), view: b('false = tanpa pratinjau') }, ['ops']) },
  { name: 'design_view', page: 'studio', description: 'Lihat halaman desain sebagai gambar.', inputSchema: obj({ pages: list({ type: ['number', 'string'] }, 'Nomor halaman; kosong = halaman aktif'), max: n('Sisi terpanjang, px') }), annotations: { readOnlyHint: true } },
  { name: 'design_undo', page: 'studio', description: 'Urungkan perubahan terakhir, atau ulangi dengan redo.', inputSchema: obj({ redo: b('true = ulangi') }) },
  { name: 'design_export', page: 'studio', description: 'Simpan desain ke berkas. Carousel dipotong per slide.', inputSchema: obj({ format: s('Bawaan png', { enum: ['png', 'jpg', 'pdf', 'pptx', 'zip', 'project'] }), pages: list({ type: 'number' }, 'Nomor halaman; kosong = semua'), scale: n('0.1..4'), quality: n('JPG 10..100'), transparent: b('PNG tanpa latar'), split: b('false = panorama utuh'), out: OUT }) },

  // ---- Video ----
  { name: 'video_analyze', page: 'video', description: 'Baca gaya sebuah video: tiap potongan dan lamanya, peralihan, gerak kamera, ketukan musik, dan palet warna, plus satu gambar berisi cuplikan tiap potongan. Pakai sebelum meniru gaya video.', inputSchema: obj({ path: s('Alamat lengkap video') }, ['path']), annotations: { readOnlyHint: true } },
  { name: 'video_from_reference', page: 'video', description: 'Susun video baru dari klip atau foto pengguna dengan panjang potongan, peralihan, gerak kamera, dan warna mengikuti video referensi. Mengganti timeline yang terbuka (bisa diurungkan). Lanjutkan dengan video_edit untuk teksnya. Lihat cravto_guide reference.', inputSchema: obj({ reference: s('Alamat video referensi'), clips: list({ type: ['string', 'object'] }, 'Alamat video/foto pengguna, atau {"path","in":detik mulai}; dipakai bergiliran'), music: s('"none" (bawaan), "reference", atau alamat musik'), keepSound: b('Pertahankan suara klip'), color: n('Kekuatan tiruan warna 0..100, bawaan 85'), motion: b('false = tanpa meniru gerak kamera dan peralihan'), duration: n('Batas detik'), aspect: s('Bawaan mengikuti referensi', { enum: ['9:16', '4:5', '1:1', '3:4', '16:9'] }), view: b('false = tanpa pratinjau') }, ['reference', 'clips']) },
  { name: 'video_edit', page: 'video', description: 'Edit timeline video dengan beberapa perubahan sekaligus (semua berhasil atau tidak ada yang berubah), lalu mengembalikan isinya dan pratinjau. op: new, aspect, background, add, text, set, delete, split, order, subtitles, auto_subtitles, grade. Lihat cravto_guide video.', inputSchema: obj({ ops: list(any('{"op":"add","src":"D:\\\\klip.mp4","in":2,"dur":3}'), 'Perubahan berurutan'), times: list({ type: 'number' }, 'Detik yang ingin dilihat'), view: b('false = tanpa pratinjau') }, ['ops']) },
  { name: 'video_get', page: 'video', description: 'Isi timeline: klip, id, waktu, gaya, ketukan, dan media yang tersedia.', inputSchema: obj({}), annotations: { readOnlyHint: true } },
  { name: 'video_view', page: 'video', description: 'Lihat video pada detik tertentu, dalam satu gambar.', inputSchema: obj({ times: list({ type: 'number' }, 'Paling banyak 24 detik; kosong = tersebar rata') }), annotations: { readOnlyHint: true } },
  { name: 'video_undo', page: 'video', description: 'Urungkan perubahan terakhir di video, atau ulangi dengan redo.', inputSchema: obj({ redo: b('true = ulangi') }) },
  { name: 'video_export', page: 'video', description: 'Render video ke MP4. Bisa beberapa menit: tunggu dengan cravto_wait.', inputSchema: obj({ resolution: n('Sisi pendek, bawaan 1080'), fps: n('Bawaan 30'), mbps: n('Mutu; kosong = sesuai ukuran'), from: n('Detik awal'), to: n('Detik akhir'), name: s('Nama berkas'), out: OUT }) },

  // ---- 3D ----
  { name: 'motion_set', page: 'motion', description: 'Buat animasi 3D dari keterangan adegan (objek, teks 3D, foto, mockup HP, model GLB, kamera, cahaya, musik) atau dari template. Mengembalikan beberapa saat dalam satu gambar. Baca cravto_guide motion dulu.', inputSchema: obj({ scene: any('Adegan'), template: s('Id template, sebagai ganti scene'), view: b('false = tanpa pratinjau') }) },
  { name: 'motion_edit', page: 'motion', description: 'Ubah sebagian adegan yang terbuka: set (durasi, kamera, post, latar), add, update objek berdasarkan id, remove, atau undo. Nilai null menghapus kuncinya.', inputSchema: obj({ set: any('Bagian adegan yang diganti atau digabung'), add: list(any('Objek baru'), 'Objek yang ditambah'), update: list(any('{"id":"judul","color":"#FF0000"}'), 'Objek yang diubah'), remove: list({ type: 'string' }, 'Id yang dihapus'), undo: b('Urungkan perubahan terakhir'), times: list({ type: 'number' }, 'Detik yang ingin dilihat'), view: b('false = tanpa pratinjau') }) },
  { name: 'motion_get', page: 'motion', description: 'Keterangan adegan yang terbuka, animasi tersimpan (id), atau contoh dari template.', inputSchema: obj({ id: s('Id animasi yang dibuka'), template: s('Id template yang ingin dibaca') }) },
  { name: 'motion_view', page: 'motion', description: 'Lihat animasi pada detik tertentu dengan mutu akhir, dalam satu gambar.', inputSchema: obj({ times: list({ type: 'number' }, 'Paling banyak 12 detik'), quality: s('Bawaan good', { enum: ['draft', 'good', 'best'] }) }), annotations: { readOnlyHint: true } },
  { name: 'motion_list', page: 'motion', description: 'Animasi tersimpan dan template 3D.', inputSchema: obj({}), annotations: { readOnlyHint: true } },
  { name: 'motion_export', page: 'motion', description: 'Render ke MP4, atau satu gambar PNG dengan frame. Bisa beberapa menit: tunggu dengan cravto_wait. Hasilnya bisa diimpor ke video_edit.', inputSchema: obj({ quality: s('draft cepat, good, best paling halus', { enum: ['draft', 'good', 'best'] }), scale: n('0.1..2'), from: n('Detik awal'), to: n('Detik akhir'), frame: n('Simpan satu gambar pada detik ini'), out: OUT }) },
]

export const GUIDES = {
  video: `Waktu dalam detik. x,y = titik tengah klip dalam pecahan kanvas (0.5,0.5 = tengah). Klip utama (main) selalu rapat berurutan; overlay, teks, dan audio bebas waktunya.
ops video_edit:
{"op":"new"} kosongkan timeline. {"op":"aspect","value":"9:16|4:5|1:1|3:4|16:9"}. {"op":"background","type":"blur|color","color":"#.."}
{"op":"add","src":"D:\\\\klip.mp4","in":2,"dur":3} di akhir; "index":0 = urutan ke berapa; "track":"overlay"|"audio" + "at":detik. Foto juga bisa.
  properti klip: in, dur, speed 0.1..10, reverse, volume 0..2, mute, fadeIn, fadeOut, voice, denoise, x, y, scale, rot, opacity, flipH, flipV, fit "cover|contain", blend, trans + transDur (peralihan masuk), animIn/animOut + animInDur/animOutDur, loop, fx + fxAmt 0..1, look + lookAmt, adj {bright,contrast,sat,temp,tint,hue,blur,vignette,grain} -100..100, chroma {"color":"#00FF00","tol":40,"soft":20} (layar hijau)
  gerak kamera: "keys":[{"t":0,"scale":1},{"t":2.5,"scale":1.25,"x":0.45,"ease":"linear|in|out|inOut"}], t dihitung dari awal klip; juga y, rot, opacity
  trans: fade black white slideL slideR slideU push zoomIn zoomOut wipe circle blur spin glitchT. fx: shake glitch rgb flash strobe pulse kenburns vhs mirror dream leak snow bars grainfx zoomblur
  animIn: fade zoomIn zoomOut slideL slideR slideU slideD spin pop blur typewriter. loop: breathe swing float shake pulse rotate
{"op":"text","text":"Halo","at":0.5,"dur":2,"style":"Polos|Garis Tebal|Subtitle|Karaoke|Kotak Putih|Kotak Merah|Neon|Tulisan Tangan|Gradasi|Komik|Elegan|Retro","y":0.2} + font (Google Font), size (px pada lebar 1080), weight, color, color2 (gradasi), stroke, strokeColor, shadow, bgOn, bgColor, align, spacing, lineH, boxW 0..1, animIn...
{"op":"subtitles","segments":[{"start":0,"end":1.4,"text":".."}],"style":"Karaoke"}, {"op":"auto_subtitles","language":"indonesian"} dari suara timeline
{"op":"grade","look":"teal-orange"} atau "reference":"D:\\\\acuan.jpg|mp4", + adjust/film/hsl/wheels/curve seperti cravto_guide photo, "amount":0..100, "ids":[..] (kosong = semua klip), "off":true
{"op":"set","id","props":{..}} (atau ids), {"op":"delete","id"}, {"op":"split","id","at":detik timeline}, {"op":"order","id","to":0}
Mutu: teks minimal 1 detik di layar, ukuran 64 ke atas, jauhkan dari 12% atas dan 20% bawah (tertutup tombol Reels/TikTok). Potong tepat di ketukan bila ada musik (lihat beats). Satu jenis peralihan saja sudah cukup.`,

  reference: `Meniru gaya video (bukan isinya):
1. video_analyze pada referensinya. Lihat gambarnya: sudut, isi tiap potongan, letak dan gaya teks, urutan cerita. Datanya memberi lama tiap potongan, peralihan, gerak kamera, ketukan, dan palet.
2. Pilih klip pengguna yang paling cocok untuk tiap potongan, urutkan, dan sebut "in" bila bagian terbaiknya bukan di awal. Bila perlu, lihat dulu klip pengguna dengan video_analyze.
3. video_from_reference dengan klip itu. Panjang potongan, peralihan, gerak, dan warna langsung mengikuti.
4. Tambahkan teks dengan video_edit: tiru letak, ukuran, dan waktu munculnya, tapi tulis kalimat pengguna sendiri.
5. Periksa dengan video_view di awal, tengah, dan setiap peralihan, lalu video_export.
Musik: "reference" menyalin suara videonya; pakai hanya bila pengguna punya izin. Warna yang terlalu kuat pada kulit: turunkan "color" ke 50-70. Referensi lebih dari 3 menit hanya dibaca bagian awalnya. Jangan meniru wajah, logo, atau tulisan orang lain.`,

  photo: `photo_edit: steps dijalankan berurutan. Koordinat selalu pecahan 0..1 dari foto (x ke kanan, y ke bawah).
{"do":"remove_background"} hasil transparan (PNG) bila tidak diberi latar baru
{"do":"background","color":"#F4E9DC"} | "gradient":{"from":"#..","to":"#.."} | "image":"D:\\\\latar.jpg","blur":0..100,"match":0..100 (cahaya latar mewarnai subjek, bawaan 28) | "image":"blur" (latar asli diburamkan)
{"do":"erase","areas":[{"x":0.1,"y":0.2,"w":0.15,"h":0.3}]} hapus orang, tulisan, atau benda; shape "ellipse" juga bisa, atau {"shape":"polygon","points":[[x,y],...]}. Lebihkan sedikit area, termasuk bayangannya. Hasil terbaik pada latar bertekstur; bidang besar lebih baik dihapus bertahap.
{"do":"lens","id":"portrait|fifty|street|landscape|cinema|medium|macro","focus":[x,y]} foto HP menjadi hasil kamera: bokeh menurut jarak, ketajaman, noise. focus kosong = otomatis.
{"do":"grade","look":"teal-orange"} look dari design_list what="looks"; atau "reference":"D:\\\\acuan.jpg","strength":0..100 untuk meniru warna foto lain. Bisa ditambah:
  "adjust":{exposure,contrast,highlights,shadows,whites,blacks,temperature,tint,saturation,vibrance,fade} -100..100
  "film":{"stock":"none|warm|crisp|noir|matte|portra|ektar|velvia|cine|instant|silver",stockAmount,grain,grainSize,halation,bloom,vignette} 0..100
  "camera":{bokeh,focus,range,highlight,oval,denoise,sharpen,clarity,dehaze,hdr}
  "hsl":{"orange":[rona,jenuh,terang],...} (red,orange,yellow,green,aqua,blue,purple,magenta), "wheels":{"shadow":{"hue":0..360,"amount":0..100,"light":-100..100},"mid":..,"highlight":..}, "curve":[0,25,50,75,100], "intensity":0..100, "skin":0..100 (jaga warna kulit), "input":"srgb|flat|slog3|applelog|dlogm", "reset":true
{"do":"crop","ratio":"4:5","center":[x,y]} atau {"do":"crop","x":..,"y":..,"w":..,"h":..}
{"do":"flip"} atau "vertical":true
Untuk foto orang dengan acuan berwarna kuat, pakai strength 30-60 dan skin 40 supaya kulit tetap wajar.
Pemakaian pertama mengunduh model (latar 123 MB, kedalaman 27 MB, hapus objek 28 MB). Lihat fotonya sendiri dulu untuk menentukan area. Menambah benda baru atau mengubah wajah tidak bisa di sini.`,

  design: `Koordinat dalam px halaman, titik 0,0 di kiri atas; x,y = sudut kiri atas elemen. Urutan daftar = urutan tumpukan (terakhir paling depan). Tinggi teks dihitung sendiri. Pada carousel, satu halaman berisi semua slide: slide ke-n mulai di x=(n-1)*lebar slide.
ops design_edit:
{"op":"add","page":1,"object":{"type":"text","text":"Judul","x":80,"y":120,"width":900,"fontFamily":"Playfair Display","fontSize":120,"weight":700,"color":"#111111","align":"left|center|right|justify","lineHeight":1,"letterSpacing":-2}}
  teks lain: italic, underline, list "bullet|number", effect "none|shadow|lift|glow|neon|hollow|outline|splice|extrude|echo|glitch|background" + effectColor + effectAmount 0..100, curve -100..100, warp {"kind":"arch|wave|flag|bulge|rise|side","amount":-100..100}, jitter, rough, skew, fill {"kind":"linear","from":"#..","to":"#..","angle":90}, spans [{"from":0,"to":5,"fontFamily":"Great Vibes","color":"#..","scale":1.4,"weight":400,"dy":0}] untuk gaya sebagian huruf
{"type":"shape","shape":"rect|ellipse|triangle|diamond|pentagon|hexagon|star|burst|heart|arch|bubble|chatL|chatR|arrow|plus|blob|speech|cursor","fill":"#.." atau fill linear,"stroke","strokeWidth","cornerRadius","blur":12 (kaca)}
{"type":"image","src":"D:\\\\foto.jpg","x","y","width","height","mask":"none|ellipse|rounded|arch|polaroid|heart|hexagon|star","cornerRadius"} foto dipotong supaya memenuhi kotaknya; tanpa src = bingkai kosong
{"type":"line","width","stroke","strokeWidth","dash":"solid|dashed|dotted","endArrow":true}, {"type":"icon","icon":"nama dari design_list icons","color","width","height"}, {"kit":"nama dari design_list kit","x","y","size":300}
Semua elemen: rotation, opacity 0..1, shadow {"color":"#00000066","blur":24,"x":0,"y":12}, tilt -60..60 (miring 3D), locked, groupId.
{"op":"set","id":"..","props":{...}} (atau ids), {"op":"delete","id"}, {"op":"duplicate","id","dx","dy"}, {"op":"order","id","to":"front|back|angka"}
{"op":"photo","id","src":"D:\\\\foto.jpg","steps":[...]} isi bingkai dan/atau langkah photo_edit (selain background)
{"op":"page_add","background":"#..","width","height","slides"}, {"op":"page_set","page":1,"background"}, {"op":"page_duplicate","page"}, {"op":"page_delete","page"}, {"op":"template","id"}, {"op":"rename","name"}
Teks di belakang subjek: taruh foto, lalu teks, lalu foto yang sama di letak yang sama dengan steps [{"do":"remove_background"}].
Mutu: sisakan tepi minimal 5% lebar, satu atau dua font, kontras teks jelas, satu hal utama per halaman. Periksa pratinjaunya: teks tidak boleh keluar halaman, bertabrakan, atau terlalu kecil.`,

  motion: `Satuan 1 = kira-kira 1 meter, y ke atas, kamera melihat ke arah z negatif, rotasi derajat, waktu detik. Contoh lengkap: motion_get template="judul-emas" (id lain di motion_list).
Ruang yang terlihat pada kamera bawaan (fov 35, jarak 8): tinggi sekitar 5, lebar 2.8 untuk 9:16, 4 untuk 4:5, 9 untuk 16:9. Pakai "width" pada teks dan foto supaya pasti muat.
scene: {name,width:1080,height:1920,fps:30,duration:6,background:"#101014" atau {from,to,image},objects:[],camera,lights,world,floor,post,sounds}
Objek: {"id","type","pos":[x,y,z],"rot":[x,y,z],"scale":1,"color":"#RRGGBB","material","opacity","from","to" (rentang tampil),"parent":"id","face":true (menghadap kamera),"shadow":true}
type: box (size,radius) sphere(radius) cylinder/cone(radius,depth) capsule torus(radius,tube) knot ring plane(size) gem star(points) heart
  text: text (boleh \\n), font (Google Font), weight, width, depth, bevel, align, lineHeight, spacing, by "all|line|word|letter" + stagger
  image/video: src, width, radius, depth, curve (derajat lengkung), start (detik awal video). phone/laptop: src untuk layarnya, width. model: src .glb, width, clip. svg: d atau src .svg, width, depth
  src: alamat berkas lengkap, "asset:<id>", atau "design:<id proyek>/<halaman>" untuk memakai desain Studio
  tube: path [[x,y,z],..], tube (tebal), draw {at,dur} tergambar perlahan. particles: count, area [x,y,z], radius, drift "float|snow|rise|burst|orbit", speed. group: wadah untuk parent
  lathe: path [[jari-jari,tinggi,0],..] dari bawah ke atas, diputar menjadi benda bulat yang mulus (badan tokoh, vas, kain jatuh)
  repeat: {"count":[8,1,5],"gap":[1,0,1],"stagger":0.03} atau "circle":radius
material: clay matte plastic glossy metal chrome gold glass frosted neon holo toon, atau {"type":"neon","glow":4,"roughness","metalness","color"}
Gerak: in/out {"type":"pop|rise|drop|fade|spin|left|right|zoom|flip","at":0.5,"dur":0.8,"ease"}; loop {"type":"spin|float|pulse|swing|orbit","speed","amount"}; keys [{"t":0,"pos","rot","scale","opacity","color","ease":"linear|in|out|inOut|expo|back|elastic|bounce|step"}]
camera: {"fov":35,"keys":[{"t":0,"pos":[0,1,8],"look":[0,0,0],"fov","roll","cut":true}],"blur":0..100 (bokeh),"focus":"id" atau titik,"shake":0..100} atau "orbit":{center,radius,height,from,to} (derajat)
lights: [{"type":"spot|sun|point","pos","look","color","intensity":1..6,"shadow","angle","soft":0..3 (lebar lampu: bayangan makin lembut),"from","to" (detik menyala, untuk cahaya berbeda tiap adegan)}]; kosong = tiga lampu bawaan
  {"type":"sky","pos":[0,8,8],"intensity":0.8} = cahaya langit: celah dan kolong benda menggelap halus, benda terasa menapak. Pakai untuk tokoh dan gaya tanah liat, bersama world.strength sekitar 0.25. Render sekitar dua kali lebih lama
world: {"env":"studio|soft|sunset|night|none","strength":0..2,"exposure":1,"fog":{color,near,far}}; floor: {"y":-1.5,"mode":"shadow|solid|glossy","color"}
post: {"bloom","vignette","grain","chroma","motionBlur":50,"look":"id dari design_list looks atau alamat foto acuan","lookAmount"} semuanya 0..100
sounds: [{"src":"D:\\\\musik.mp3","at":0,"from":0,"volume":1,"fadeIn","fadeOut"}]
Mutu: satu gerakan utama setiap saat, gerakan kamera pelan dan terus-menerus, jeda 1 detik supaya teks terbaca, bloom kuat hanya untuk neon. Neon dan glow di atas 5 biasanya terlalu silau. Periksa beberapa detik dengan motion_view sebelum ekspor.`,
}
