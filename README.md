# Agent Scheduler

Agen penjadwalan produksi: membaca pesanan mendesak, menyusun dua opsi jadwal,
memverifikasi kapasitas dan material, lalu menunggu persetujuan manusia.

**Teknologi:** TypeScript, React, Vite, CSS, SQL (PostgreSQL / Supabase).

## Menjalankan di VS Code
Butuh Node.js 22 LTS.

    npm install
    npm run dev

Buka http://localhost:5173. Tanpa file `.env`, aplikasi berjalan dalam mode demo.

## Menghubungkan Supabase
1. Buat proyek di supabase.com.
2. SQL Editor, tempel isi `supabase/schema.sql`, klik Run (sekali saja, pada proyek kosong).
3. Authentication > Users > Add user (centang konfirmasi otomatis).
4. Matikan pendaftaran publik di pengaturan Authentication, karena semua akun bisa membaca data.
5. Jadikan akun Anda planner, lewat SQL Editor:

       update profiles set role = 'planner'
       where user_id = (select id from auth.users where email = 'email-anda@contoh.com');

6. Salin `.env.example` menjadi `.env`, isi Project URL dan anon/publishable key.
   Jangan pernah memakai service_role/secret key di aplikasi ini.
7. Jalankan ulang `npm run dev`.

## Unggah ke GitHub
Buat repository kosong di github.com, lalu di terminal VS Code:

    git init
    git add .
    git commit -m "Versi awal Agent Scheduler"
    git branch -M main
    git remote add origin https://github.com/USERNAME/agent-scheduler.git
    git push -u origin main

File `.env` sudah dikecualikan lewat `.gitignore`.

## Struktur
| Berkas | Isi |
|---|---|
| `src/lib/engine.ts` | Pemahaman pesanan, penjadwalan, verifikasi aturan |
| `src/lib/store.ts` | Akses Supabase dan mode demo |
| `src/pages/` | Cover, login, ruang kerja |
| `src/components/` | Partikel anti-gravitasi, papan jadwal |
| `supabase/schema.sql` | Tabel, keamanan (RLS), fungsi persetujuan |
| `tests/` | Uji mesin penjadwalan (`npm test`) |

## Batasan prototipe (Fase Validasi)
- Pemahaman pesanan berbasis aturan teks, belum memakai model AI.
- Belum terhubung ke MES/ERP atau sistem pengadaan. Perintah kerja dan permintaan
  pembelian disimpan di tabel `work_orders` dan `purchase_requests` (mode Supabase).
- Satu material kunci, 1 unit material per 1 unit produk.
- Hari jadwal dihitung dari `settings.plan_start`; progres produksi harian belum dicatat.
- Verifikasi server mencakup kapasitas, material, dan kelengkapan pesanan; tenggat
  diperiksa di aplikasi.
- Angka biaya (`COST` di `engine.ts`) hanyalah asumsi. Ganti dengan angka pabrik.


## Deploy ke GitHub Pages

Project ini sudah dikonfigurasi untuk repository `Agent_Scheduler`. Setelah push ke branch `main`, workflow **Deploy to GitHub Pages** akan menjalankan test, build, lalu menerbitkan folder `dist`.

Pastikan pengaturan repository: **Settings → Pages → Build and deployment → Source → GitHub Actions**. Setelah itu buka tab **Actions** dan tunggu workflow **Deploy to GitHub Pages** berstatus sukses.

URL website: https://rafaa788.github.io/Agent_Scheduler/
