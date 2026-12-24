# Cravto Studio

Studio desain grafis di browser: template, teks, foto, multi-halaman, dan pewarnaan foto otomatis dari foto referensi.

## Menjalankan

```bash
npm install
npm run dev
```

Buka http://localhost:5173.

## Fitur

- Kanvas multi-halaman: snapping, penggaris, area aman, grup, crop, frame, gambar bebas, undo/redo.
- Seamless Carousel: satu kanvas panjang 2-20 slide, pratinjau geser di bingkai ponsel, dan potongan otomatis saat export. Tombol Auto-Slice Export ZIP menyimpan semua slide sebagai PNG dalam satu klik.
- Smart Frame: seret foto ke bingkai dan langsung terpasang; klik ganda untuk menggeser isinya, klik kanan untuk Detach Image.
- Tipografi: 1.600+ font Google, gaya per kata atau per huruf, 12 efek, 6 bentuk lengkung, huruf acak, tepi kasar, dan judul siap pakai.
- Foto Pro: hapus background dengan tepi rapi (bisa dirapikan dengan kuas), dan tujuh lensa yang memberi bokeh, ketajaman, serta warna ala kamera profesional.
- CopyCat Grade: samakan warna foto dengan referensi, 39 mood, kurva, HSL Mixer, Color Wheels, film stock, grain, halation, bloom, export `.cube`. Berjalan di GPU perangkat sendiri.
- Automate: Auto-Mood, Text Behind Subject, Smart Cascade Resize, Batch Auto-Fill dari CSV, dan Rapikan instan.
- 25 template awal (termasuk 10 carousel Instagram dan Editorial Story Carousel 13 slide 3:4), kartu antarmuka, stiker dan doodle, template sendiri, dan Brand Kit.
- Export PNG, JPG, ZIP per slide, PDF vektor, PPTX yang bisa disunting di Canva, dan file proyek `.cravto.json`.
- Cravto 3D di `/motion`: teks 3D, mockup HP dan laptop, foto melayang, model GLB, kamera dengan bokeh, musik, ekspor MP4.
- Cravto Video di `/video`: editor multi-trek dengan subtitle otomatis, kunci gerak, CopyCat Grade per klip, dan penyuntingan berdasarkan video referensi.
- Hapus objek dari foto dengan kuas.
- Bisa dikendalikan Claude Code, Codex, dan Antigravity lewat MCP.
- Studio Story versi lama di `/classic`.

Proyek dan foto tersimpan di browser ini saja. Simpan file `.cravto.json` sebagai cadangan sebelum menghapus data browser atau pindah perangkat. Font Google dan model pemotong subjek dimuat dari internet; fotonya sendiri diproses di perangkat. Foto contoh berlisensi CC0 dari StockSnap.

## Dikendalikan lewat Claude, Codex, atau Antigravity (MCP)

Butuh Node.js dan Chrome atau Edge di komputer yang sama.

```bash
npm install
npm run mcp:install
```

Tutup lalu buka lagi ketiga aplikasinya. Sesudah itu cukup minta dengan bahasa biasa, misalnya:

- "Pakai Cravto: hapus latar D:\Foto\produk.jpg, ganti krem, simpan 4:5."
- "Pakai Cravto: buat animasi 3D 9:16 enam detik, HP berputar dengan desain ini di layarnya."
- "Pakai Cravto: susun klip di D:\Klip mengikuti gaya D:\acuan.mp4."

Jendela Cravto terbuka sendiri dan pekerjaannya bisa dilanjutkan dengan tangan. Hasil tersimpan di folder `Cravto` pada folder pengguna. Proyeknya terpisah dari situs live; pindahkan lewat berkas `.cravto.json`. Mencabutnya: `node mcp/install.mjs --remove`.

## Deploy

Vercel membaca `vercel.json`: `npm ci`, `npm run build`, lalu menyajikan `dist/`. Push ke `main` otomatis ter-deploy.

### Sambungan langsung ke Canva (opsional)

Tanpa konfigurasi, Export > Canva menghasilkan `.pptx` untuk diimpor manual di Canva. Untuk tombol "Kirim langsung":

1. Buat integrasi di https://www.canva.com/developers/integrations dengan scope `design:content:write` dan redirect URL `https://<domain>/canva-callback`.
2. Isi `CANVA_CLIENT_ID`, `CANVA_REDIRECT_URI`, dan `CANVA_CLIENT_SECRET` di Environment Variables Vercel (contoh: `.env.example`), lalu deploy ulang.

File lebih dari 4,4 MB tetap harus diimpor manual (batas Vercel Function).
