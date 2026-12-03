"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Database,
  ExternalLink,
  HardDrive,
  Layers,
  Laptop,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import { PageIcon } from "@/components/PageIcon";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  collectWorkspaceStorageStats,
  formatGb,
  formatMb,
  formatSizeCompact,
  type WorkspaceStorageStats,
} from "@/lib/storage/storageStats";
import type { WorkspacePage } from "@/types/workspace";

interface StorageUsageModalProps {
  open: boolean;
  pages: WorkspacePage[];
  isOffline: boolean;
  onHydratePage: (pageId: string) => Promise<WorkspacePage | null>;
  onSelectPage: (pageId: string) => void;
  onClose: () => void;
}

function getBarColorClass(percent: number): string {
  if (percent >= 80) return "bg-rose-500";
  if (percent >= 55) return "bg-amber-500";
  return "bg-emerald-500";
}

export function StorageUsageModal({
  open,
  pages,
  isOffline,
  onHydratePage,
  onSelectPage,
  onClose,
}: StorageUsageModalProps) {
  const [stats, setStats] = useState<WorkspaceStorageStats | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [largestExpanded, setLargestExpanded] = useState(true);
  const dialogRef = useRef<HTMLDivElement>(null);
  const scanIdRef = useRef(0);
  const scanDepsRef = useRef({ pages, isOffline, onHydratePage });
  scanDepsRef.current = { pages, isOffline, onHydratePage };

  useDialogFocus({
    open,
    containerRef: dialogRef,
    onClose,
  });

  const runScan = useCallback(async () => {
    const reqId = ++scanIdRef.current;
    const {
      pages: currentPages,
      isOffline: offlineNow,
      onHydratePage: hydratePage,
    } = scanDepsRef.current;

    setScanning(true);
    setScanError(null);
    try {
      const result = await collectWorkspaceStorageStats({
        fallbackPages: currentPages,
        hydratePage,
        isOffline: offlineNow,
      });
      if (scanIdRef.current !== reqId) return;
      setStats(result);
    } catch (error) {
      if (scanIdRef.current !== reqId) return;
      setScanError(
        error instanceof Error
          ? error.message
          : "Gagal memindai penggunaan penyimpanan."
      );
    } finally {
      if (scanIdRef.current === reqId) {
        setScanning(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void runScan();
    return () => {
      scanIdRef.current += 1;
    };
  }, [open, runScan]);

  if (!open) return null;

  const overallPercent = stats
    ? Math.max(stats.databasePercent, stats.storagePercent)
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="storage-usage-modal-title"
        className="pb-safe flex max-h-[90dvh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] shadow-2xl sm:max-w-2xl sm:rounded-[12px] sm:border"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--accent)]/30 bg-[var(--accent)]/10 text-[var(--accent)]">
              <Database className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="storage-usage-modal-title"
                className="font-editorial text-base font-medium text-[var(--text-primary)] sm:text-lg"
              >
                Usage &amp; Storage
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Ringkasan kapasitas Database Supabase, Bucket Storage, dan cache lokal perangkat.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Usage & Storage"
            title="Tutup (Esc)"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4 sm:px-5">
          {/* Summary strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-500">
                Free Plan
              </span>
              {stats ? (
                <>
                  <span className="font-medium text-[var(--text-primary)]">
                    Puncak kuota:{" "}
                    <span className="font-code">{overallPercent.toFixed(1)}%</span>
                  </span>
                  <span className="rounded bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
                    {stats.source === "supabase" ? "Data Live Supabase" : "Cache Lokal"}
                  </span>
                </>
              ) : (
                <span className="text-[var(--text-secondary)]">
                  Menghitung ukuran database...
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => void runScan()}
              disabled={scanning}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-55"
            >
              {scanning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" strokeWidth={2} aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{scanning ? "Memindai..." : "Scan Ulang"}</span>
            </button>
          </div>

          {scanError && (
            <div className="rounded-[8px] border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
              {scanError}
            </div>
          )}

          {/* Metric cards grid */}
          {!stats && scanning ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="shanz-skeleton h-28 rounded-[10px] border border-[var(--border-subtle)]"
                />
              ))}
            </div>
          ) : stats ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* Database Size */}
                <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                      <Database className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                      <span>Database Size</span>
                    </span>
                    <span className="font-code text-[11px] font-medium text-[var(--text-secondary)]">
                      {stats.databasePercent.toFixed(1)}%
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
                    <span className="font-code text-base font-semibold text-[var(--text-primary)]">
                      {formatGb(stats.databaseBytes)}
                    </span>
                    <span className="text-xs text-[var(--text-secondary)]">
                      / {formatGb(stats.databaseLimitBytes)} included
                    </span>
                  </div>

                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ${getBarColorClass(
                        stats.databasePercent
                      )}`}
                      style={{
                        width: `${Math.min(
                          100,
                          stats.databaseBytes > 0 ? Math.max(stats.databasePercent, 1.5) : 0
                        )}%`,
                      }}
                    />
                  </div>

                  <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
                    {formatMb(stats.databaseBytes)} teks &amp; blok JSON ({stats.totalRecords} baris termasuk sampah)
                  </p>
                </div>

                {/* Storage Size */}
                <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                      <HardDrive className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                      <span>Storage Size</span>
                    </span>
                    <span className="font-code text-[11px] font-medium text-[var(--text-secondary)]">
                      {stats.storagePercent.toFixed(1)}%
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
                    <span className="font-code text-base font-semibold text-[var(--text-primary)]">
                      {formatGb(stats.storageBytes)}
                    </span>
                    <span className="text-xs text-[var(--text-secondary)]">
                      / {formatGb(stats.storageLimitBytes)} included
                    </span>
                  </div>

                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ${getBarColorClass(
                        stats.storagePercent
                      )}`}
                      style={{
                        width: `${Math.min(
                          100,
                          stats.storageBytes > 0 ? Math.max(stats.storagePercent, 1.5) : 0
                        )}%`,
                      }}
                    />
                  </div>

                  <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
                    {stats.storageRestricted
                      ? "Listing bucket dibatasi policy (0 GB terdeteksi)."
                      : stats.storageBucketsCount === 0
                        ? "Belum ada bucket Supabase Storage aktif."
                        : `${stats.storageBucketsCount} bucket · ${stats.storageFilesCount} file (${formatMb(stats.storageBytes)})`}
                  </p>
                </div>

                {/* Workspace Breakdown */}
                <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                      <Layers className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                      <span>Total Item Workspace</span>
                    </span>
                    <span className="font-code text-[11px] text-[var(--text-secondary)]">
                      {stats.trashCount} sampah
                    </span>
                  </div>

                  <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
                    {stats.folderCount} Folder &bull; {stats.sectionCount} Section &bull;{" "}
                    {stats.fileCount} File
                  </p>

                  <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
                    Item di Sampah ikut dihitung dalam Database Size sampai dihapus permanen.
                  </p>
                </div>

                {/* Local Offline Cache */}
                <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                      <Laptop className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                      <span>Cache Offline Perangkat</span>
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      IndexedDB
                    </span>
                  </div>

                  <p className="font-code mt-2 text-sm font-semibold text-[var(--text-primary)]">
                    {stats.localCacheBytes !== null
                      ? `${formatMb(stats.localCacheBytes)} tersimpan lokal`
                      : "Estimasi browser tidak tersedia"}
                  </p>

                  <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
                    {stats.localQuotaBytes !== null
                      ? `Kuota browser perangkat: ${formatGb(stats.localQuotaBytes)}`
                      : "Cache lokal mempercepat buka halaman & akses offline."}
                  </p>
                </div>
              </div>

              {/* Top 5 Largest Pages */}
              <div className="overflow-hidden rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/45">
                <button
                  type="button"
                  onClick={() => setLargestExpanded((prev) => !prev)}
                  aria-expanded={largestExpanded}
                  className="flex min-h-[40px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <span className="flex items-center gap-1.5">
                    {largestExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    <span>5 Halaman Terbesar</span>
                  </span>
                  <span className="text-[11px] font-normal text-[var(--text-secondary)]">
                    Klik item untuk membuka
                  </span>
                </button>

                {largestExpanded && (
                  <div className="border-t border-[var(--border-subtle)]/80">
                    {stats.largestPages.length === 0 ? (
                      <p className="px-3.5 py-4 text-center text-xs text-[var(--text-secondary)]">
                        Belum ada halaman aktif di workspace.
                      </p>
                    ) : (
                      <ul className="max-h-52 divide-y divide-[var(--border-subtle)]/60 overflow-y-auto">
                        {stats.largestPages.map((entry, idx) => (
                          <li key={entry.id}>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectPage(entry.id);
                                onClose();
                              }}
                              className="flex min-h-[40px] w-full items-center justify-between gap-2.5 px-3.5 py-2 text-left text-xs transition-colors hover:bg-[var(--bg-hover)]"
                            >
                              <span className="flex min-w-0 flex-1 items-center gap-2">
                                <span className="font-code w-4 shrink-0 text-[11px] text-[var(--text-secondary)]">
                                  {idx + 1}.
                                </span>
                                <PageIcon
                                  icon={entry.icon}
                                  fallback={entry.isFolder ? "folder" : "file"}
                                  className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                                />
                                <span className="truncate font-medium text-[var(--text-primary)]">
                                  {entry.title || "Judul tanpa nama"}
                                </span>
                              </span>
                              <span className="font-code shrink-0 rounded bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
                                {formatSizeCompact(entry.bytes)}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 px-4 py-3 sm:px-5">
          <a
            href="https://supabase.com/dashboard"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] px-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title="Cek metrik server seperti Egress & Log Ingestion langsung di Supabase Dashboard"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            <span>Buka Dashboard Supabase (Egress &amp; Log)</span>
          </a>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
