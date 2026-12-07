"use client";

import { memo, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  FileText,
  Globe,
  Home,
  ImageUp,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Minimize2,
  Moon,
  Pin,
  Printer,
  RefreshCw,
  Search,
  Sun,
  Terminal,
  Trash2,
  WifiOff,
  Wrench,
} from "lucide-react";
import type { SaveState } from "@/hooks/useCloudSync";
import { getPageVisibility } from "@/lib/blocks";
import type {
  AccessRole,
  PageFont,
  PageFontSize,
  PageMark,
  ReadStatus,
  ThemeMode,
  WorkspacePage,
} from "@/types/workspace";
import { PageDisplayMenu } from "@/components/PageDisplayMenu";
import { PageIcon } from "@/components/PageIcon";

const NEXT_READ_STATUS: Record<ReadStatus, ReadStatus> = {
  none: "reading",
  reading: "done",
  done: "none",
};

const READ_STATUS_LABEL: Record<ReadStatus, string> = {
  none: "Tandai Baca",
  reading: "Sedang Dipelajari",
  done: "Sudah Dibaca",
};

interface WorkspaceHeaderProps {
  role: AccessRole;
  theme: ThemeMode;
  focusMode: boolean;
  isOffline: boolean;
  syncing: boolean;
  pendingMediaCount?: number;
  saveState: SaveState;
  activePage: WorkspacePage | null;
  activePageIsFolder: boolean;
  activeAncestors: WorkspacePage[];
  activeMark: PageMark | null;
  isPageLocked: boolean;
  canGoForward: boolean;
  trashCount: number;
  supabaseReady: boolean;
  onExitFocusMode: () => void;
  onNavigateHome: () => void;
  onNavigatePage: (pageId: string) => void;
  onHistoryBack: () => void;
  onHistoryForward: () => void;
  onRetryFailedCloudSaves: () => void;
  onTogglePublish: (page: WorkspacePage) => void;
  onOpenCommand: () => void;
  onOpenTools: () => void;
  onOpenTrash: () => void;
  onUpdateMark: (
    pageId: string,
    patch: Partial<Omit<PageMark, "page_id" | "updated_at">>
  ) => void;
  onSyncNow: () => void;
  onToggleTheme: () => void;
  onOpenLogin: () => void;
  onLogout: () => void;
  hasPinSession?: boolean;
  onExitPinSession?: () => void;
  onChangeFont: (font: PageFont) => void;
  onChangeFontSize: (size: PageFontSize) => void;
  onToggleFullWidth: () => void;
  onToggleFocusMode: () => void;
  onTogglePin?: () => void;
  onToggleLock?: () => void;
  onCopyLink?: () => void;
  onExportMikrotikRsc?: () => void;
  onExportMarkdown?: () => void;
  onExportContextJson: () => void;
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
  onResetLocalMarks: () => void;
}

export const WorkspaceHeader = memo(function WorkspaceHeader({
  role,
  theme,
  focusMode,
  isOffline,
  syncing,
  pendingMediaCount = 0,
  saveState,
  activePage,
  activePageIsFolder,
  activeAncestors,
  activeMark,
  isPageLocked,
  canGoForward,
  trashCount,
  supabaseReady,
  onExitFocusMode,
  onNavigateHome,
  onNavigatePage,
  onHistoryBack,
  onHistoryForward,
  onRetryFailedCloudSaves,
  onTogglePublish,
  onOpenCommand,
  onOpenTools,
  onOpenTrash,
  onUpdateMark,
  onSyncNow,
  onToggleTheme,
  onOpenLogin,
  onLogout,
  hasPinSession = false,
  onExitPinSession,
  onChangeFont,
  onChangeFontSize,
  onToggleFullWidth,
  onToggleFocusMode,
  onTogglePin,
  onToggleLock,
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
  onResetLocalMarks,
}: WorkspaceHeaderProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportOpen) return;
    function handleOutside(event: MouseEvent) {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setExportOpen(false);
      }
    }
    function handleEsc(event: KeyboardEvent) {
      if (event.key === "Escape") setExportOpen(false);
    }
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [exportOpen]);

  if (focusMode) {
    return (
      <div className="fixed right-4 top-4 z-30">
        <button
          type="button"
          onClick={onExitFocusMode}
          className="flex min-h-[40px] items-center gap-2 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)] shadow-md hover:bg-[var(--bg-hover)]"
        >
          <Minimize2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Keluar Mode Fokus</span>
        </button>
      </div>
    );
  }

  const activeFontSize: PageFontSize =
    activeMark?.font_size ?? (activeMark?.small_text ? "sm" : "md");

  return (
    <header className="sticky top-0 z-40 flex items-center justify-between gap-1 border-b border-[var(--border-subtle)]/80 bg-[var(--bg-canvas)]/90 px-2 py-2 backdrop-blur-md sm:gap-1.5 sm:px-4 md:px-6">
      <div className="flex shrink-0 items-center gap-0.5 md:min-w-0 md:flex-1 md:shrink md:gap-1 md:overflow-hidden">
        {activePage ? (
          <>
            <nav
              aria-label="Navigasi riwayat halaman"
              className="flex shrink-0 items-center gap-0.5 md:hidden"
            >
              <button
                type="button"
                onClick={onNavigateHome}
                aria-label="Kembali ke Beranda"
                title="Beranda"
                className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] sm:h-9 sm:w-9"
              >
                <Home className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onHistoryBack}
                aria-label="Kembali ke halaman sebelumnya"
                title="Kembali"
                className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:h-9 sm:w-9"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={!canGoForward}
                onClick={onHistoryForward}
                aria-label="Maju ke halaman berikutnya"
                title="Maju"
                className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30 sm:h-9 sm:w-9"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </nav>

            <nav
              aria-label="Navigasi hierarki halaman"
              className="hidden min-w-0 items-center gap-1 text-sm md:flex"
            >
              <button
                type="button"
                onClick={onNavigateHome}
                aria-label="Beranda CLOUDNOTE"
                className="flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-[6px] px-2 font-editorial text-sm font-semibold uppercase tracking-wider text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <BookOpen className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>CLOUDNOTE</span>
              </button>

              {activeAncestors.map((ancestor) => (
                <span
                  key={ancestor.id}
                  className="inline-flex min-w-0 items-center gap-1"
                >
                  <span aria-hidden="true" className="shrink-0 text-[var(--text-secondary)]/55">
                    /
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigatePage(ancestor.id)}
                    title={ancestor.title}
                    className="flex min-h-[34px] max-w-[180px] items-center gap-1.5 rounded-[6px] px-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    <PageIcon
                      icon={ancestor.icon}
                      fallback="folder"
                      className="h-3.5 w-3.5 shrink-0"
                    />
                    <span className="truncate">{ancestor.title}</span>
                  </button>
                </span>
              ))}

              <span aria-hidden="true" className="shrink-0 text-[var(--text-secondary)]/55">
                /
              </span>
              <span
                aria-current="page"
                title={activePage.title}
                className="flex min-h-[34px] min-w-0 max-w-[140px] items-center gap-1.5 px-2 text-xs font-medium text-[var(--text-primary)] sm:max-w-[240px]"
              >
                <PageIcon
                  icon={activePage.icon}
                  fallback={activePageIsFolder ? "folder" : "file"}
                  className="h-3.5 w-3.5 shrink-0"
                />
                <span className="max-w-[140px] truncate sm:max-w-[240px]">
                  {activePage.title}
                </span>
              </span>
            </nav>
          </>
        ) : (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onNavigateHome}
              aria-label="Beranda CLOUDNOTE"
              className="flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[6px] px-2 font-editorial text-sm font-semibold uppercase tracking-wider text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <BookOpen className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
              <span>CLOUDNOTE</span>
            </button>
            {canGoForward && (
              <button
                type="button"
                onClick={onHistoryForward}
                aria-label="Maju ke halaman sebelumnya dibuka"
                title="Maju"
                className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:hidden"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
        {isOffline && (
          <span
            role="status"
            aria-live="polite"
            title="Koneksi terputus. Menampilkan cache baca offline."
            className="inline-flex items-center gap-1 rounded-full border border-[#F2994A]/45 bg-[#F2994A]/14 px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] sm:mr-1 sm:px-2.5"
          >
            <WifiOff className="h-3 w-3 shrink-0 text-[#F2994A]" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">Mode Offline</span>
          </span>
        )}

        {role === "admin" && pendingMediaCount > 0 && (
          <button
            type="button"
            onClick={onSyncNow}
            aria-label={`${pendingMediaCount} foto antrean offline menunggu upload ke Drive`}
            title={`${pendingMediaCount} foto menunggu upload ke Google Drive. Klik untuk coba sync sekarang.`}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-[#cb912f]/45 bg-[#cb912f]/14 px-2 py-1 text-[11px] font-medium text-[#f5b942] transition-colors hover:bg-[#cb912f]/25 sm:mr-1 sm:px-2.5"
          >
            <ImageUp className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{pendingMediaCount} Foto</span>
          </button>
        )}

        {role === "admin" && activePage && saveState !== "idle" && (
          saveState === "error" ? (
            <button
              type="button"
              onClick={onRetryFailedCloudSaves}
              aria-label="Gagal menyimpan perubahan. Klik untuk mencoba lagi."
              title="Gagal menyinkronkan ke database. Klik untuk mencoba lagi."
              className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-[var(--danger)]/45 bg-[var(--danger-bg)] px-2 py-1 text-[11px] font-medium text-[var(--danger)] transition-colors hover:opacity-90 sm:mr-1 sm:px-2.5"
            >
              <AlertCircle className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
              <span>Gagal</span>
              <span className="hidden md:inline">&bull; Coba lagi</span>
            </button>
          ) : (
            <span
              role="status"
              aria-live="polite"
              title={
                saveState === "saving"
                  ? "Sedang menyimpan perubahan ke database..."
                  : "Seluruh perubahan telah tersimpan"
              }
              className="hidden items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] sm:mr-1 sm:inline-flex sm:px-2.5"
            >
              {saveState === "saving" ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin text-[var(--accent)]" strokeWidth={2} aria-hidden="true" />
                  <span className="hidden md:inline">Menyimpan...</span>
                </>
              ) : (
                <>
                  <Check className="h-3 w-3 text-[var(--accent)]" strokeWidth={2} aria-hidden="true" />
                  <span className="hidden md:inline">Tersimpan</span>
                </>
              )}
            </span>
          )
        )}

        {role === "admin" && activePage && (
          (() => {
            const visibility = getPageVisibility(activePage);
            const pillClass =
              visibility === "public"
                ? "border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)] hover:bg-[var(--accent)]/20"
                : visibility === "pin"
                  ? "border-[#cb912f]/45 bg-[#cb912f]/12 text-[#cb912f] hover:bg-[#cb912f]/20"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";
            const label =
              visibility === "public"
                ? "Publik"
                : visibility === "pin"
                  ? "PIN"
                  : "Pribadi (Lokal)";
            return (
              <button
                type="button"
                onClick={() => onTogglePublish(activePage)}
                aria-pressed={activePage.is_published}
                aria-label={`Visibilitas saat ini: ${label}. Klik untuk beralih Publik/Pribadi.`}
                title={
                  visibility === "public"
                    ? "Tampil untuk publik. Klik untuk ubah ke Pribadi."
                    : visibility === "pin"
                      ? "Dilindungi PIN numerik. Ubah detail di panel properti halaman."
                      : "Draf pribadi hanya untuk Admin. Klik untuk publikasikan."
                }
                className={`inline-flex min-h-[32px] min-w-[32px] items-center justify-center gap-1.5 rounded-full border px-1.5 text-xs font-medium transition-colors sm:mr-1 sm:min-h-[32px] sm:min-w-0 sm:px-3 ${pillClass}`}
              >
                {visibility === "public" ? (
                  <Globe className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                ) : visibility === "pin" ? (
                  <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Lock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })()
        )}

        <button
          type="button"
          onClick={onOpenCommand}
          aria-label="Cari cepat (Ctrl+K)"
          title="Cari cepat (Ctrl+K)"
          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:min-h-[36px] sm:min-w-[36px]"
        >
          <Search className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenTools}
          aria-label="Buka Tools Jaringan"
          title="Tools Jaringan (Subnetting, Biner/Hexa, Bandwidth)"
          className="flex min-h-[32px] min-w-[32px] items-center justify-center gap-1.5 rounded-[6px] px-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:min-h-[36px] sm:min-w-[36px] sm:px-2.5"
        >
          <Wrench className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden sm:inline">Tools</span>
        </button>

        {role === "admin" && (
          <button
            type="button"
            onClick={onOpenTrash}
            aria-label={`Buka Kotak Sampah (${trashCount})`}
            title={`Kotak Sampah (${trashCount})`}
            className="relative hidden min-h-[36px] min-w-[36px] items-center justify-center gap-1 rounded-[6px] px-1.5 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:flex"
          >
            <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} aria-hidden="true" />
            {trashCount > 0 && (
              <span className="rounded-full bg-[var(--bg-active)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[var(--accent)]">
                {trashCount}
              </span>
            )}
          </button>
        )}

        {activePage && activeMark && (
          <>
            <button
              type="button"
              onClick={() =>
                onUpdateMark(activePage.id, {
                  is_pinned: !activeMark.is_pinned,
                })
              }
              aria-pressed={activeMark.is_pinned}
              aria-label={activeMark.is_pinned ? "Lepas sematan" : "Sematkan"}
              title="Sematkan di perangkat ini"
              className={`hidden min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-[6px] px-2 text-xs transition-colors md:flex ${
                activeMark.is_pinned
                  ? "bg-[var(--bg-active)] font-medium text-[var(--accent)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Pin className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden lg:inline">
                {activeMark.is_pinned ? "Disematkan" : "Sematkan"}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateMark(activePage.id, {
                  read_status: NEXT_READ_STATUS[activeMark.read_status],
                })
              }
              aria-label={READ_STATUS_LABEL[activeMark.read_status]}
              title="Ubah status baca lokal di perangkat ini"
              className={`hidden min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-[6px] px-2 text-xs transition-colors md:flex ${
                activeMark.read_status !== "none"
                  ? "bg-[var(--bg-active)] font-medium text-[var(--accent)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden lg:inline">
                {READ_STATUS_LABEL[activeMark.read_status]}
              </span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onSyncNow}
          disabled={!supabaseReady || syncing}
          aria-label="Sinkronkan catatan terbaru dari Database"
          title="Sync dari Database"
          className="flex min-h-[32px] min-w-[32px] items-center justify-center gap-1.5 rounded-[6px] px-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50 sm:min-h-[36px] sm:min-w-[36px] sm:px-2"
        >
          <RefreshCw
            className={`h-4 w-4 sm:h-3.5 sm:w-3.5 ${syncing ? "animate-spin" : ""}`}
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">Sync</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={
            theme === "dark" ? "Ganti ke tema terang" : "Ganti ke tema gelap"
          }
          title={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
          className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:min-h-[36px] sm:min-w-[36px]"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>

        {activePage && (
          <div ref={exportMenuRef} className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => setExportOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={exportOpen}
              aria-label="Menu Export Halaman"
              title="Export (.rsc, .md, PDF, JSON)"
              className="flex min-h-[36px] items-center gap-1 rounded-[6px] px-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Download className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden lg:inline">Export</span>
              <ChevronDown className="h-3 w-3 opacity-75" strokeWidth={1.75} aria-hidden="true" />
            </button>

            {exportOpen && (
              <div
                role="menu"
                aria-label="Format ekspor halaman"
                className="absolute right-0 top-10 z-40 w-60 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 shadow-lg"
              >
                {onExportMikrotikRsc && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportOpen(false);
                      onExportMikrotikRsc();
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <Terminal className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                    <span>Export MikroTik Script (.rsc)</span>
                  </button>
                )}
                {onExportMarkdown && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportOpen(false);
                      onExportMarkdown();
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <FileDown className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Export Markdown (.md)</span>
                  </button>
                )}
                {onPrintPage && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportOpen(false);
                      onPrintPage();
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <Printer className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Export Clean PDF (Print)</span>
                  </button>
                )}
                {role === "admin" && onOpenPklReport && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportOpen(false);
                      onOpenPklReport();
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                    <span>Ekspor Laporan PKL (.docx)</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportOpen(false);
                    onExportContextJson();
                  }}
                  className="flex min-h-[38px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>{activePageIsFolder ? "Export Folder (.json)" : "Export File (.json)"}</span>
                </button>
              </div>
            )}
          </div>
        )}

        <PageDisplayMenu
          role={role}
          hasActivePage={Boolean(activePage && activeMark)}
          activePageIsFolder={activePageIsFolder}
          fontFamily={activeMark?.font_family ?? "sans"}
          fontSize={activeFontSize}
          fullWidth={activeMark?.full_width ?? false}
          focusMode={focusMode}
          isPinned={activeMark?.is_pinned}
          isLocked={isPageLocked}
          readStatusLabel={
            activeMark ? READ_STATUS_LABEL[activeMark.read_status] : undefined
          }
          trashCount={trashCount}
          onChangeFont={onChangeFont}
          onChangeFontSize={onChangeFontSize}
          onToggleFullWidth={onToggleFullWidth}
          onToggleFocusMode={onToggleFocusMode}
          onTogglePin={onTogglePin}
          onToggleLock={onToggleLock}
          onCycleReadStatus={
            activePage && activeMark
              ? () =>
                  onUpdateMark(activePage.id, {
                    read_status: NEXT_READ_STATUS[activeMark.read_status],
                  })
              : undefined
          }
          onCopyLink={onCopyLink}
          onExportMikrotikRsc={onExportMikrotikRsc}
          onExportMarkdown={onExportMarkdown}
          onExportContextJson={onExportContextJson}
          onImportContextJson={onImportContextJson}
          onPrintPage={onPrintPage}
          onOpenVersionHistory={onOpenVersionHistory}
          onEditTitleAndIcon={onEditTitleAndIcon}
          onInsertAllBlocksShowcase={onInsertAllBlocksShowcase}
          onClearAllBlocks={onClearAllBlocks}
          onDuplicatePage={onDuplicatePage}
          onMoveToTrash={onMoveToTrash}
          onOpenStorageUsage={onOpenStorageUsage}
          onOpenPklReport={onOpenPklReport}
          onOpenBackup={onOpenBackup}
          onOpenTrash={onOpenTrash}
          onResetLocalMarks={onResetLocalMarks}
        />

        {role === "admin" ? (
          <button
            type="button"
            onClick={onLogout}
            aria-label="Keluar dari Mode Admin"
            title="Keluar"
            className="flex min-h-[32px] min-w-[32px] items-center justify-center gap-1.5 rounded-[6px] px-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:min-h-[36px] sm:min-w-[36px] sm:px-2.5"
          >
            <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        ) : (
          <div className="flex items-center gap-1">
            {hasPinSession && onExitPinSession && (
              <button
                type="button"
                onClick={onExitPinSession}
                aria-label="Keluar dari sesi PIN"
                title="Keluar & kunci kembali"
                className="flex min-h-[32px] min-w-[32px] items-center justify-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:min-h-[36px] sm:px-2.5"
              >
                <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenLogin}
              aria-label="Masuk Mode Admin"
              title="Masuk Admin"
              className="flex min-h-[32px] min-w-[32px] items-center justify-center gap-1.5 rounded-[6px] bg-[var(--accent)] px-1.5 text-xs font-medium text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)] sm:min-h-[36px] sm:min-w-[36px] sm:px-3"
            >
              <Lock className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">Masuk</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
});
