# CLOUDNOTE State

- **Status:** PRODUCTION READY - MULTI-YEAR HARDENED (Tahap 1, 2A, 2B, 3, & 4 selesai).
- **Tahap 4 Selesai:**
  1. Cron Keepalive & Auto-Backup Drive (`GET/POST /api/cron/keepalive-backup` verifikasi `CRON_SECRET` constant-time, arsip penuh `.json.gz` mingguan privat di `_CLOUDNOTE_BACKUPS`, rotasi 12 backup terbaru, workflow `.github/workflows/supabase-keepalive.yml`).
  2. One-Click Drive Restore Admin (`/api/admin/drive-backups` & `/api/admin/drive-backups/[fileId]`, `BackupModal.tsx` tab Backup Otomatis Drive, tombol `Backup Sekarang`, akses cepat Home & menu halaman).
  3. Schema Migration & GC (`src/lib/schemaMigration.ts` `schemaVersion: 1`, migrasi Dexie/Supabase/restore, auto-purge Trash > 30 hari & pangkas `page_versions`/`version_history` maks 10/halaman).
  4. Rute Publik `/p/[slug]` (`src/app/p/[slug]/page.tsx` ISR 60s, OpenGraph/Twitter preview WhatsApp, `notFound()` untuk private/pin, tanpa bundle admin).
- **Catatan Deployment:** Set `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, dan `CLOUDNOTE_URL` di Vercel & GitHub Secrets.
