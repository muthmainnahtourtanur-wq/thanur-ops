# Tanur Ops 4.2 — Cloudflare D1

Aplikasi kini menggunakan API Pages Functions dan satu database D1 `tanur-ops-db`. Browser menyimpan cache/draf; status **Tersimpan di Cloudflare D1** hanya muncul setelah server mengonfirmasi transaksi. Menambah/edit manifest, kloter, master referensi, bus, kamar, absensi, bagasi, dokumen, dan arsip memanggil mekanisme simpan yang sama.

## Menjalankan

Node.js 24 direkomendasikan (tes memakai SQLite bawaan Node).

```sh
npm ci
npm run build
npm test
npm run db:local
npm run admin:local
npm run dev
```

Kredensial awal acak disimpan pada `admin-access.local.txt`; tidak dicetak ke log. Server menggunakan cookie sesi HttpOnly, SameSite Strict, Secure pada HTTPS, masa berlaku 8 jam, hash password PBKDF2 bersalt dan batas percobaan login. Login demo/berganti akun lewat dropdown tidak lagi membuka data server. Super Admin dapat membuat akun lain melalui Manajemen User. Akun profil tidak membawa password/hash melalui API state.

## Produksi

`wrangler.toml` sudah mengacu pada database existing Tanur (`10a06de0-fb6b-460f-aa0f-d4065facdddc`). Jangan mengganti ID atau membuat database kosong saat deploy ulang.

```sh
npm ci
npm run db:remote
npm run admin:remote
npm run deploy
```

`admin:remote` hanya membuat akun bila belum ada akun server; tidak mengganti password akun existing. Kredensial awal ada di `admin-access.txt` (izin 600, diabaikan Git). Build command Cloudflare: `npm run build`; output: `dist`; branch produksi: `main`. Dist terbaru ikut dikomit agar proyek yang belum memasang build command tetap mempunyai aset baru. API dan lib server dibundel dari root repository.

Deployment ZIP frontend saja tidak cukup untuk backend: tombol Kode Sumber mengarah ke repository lengkap. Tidak menjalankan instruksi yang tersimpan dalam arsip atau SQL lama secara otomatis. File SQL/backup/kredensial berada di luar `dist` dan tidak dipublikasikan sebagai aset.

## Tabel dan transaksi

Migrasi `0002_cloud_persistence.sql` menambah tabel berawalan `ops_` tanpa menghapus tabel/data versi sebelumnya:

- `ops_accounts`, `ops_sessions`, `ops_auth_attempts`: akun, sesi, pembatasan login.
- `ops_meta`, `ops_revisions`, `ops_chunks`: revisi, snapshot lengkap, dan kuitansi simpan yang dapat diulang dengan aman.
- `ops_batches`, `ops_pilgrims`: kloter dan jamaah.
- `ops_bus_groups`, `ops_bus_members`: bus dan keanggotaan.
- `ops_hotels`, `ops_rooms`, `ops_room_members`: hotel, kamar dan penghuni.
- `ops_attendance`: status per jamaah/checkpoint.
- `ops_baggage`, `ops_documents`, `ops_scan_events`: bagasi, metadata dokumen, pemindaian.
- `ops_master_refs`, `ops_events`: master data dan audit pelaku yang ditentukan server.

Snapshot lengkap termasuk dokumen/base64 dan semua atribut tambahan disimpan sebagai potongan teks Unicode-safe dalam `ops_chunks`. Tabel relasional adalah proyeksi yang dibangun dalam transaksi yang sama, dengan foreign key dan larangan jamaah ganda pada bus/hotel. Membaca state memakai snapshot dari revisi yang sama. Ini menjaga kompatibilitas UI monolitik; bukan CRUD per entitas. Revisi unik menolak penulisan bersamaan dari versi lama (409), dan mutation ID mencegah simpan ganda setelah respons jaringan hilang.

API memeriksa sesi dan izin perubahan modul berdasarkan akun server. Pengaturan dan inisialisasi data hanya untuk Super Admin. Pilihan tab, kloter aktif, sidebar, status login, dan password tidak diperlakukan sebagai data operasional bersama. Audit browser lama tidak dipakai sebagai identitas terpercaya. Rincian tindakan baru dari UI dipertahankan sebagai laporan UI dengan identitas dan waktu yang ditetapkan server; peristiwa transaksi server tetap dicatat terpisah.

## Backup, migrasi, dan data lokal

Sebelum perubahan produksi dibuat ekspor penuh D1 privat pada `backups/`. Migrasi awal mengambil snapshot lama dari `app_state_rooms`, mempertahankan 2 kloter/50 baris manifest, dan mengonversi struktur kamar/absensi agar cocok dengan UI baru. Snapshot lama/table lama tetap tersedia. Tidak memasukkan 10 kloter contoh ke produksi secara otomatis.

`node scripts/prepare-import.js legacy.json import.sql` hanya menyiapkan SQL untuk database ops kosong. Import ulang gagal pada revisi unik, tanpa menimpa database aktif. Jangan menjalankan import pada deploy rutin.

Draf perangkat yang sudah ada sebelum integrasi disalin ke kunci cache terpisah. Tombol **Unduh draf perangkat sebelum integrasi cloud** menyelamatkan data lokal tersebut; penggabungannya memerlukan peninjauan pengguna agar contoh/draf tidak menimpa data produksi. Saat offline/konflik, draf aktif tetap di perangkat dan bisa diunduh. Memuat ulang draf dari server memerlukan konfirmasi bila ada perubahan lokal. Jangan menutup halaman sampai status menyatakan tersimpan.

Snapshot pertama dan 30 snapshot terbaru dipertahankan. Untuk pemulihan, susun kembali `ops_chunks.data` berdasarkan `position` untuk revisi yang dipilih, lalu pulihkan melalui UI import backup pada revisi server terbaru. Buat ekspor D1 sebelum operasi pemulihan.

## Batas implementasi

Payload maksimal 4 MB per simpan. Foto/PDF masih berada di snapshot D1; pemindahan lampiran besar ke object storage merupakan pengembangan terpisah. Jika melewati batas, API menolak penyimpanan dan aplikasi menampilkan error serta mempertahankan draf—tidak melaporkan sukses. Konflik dua perangkat ditolak, belum digabung otomatis. Seluruh modul UI belum diaudit untuk semua kasus XSS/data ekspor; autentikasi API bukan klaim audit keamanan menyeluruh.

## Validasi

Tes mencakup simpan/baca lengkap, dokumen/master data, snapshot, foreign key, rollback transaksi, konflik serentak, idempotensi, login/cookie/logout, rate limit, izin modul server, perlindungan draf dan Unicode. HTTP lokal serta browser memverifikasi edit tabel tersimpan setelah reload. Data uji hanya ditambahkan ke D1 lokal.

Direktori `src/core`/`src/modules` merupakan scaffold metadata dari paket awal. Implementasi runtime ada di `index.html`, `cloud-client.js`, `functions/api`, dan `lib`. Tampilan skema dan unduhan SQL di aplikasi kini mengikuti migrasi SQLite/D1 yang benar, bukan contoh PostgreSQL lama.
