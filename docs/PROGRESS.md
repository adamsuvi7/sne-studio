# Catatan progres

Serah terima antara Claude Code, Codex, dan Antigravity. Terakhir diperbarui: 2026-12-25, Claude Code.

## Aturan serah terima

- **Sebelum mulai**: tulis tugasnya di "Sedang dikerjakan" beserta alat, branch, dan langkahnya. Kuota bisa habis di tengah jalan, jadi jangan menunggu selesai.
- **Setiap satu langkah selesai**: centang langkahnya dan tulis apa yang berikutnya.
- **Sesudah selesai**: pindahkan ke "Riwayat" dalam satu baris, lalu perbarui "Keadaan sekarang" dan tanggal di atas.
- Catat hanya yang tidak terlihat dari kode atau git: alasan, keputusan, jalan buntu, dan yang belum diuji. Hapus yang sudah tidak berlaku.
- Satu alat pada satu waktu di folder yang sama. Bila ada perubahan yang belum di-commit, itu pekerjaan alat sebelumnya: baca `git diff` dan lanjutkan, jangan dibuang.
- Repo ini publik. Jangan menulis data pribadi, rahasia, atau isi `.env`.

## Keadaan sekarang

- Live di https://sne-studio-cyan.vercel.app, sama dengan `main` pada `0d79b9d` (PR #10). 60 tes, lint, dan build lolos.
- Isi utama: editor multi-halaman, 25 template, Foto Pro dan hapus objek, CopyCat Grade, Look Film, Cravto 3D (`/motion`), Cravto Video dengan penyuntingan berdasarkan referensi, dan server MCP lokal (25 alat).
- Server MCP terdaftar di Claude Code, Codex, dan Antigravity di komputer pengguna, dan berjalan dari folder ini.

## Sedang dikerjakan

PR dari `feat/motion-soft-light`, menunggu keputusan pengguna untuk merge (Claude Code). Berasal dari pembuatan dua video 9:16 berdurasi 1 menit lewat MCP (3D, lalu teks, musik, dan ekspor); 61 tes, lint, dan build lolos:

- `src/motion/text3d.ts`: huruf yang garisnya memotong diri sendiri (W di Plus Jakarta Sans) tidak lagi rusak.
- `src/motion/engine.ts`: lantai polos mengikuti kamera, jadi adegan boleh berpindah jauh.
- `src/motion/scene.ts` dan `engine.ts`: cahaya langit (`sky`) dan lampu lebar (`soft`) memberi bayangan lembut, lampu bisa berlaku per adegan (`from`, `to`), dan bentuk putar baru (`lathe`). Peta bayangan digambar ulang untuk setiap potret, jadi render lebih lama; batas objek dan kunci gerak ikut dinaikkan.
- `src/mcp/video.ts`: `video_view` memakai decoder ekspor. Lewat elemen `<video>`, pratinjaunya kadang menampilkan bingkai lama; hasil ekspornya sejak awal benar.
- `src/mcp/bridge.ts`: dua jendela dari halaman yang sama tidak lagi berebut perintah (adegan masuk ke satu jendela, pratinjau dijawab jendela lain). Yang terbaru dipakai. Sudah dicoba dengan dua tab.

Dua PR draf juga menunggu keputusan pengguna:

| PR | Isi | Yang belum |
| --- | --- | --- |
| #6 `fix/mobile-editor-view` | Editor di HP | Isinya sudah masuk lewat PR #10. Tinggal ditutup |
| #7 `feat/cloud-sync` | Simpan proyek dan foto ke akun (Neon); template masuk sebagai halaman baru | Digabung dengan `main` terbaru dan dicoba dengan Neon sungguhan. Pengguna perlu menyiapkan Neon dan dua variabel di Vercel; langkahnya ada di isi PR |

## Belum dikerjakan atau belum diuji

- Bila komputer tidur saat ekspor 3D, pekerjaannya gagal dan perintah berikutnya ikut mengantre di belakangnya. Tutup jendela Cravto, lalu ulangi. Untuk video panjang, ekspor per potongan (`from`, `to`) lebih aman.
- Seluruh editor dan halaman 3D belum dites di HP sungguhan.
- MCP dari percakapan sungguhan baru dicoba di Claude Code, sebagian (panduan, ekspor 3D, tunggu pekerjaan); alat lainnya, Codex, dan Antigravity baru lewat klien uji.
- Belum diuji: video referensi asli (baru video buatan), model GLB, dan kuas hapus objek dengan tangan.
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

- 2026-12-24, PR #10: MCP, Cravto 3D, video berdasarkan referensi, hapus objek, dan perbaikan editor di HP.
- 2026-12-16, Codex: validasi lokal PR #6 pada empat viewport, perbaiki panel yang terbawa antarproyek; 50 tes/build/lint berkas perubahan lolos, tiga kesalahan lint baseline dicatat, tanpa commit/push/merge.
- 2026-12-15: berkas serah terima (`AGENTS.md`, catatan ini) untuk Codex dan Antigravity.
- 2026-12-15, PR #8: Look Film (20 look film dan tayangan ala reel).
- 2026-12-14, PR #5: model utama hapus background berjalan di WebGPU.
- 2026-12-14, PR #4: 10 template Instagram, tipografi, Foto Pro, 39 mood, kuas rapikan tepi.
- 2026-12-13, PR #1 sampai #3: pembangunan ulang menjadi Cravto Studio, Seamless Carousel, Smart Frame.
