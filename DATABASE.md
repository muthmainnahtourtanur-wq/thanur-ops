# Database terintegrasi Tanur Ops

Database produksi: `tanur-ops-db` (Cloudflare D1), binding `DB`.

```mermaid
erDiagram
  workspaces ||--o{ users : memiliki
  workspaces ||--o{ departures : memiliki
  departures ||--o{ jamaah : manifest
  departures ||--o{ bus_groups : bus
  departures ||--o{ rooms : hotel
  jamaah ||--|| attendance : absensi
  jamaah ||--|| pilgrim_documents : dokumen
  jamaah ||--o{ baggage_items : bagasi
  baggage_items ||--o{ baggage_events : riwayat
  bus_groups ||--o{ bus_members : anggota
  jamaah ||--o{ bus_members : ikut
  rooms ||--o{ room_members : penghuni
  jamaah ||--o{ room_members : menginap
  departures ||--o{ scan_events : pemindaian
  departures ||--o{ archive_files : arsip
  workspaces ||--o{ state_revisions : snapshot
  state_revisions ||--o{ revision_chunks : isi
```

Semua relasi bisnis dibatasi workspace dan kloter. Identitas jamaah yang sama pada manifest menjadi acuan bus, kamar, absensi, dokumen, dan bagasi. Database menolak referensi jamaah yang tidak ada, dua bus per jamaah dalam kloter, serta dua kamar per jamaah di kota yang sama. API memeriksa kapasitas kamar sebelum transaksi.

Kolom `data_json` menyimpan atribut tiap entitas agar kolom lama/tambahan tidak hilang. Kolom SQL nama, paspor, tanggal berangkat, peran, status hadir, dan kapasitas diproyeksikan dari atribut entitas. Ini bukan satu blob state sebagai sumber operasional: respons state disusun dari tabel-tabel relasional. `workspaces.root_json` hanya berisi pengaturan aplikasi dan atribut tingkat workspace.

## Penyimpanan dan konflik

Endpoint kompatibilitas `GET /api/state?room=...` menyusun data dari tabel dalam satu pembacaan transaksi, dengan `revision`. POST memerlukan `baseRevision`. Snapshot revisi baru, penggantian baris relasional, dan kenaikan versi berada dalam satu transaksi D1. Revisi unik menjadi pengunci konflik: penulisan bersamaan dari versi sama hanya mengizinkan satu berhasil; lainnya HTTP 409. Klien lama tanpa versi mendapat HTTP 428 dan tidak bisa menimpa data.

Tahap pertama ini masih mengirim satu perubahan snapshot kompatibilitas dari UI; setiap simpan membangun ulang baris workspace secara atomik. Ini memberi konsistensi tabel dan penolakan kehilangan pembaruan, tetapi belum menggabungkan edit berbeda dari dua perangkat. API CRUD per entitas dapat ditambahkan kemudian untuk volume lebih besar.

Polling tidak mengganti draf yang belum tersimpan, input fokus, atau modal terbuka. Saat konflik, unduh draf lokal lalu pilih Muat Data Terbaru. Tidak ada pengunggahan data contoh otomatis ke database kosong. Data browser adalah cache/draf; D1 adalah sumber bersama.

## Migrasi dan pemulihan

1. `npm ci`, `npm run build`, `npm run db:remote`.
2. Jeda penulisan produksi dengan `D1_READY="false"`, lalu deploy.
3. Ekspor tiap `state:<room>` dari KV ke file privat. KV tetap disimpan sebagai backup, bukan sumber untuk penulisan aplikasi baru.
4. Jalankan `node scripts/import-legacy.js backup.json room output.sql`, lalu `wrangler d1 execute DB --remote --file output.sql`.
5. Import hanya menambah workspace yang belum ada. Import ulang berhenti karena primary key; tidak menimpa workspace aktif.
6. Setelah cek jumlah baris dan roundtrip, set `D1_READY="true"`, deploy, lalu cocokkan GET D1 dengan backup.

Snapshot disimpan di `state_revisions` dan `revision_chunks`: 30 revisi terakhir dan revisi pertama migrasi dipertahankan. Untuk memperoleh snapshot, ambil semua `revision_chunks.data` untuk workspace/revisi yang dipilih, urutkan `position`, lalu gabungkan dan parse JSON. Pemulihan lewat POST harus menggunakan revisi server terkini agar tetap menghasilkan snapshot baru. Ekspor D1 sebelum perubahan skema besar.

Batas payload tahap ini 1,8 MB; lampiran base64 masih dipertahankan tanpa transformasi. Lampiran lebih besar perlu dipindahkan ke object storage dengan metadata/relasi tetap di D1 sebelum batas tersebut dinaikkan.

## Batas keamanan yang masih ada

Migrasi database ini tidak mengganti login browser lama dengan autentikasi server. Tabel user memelihara profil/hash legacy untuk kompatibilitas; API belum membatasi akses berdasarkan sesi dan peran server. `room` adalah pemisah data, bukan kontrol akses. Pemeriksaan Origin bukan autentikasi. Jangan menganggap migrasi D1 sebagai penyelesaian perlindungan data identitas atau audit pelaku terautentikasi. Session lokal dan token endpoint tidak disinkronkan ke perangkat lain.

## Verifikasi

`npm test` mencakup roundtrip seluruh entitas, dokumen/lampiran, snapshot, isolasi workspace, foreign key, validasi kapasitas, transaksi gagal, penulisan serentak, dan draf browser saat polling/simpan. Pengujian HTTP dilakukan pada D1 lokal; tidak menulis data uji ke database produksi. Data cloud produksi dicocokkan penuh dengan backup KV setelah migrasi; jumlah entitas dan foreign key diperiksa. Klien juga diverifikasi pada browser produksi.
