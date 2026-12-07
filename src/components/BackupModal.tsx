"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  DatabaseBackup,
  Download,
  FileDown,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  buildExportFilename,
  buildJsonBackup,
  buildMarkdownBackup,
  downloadTextFile,
  formatFileSize,
  parseBackupSnapshotFull,
} from "@/lib/storage/gdrive";
import type { DevicePreference, PageMark, WorkspacePage } from "@/types/workspace";

interface DriveBackupEntry {
  id: string;
  name: string;
  size: number;
  createdTime: string;
  modifiedTime: string;
}

interface BackupModalProps {
  open: boolean;
  pages: WorkspacePage[];
  activePage: WorkspacePage | null;
  onEnsureFullPages?: () => Promise<WorkspacePage[]>;
  onRestorePages: (
    pages: WorkspacePage[],
    pageMarks?: PageMark[],
    preferences?: DevicePreference[]
  ) => Promise<void>;
  onClose: () => void;
}

function formatBackupDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso || "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function BackupModal({
  open,
  pages,
  activePage,
  onEnsureFullPages,
  onRestorePages,
  onClose,
}: BackupModalProps) {
  const [tab, setTab] = useState<"drive" | "manual">("drive");
  const [busy, setBusy] = useState(false);
  const [loadingDriveList, setLoadingDriveList] = useState(false);
  const [driveBackups, setDriveBackups] = useState<DriveBackupEntry[]>([]);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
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

  const fetchDriveBackupList = useCallback(async () => {
    setLoadingDriveList(true);
    setErrorText(null);
    try {
      const res = await fetch("/api/admin/drive-backups", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as {
        backups?: DriveBackupEntry[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat daftar backup Drive.");
      }
      setDriveBackups(data.backups ?? []);
    } catch (error) {
      setErrorText(
        error instanceof Error
          ? error.message
          : "Gagal mengambil daftar backup Google Drive."
      );
    } finally {
      setLoadingDriveList(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setStatusText(null);
    setErrorText(null);
    setConfirmRestoreId(null);
    void fetchDriveBackupList();
  }, [open, fetchDriveBackupList]);

  if (!open) return null;

  async function handleServerDriveBackupNow() {
    setBusy(true);
    setErrorText(null);
    setStatusText("Menyusun snapshot penuh & mengunggah terkompresi (.json.gz) ke Drive...");
    try {
      const res = await fetch("/api/admin/drive-backups", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as {
        backup?: DriveBackupEntry;
        totalPages?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Gagal menjalankan backup otomatis ke Drive.");
      }
      setStatusText(
        `Backup "${data.backup?.name ?? "cloudnote-full-backup"}" (${data.totalPages ?? pages.length} item) tersimpan di _CLOUDNOTE_BACKUPS.`
      );
      await fetchDriveBackupList();
    } catch (error) {
      setStatusText(null);
      setErrorText(
        error instanceof Error ? error.message : "Gagal membuat backup ke Drive."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRestoreFromDrive(item: DriveBackupEntry) {
    setBusy(true);
    setErrorText(null);
    setConfirmRestoreId(null);
    setStatusText(`Mengunduh & mendekompresi "${item.name}"...`);
    try {
      const res = await fetch(
        `/api/admin/drive-backups/${encodeURIComponent(item.id)}`,
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        rawJson?: string;
        error?: string;
      };
      if (!res.ok || !data.rawJson) {
        throw new Error(data.error || "Gagal mengunduh file backup Drive.");
      }
      const parsed = parseBackupSnapshotFull(data.rawJson);
      setStatusText(`Memulihkan ${parsed.pages.length} item ke Database & Dexie...`);
      await onRestorePages(parsed.pages, parsed.pageMarks, parsed.preferences);
      setStatusText(
        `Restore selesai: ${parsed.pages.length} item berhasil dipulihkan dari "${item.name}".`
      );
    } catch (error) {
      setStatusText(null);
      setErrorText(
        error instanceof Error
          ? error.message
          : "Gagal memulihkan backup dari Google Drive."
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
        `File backup JSON (${fullPages.length} item lengkap) berhasil diunduh.`
      );
    } catch (error) {
      setStatusText(null);
      setErrorText(
        error instanceof Error ? error.message : "Gagal menyiapkan backup JSON."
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
    setStatusText("Memvalidasi struktur file backup...");
    try {
      const raw = await file.text();
      const parsed = parseBackupSnapshotFull(raw);
      await onRestorePages(parsed.pages, parsed.pageMarks, parsed.preferences);
      setStatusText(
        `Berhasil memulihkan ${parsed.pages.length} halaman dari file lokal.`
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
      className="print-hidden fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-modal-title"
        className="pb-safe flex max-h-[90dvh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] shadow-xl sm:max-w-xl sm:rounded-[12px] sm:border"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h2
              id="backup-modal-title"
              className="font-editorial text-lg font-semibold text-[var(--text-primary)] sm:text-xl"
            >
              Backup &amp; Restore Google Drive
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Arsip mingguan terkompresi (.json.gz) di _CLOUDNOTE_BACKUPS &amp; ekspor lokal.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Tutup dialog backup"
            className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-45"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Mode backup"
          className="flex border-b border-[var(--border-subtle)] px-5 pt-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "drive"}
            onClick={() => setTab("drive")}
            className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              tab === "drive"
                ? "border-[var(--accent)] text-[var(--accent)]"
                : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Backup Otomatis Google Drive
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "manual"}
            onClick={() => setTab("manual")}
            className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              tab === "manual"
                ? "border-[var(--accent)] text-[var(--accent)]"
                : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Ekspor &amp; Restore Manual
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {tab === "drive" ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleServerDriveBackupNow()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] bg-[var(--accent)] px-3.5 text-xs font-medium text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-55"
                >
                  <CloudUpload className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Backup Sekarang</span>
                </button>
                <button
                  type="button"
                  disabled={busy || loadingDriveList}
                  onClick={() => void fetchDriveBackupList()}
                  aria-label="Muat ulang daftar backup"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] border border-[var(--border-control)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loadingDriveList ? "animate-spin" : ""}`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Segarkan</span>
                </button>
              </div>

              {loadingDriveList && driveBackups.length === 0 ? (
                <div className="flex items-center gap-2 py-8 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
                  <span>Memeriksa folder _CLOUDNOTE_BACKUPS di Drive...</span>
                </div>
              ) : driveBackups.length === 0 ? (
                <div className="rounded-[8px] border border-dashed border-[var(--border-subtle)] px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
                  Belum ada arsip backup di _CLOUDNOTE_BACKUPS. Klik &ldquo;Backup Sekarang&rdquo;
                  untuk membuat arsip penuh pertama.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/40">
                  {driveBackups.map((item) => {
                    const isConfirming = confirmRestoreId === item.id;
                    return (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-code text-xs font-medium text-[var(--text-primary)]">
                            {item.name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                            {formatBackupDate(item.createdTime)} &middot;{" "}
                            {formatFileSize(item.size)}
                          </p>
                        </div>

                        {isConfirming ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRestoreFromDrive(item)}
                              className="min-h-[32px] rounded-[5px] bg-[var(--danger)] px-2.5 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-50"
                            >
                              Ya, Pulihkan
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmRestoreId(null)}
                              className="min-h-[32px] rounded-[5px] border border-[var(--border-control)] px-2 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmRestoreId(item.id)}
                            className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-[5px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50"
                          >
                            <DatabaseBackup className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>Import / Restore</span>
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleLocalJsonDownload()}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[6px] border border-[var(--border-control)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] sm:text-sm"
              >
                <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Unduh Backup Lokal (.json)</span>
              </button>

              <button
                type="button"
                disabled={busy || !activePage}
                onClick={handleExportActiveMarkdown}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[6px] border border-[var(--border-control)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50 sm:text-sm"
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
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[6px] border border-[var(--border-control)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] sm:text-sm"
                >
                  <Upload className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Pulihkan dari File (.json)</span>
                </button>
              </div>
            </div>
          )}

          {statusText && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-xs text-[var(--text-primary)]"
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
              className="mt-4 flex items-start gap-2 rounded-[6px] border border-[var(--danger)] bg-[var(--danger-bg)] px-3 py-2.5 text-xs text-[var(--danger)]"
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
    </div>
  );
}
