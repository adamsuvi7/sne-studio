# Cravto Studio: panduan kode

Editor desain grafis di browser (Vite, React 19, TypeScript, Zustand + Immer, Konva). Tanpa server: proyek dan foto tersimpan di IndexedDB browser.

## Perintah

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | server lokal |
| `npm run build` | cek TypeScript lalu build ke `dist/` |
| `npm run lint` / `npm test` | ESLint / Vitest |

Push ke `main` otomatis ter-deploy ke Vercel (`vercel.json`: `npm ci`, `npm run build`, `dist`).

## Peta `src/`

- `types.ts`: skema dokumen. `DesignDoc` berisi `Page`, `Page` berisi `DesignObject` (text, shape, line, icon, draw, image). Frame adalah objek image dengan `isFrame`. Grup cukup `groupId` yang sama.
- `stores/`: `documentStore` (dokumen + undo/redo), `uiStore` (seleksi, panel, zoom, modal), `assetStore` (foto, template, preset, Brand Kit), `actions.ts` (semua operasi edit), `projects.ts` (simpan otomatis, URL `#/p/<id>`).
- `engine/`: kanvas. `draw.ts` adalah satu-satunya renderer objek; editor, thumbnail, preview, dan export semua memakainya. `StageView.tsx` menangani pointer, seleksi, dan drop. `snapping.ts`, `resize.ts`, `crop.ts`, `textLayout.ts` berisi logika murni.
- `color/`: Color Match. `ColorGradingEngine.ts` (statistik Lab, Reinhard/tonal, LUT 33³), `grade.worker.ts` (piksel), `gradeClient.ts` (antrean + cache), `presets.ts` (mood).
- `export/`: `render.ts` (resolusi penuh), `pdf.ts`, `project.ts` (`.cravto.json`, impor divalidasi).
- `templates/`: `starter.ts` (12 template), `sizes.ts`.
- `components/`: tampilan. `styles.css`: token warna gelap/terang.

## Aturan yang mudah dilanggar

- Ubah dokumen hanya lewat `useDoc.edit(recipe, tag)`. Edit dengan tag sama dalam 900 ms menjadi satu langkah undo; tag berawalan `g:` (seret) digabung tanpa batas waktu.
- Tinggi teks dihitung ulang di `edit`; jangan diisi manual.
- Foto tidak pernah diubah: `originalSrc` tetap asli, hasil warna dihitung dari `colorGradeConfig`.
- Fitur gambar baru ditambahkan di `draw.ts`, bukan sebagai node Konva, supaya ikut ter-export.
- Jangan mengganti nama database IndexedDB (`cravto-studio`, `sne-studio`, `sne-video`): data pengguna akan hilang.

## Halaman lain

- `public/video.html`: Editor Video. `public/classic.html`: studio Story lama (hapus background, tajamkan HD, kloning referensi, 24 template lama). Keduanya JavaScript biasa dan tidak memakai `src/`. Panduannya: `docs/CLAUDE-classic.md`.
- Jangan membaca `public/assets-data.js` (base64, sekitar 2,8 MB).
