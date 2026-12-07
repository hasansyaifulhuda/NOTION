# CLOUDNOTE Stage 1 Diagnostic & Security Audit Report

Scope: Performance, Sync Resilience, Security Isolation, Public Scalability, and AI Prompt Sync.
Ledger (`ponytail-debt`): No `shortcut:` or `ponytail:` debt markers found (`0 markers`).

---

## CRITICAL

### 1. Public Google Drive ACL on Private/PIN Pages
- **Location:** `src/lib/storage/gdrive.ts:567-593, 654-656`
- **Problem:** `uploadFileToGDrive(..., makePublic = true)` unconditionally calls `setDriveFilePublicReader()` (`role: "reader", type: "anyone"`), turning every image/attachment uploaded from `BlockEditor` into a globally public Drive URL (`lh3.googleusercontent.com/d/<id>`), even when the parent folder/page is `private` or `pin`.
- **Risk:** Anyone holding or guessing a Drive `fileId` bypasses CLOUDNOTE `private` and `pin` access controls.
- **Stage 2 Fix:** Only mark `anyone` reader on Drive files when the target page is `public`, or proxy private/PIN media through an authenticated/cookie-verified Next.js API route (`/api/media/[fileId]`).

### 2. In-Memory Serverless Rate Limiting Bypass
- **Location:** `src/lib/server/session.ts:27-30, 185-230`, `src/app/api/auth/login/route.ts:71-86`, `src/app/api/pages/pin/route.ts:351-366, 456-482`
- **Problem:** `globalStore.__cloudnoteLoginRl` lives in per-isolate Node.js `globalThis` memory. On Vercel Serverless Functions, parallel requests or cold isolates get an empty map, and header spoofing (`x-forwarded-for`) bypasses IP buckets.
- **Risk:** Attackers can brute-force 4-6 digit numeric PINs on `/api/pages/pin` or admin credentials on `/api/auth/login` across serverless instances.
- **Stage 2 Fix:** Move rate-limit counters to shared persistent storage (PostgreSQL rate-limit table/RPC via `pgcrypto` or Upstash Redis) keyed by normalized client IP (`x-real-ip` / Vercel edge IP) + target resource ID.

---

## HIGH

### 3. Monolithic Client Shell & Public Bundle Bloat
- **Location:** `src/app/page.tsx:1-5`, `src/components/WorkspaceShell.tsx` (2,949 lines), `src/components/editor/BlockEditor.tsx` (1,228 lines), `src/lib/blocks.ts` (1,740 lines)
- **Problem:** `HomePage` renders `<WorkspaceShell />` directly as a client shell (`/` First Load JS: **376 kB**), shipping admin mutation handlers, Drive OAuth backup code (`gdrive.ts`), visibility popovers, and editor dependencies to unauthenticated public readers.
- **Risk:** Slow mobile TTI/hydration and excess bandwidth on public reads.
- **Stage 2 Fix:** Split `WorkspaceShell.tsx` (actions, directory view, admin toolbar) and `PublicReaderView`, lazy-load admin/GDrive/history modules strictly after verified admin auth, and split `blocks.ts` into `markdownParser.ts`, `markdownSerializer.ts`, and `pageHierarchy.ts`.

### 4. Full-Workspace `localStorage` Serialization on Every Edit & Unmemoized Callbacks
- **Location:** `src/components/WorkspaceShell.tsx:1718-1755, 2705-2722` (+ 12 more `saveOfflinePagesSnapshot` call sites), `src/lib/storage/offlineCache.ts:10-21`, `src/components/editor/BlockEditor.tsx:1027`
- **Problem:** `handleSaveEditorContent` updates the entire `pages` state array and synchronously calls `JSON.stringify` over ALL hydrated pages into `localStorage` (`shanz_workspace_offline_pages_v1`) on every debounced edit. Inline closures (`onSelectPageById`, `onSaveHighlight`, `onNotify`) trigger full `BlockEditor` + `blocks.map(...)` re-renders.
- **Risk:** Main-thread typing lag on mobile and silent `QuotaExceededError` drops beyond ~5 MB (~100+ rich pages).
- **Stage 2 Fix:** Retire `localStorage` full-page snapshot for hydrated content in favor of Dexie (`db.pages` per-row puts already present) or summary-only fallback, and wrap `BlockRow` in `React.memo` with `useCallback` handlers.

### 5. Offline-Online Last-Write-Wins Race & Quota/Signal Fragility
- **Location:** `src/hooks/useCloudSync.ts:249-295, 343-388`, `src/lib/storage/dexie.ts:201-253`, `src/lib/storage/gdrive.ts:625-656`
- **Problem:** `mergeRemotePageSummaries` only checks `pendingDirtyIds` and `cachedMs === remoteMs`. Offline edits across two devices or delayed flushes silently overwrite newer server edits without `expected_updated_at` optimistic locking. In `gdrive.ts:654-656`, signal loss after multipart upload leaves orphaned private files in Drive with no retry/cleanup.
- **Risk:** Silent content loss during concurrent device edits; orphaned Drive assets on flaky mobile networks.
- **Stage 2 Fix:** Add optimistic concurrency check (`if_updated_at`) in `/api/pages` `update` returning HTTP `409` on conflict, and separate Drive upload vs permission step with idempotent retry.

### 6. Uncached Direct Guest Queries to Supabase on Every Visit
- **Location:** `src/lib/storage/supabase.ts:274-305, 311-366`, `src/app/page.tsx:1-5`, `next.config.ts:37-46`
- **Problem:** `next.config.ts` sets `Cache-Control: public, max-age=0, must-revalidate` on `/` while `page.tsx` does zero SSR/ISR caching. Every public guest triggers direct browser `anon` queries to `public.pages` for all public summaries and per-page content without CDN caching.
- **Risk:** High public traffic directly exhausts Supabase REST quota/egress and slows cold page loads.
- **Stage 2 Fix:** Introduce cacheable public read endpoint or Server Component ISR (`export const revalidate = 60` / `s-maxage=60, stale-while-revalidate=300` for `public` pages only) paired with client Dexie hydration.

---

## MEDIUM

### 7. Oversized Block Payload DoS & Sanitizer Edge Cases
- **Location:** `src/lib/sanitize.ts:308-634`, `src/app/api/pages/route.ts:92-94, 504`, `src/app/api/pages/pin/route.ts:403-420`
- **Problem:** `sanitizeEditorBlock` skips bounds checks on `table`/`ipTable` row/cell counts and `mikrotikWinbox` param lengths, and `sanitizeIncomingBlocks` bypasses `sanitizeTiptapDocument` when `Array.isArray(blocks)` (`route.ts:93`). Also `pin/route.ts:403-420` falls through to generic `"PIN salah"` if RPC throws non-PIN DB errors without `service_role`.
- **Stage 2 Fix:** Always normalize array payloads through `sanitizeEditorBlock`, enforce per-block array/string caps, and distinguish DB/RPC errors (`500`) from bad PINs (`401`) in `/api/pages/pin`.

### 8. Prompt Synchronization Status
- **Location:** `CLOUDNOTE_AI_PROMPT.txt`, `src/lib/aiPrompt.ts`, `src/lib/blocks.ts`, `src/components/editor/BlockCatalog.ts`
- **Result:** Synchronized `CLOUDNOTE_AI_PROMPT.txt` and `src/lib/aiPrompt.ts` to cover all 1,500+ Lucide icons, 9 palette hex codes, `.rsc` RouterOS CLI export rules, `[GAMBAR: ...]` interactive slot resolver, and explicit distinction between AI-parsed Markdown blocks vs UI-only manual editor blocks (`multiPlatformConfig`, `ipTable`, `diffComparison`, `diagnosticChecklist`, `labStep`, `toggle`, `video`, `driveAttachment`, `asciiArt`, `bookmark`, `backlinks`).
