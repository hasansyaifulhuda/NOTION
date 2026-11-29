"use client";

import { useEffect } from "react";
import { RotateCcw, Trash2, X } from "lucide-react";
import { collectSubtreeIds, isFolderPage } from "@/lib/blocks";
import type { WorkspacePage } from "@/types/workspace";
import { PageIcon } from "@/components/PageIcon";

const TRASH_RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export function getTrashDaysRemaining(deletedAt: string | null): number {
  if (!deletedAt) return TRASH_RETENTION_DAYS;
  const deletedMs = Date.parse(deletedAt);
  if (Number.isNaN(deletedMs)) return TRASH_RETENTION_DAYS;
  const elapsedDays = Math.floor((Date.now() - deletedMs) / DAY_MS);
  return Math.max(0, TRASH_RETENTION_DAYS - elapsedDays);
}

interface TrashModalProps {
  open: boolean;
  trashedPages: WorkspacePage[];
  onRestore: (page: WorkspacePage) => void;
  onDeletePermanent: (page: WorkspacePage) => void;
  onClose: () => void;
}

export function TrashModal({
  open,
  trashedPages,
  onRestore,
  onDeletePermanent,
  onClose,
}: TrashModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trash-modal-title"
        className="pb-safe flex max-h-[88dvh] w-full max-w-full flex-col rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5 shadow-lg sm:max-w-lg sm:rounded-[10px] sm:border"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Trash2 className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
              <h2
                id="trash-modal-title"
                className="font-editorial text-lg font-medium text-[var(--text-primary)]"
              >
                Kotak Sampah ({trashedPages.length})
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Item di Sampah akan dihapus permanen secara otomatis setelah 30 hari.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kotak sampah"
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {trashedPages.length === 0 ? (
          <p className="py-10 text-center text-sm text-[var(--text-secondary)]">
            Kotak Sampah kosong.
          </p>
        ) : (
          <ul className="mt-4 max-h-[60vh] space-y-2 overflow-y-auto">
            {trashedPages.map((page) => {
              const daysLeft = getTrashDaysRemaining(page.deleted_at);
              const isFolder = isFolderPage(page);
              const trashedChildrenCount = isFolder
                ? Math.max(0, collectSubtreeIds(trashedPages, [page.id]).size - 1)
                : 0;
              return (
                <li
                  key={page.id}
                  className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <PageIcon
                      icon={page.icon}
                      fallback={isFolder ? "folder" : "file"}
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {page.title}
                        </span>
                        <span className="rounded bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                          {isFolder
                            ? trashedChildrenCount > 0
                              ? `Folder (${trashedChildrenCount} materi)`
                              : "Folder"
                            : "Materi"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        {daysLeft === 0
                          ? "Akan dihapus otomatis hari ini"
                          : `Sisa ${daysLeft} hari sebelum dihapus otomatis`}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onRestore(page)}
                      aria-label={`Pulihkan ${page.title}`}
                      title="Pulihkan (Restore)"
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-[6px] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                      <span>Pulihkan</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePermanent(page)}
                      aria-label={`Hapus permanen ${page.title}`}
                      title="Hapus permanen"
                      className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[6px] text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
