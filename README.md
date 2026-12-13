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
- Seamless Carousel: satu kanvas panjang 2-20 slide, pratinjau geser di bingkai ponsel, dan potongan otomatis saat export.
- CopyCat Grade: samakan warna foto dengan referensi atau mood, slider lengkap, film stock, grain, halation, bloom, export `.cube`. Berjalan di GPU perangkat sendiri.
- Automate: Auto-Mood, Text Behind Subject, Smart Cascade Resize, Batch Auto-Fill dari CSV, dan Rapikan instan.
- 14 template awal, template sendiri, dan Brand Kit.
- Export PNG, JPG, ZIP per slide, PDF vektor, PPTX yang bisa disunting di Canva, dan file proyek `.cravto.json`.
- Cravto Video di `/video` dan studio Story versi lama di `/classic`.

Proyek dan foto tersimpan di browser ini saja. Simpan file `.cravto.json` sebagai cadangan sebelum menghapus data browser atau pindah perangkat. Font Google dimuat dari internet.

## Deploy

Vercel membaca `vercel.json`: `npm ci`, `npm run build`, lalu menyajikan `dist/`. Push ke `main` otomatis ter-deploy.

### Sambungan langsung ke Canva (opsional)

Tanpa konfigurasi, Export > Canva menghasilkan `.pptx` untuk diimpor manual di Canva. Untuk tombol "Kirim langsung":

1. Buat integrasi di https://www.canva.com/developers/integrations dengan scope `design:content:write` dan redirect URL `https://<domain>/canva-callback`.
2. Isi `CANVA_CLIENT_ID`, `CANVA_REDIRECT_URI`, dan `CANVA_CLIENT_SECRET` di Environment Variables Vercel (contoh: `.env.example`), lalu deploy ulang.

File lebih dari 4,4 MB tetap harus diimpor manual (batas Vercel Function).
