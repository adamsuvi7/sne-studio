# Arsitektur studio lama dan Editor Video (arsip)

> Berlaku untuk `public/classic.html` (dulu `index.html`) dan `public/video.html`. Semua modul `.js` yang disebut di sini ada di `public/`. Panduan editor baru ada di `CLAUDE.md`. Bagian deployment di bawah sudah tidak berlaku.

Dokumen ini dibaca otomatis oleh **Claude Code** agar pengembangan lanjutan berjalan langsung di atas kode yang sudah ada tanpa membuat ulang dari awal dan tanpa menghabiskan kuota token.

## 1. Aturan Penting untuk Claude Code (WAJIB DIBACA PERTAMA)

1. **JANGAN membuat ulang proyek dari nol**: Seluruh fitur utama sudah berjalan penuh di dalam `index.html`. Lanjutkan pengembangan secara inkremental (tambahkan/ubah fungsi yang diminta pengguna tanpa menghapus fitur yang sudah ada).

2. **PERINGATAN TOKEN — Jangan baca `assets-data.js`**:

   * Base64 (`SAMPLE_PHOTOS`, `CLEAN_PHOTOS`, `REF_THUMBS`, \~2,8 MB) **sudah dipindahkan** ke `assets-data.js`. `index.html` kini \~320 KB dan aman dibaca seluruhnya.

   * Nomor baris di Bagian 2 adalah perkiraan dari versi lama (sudah bergeser \~60 baris). Cari fungsi dengan `grep -n "function nama"` alih-alih mengandalkan nomor baris.

   * Jangan menulis backslash regex lewat `node -e '...'` di Bash tool (backslash hilang). Pakai file skrip atau Edit tool.

3. **Modul di luar `index.html`** (urutan muat penting):

   * Sebelum `<script>` utama: `assets-data.js`, lalu `fonts-extra.js` (518 font Google tambahan; CSS-nya dimuat on-demand lewat `SNEFonts.ensure(nama)`, dipanggil otomatis di `renderCanvas()` dan strip font).

   * Sesudah `<script>` utama: `photo-import.js` (`SNEImport.fileToDataURL` — satu pintu semua upload: HEIC/HEIF via heic-to, TIFF via UTIF, pengecilan foto besar, drag & drop, paste), `photo-editor.js` (`SNEFx` mesin piksel + `SNEEditor` panel "Edit Foto" yang mengisi `#inspPanePhoto` di inspector kanan; ketuk foto di kanvas membukanya; uji cepat: `SNEFx.selfCheck()` di konsol), `canvas-gestures.js` (cubit dua jari & roda mouse), `gallery-store.js` (`SNEGalleryStore` — foto Galeri yang diimpor disimpan permanen di IndexedDB `sne-studio`), `ref-clone.js` (`SNERefClone` — OCR tesseract.js + pencocokan font untuk mengkloning teks gambar referensi; diagnosa: `SNERefClone.report`).

   * Edit foto non-destruktif disimpan di `slot.adj` / `pip.adj` (termasuk putar/balik); renderer memakai `SNEFx.imageFor(slot)`, jangan menggambar `slot.img` langsung. Saat panel Edit Foto aktif foto memakai pratinjau ringan; export memasang `SNEFx.fullRes = true`.

   * **Editor Video** = halaman terpisah `video.html` (URL `/video`, tombol "Video" di header Studio Foto). Tidak memakai `index.html`/`assets-data.js`. Modul: `video-editor.js` (`SNEVideo` — proyek `P` {tracks, clips, markers}, `renderFrame(ctx,t,W,H)` satu frame, pratinjau = elemen `<video>/<audio>` per klip yang disinkronkan, `renderAudio()` mixdown offline, timeline DOM, inspector, simpan otomatis IndexedDB `sne-video`), `video-export.js` (`SNEExport` — WebCodecs H.264+AAC frame demi frame + mp4-muxer; cadangan MediaRecorder real-time; preset TikTok/Reels/Story/Post/Status WA), `video-captions.js` (`SNECaptions` — Whisper transformers.js di Web Worker). `photo-import.js` juga dimuat di sana hanya untuk konversi HEIC (drag/drop/paste kolase dilewati bila `#studioCanvas` tidak ada). Trek utama magnetis (`normalize()` merapatkan klip); transisi tersimpan di klip kanan (`trans`, `transDur`).

   * **Video**: `video-convert.js` (`SNEConvert.toH264(file)`) dipanggil `importFile` bila `probeVideo` gagal (HEVC/H.265 .MOV iPhone di Chrome) — ffmpeg.wasm single-thread, kelas `@ffmpeg/ffmpeg@0.12.10` disimpan lokal di `vendor/ffmpeg/` (worker wajib satu origin), inti `@ffmpeg/core@0.12.6` (±32 MB) diunduh dari jsdelivr sebagai blob URL; hasil MP4 H.264 ≤1080p menggantikan `m.blob` (`m.converted`). Jangan pakai libx265 di wasm ini (macet). Trek punya flag `hidden`/`muted`/`locked` (kepala trek `#vTlHeads`, dipatuhi `renderFrame`, `renderAudio`, `syncMedia`, `hitTest`). Filmstrip klip = `m.strip` (sprite JPEG, `makeStrip`/`stripHtml`). Inspector dikelompokkan jadi tab oleh `tabify()`. Kartu Media bisa diseret ke timeline/pratinjau (`mdrag`, `mediaDropTarget`, `dropMedia`).
   * **Template teks video**: tab "Template" di `video.html`. `video-typo.js` (`SNETypo` — port renderer teks Studio Foto: `drawLayer(ctx, L, k)`, 18 template khusus video `EXTRA`, `all()`, `thumb()`) + `video-templates-data.js` (24 template Studio Foto, DIBUAT OTOMATIS — jalankan `node tools/gen-video-templates.mjs` bila `REFERENCE_TEMPLATES` di `index.html` berubah). Template = klip teks dengan `c.layers` (satuan sama dengan Studio Foto: x/y pecahan kanvas, ukuran px pada lebar 1080; skala `min(W/1080, H/1350)`), transform grup `c.x/y/scale/rot`. Tiap template ditaruh di trek teks sendiri (`addTemplate`), lapis diseret satu per satu (`hitLayer`, mode `lmove`/`lhandle`/`lpinch`, `layerSel`); inspector `typoInspector` (tab Teks/Efek, path `layers.N.field`). Font: `fonts-extra.js` juga dimuat di halaman video (`SNEFonts.names/has`, event `sne-fonts`).

   * **Ekspor cepat**: `video-decode.js` (`SNEDecode.open(blob)` — mp4box.js hanya membaca ftyp+moov, sampel di-decode berurutan WebCodecs `VideoDecoder`, rotasi tkhd & edit list ditangani). `video-export.js` memanggil `beginFastExport()`/`endFastExport()`; `prepareFrame` memakai frame decoder (`fastExp.frames`, dibaca `sourceOf`), cadangan seek elemen untuk klip `reverse`/codec tak didukung. Encoder mencoba `prefer-hardware` dulu. Ekspor menyimpan `r.thumb` (poster + daftar file). Thumbnail media: `grabThumb` + `framePainted` (requestVideoFrameCallback) + `isBlankCanvas`; thumbnail hitam lama diperbaiki `repairThumb` saat memuat.

   * **Tata letak**: `body.app-shell` setinggi layar (tanpa scroll halaman), `main` grid 3 kolom lebar tetap di `lg+`. Ukuran kanvas dihitung `fitCanvasToStage()` dari `#canvasFitBox` — jangan pakai `max-height` berbasis `vh`. Panel kanan punya 2 pane (`showInspectorPane("text" | "photo")`). Di bawah 1024px tampilan diatur `body[data-mob-view]` lewat `setMobileView("left" | "center" | "right" | "photo")`; `right`/`photo` menampilkan panel kanan sebagai lembar bawah di atas kanvas.

4. **Deployment Vercel**:

   * Proyek ini adalah **Static Web App** murni yang terhubung ke GitHub (`adamsuvi7/sne-studio`) dan otomatis ter-deploy ke Vercel setiap kali ada `git push origin main`.

   * Jangan menambahkan `"build"` script kosong di `package.json` tanpa menyertakan `"outputDirectory": "."` di `vercel.json`.

## 2. Peta Baris Kode `index.html` (Total: 5.305 Baris)

Gunakan peta baris ini untuk langsung menuju ke bagian kode yang ingin diedit:

* **Baris `1–208`**: `<head>`, pemuatan 152 Google Fonts, Tailwind CSS CDN, dan custom CSS (`<style>`).

* **Baris `209–1333`**: Struktur DOM / UI HTML:

  * Header atas (Mode Kanvas, Undo/Redo, Simpan Template, DESIGN.md, Export HD).

  * Sidebar Kiri dengan 4 tab (`Template`, `Layout`, `Elemen`, `Galeri`) + fitur *Jiplak Referensi*.

  * Area Tengah: Kanvas utama `#studioCanvas` (`1080x1920`) + toolbar floating bawah.

  * Panel Inspector Kanan dengan 4 tab (`Gaya Teks`, `Efek & 3D`, `Pill & Dekor`, `Warna & Foto`).

  * Bottom Navigation khusus layar HP/Mobile (`< 1024px`).

* **Baris `1338–1400` (SKIP SAAT BACA FILE)**: Data gambar Base64 (`SAMPLE_PHOTOS`, `CLEAN_PHOTOS`, `REF_THUMBS`).

* **Baris `1404–1532`**: `PHOTO_LAYOUTS` — 15 tata letak kolase multi-foto (1 hingga 6 slot foto, termasuk diagonal, polaroid, filmstrip, grid, dan PIP).

* **Baris `1536–1981`**: `REFERENCE_TEMPLATES` — 24 preset template Instastory lengkap dengan koordinat layer teks, font, warna, dan dekorasi.

* **Baris `1985–2104`**: State global (`state`), sistem Undo/Redo (`historyStack`, `pushHistorySnapshot`, `restoreHistorySnapshot`), dan `imageCache`.

* **Baris `2108–2260`**: Fungsi pemuat template (`applyReferenceTemplate`), auto-crop gambar ke masing-masing slot kolase, dan ekstraksi palet warna otomatis (`extractPaletteFromActivePhotos`).

* **Baris `2264–3006`**: **HTML5 Canvas 2D Rendering Engine**:

  * `getEffectiveSlots()` (Baris `2264`): Menghitung dimensi slot foto beserta `scaleBox` dan `offsetX/Y`.

  * `renderPhotoSlotsOnly()` (Baris `2282`): Menggambar seluruh slot foto, feathering/gradasi antar foto, filter warna, dan PIP.

  * `renderAllLayers()` (Baris `2658`): Menggambar seluruh layer teks, teks melengkung (`drawCurvedText`), efek 3D extrude, neon glow, pill background, pin lokasi, dan ornamen bintang/sparkle.

  * `renderGuidesAndSelection()` (Baris `2862`): Menggambar garis bantu magnetik (smart guides) dan bounding box interaktif.

  * `renderCanvas()` (Baris `2991`): Fungsi utama penggambaran ulang kanvas.

* **Baris `3010–3237`**: Interaksi pointer/mouse/touch di kanvas (`onCanvasPointerDown`, `onCanvasPointerMove`, `onCanvasPointerUp`) untuk geser teks, putar teks, ubah ukuran teks, dan geser/zoom foto di dalam slot.

* **Baris `3241–3936`**: Sinkronisasi UI sidebar & inspector (`renderTemplateCards`, `renderLayoutSelector`, `renderQuickFillInputs`, `renderPhotoSlotsManager`, upload banyak foto sekaligus, dan upload font kustom `.ttf/.otf/.woff2`).

* **Baris `3940–4751`**: Fitur *Jiplak Referensi* (`refInteractiveCanvas`), tombol tambah elemen preset (`addPresetLayer`), sistem tema UI (Dark/Light), dan mesin Export PNG/JPG resolusi `1x`/`2x`.

* **Baris `4755–5108`**: Galeri Foto Studio (`addPhotoToStudioGallery`), **Hapus Background Otomatis / Magic Cutout** (baris `4860–4960`), dan **Peningkatan Foto HD / Bilateral Unsharp Mask** (baris `4965–5035`).

* **Baris `5112–5305`**: Strip pratinjau langsung 152 font (`renderFontLivePreviewStrip`), pencarian & filter kategori font, navigasi responsif HP, tombol bandingkan referensi asli, dan dukungan sentuh (touch gestures).

## 3. (SELESAI) Pisahkan Base64 ke `assets-data.js`

Jika diminta melakukan refactoring atau sebelum menambah fitur besar, Claude Code dapat memisahkan baris `1338–1400` (`SAMPLE_PHOTOS`, `CLEAN_PHOTOS`, `REF_THUMBS`) ke dalam file `assets-data.js` lalu memuatnya dengan `<script src="assets-data.js"></script>` tepat sebelum `<script>` utama di `index.html`. Dengan begitu ukuran `index.html` turun dari **3,1 MB** menjadi **\~300 KB** murni kode HTML/CSS/JS yang sangat ringan diedit.