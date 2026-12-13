# Cravto Studio

Studio desain grafis di browser: template, teks, foto, multi-halaman, dan pewarnaan foto otomatis dari foto referensi.

## Menjalankan

```bash
npm install
npm run dev
```

Buka http://localhost:5173.

## Fitur

- Kanvas multi-halaman: snapping, grup, crop, frame, gambar bebas, Magic Resize, undo/redo.
- Color Match: samakan warna foto dengan foto referensi, foto lain di kanvas, atau preset mood. Pemrosesan berjalan di perangkat sendiri.
- 12 template awal, template sendiri, dan Brand Kit.
- Export PNG (bisa transparan), JPG, PDF multi-halaman, dan file proyek `.cravto.json`.
- Editor Video di `/video` dan studio Story versi lama di `/classic`.

Proyek dan foto tersimpan di browser ini saja. Simpan file `.cravto.json` sebagai cadangan sebelum menghapus data browser atau pindah perangkat. Font Google dimuat dari internet.

## Deploy

Vercel membaca `vercel.json`: `npm ci`, `npm run build`, lalu menyajikan `dist/`. Push ke `main` otomatis ter-deploy.
