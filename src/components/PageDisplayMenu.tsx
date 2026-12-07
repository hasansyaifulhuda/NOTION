"use client";

import { memo, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Database,
  Download,
  Eraser,
  FileDown,
  FileText,
  History,
  LayoutTemplate,
  Link2,
  Lock,
  Maximize2,
  MoreHorizontal,
  Pencil,
  Pin,
  Printer,
  RotateCcw,
  Terminal,
  Trash2,
  Unlock,
  Upload,
} from "lucide-react";
import type { AccessRole, PageFont, PageFontSize } from "@/types/workspace";

interface PageDisplayMenuProps {
  role: AccessRole;
  hasActivePage: boolean;
  activePageIsFolder?: boolean;
  fontFamily: PageFont;
  fontSize: PageFontSize;
  fullWidth: boolean;
  focusMode: boolean;
  isPinned?: boolean;
  isLocked?: boolean;
  readStatusLabel?: string;
  trashCount: number;
  onChangeFont: (font: PageFont) => void;
  onChangeFontSize: (size: PageFontSize) => void;
  onToggleFullWidth: () => void;
  onToggleFocusMode: () => void;
  onTogglePin?: () => void;
  onToggleLock?: () => void;
  onCycleReadStatus?: () => void;
  onCopyLink?: () => void;
  onExportMikrotikRsc?: () => void;
  onExportMarkdown?: () => void;
  onExportContextJson?: () => void;
  onImportContextJson?: () => void;
  onPrintPage?: () => void;
  onOpenVersionHistory?: () => void;
  onEditTitleAndIcon?: () => void;
  onInsertAllBlocksShowcase?: () => void;
  onClearAllBlocks?: () => void;
  onDuplicatePage?: () => void;
  onMoveToTrash?: () => void;
  onOpenStorageUsage?: () => void;
  onOpenPklReport?: () => void;
  onOpenBackup?: () => void;
  onOpenTrash: () => void;
  onResetLocalMarks: () => void;
}

const FONT_OPTIONS: Array<{ value: PageFont; label: string; sample: string }> = [
  { value: "sans", label: "Sans", sample: "Aa" },
  { value: "serif", label: "Serif", sample: "Aa" },
  { value: "mono", label: "Mono", sample: "Aa" },
];

const FONT_SIZE_OPTIONS: Array<{ value: PageFontSize; label: string }> = [
  { value: "sm", label: "Kecil" },
  { value: "md", label: "Normal" },
  { value: "lg", label: "Besar" },
];

export const PageDisplayMenu = memo(function PageDisplayMenu({
  role,
  hasActivePage,
  activePageIsFolder = false,
  fontFamily,
  fontSize,
  fullWidth,
  focusMode,
  isPinned,
  isLocked,
  readStatusLabel,
  trashCount,
  onChangeFont,
  onChangeFontSize,
  onToggleFullWidth,
  onToggleFocusMode,
  onTogglePin,
  onToggleLock,
  onCycleReadStatus,
  onCopyLink,
  onExportMikrotikRsc,
  onExportMarkdown,
  onExportContextJson,
  onImportContextJson,
  onPrintPage,
  onOpenVersionHistory,
  onEditTitleAndIcon,
  onInsertAllBlocksShowcase,
  onClearAllBlocks,
  onDuplicatePage,
  onMoveToTrash,
  onOpenStorageUsage,
  onOpenPklReport,
  onOpenBackup,
  onOpenTrash,
  onResetLocalMarks,
}: PageDisplayMenuProps) {
  const [open, setOpen] = useState(false);
  const [confirmClearBlocks, setConfirmClearBlocks] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setConfirmClearBlocks(false);
      return;
    }

    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function runAndClose(action: () => void) {
    setOpen(false);
    action();
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Menu pengaturan dan utilitas"
        title="Pengaturan dan utilitas"
        className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:min-h-[36px] sm:min-w-[36px]"
      >
        <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Opsi halaman dan workspace"
          className="absolute right-0 top-10 z-40 max-h-[calc(100dvh-4.5rem)] w-64 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 shadow-lg"
        >
          {hasActivePage && (
            <>
              <p className="px-1 text-[11px] font-medium text-[var(--text-secondary)]">
                Gaya Huruf Halaman
              </p>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {FONT_OPTIONS.map((option) => {
                  const active = fontFamily === option.value;
                  const fontClass =
                    option.value === "serif"
                      ? "font-editorial"
                      : option.value === "mono"
                        ? "font-code"
                        : "";
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => onChangeFont(option.value)}
                      className={`flex min-h-[40px] flex-col items-center justify-center rounded-[6px] border px-2 py-1 text-xs transition-colors ${
                        active
                          ? "border-[var(--accent)] bg-[var(--bg-active)] font-medium text-[var(--accent)]"
                          : "border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      }`}
                    >
                      <span className={`text-sm ${fontClass}`}>{option.sample}</span>
                      <span className="mt-0.5 text-[10px]">{option.label}</span>
                    </button>
                  );
                })}
              </div>

              <p className="mt-2.5 px-1 text-[11px] font-medium text-[var(--text-secondary)]">
                Ukuran Huruf
              </p>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {FONT_SIZE_OPTIONS.map((opt) => {
                  const active = fontSize === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => onChangeFontSize(opt.value)}
                      className={`flex min-h-[40px] items-center justify-center rounded-[6px] border px-2 text-xs transition-colors sm:min-h-[34px] ${
                        active
                          ? "border-[var(--accent)] bg-[var(--bg-active)] font-medium text-[var(--accent)]"
                          : "border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2.5 space-y-0.5 border-t border-[var(--border-subtle)] pt-2">
                {onTogglePin && (
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={Boolean(isPinned)}
                    onClick={onTogglePin}
                    className="flex min-h-[42px] w-full items-center justify-between rounded-[6px] px-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px] md:hidden"
                  >
                    <span className="flex items-center gap-2">
                      <Pin className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                      <span>{isPinned ? "Disematkan" : "Sematkan Halaman"}</span>
                    </span>
                  </button>
                )}

                {onCycleReadStatus && readStatusLabel && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={onCycleReadStatus}
                    className="flex min-h-[42px] w-full items-center justify-between rounded-[6px] px-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px] md:hidden"
                  >
                    <span className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                      <span>{readStatusLabel}</span>
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={fullWidth}
                  onClick={onToggleFullWidth}
                  className="flex min-h-[42px] w-full items-center justify-between rounded-[6px] px-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
                >
                  <span>Lebar Penuh (Full Width)</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[11px] ${
                      fullWidth
                        ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : "bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {fullWidth ? "Aktif" : "Standar"}
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runAndClose(onToggleFocusMode)}
                  className="flex min-h-[42px] w-full items-center justify-between rounded-[6px] px-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
                >
                  <span className="flex items-center gap-2">
                    <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{focusMode ? "Keluar Mode Fokus" : "Mode Fokus"}</span>
                  </span>
                  <span className="hidden text-[11px] text-[var(--text-secondary)] sm:inline">
                    Ctrl+Shift+F
                  </span>
                </button>

                {onCopyLink && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runAndClose(onCopyLink)}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
                  >
                    <Link2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Salin Tautan Halaman</span>
                  </button>
                )}

                {onExportContextJson && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runAndClose(onExportContextJson)}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {activePageIsFolder ? "Export Folder JSON" : "Export File JSON"}
                    </span>
                  </button>
                )}

                {role === "admin" && onImportContextJson && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runAndClose(onImportContextJson)}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
                  >
                    <Upload className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {activePageIsFolder
                        ? "Import JSON ke Folder Ini"
                        : "Import JSON ke File Ini"}
                    </span>
                  </button>
                )}

                {onExportMikrotikRsc && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runAndClose(onExportMikrotikRsc)}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
                  >
                    <Terminal className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                    <span>Export MikroTik Script (.rsc)</span>
                  </button>
                )}

                {onExportMarkdown && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runAndClose(onExportMarkdown)}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
                  >
                    <FileDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Export Halaman Ini (.md)</span>
                  </button>
                )}

                {onPrintPage && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runAndClose(onPrintPage)}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
                  >
                    <Printer className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Cetak / Simpan PDF</span>
                  </button>
                )}

                {role === "admin" && onOpenVersionHistory && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runAndClose(onOpenVersionHistory)}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
                  >
                    <History className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                    <span>Riwayat Versi Lokal</span>
                  </button>
                )}

                {role === "admin" && onEditTitleAndIcon && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runAndClose(onEditTitleAndIcon)}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
                  >
                    <Pencil className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                    <span>Ubah Nama &amp; Ikon</span>
                  </button>
                )}

                {role === "admin" && onInsertAllBlocksShowcase && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runAndClose(onInsertAllBlocksShowcase)}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
                  >
                    <LayoutTemplate className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                    <span>Sisipkan Template Uji Semua Blok</span>
                  </button>
                )}

                {role === "admin" && onClearAllBlocks && (
                  confirmClearBlocks ? (
                    <div className="rounded-[6px] border border-[var(--danger)]/35 bg-[var(--danger-bg)] p-2">
                      <p className="text-[11px] font-medium text-[var(--danger)]">
                        Kosongkan semua blok di halaman ini?
                      </p>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => runAndClose(onClearAllBlocks)}
                          className="min-h-[28px] flex-1 rounded-[5px] bg-[var(--danger)] px-2 text-[11px] font-medium text-white hover:opacity-90"
                        >
                          Ya, Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearBlocks(false)}
                          className="min-h-[28px] rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => setConfirmClearBlocks(true)}
                      className="flex min-h-[38px] w-full items-center gap-2 rounded-[6px] px-2 text-xs text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                    >
                      <Eraser className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Hapus Semua Blok di Halaman Ini</span>
                    </button>
                  )
                )}

                {role === "admin" && onToggleLock && (
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={Boolean(isLocked)}
                    onClick={() => runAndClose(onToggleLock)}
                    className="flex min-h-[42px] w-full items-center justify-between rounded-[6px] px-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
                  >
                    <span className="flex items-center gap-2">
                      {isLocked ? (
                        <Unlock className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Lock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span>{isLocked ? "Buka Kunci Halaman" : "Kunci Halaman"}</span>
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] ${
                        isLocked
                          ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                          : "bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {isLocked ? "Terkunci" : "Edit"}
                    </span>
                  </button>
                )}

                {role === "admin" && onDuplicatePage && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runAndClose(onDuplicatePage)}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
                  >
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Duplikat Halaman</span>
                  </button>
                )}

                {role === "admin" && onMoveToTrash && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runAndClose(onMoveToTrash)}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs text-[var(--danger)] hover:bg-[var(--danger-bg)] sm:min-h-[38px]"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Pindah ke Sampah</span>
                  </button>
                )}
              </div>
            </>
          )}

          <div
            className={`space-y-0.5 ${
              hasActivePage ? "mt-2 border-t border-[var(--border-subtle)] pt-2" : ""
            }`}
          >
            {!hasActivePage && onExportContextJson && (
              <button
                type="button"
                role="menuitem"
                onClick={() => runAndClose(onExportContextJson)}
                className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
              >
                <Download className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Export Semua JSON</span>
              </button>
            )}

            {!hasActivePage && role === "admin" && onImportContextJson && (
              <button
                type="button"
                role="menuitem"
                onClick={() => runAndClose(onImportContextJson)}
                className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
              >
                <Upload className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Import / Restore Semua JSON</span>
              </button>
            )}

            {role === "admin" && onOpenBackup && (
              <button
                type="button"
                role="menuitem"
                onClick={() => runAndClose(onOpenBackup)}
                className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
              >
                <Download className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Backup &amp; Restore Drive</span>
              </button>
            )}

            {role === "admin" && onOpenPklReport && (
              <button
                type="button"
                role="menuitem"
                onClick={() => runAndClose(onOpenPklReport)}
                className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Ekspor Laporan PKL (.docx)</span>
              </button>
            )}

            {role === "admin" && onOpenStorageUsage && (
              <button
                type="button"
                role="menuitem"
                onClick={() => runAndClose(onOpenStorageUsage)}
                className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
              >
                <Database className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Usage &amp; Storage</span>
              </button>
            )}

            {role === "admin" && (
              <button
                type="button"
                role="menuitem"
                onClick={() => runAndClose(onOpenTrash)}
                className="flex min-h-[42px] w-full items-center justify-between rounded-[6px] px-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:min-h-[38px]"
              >
                <span className="flex items-center gap-2">
                  <Trash2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                  <span>Sampah</span>
                </span>
                {trashCount > 0 && (
                  <span className="rounded-full bg-[var(--bg-active)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                    {trashCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => runAndClose(onResetLocalMarks)}
              className="flex min-h-[40px] w-full items-center gap-2 rounded-[6px] px-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:min-h-[38px]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Reset Lokal</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
