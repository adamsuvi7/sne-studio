# Cravto Studio: panduan kode

Editor desain grafis di browser (Vite, React 19, TypeScript, Zustand + Immer, Konva). Proyek dan foto tersimpan di IndexedDB browser; satu-satunya kode server adalah `api/canva/` (sambungan Canva, opsional). Bila `VITE_NEON_AUTH_URL` dan `VITE_NEON_DATA_API_URL` diisi, pengguna bisa masuk dengan email dan kata sandi (Neon Auth) dan semuanya ikut tersinkron ke Neon lewat Data API (`stores/sync.ts`, skema di `neon/schema.sql`). Pustaka Neon dimuat hanya bila keduanya diisi.

## Perintah

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | server lokal |
| `npm run build` | cek TypeScript lalu build ke `dist/` |
| `npm run lint` / `npm test` | ESLint / Vitest (`core.test.ts`, `studio.test.ts`, `vision.test.ts`) |

Push ke `main` otomatis ter-deploy ke Vercel (`vercel.json`: `npm ci`, `npm run build`, `dist`).

## Peta `src/`

- `types.ts`: skema dokumen. `DesignDoc` berisi `Page`, `Page` berisi `DesignObject` (text, shape, line, icon, draw, image). Frame adalah objek image dengan `isFrame`; `slot` hanya untuk label placeholder. Frame terkunci tetap menerima foto: kunci menahan posisi, bukan isi. `blur` pada shape adalah efek kaca (hanya kanvas dan ekspor gambar, bukan PPTX/PDF vektor). Panorama adalah satu `Page` dengan `slideW`; `Page.width/height` menimpa ukuran dokumen, jadi selalu baca ukuran lewat `sizeOf`. Subjek di depan teks adalah image dengan `maskSrc` dan `followId` (disamakan dengan induknya oleh `syncFollowers` pada setiap edit). Grup cukup `groupId` yang sama.
- `stores/`: `documentStore` (dokumen + undo/redo), `uiStore` (seleksi, panel, zoom, modal), `assetStore` (foto, template, preset, Brand Kit), `actions.ts` (semua operasi edit), `projects.ts` (simpan otomatis, URL `#/p/<id>`), `sync.ts` (sinkron cloud: setiap `idb.put/del` dicatat lalu dikirim lewat fungsi `cravto_push`; isi foto dipotong base64 ke tabel `cravto_chunks` lewat `cravto_put_chunk`, maks. 25 MB per file; perubahan perangkat lain diambil lewat `synced_at`; versi `updated_at` terbaru menang).
- `engine/`: kanvas. `draw.ts` adalah satu-satunya renderer objek; editor, thumbnail, preview, dan export semua memakainya. `StageView.tsx` menangani pointer, seleksi, dan drop. `SliceOverlay.tsx` menggambar garis potong, area aman, dan penggaris (tidak ikut export). `frames.ts` menentukan frame mana yang menerima foto. `size.ts`, `snapping.ts`, `resize.ts`, `crop.ts`, `follow.ts`, `textLayout.ts` berisi logika murni. Teks: `textLayout.ts` menyusun baris dan potongan gaya (`spans` = gaya per kata/huruf), `textDraw.ts` menggambar efek, bentuk (`warp`), huruf acak, dan tepi kasar. `tilt` = kemiringan ala panel 3D (`tilted` di `geometry.ts` memiringkan sekelompok elemen sebagai satu bidang). `migrate.ts` membaca dokumen versi lama.
- `engines/colorGrading/`: CopyCat Grade, lepas dari kanvas supaya bisa dipakai Cravto Video. `lut.ts` (profil log, transfer Lab, slider, film stock, LUT 33³, `.cube`, jalur CPU cadangan), `renderer.ts` (`GradeRenderer` WebGL2, menerima `<video>`), `transport.ts` (peniruan warna 3D dari foto referensi: sebaran warna dipindahkan, bukan hanya rata-ratanya), `camera.ts` (lensa: bokeh dari peta kedalaman, ketajaman, noise), `grade.worker.ts`, `gradeClient.ts` (antrean + cache), `presets.ts` (mood; tanpa sampel foto, jadi transfernya dibuat lebih hati-hati).
- `engines/canvaExport/`: `pptx.ts` (teks dan bentuk asli), `vectorPdf.ts`, `geometry.ts` (perekam jalur kanvas), `canvaConnectService.ts` (OAuth + impor lewat `api/canva/`).
- `automate/`: `mood.ts`, `harmonize.ts`, `batch.ts` (CSV), `vision.ts` + `vision.worker.ts` (potongan subjek dan peta kedalaman; model diunduh saat pertama dipakai), `guided.ts` (merapikan tepi rambut), `subject.ts` (hapus latar, teks di belakang subjek), `camera.ts` (Foto Pro).
- `export/`: `render.ts` (`renderRegions`: satu sumber untuk semua potongan), `frames.ts` (halaman/slide mana yang diekspor), `slices.ts` (Auto-Slice ZIP), `pdf.ts`, `project.ts` (`.cravto.json`, impor divalidasi).
- `templates/`: `starter.ts` (daftar semua template), `instagram.ts` (10 carousel, satuan 480 per lebar slide), `editorial.ts` (carousel 13 slide), `kit.ts` (kartu antarmuka, lambang, judul siap pakai; dipakai template, panel Elemen, dan panel Teks), `photos.ts` (foto contoh CC0 dan potongan subjeknya), `glyphs.ts` (jalur ikon lucide), `stickers.ts` (doodle, chat, kalender; dipakai template dan panel Elemen), `sizes.ts`.
- `components/`: tampilan. `styles.css`: token warna gelap/terang.

## Aturan yang mudah dilanggar

- Ubah dokumen hanya lewat `useDoc.edit(recipe, tag)`. Edit dengan tag sama dalam 900 ms menjadi satu langkah undo; tag berawalan `g:` (seret) digabung tanpa batas waktu.
- Tinggi teks dihitung ulang di `edit`; jangan diisi manual.
- Foto tidak pernah diubah: `originalSrc` tetap asli, hasil warna dihitung dari `gradeParams`.
- Fitur gambar baru ditambahkan di `draw.ts`, bukan sebagai node Konva, supaya ikut ter-export. Bentuk baru cukup ditambahkan di `paths.ts`: PPTX dan PDF merekam jalur yang sama. Buat satu kontur tanpa tumpang tindih, karena PPTX melubangi bagian yang bertumpuk.
- Perubahan rumus warna harus ditulis di `lut.ts` (dipakai GPU dan CPU); efek film ada di `renderer.ts`.
- Foto contoh di `public/samples` harus berlisensi bebas (CC0). `<nama>-mask.webp` dipakai `cut` dan `behind`; kotak subjeknya dicatat di `BOX` (`photos.ts`).
- Rahasia Canva (`CANVA_CLIENT_SECRET`) hanya dibaca `api/`. Jangan ditambahkan ke `envPrefix` di `vite.config.ts`.
- Tulis data pengguna lewat `idb.put/del` supaya ikut tersinkron. `quiet.put/del` hanya untuk data yang datang dari cloud atau catatan internal (thumbnail, `cloud:*`).
- Jangan mengganti nama database IndexedDB (`cravto-studio`, `sne-studio`, `sne-video`): data pengguna akan hilang.

## Halaman lain

- `public/video.html`: Cravto Video, memakai token warna yang sama dengan `styles.css` dan tema dari `cravto-theme`. `public/classic.html`: studio Story lama (hapus background, tajamkan HD, kloning referensi, 24 template lama). Keduanya JavaScript biasa dan tidak memakai `src/`. Panduannya: `docs/CLAUDE-classic.md`.
- Jangan membaca `public/assets-data.js` (base64, sekitar 2,8 MB).
