# Catatan progres

Serah terima antara Claude Code, Codex, dan Antigravity. Terakhir diperbarui: 2026-12-15, Claude Code.

## Aturan serah terima

- **Sebelum mulai**: tulis tugasnya di "Sedang dikerjakan" beserta alat, branch, dan langkahnya. Kuota bisa habis di tengah jalan, jadi jangan menunggu selesai.
- **Setiap satu langkah selesai**: centang langkahnya dan tulis apa yang berikutnya.
- **Sesudah selesai**: pindahkan ke "Riwayat" dalam satu baris, lalu perbarui "Keadaan sekarang" dan tanggal di atas.
- Catat hanya yang tidak terlihat dari kode atau git: alasan, keputusan, jalan buntu, dan yang belum diuji. Hapus yang sudah tidak berlaku.
- Satu alat pada satu waktu di folder yang sama. Bila ada perubahan yang belum di-commit, itu pekerjaan alat sebelumnya: baca `git diff` dan lanjutkan, jangan dibuang.
- Repo ini publik. Jangan menulis data pribadi, rahasia, atau isi `.env`.

## Keadaan sekarang

- Live di https://sne-studio-cyan.vercel.app, sama dengan `main` pada `998a06b`. 50 tes, lint, dan build lolos.
- Isi utama: editor multi-halaman, 25 template (10 carousel Instagram), tipografi ala Phonto, Foto Pro, CopyCat Grade, Look Film, hapus background, dan ekspor PNG, PDF, PPTX, serta Canva.

## Sedang dikerjakan

Tidak ada. Dua PR berstatus draf menunggu keputusan pengguna:

| PR | Isi | Yang belum |
| --- | --- | --- |
| #6 `fix/mobile-editor-view` | Editor di HP: panel tertutup dulu, panorama dipaskan ke slide pertama | Dicek di layar HP |
| #7 `feat/cloud-sync` | Simpan proyek dan foto ke akun (Neon); template masuk sebagai halaman baru | Dicoba dengan Neon sungguhan. Pengguna perlu menyiapkan Neon dan dua variabel di Vercel; langkahnya ada di isi PR |

Keduanya bisa digabung tanpa konflik per 2026-12-15.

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

- `onnx-community/BiRefNet_lite-ONNX` selalu gagal di browser: `Split` dan `Concat` melebihi batas buffer WebGPU, lalu memori habis. Menaikkan `transformers.js` ke 4.3.2 atau memindahkan `Split` ke CPU tidak menolong. Yang dipakai sekarang: `wonfy/BiRefNet_lite-ONNX-webgpu`.
- Data latih BiRefNet (DIS5K) punya syarat pemakaian komersial sendiri. Periksa sebelum Cravto dijual.

## Lingkungan

- Windows. Bila git menolak dengan "dubious ownership", pakai `git -c safe.directory="*" <perintah>`. Perintah `gh` juga terkena; jalankan dari luar folder repo dengan `-R adamsuvi7/sne-studio`.
- Commit memakai awalan `feat:` atau `fix:`. Satu PR per pekerjaan, dari branch ke `main`.

## Riwayat

- 2026-12-15: berkas serah terima (`AGENTS.md`, catatan ini) untuk Codex dan Antigravity.
- 2026-12-15, PR #8: Look Film (20 look film dan tayangan ala reel).
- 2026-12-14, PR #5: model utama hapus background berjalan di WebGPU.
- 2026-12-14, PR #4: 10 template Instagram, tipografi, Foto Pro, 39 mood, kuas rapikan tepi.
- 2026-12-13, PR #1 sampai #3: pembangunan ulang menjadi Cravto Studio, Seamless Carousel, Smart Frame.
