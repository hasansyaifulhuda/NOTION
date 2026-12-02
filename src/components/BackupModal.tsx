"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Download,
  FileDown,
  Upload,
  X,
} from "lucide-react";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  buildExportFilename,
  buildJsonBackup,
  buildMarkdownBackup,
  downloadTextFile,
  isGDriveConfigured,
  parseBackupSnapshot,
  requestGDriveAccessToken,
  uploadFileToGDrive,
} from "@/lib/storage/gdrive";
import type { WorkspacePage } from "@/types/workspace";

interface BackupModalProps {
  open: boolean;
  pages: WorkspacePage[];
  activePage: WorkspacePage | null;
  onEnsureFullPages?: () => Promise<WorkspacePage[]>;
  onRestorePages: (pages: WorkspacePage[]) => Promise<void>;
  onClose: () => void;
}

export function BackupModal({
  open,
  pages,
  activePage,
  onEnsureFullPages,
  onRestorePages,
  onClose,
}: BackupModalProps) {
  const [busy, setBusy] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useDialogFocus({
    open,
    containerRef: dialogRef,
    onClose,
    closeOnEscape: !busy,
  });

  useEffect(() => {
    if (!open) return;
    setStatusText(null);
    setErrorText(null);
  }, [open]);

  if (!open) return null;

  const gdriveReady = isGDriveConfigured();

  async function handleDriveBackup() {
    setBusy(true);
    setErrorText(null);
    setStatusText("Memuat seluruh konten halaman & meminta izin Google Drive...");
    try {
      const fullPages = onEnsureFullPages ? await onEnsureFullPages() : pages;
      const token = await requestGDriveAccessToken();
      const json = buildJsonBackup(fullPages, {
        scope: "workspace",
        rootTitle: "CLOUDNOTE Workspace",
      });
      const result = await uploadFileToGDrive(
        token,
        buildExportFilename("workspace"),
        "application/json",
        json
      );
      setStatusText(`Backup "${result.name}" berhasil diunggah ke Google Drive.`);
    } catch (error) {
      setStatusText(null);
      setErrorText(
        error instanceof Error ? error.message : "Gagal mengunggah backup ke Drive."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleLocalJsonDownload() {
    setBusy(true);
    setErrorText(null);
    try {
      const fullPages = onEnsureFullPages ? await onEnsureFullPages() : pages;
      const json = buildJsonBackup(fullPages, {
        scope: "workspace",
        rootTitle: "CLOUDNOTE Workspace",
      });
      downloadTextFile(
        buildExportFilename("workspace"),
        json,
        "application/json"
      );
      setStatusText(
        `File backup JSON (${fullPages.length} folder/halaman lengkap beserta section & blok) berhasil diunduh.`
      );
    } catch (error) {
      setStatusText(null);
      setErrorText(
        error instanceof Error ? error.message : "Gagal menyiapkan file backup JSON."
      );
    } finally {
      setBusy(false);
    }
  }

  function handleExportActiveMarkdown() {
    if (!activePage) return;
    const md = buildMarkdownBackup([activePage]);
    downloadTextFile(`${activePage.slug}.md`, md, "text/markdown");
    setErrorText(null);
    setStatusText(`Halaman "${activePage.title}" diekspor ke Markdown.`);
  }

  async function handleFileRestore(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setBusy(true);
    setErrorText(null);
    setStatusText("Membaca file backup...");
    try {
      const raw = await file.text();
      const restored = parseBackupSnapshot(raw);
      await onRestorePages(restored);
      setStatusText(
        `Berhasil memulihkan ${restored.length} halaman dari file backup.`
      );
    } catch (error) {
      setStatusText(null);
      setErrorText(
        error instanceof Error ? error.message : "Gagal memulihkan file JSON."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-modal-title"
        className="pb-safe max-h-[90dvh] w-full max-w-full overflow-y-auto rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5 shadow-lg sm:max-w-lg sm:rounded-[10px] sm:border sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="backup-modal-title"
              className="font-editorial text-xl font-medium text-[var(--text-primary)]"
            >
              Backup &amp; Ekspor Workspace
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Simpan arsip lengkap catatan ke Google Drive 5 TB atau unduh langsung di browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog backup"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            disabled={busy || !gdriveReady}
            onClick={() => void handleDriveBackup()}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[6px] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            <CloudUpload className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {gdriveReady
                ? "Backup Sekarang ke Google Drive 5 TB"
                : "Google Drive Belum Dikonfigurasi"}
            </span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleLocalJsonDownload()}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[6px] border border-[var(--border-control)] px-4 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Unduh Backup Lokal (.json)</span>
          </button>

          <button
            type="button"
            disabled={busy || !activePage}
            onClick={handleExportActiveMarkdown}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[6px] border border-[var(--border-control)] px-4 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            <FileDown className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {activePage
                ? `Ekspor Halaman Ini (.md): ${activePage.title}`
                : "Pilih halaman untuk ekspor Markdown"}
            </span>
          </button>

          <div className="border-t border-[var(--border-subtle)] pt-2.5">
            <input
              ref={fileInputRef}
              id="backup-restore-file-input"
              name="backup-restore-file"
              type="file"
              accept="application/json,.json"
              aria-label="Pilih file backup JSON untuk dipulihkan"
              onChange={(e) => void handleFileRestore(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[6px] border border-[var(--border-control)] px-4 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <Upload className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Pulihkan dari File (.json)</span>
            </button>
          </div>
        </div>

        {statusText && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{statusText}</span>
          </div>
        )}

        {errorText && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-[6px] border border-[var(--danger)] bg-[var(--danger-bg)] px-3 py-2.5 text-sm text-[var(--danger)]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{errorText}</span>
          </div>
        )}
      </div>
    </div>
  );
}
