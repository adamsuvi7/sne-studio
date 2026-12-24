# Cravto Studio: panduan kode

Editor desain grafis di browser (Vite, React 19, TypeScript, Zustand + Immer, Konva). Proyek dan foto tersimpan di IndexedDB browser; satu-satunya kode server adalah `api/canva/` (sambungan Canva, opsional).

## Perintah

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | server lokal |
| `npm run build` | cek TypeScript lalu build ke `dist/` |
| `npm run lint` / `npm test` | ESLint / Vitest (`core`, `studio`, `vision`, `video`, `mcp`) |
| `npm run mcp:install` | daftarkan server MCP di Claude Code, Codex, dan Antigravity (`node mcp/install.mjs --remove` mencabutnya) |

Push ke `main` otomatis ter-deploy ke Vercel (`vercel.json`: `npm ci`, `npm run build`, `dist`).

## MCP: Cravto dikendalikan alat AI

`mcp/server.mjs` (tanpa dependensi) berbicara MCP lewat stdio dan menyajikan `dist/` di `127.0.0.1:5188`. Proses pertama menjadi pusat; proses alat lain meneruskan perintah ke sana, dan menggantikannya bila pusatnya ditutup. Halaman menerima perintah lewat SSE dan membalas lewat POST (`src/mcp/bridge.ts`); bila belum terbuka, server membuka jendela Chrome atau Edge berprofil sendiri di `~/.cravto`. Aplikasi dibangun ulang otomatis bila `src/` lebih baru dari `dist/`. Hasil tersimpan di `~/Cravto`.

- Alat baru: keterangannya di `mcp/tools.mjs`, pengerjaannya di `src/mcp/studio.ts`, `video.ts`, atau `motion.ts`. Panduan untuk alat AI ada di `GUIDES`; perbarui bila skemanya berubah.
- Jembatan hanya hidup bila ada `window.__CRAVTO_MCP__` (disisipkan server). Situs live tidak pernah menyambung ke komputer pengguna; jangan mengubahnya.
- Halaman hanya boleh membaca berkas yang disebut dalam perintah. Pekerjaan lebih dari 45 detik dibalas dengan nomor untuk `cravto_wait`, karena alat AI membatalkan panggilan yang terlalu lama.
- Setelan uji: `CRAVTO_PORT`, `CRAVTO_PROFILE`, `CRAVTO_OUT`, `CRAVTO_HEADLESS=1`.

## Peta `src/`


- `types.ts`: skema dokumen. `DesignDoc` berisi `Page`, `Page` berisi `DesignObject` (text, shape, line, icon, draw, image). Frame adalah objek image dengan `isFrame`; `slot` hanya untuk label placeholder. Frame terkunci tetap menerima foto: kunci menahan posisi, bukan isi. `blur` pada shape adalah efek kaca (hanya kanvas dan ekspor gambar, bukan PPTX/PDF vektor). Panorama adalah satu `Page` dengan `slideW`; `Page.width/height` menimpa ukuran dokumen, jadi selalu baca ukuran lewat `sizeOf`. Subjek di depan teks adalah image dengan `maskSrc` dan `followId` (disamakan dengan induknya oleh `syncFollowers` pada setiap edit). Grup cukup `groupId` yang sama.
- `stores/`: `documentStore` (dokumen + undo/redo), `uiStore` (seleksi, panel, zoom, modal), `assetStore` (foto, template, preset, Brand Kit), `actions.ts` (semua operasi edit), `projects.ts` (simpan otomatis, URL `#/p/<id>`).
- `engine/`: kanvas. `draw.ts` adalah satu-satunya renderer objek; editor, thumbnail, preview, dan export semua memakainya. `StageView.tsx` menangani pointer, seleksi, dan drop. `SliceOverlay.tsx` menggambar garis potong, area aman, dan penggaris (tidak ikut export). `frames.ts` menentukan frame mana yang menerima foto. `size.ts`, `snapping.ts`, `resize.ts`, `crop.ts`, `follow.ts`, `textLayout.ts` berisi logika murni. Teks: `textLayout.ts` menyusun baris dan potongan gaya (`spans` = gaya per kata/huruf), `textDraw.ts` menggambar efek, bentuk (`warp`), huruf acak, dan tepi kasar. `tilt` = kemiringan ala panel 3D (`tilted` di `geometry.ts` memiringkan sekelompok elemen sebagai satu bidang). `migrate.ts` membaca dokumen versi lama.
- `engines/colorGrading/`: CopyCat Grade, lepas dari kanvas supaya bisa dipakai Cravto Video. `lut.ts` (profil log, transfer Lab, slider, film stock, LUT 33³, `.cube`, jalur CPU cadangan), `renderer.ts` (`GradeRenderer` WebGL2, menerima `<video>`), `transport.ts` (peniruan warna 3D dari foto referensi: sebaran warna dipindahkan, bukan hanya rata-ratanya), `camera.ts` (lensa: bokeh dari peta kedalaman, ketajaman, noise), `grade.worker.ts`, `gradeClient.ts` (antrean + cache), `presets.ts` (mood; tanpa sampel foto, jadi transfernya dibuat lebih hati-hati), `fromSpec.ts` (setelan dari keterangan singkat), `frameGrader.ts` (warna untuk gambar bergerak: video dan 3D), `films.ts` (Look Film; tayangannya di `components/FilmLookReel.tsx`).
- `engines/canvaExport/`: `pptx.ts` (teks dan bentuk asli), `vectorPdf.ts`, `geometry.ts` (perekam jalur kanvas), `canvaConnectService.ts` (OAuth + impor lewat `api/canva/`).
- `automate/`: `mood.ts`, `harmonize.ts`, `batch.ts` (CSV), `vision.ts` + `vision.worker.ts` (potongan subjek dan peta kedalaman; model diunduh saat pertama dipakai), `guided.ts` (merapikan tepi rambut), `subject.ts` (hapus latar, teks di belakang subjek), `camera.ts` (Foto Pro), `erase.ts` + `inpaint.worker.ts` (hapus objek dari foto, model MI-GAN).
- `motion/`: Cravto 3D (`motion.html`). `scene.ts` = skema adegan, pemeriksaan, dan rumus gerak; `engine.ts` = Three.js, tiap bingkai fungsi murni dari waktu; bokeh, buram gerak, dan tepi halus didapat dari menjumlahkan beberapa potret (`samples`); `text3d.ts`, `store.ts` (pasang adegan, putar, ekspor, simpan), `templates.ts`, `App.tsx`.
- `video/`: tambahan untuk Cravto Video. `analyze.ts` (potongan, peralihan, gerak kamera, ketukan; logika murni), `reference.ts` (baca video acuan, susun timeline), `kit.ts` (CopyCat Grade per klip, panel Referensi).
- `lib/media.ts`: baca dan tulis video/audio (mediabunny).
- `export/`: `render.ts` (`renderRegions`: satu sumber untuk semua potongan), `frames.ts` (halaman/slide mana yang diekspor), `slices.ts` (Auto-Slice ZIP), `pdf.ts`, `files.ts` (semua format untuk dialog dan MCP), `project.ts` (`.cravto.json`, impor divalidasi).
- `templates/`: `starter.ts` (daftar semua template), `instagram.ts` (10 carousel, satuan 480 per lebar slide), `editorial.ts` (carousel 13 slide), `kit.ts` (kartu antarmuka, lambang, judul siap pakai; dipakai template, panel Elemen, dan panel Teks), `photos.ts` (foto contoh CC0 dan potongan subjeknya), `glyphs.ts` (jalur ikon lucide), `stickers.ts` (doodle, chat, kalender), `catalog.ts` (elemen siap pakai untuk panel Elemen dan MCP), `sizes.ts`.
- `components/`: tampilan. `styles.css`: token warna gelap/terang.

## Aturan yang mudah dilanggar

- Ubah dokumen hanya lewat `useDoc.edit(recipe, tag)`. Edit dengan tag sama dalam 900 ms menjadi satu langkah undo; tag berawalan `g:` (seret) digabung tanpa batas waktu.
- Tinggi teks dihitung ulang di `edit`; jangan diisi manual.
- Foto tidak pernah diubah: `originalSrc` tetap asli, hasil warna dihitung dari `gradeParams`.
- Fitur gambar baru ditambahkan di `draw.ts`, bukan sebagai node Konva, supaya ikut ter-export. Bentuk baru cukup ditambahkan di `paths.ts`: PPTX dan PDF merekam jalur yang sama. Buat satu kontur tanpa tumpang tindih, karena PPTX melubangi bagian yang bertumpuk.
- Perubahan rumus warna harus ditulis di `lut.ts` (dipakai GPU dan CPU); efek film ada di `renderer.ts`.
- Foto contoh di `public/samples` harus berlisensi bebas (CC0). `<nama>-mask.webp` dipakai `cut` dan `behind`; kotak subjeknya dicatat di `BOX` (`photos.ts`).
- Rahasia Canva (`CANVA_CLIENT_SECRET`) hanya dibaca `api/`. Jangan ditambahkan ke `envPrefix` di `vite.config.ts`.
- Jangan mengganti nama database IndexedDB (`cravto-studio`, `sne-studio`, `sne-video`): data pengguna akan hilang.

## Halaman lain

- `video.html`: Cravto Video (kodenya `public/video-*.js`, JavaScript biasa, ditambah `src/video/kit.ts` lewat `window.SNEVideo` dan `window.CravtoKit`), memakai token warna yang sama dengan `styles.css` dan tema dari `cravto-theme`. `public/classic.html`: studio Story lama (hapus background, tajamkan HD, kloning referensi, 24 template lama). `classic.html` tidak memakai `src/`. Panduannya: `docs/CLAUDE-classic.md`.
- Jangan membaca `public/assets-data.js` (base64, sekitar 2,8 MB).

## Serah terima

Proyek ini juga dikerjakan lewat Codex dan Antigravity (pintu masuknya `AGENTS.md`). Keadaan terakhir ada di catatan berikut. Perbarui sebelum mulai, setiap langkah selesai, dan sesudah selesai.

@docs/PROGRESS.md
