# Catatan progres

Serah terima antara Claude Code, Codex, dan Antigravity. Terakhir diperbarui: 2026-12-24, Claude Code.

## Aturan serah terima

- **Sebelum mulai**: tulis tugasnya di "Sedang dikerjakan" beserta alat, branch, dan langkahnya. Kuota bisa habis di tengah jalan, jadi jangan menunggu selesai.
- **Setiap satu langkah selesai**: centang langkahnya dan tulis apa yang berikutnya.
- **Sesudah selesai**: pindahkan ke "Riwayat" dalam satu baris, lalu perbarui "Keadaan sekarang" dan tanggal di atas.
- Catat hanya yang tidak terlihat dari kode atau git: alasan, keputusan, jalan buntu, dan yang belum diuji. Hapus yang sudah tidak berlaku.
- Satu alat pada satu waktu di folder yang sama. Bila ada perubahan yang belum di-commit, itu pekerjaan alat sebelumnya: baca `git diff` dan lanjutkan, jangan dibuang.
- Repo ini publik. Jangan menulis data pribadi, rahasia, atau isi `.env`.

## Keadaan sekarang

- `origin/main` pada `760b73e` (PR #9, dokumentasi serah terima); kode aplikasi tetap seperti `998a06b`. Situs: https://sne-studio-cyan.vercel.app; deploy terbaru belum diverifikasi di sesi ini.
- Isi utama: editor multi-halaman, 25 template (10 carousel Instagram), tipografi ala Phonto, Foto Pro, CopyCat Grade, Look Film, hapus background, dan ekspor PNG, PDF, PPTX, serta Canva.
- Branch kerja: `feat/mcp-3d-video`. Isinya perubahan PR #6 ditambah reset panel setiap membuka proyek di HP (commit pertama), lalu MCP, Cravto 3D, dan video referensi (commit kedua).
- Validasi 2026-12-16: 50 tes dan build lolos; lint lima berkas kode yang diubah lolos. Tiga kesalahan lint lama di `FilmLookReel.tsx` sudah dibereskan 2026-12-24.

## Sedang dikerjakan

### MCP, Cravto 3D, dan video berdasarkan referensi (Claude Code, 2026-12-24)

Selesai dan diuji lokal. PR dibuka dari `feat/mcp-3d-video`, menunggu keputusan pengguna untuk merge. PR itu juga memuat perubahan editor HP di bawah. Rancangannya ada di `CLAUDE.md` bagian MCP.

- [x] Server MCP dan jembatan halaman, 25 alat
- [x] Alat desain dan foto, termasuk hapus objek (kuasnya di Foto Pro)
- [x] Halaman Cravto 3D dan ekspor MP4
- [x] Analisis video referensi, penyuntingan otomatis, kunci gerak, CopyCat Grade di video
- [x] Terdaftar di Claude Code, Codex, dan Antigravity di komputer pengguna
- [ ] Dicoba dari percakapan sungguhan di ketiga alat (aplikasinya perlu dibuka ulang dulu)

Sudah diuji: 60 tes, lint, dan build; semua template 3D dilihat; ekspor MP4 3D dan video; video referensi buatan (panjang potongan, larut, 120 BPM, dan kamera mendekat terbaca benar); dua proses MCP bersamaan berbagi proyek yang sama. Belum diuji: video referensi asli, model GLB, halaman 3D di HP, dan kuas hapus objek dengan tangan (mesinnya sudah diuji lewat MCP).

### Editor HP (Codex, selesai diuji lokal)

Tidak ada proses implementasi aktif. Validasi lokal editor HP selesai; perubahannya menjadi commit pertama di `feat/mcp-3d-video`.

Chrome lokal diuji pada 360×800, 390×844, 820×1180, dan 1280×900. Alur: buka Cerita Savana dari beranda, terapkan ulang dari panel Template, tekan Fit, buka panel lalu kembali ke beranda dan buat Instagram Post. Panel HP tertutup pada setiap pembukaan dan sesudah memilih template; desktop tetap mempertahankan panel. Slide pertama muat pada HP (zoom 23% di 360 px, 26% di 390 px); desktop tetap memuat seluruh panorama. Tidak ada luapan lebar dokumen pada alur tersebut. Ini pengujian viewport desktop, belum perangkat HP atau gestur sentuh.

Tambahan di luar PR #6: `openDoc` menutup panel pada layar sempit karena inisialisasi `uiStore` saja tidak menangani perpindahan antarproyek. PR #7 belum disentuh.

Dua PR berstatus draf:

| PR | Isi | Yang belum |
| --- | --- | --- |
| #6 `fix/mobile-editor-view` | Editor di HP: panel tertutup dulu, panorama dipaskan ke slide pertama | Sudah termasuk di PR `feat/mcp-3d-video`: tutup PR ini sesudah itu di-merge. Masih perlu HP sungguhan |
| #7 `feat/cloud-sync` | Simpan proyek dan foto ke akun (Neon); template masuk sebagai halaman baru | Dicoba dengan Neon sungguhan. Pengguna perlu menyiapkan Neon dan dua variabel di Vercel; langkahnya ada di isi PR |

Catatan sesi sebelumnya: keduanya bisa digabung tanpa konflik per 2026-12-15; belum diperiksa ulang setelah tambahan lokal `projects.ts`.

## Belum dikerjakan atau belum diuji

- Seluruh editor belum dites di HP sungguhan.
- Hapus background belum dibandingkan langsung dengan Canva, dan baru dites di GPU Intel.
- Berkas model hapus background versi lama (115 MB) tidak dibersihkan dari cache browser pengguna.
- Sesudah deploy, tab yang masih terbuka meminta berkas versi lama (404) sampai dimuat ulang.

## Keputusan pengguna

- Jangan commit, push, atau merge tanpa diminta. Merge ke `main` langsung men-deploy situs live.
- Template mengikuti tata letak, tipografi, dan elemen referensi semirip mungkin; pengguna menyesuaikan gayanya sendiri kemudian.
- Foto dan isi teks postingan orang lain tidak disalin. Pakai foto CC0 bernuansa sama dan tulis ulang teksnya.
- Alat berbayar (kredit AI, scraper) hanya dipakai bila diminta.

## Jalan buntu, jangan diulang

- Meniru warna video referensi dengan sebaran penuh (`samples`) membuat kulit dan langit pecah, karena adegannya campur aduk. Untuk video dipakai statistiknya saja (`gradeOf` di `src/video/kit.ts`).
- Chrome tanpa layar tidak meneruskan jendela kedua ke proses yang sudah jalan; mode uji memakai profil terpisah per halaman.
- `onnx-community/BiRefNet_lite-ONNX` selalu gagal di browser: `Split` dan `Concat` melebihi batas buffer WebGPU, lalu memori habis. Menaikkan `transformers.js` ke 4.3.2 atau memindahkan `Split` ke CPU tidak menolong. Yang dipakai sekarang: `wonfy/BiRefNet_lite-ONNX-webgpu`.
- Data latih BiRefNet (DIS5K) punya syarat pemakaian komersial sendiri. Periksa sebelum Cravto dijual.

## Lingkungan

- Windows. Bila git menolak dengan "dubious ownership", pakai `git -c safe.directory="*" <perintah>`. Perintah `gh` juga terkena; jalankan dari luar folder repo dengan `-R adamsuvi7/sne-studio`.
- Commit memakai awalan `feat:` atau `fix:`. Satu PR per pekerjaan, dari branch ke `main`.

## Riwayat

- 2026-12-16, Codex: validasi lokal PR #6 pada empat viewport, perbaiki panel yang terbawa antarproyek; 50 tes/build/lint berkas perubahan lolos, tiga kesalahan lint baseline dicatat, tanpa commit/push/merge.
- 2026-12-15: berkas serah terima (`AGENTS.md`, catatan ini) untuk Codex dan Antigravity.
- 2026-12-15, PR #8: Look Film (20 look film dan tayangan ala reel).
- 2026-12-14, PR #5: model utama hapus background berjalan di WebGPU.
- 2026-12-14, PR #4: 10 template Instagram, tipografi, Foto Pro, 39 mood, kuas rapikan tepi.
- 2026-12-13, PR #1 sampai #3: pembangunan ulang menjadi Cravto Studio, Seamless Carousel, Smart Frame.
