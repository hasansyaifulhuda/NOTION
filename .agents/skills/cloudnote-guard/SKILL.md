---
name: cloudnote-guard
description: >
  Aturan permanen rekayasa untuk seluruh sesi AI di repositori CLOUDNOTE: sinkronisasi AI prompt, batas ukuran komponen, efisiensi kuota Vercel/Supabase dengan Edge HTTP cache + Dexie IndexedDB, dan pembaruan STATE.md. Wajib dipatuhi di setiap sesi coding.
---

# CLOUDNOTE Guard (Aturan Permanen Proyek)

Setiap sesi coding atau refactoring di repositori CLOUDNOTE wajib mematuhi 4 aturan berikut tanpa pengecualian:

1. **Sinkronisasi Wajib `CLOUDNOTE_AI_PROMPT.txt` & `src/lib/aiPrompt.ts`:**
   - Setiap kali ada perubahan pada skema data (`src/types/workspace.ts`, `supabase/schema.sql`), parser Markdown (`src/lib/blocks.ts`, `src/lib/aiBatchParser.ts`), katalog blok (`src/components/editor/BlockCatalog.ts`), komponen editor (`src/components/editor/*`), atau API routes (`src/app/api/**`), **WAJIB** memperbarui `CLOUDNOTE_AI_PROMPT.txt` dan menyinkronkannya ke `src/lib/aiPrompt.ts` pada sesi yang sama.
2. **Batas Modularitas Komponen (~300 Baris):**
   - Jaga ukuran file komponen UI (`src/components/**`) maksimal ~300 baris. Jika komponen tumbuh melewati ~300 baris atau mencampurkan dua tanggung jawab berbeda (state sync vs presentasi UI vs modal), pecah menjadi hook di `src/hooks/` atau sub-komponen terpisah.
3. **Efisiensi Kuota Vercel Serverless & Supabase:**
   - Prioritaskan client-side IndexedDB (`Dexie` di `src/lib/storage/dexie.ts`), HTTP `Cache-Control` / ISR untuk akses baca publik, serta hindari fan-out query per halaman atau duplikasi payload di `localStorage`.
4. **Pembaruan `STATE.md` di Akhir Sesi (Maksimal 25 Baris):**
   - Sebelum mengakhiri sesi, tulis/perbarui `STATE.md` di root proyek maksimal **25 baris**, berisi:
     - Bug/masalah yang ditemukan atau diperbaiki
     - Daftar file yang diubah
     - Tepat 3 langkah prioritas berikutnya.
