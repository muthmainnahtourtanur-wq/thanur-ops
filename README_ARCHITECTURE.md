# Tanur Manifest & Departure Ops — Struktur Modular & Database

## Struktur Folder
- `index.html` & `dist/index.html`: Aplikasi produksi siap deploy ke Cloudflare Pages (`tanur-ops.pages.dev`).
- `database/schema.sql`: Skema 11 tabel relasional PostgreSQL / Cloudflare D1.
- `database/initial_backup.json`: Snapshot data kloter & master database terbaru.
- `src/modules/`: Struktur modul pengembangan terpisah (Manifest, Grup Bus, Roomlist, Absensi, Barang, QR Scanner, Scan & Review, SISKOPATUH, Master DB).
