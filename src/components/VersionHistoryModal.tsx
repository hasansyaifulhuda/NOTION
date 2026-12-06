"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clock, History, RotateCcw, Trash2, X } from "lucide-react";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { blocksToMarkdown, parseBlocksFromPage } from "@/lib/blocks";
import {
  deletePageVersionSnapshot,
  getPageVersionSnapshots,
} from "@/lib/storage/dexie";
import type {
  PageVersionReason,
  PageVersionSnapshot,
  WorkspacePage,
} from "@/types/workspace";

interface VersionHistoryModalProps {
  open: boolean;
  page: WorkspacePage | null;
  onRestore: (snapshot: PageVersionSnapshot) => Promise<void>;
  onClose: () => void;
}

const REASON_LABELS: Record<PageVersionReason, string> = {
  "ai-notes": "Sebelum Catatan AI",
  "ai-batch": "Sebelum Struktur AI",
  "bulk-replace": "Sebelum Ganti/Hapus Blok",
  restore: "Sebelum Restore Versi",
  manual: "Snapshot Manual",
};

function formatSnapshotTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function VersionHistoryModal({
  open,
  page,
  onRestore,
  onClose,
}: VersionHistoryModalProps) {
  const [snapshots, setSnapshots] = useState<PageVersionSnapshot[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useDialogFocus({
    open,
    containerRef: dialogRef,
    initialFocusRef: closeBtnRef,
    onClose: () => {
      if (!restoring) onClose();
    },
  });

  useEffect(() => {
    if (!open || !page) {
      setSnapshots([]);
      setSelectedId(null);
      return;
    }
    let active = true;
    setLoading(true);
    void getPageVersionSnapshots(page.id)
      .then((rows) => {
        if (!active) return;
        setSnapshots(rows);
        setSelectedId(rows[0]?.id ?? null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, page]);

  const selected = useMemo(
    () => snapshots.find((s) => s.id === selectedId) ?? snapshots[0] ?? null,
    [snapshots, selectedId]
  );

  const previewMarkdown = useMemo(() => {
    if (!selected || !page) return "";
    const tempPage: WorkspacePage = {
      ...page,
      title: selected.title,
      content_md: selected.content_md,
      blocks: selected.blocks,
    };
    const blocks = parseBlocksFromPage(tempPage);
    return blocksToMarkdown(selected.title, blocks);
  }, [selected, page]);

  if (!open || !page) return null;

  async function handleDelete(snapshot: PageVersionSnapshot) {
    await deletePageVersionSnapshot(snapshot.id);
    setSnapshots((prev) => {
      const next = prev.filter((item) => item.id !== snapshot.id);
      if (selectedId === snapshot.id) {
        setSelectedId(next[0]?.id ?? null);
      }
      return next;
    });
  }

  async function handleRestoreSelected() {
    if (!selected) return;
    setRestoring(true);
    try {
      await onRestore(selected);
      onClose();
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !restoring) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="version-history-title"
        className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[14px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] shadow-2xl sm:max-w-3xl sm:rounded-[12px]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <History className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="version-history-title"
                className="truncate text-sm font-semibold text-[var(--text-primary)]"
              >
                Riwayat Versi Lokal
              </h2>
              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                {page.title} (maks. 10 snapshot otomatis di perangkat ini)
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Tutup riwayat versi"
            className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[260px_1fr] md:overflow-hidden">
          <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/45 p-2.5 md:overflow-y-auto md:border-b-0 md:border-r">
            {loading ? (
              <p className="px-2 py-6 text-center text-xs text-[var(--text-secondary)]">
                Memuat snapshot...
              </p>
            ) : snapshots.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs leading-relaxed text-[var(--text-secondary)]">
                Belum ada riwayat versi untuk halaman ini. Snapshot tersimpan otomatis sebelum Tempel AI atau hapus blok massal.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {snapshots.map((snap) => {
                  const active = selected?.id === snap.id;
                  return (
                    <li key={snap.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(snap.id)}
                        className={`w-full rounded-[7px] border px-2.5 py-2 text-left transition-colors ${
                          active
                            ? "border-[var(--accent)] bg-[var(--bg-active)]"
                            : "border-transparent hover:bg-[var(--bg-hover)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-medium text-[var(--accent)]">
                            {REASON_LABELS[snap.reason] ?? "Snapshot"}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
                            <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                            {formatSnapshotTime(snap.created_at)}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs font-medium text-[var(--text-primary)]">
                          {snap.title || "Tanpa Judul"}
                        </p>
                        {snap.summary && (
                          <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                            {snap.summary}
                          </p>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex min-h-[240px] flex-col p-3 sm:p-4 md:overflow-y-auto">
            {selected ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {selected.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {REASON_LABELS[selected.reason]} &bull; {formatSnapshotTime(selected.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={restoring}
                      onClick={() => void handleDelete(selected)}
                      aria-label="Hapus snapshot"
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-[6px] border border-[var(--border-subtle)] px-2.5 text-xs text-[var(--text-secondary)] hover:border-[var(--danger)]/40 hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Hapus</span>
                    </button>
                    <button
                      type="button"
                      disabled={restoring}
                      onClick={() => void handleRestoreSelected()}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pulihkan Versi Ini</span>
                    </button>
                  </div>
                </div>
                <pre className="mt-3 flex-1 overflow-auto whitespace-pre-wrap break-words rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 font-code text-xs leading-relaxed text-[var(--text-primary)]">
                  {previewMarkdown}
                </pre>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center text-xs text-[var(--text-secondary)]">
                Pilih snapshot untuk melihat pratinjau isi halaman.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
