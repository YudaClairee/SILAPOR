# Panduan Deploy Gratis SILAPOR (Render + Neon + Cloudflare R2)

Panduan ringkas untuk memindahkan SILAPOR dari VPS ke stack gratis tanpa mengubah object storage (Cloudflare R2) maupun domain (Cloudflare DNS).

## Arsitektur

- **App (Web + Inline Worker)**: Render Web Service (Free, Docker)
- **Database**: Neon PostgreSQL 16 (Free)
- **Object Storage**: Cloudflare R2 (bucket yang sudah ada)
- **Domain & HTTPS**: Cloudflare DNS (`CNAME` ke Render)

---

## 1. Siapkan Database di Neon & Pindahkan Data dari VPS

1. Buat proyek baru di [Neon](https://neon.tech) (pilih PostgreSQL 16, region terdekat mis. Singapore).
2. Salin **Direct connection string** (tanpa `-pooler`) untuk restore, dan **Pooled connection string** (atau direct) untuk `DATABASE_URL` aplikasi.
3. Di VPS lama, hentikan aplikasi sebentar lalu buat dump terbaru:

```bash
sudo systemctl stop silapor-web silapor-worker
sudo systemctl start silapor-backup.service
sudo ls -lh /var/backups/silapor
```

4. Restore file dump ke Neon (bisa dijalankan langsung dari VPS atau dari laptop setelah file `.dump` disalin):

```bash
pg_restore --no-owner --no-acl -d "<NEON_DIRECT_DATABASE_URL>" /var/backups/silapor/db-<timestamp>.dump
```

> Jika mulai dari database kosong (bukan migrasi dari VPS), cukup jalankan dari laptop:
> ```bash
> DATABASE_URL="<NEON_DIRECT_DATABASE_URL>" pnpm --filter @silapor/database run db:migrate
> DATABASE_URL="<NEON_DIRECT_DATABASE_URL>" pnpm --filter @silapor/database run db:seed
> ```

---

## 2. Deploy di Render (Free Tier)

1. Push repo ke GitHub.
2. Di dashboard [Render](https://render.com), pilih **New → Web Service** dan hubungkan repo ini.
3. Pengaturan service:
   - **Language / Runtime**: `Docker` (otomatis membaca `Dockerfile` di root repo)
   - **Instance Type**: `Free`
   - **Health Check Path**: `/api/health`
4. Isi **Environment Variables**:

| Key | Value |
| --- | --- |
| `DATABASE_URL` | Connection string PostgreSQL dari Neon |
| `STORAGE_ADAPTER` | `s3` |
| `STORAGE_ENDPOINT` | Endpoint Cloudflare R2 yang sudah dipakai di VPS |
| `STORAGE_REGION` | `auto` |
| `STORAGE_BUCKET` | Nama bucket R2 yang sudah ada |
| `STORAGE_ACCESS_KEY_ID` | Access Key R2 yang sudah ada |
| `STORAGE_SECRET_ACCESS_KEY` | Secret Access Key R2 yang sudah ada |
| `OPENROUTER_API_KEY` | API key OpenRouter (kosongkan jika ingin AI verify hold sementara) |
| `OPENROUTER_MODEL` | `google/gemini-2.5-flash` (atau model ZDR pilihan) |

> `HOST=0.0.0.0`, `NODE_ENV=production`, `ENABLE_INLINE_WORKER=true`, dan `WORKER_BEAT_FILE=/tmp/silapor-worker-beat.json` sudah diset default di `Dockerfile`. Render juga otomatis menyuntikkan `PORT`.

5. Klik **Create Web Service** dan tunggu build selesai. Verifikasi `https://<app>.onrender.com/api/health` mengembalikan `ok: true` untuk `database`, `storage`, `queue`, dan `worker`.

---

## 3. Arahkan Domain Cloudflare ke Render

1. Di Render service → **Settings → Custom Domains**, tambahkan domain/subdomain yang dipakai saat ini.
2. Di Cloudflare DNS:
   - Hapus/nonaktifkan routing Cloudflare Tunnel lama untuk subdomain tersebut.
   - Tambahkan record `CNAME` menuju `<app>.onrender.com` sesuai instruksi Render.
   - Jika tidak memakai Cloudflare Access, bisa pilih **DNS only** saat verifikasi sertifikat SSL pertama kali, lalu nyalakan kembali proxy (awan oranye) setelah sertifikat aktif.
3. Setelah domain baru berhasil dibuka dan data laporan + lampiran foto dari R2 tampil normal, VPS lama bisa dimatikan.

---

## Catatan Operasional

- **Cold start**: Render Free akan *sleep* setelah 15 menit tanpa trafik (~30–50 detik untuk bangun pada request pertama). Saat Render *sleep*, inline worker ikut berhenti sehingga Neon juga otomatis *suspend* dan hemat kuota compute.
- **Migrasi skema ke depan**: jalankan dari lokal sebelum/sesudah push:
  ```bash
  DATABASE_URL="<NEON_DIRECT_DATABASE_URL>" pnpm --filter @silapor/database run db:migrate
  ```
