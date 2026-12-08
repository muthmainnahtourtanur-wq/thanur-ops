# Tanur Ops

Produksi: https://tanur-ops.pages.dev/

Aplikasi memakai satu database Cloudflare D1 `tanur-ops-db` dengan tabel terhubung. KV lama dipertahankan sebagai backup migrasi. Lihat [rancangan, relasi, migrasi, dan batas implementasi](DATABASE.md).

```sh
npm ci
npm test
npm run build
npm run db:local
npx wrangler pages dev dist
```

Untuk produksi, jalankan `npm run db:remote` sebelum `npm run deploy`. Proyek Pages: `tanur-ops`, branch `main`, build command `npm run build`, output `dist`. `dist` juga disertakan agar konfigurasi Git tanpa build command tetap dapat memublikasikan aset terbaru. Function berada di `functions/api/state.js` dan mengimpor adapter dari `lib/database.js`.

Konfigurasi database dan KV pada `wrangler.toml` mengacu ke resource akun Tanur yang telah dibuat; jangan mengganti ID dengan placeholder. Semua aset yang diubah harus disinkronkan melalui `npm run build` sebelum commit.

GET `/api/state?room=tanur-pusat-2026` mengembalikan JSON dengan `storage: "d1"` dan `revision`. Klien lama yang belum mengirim versi ditolak saat simpan; muat ulang aplikasi untuk memakai protokol terbaru.
