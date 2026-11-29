"use client";

import { memo, type ReactNode } from "react";
import { Clock } from "lucide-react";

export interface ReadingMeta {
  readingMinutes: number;
  wordCount: number;
  blockCount: number;
}

interface PagePropertiesProps {
  updatedAt: string;
  readingMeta?: ReadingMeta | null;
  extra?: ReactNode;
  action?: ReactNode;
}

export function formatNotionTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const PageProperties = memo(function PageProperties({
  updatedAt,
  readingMeta,
  extra,
  action,
}: PagePropertiesProps) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3.5 text-xs">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[var(--text-secondary)]">
        <span className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Terakhir diubah</span>
        </span>
        <span className="text-[var(--text-primary)]">
          {formatNotionTimestamp(updatedAt)}
        </span>
        {readingMeta && (
          <span
            aria-label="Informasi bacaan"
            className="text-[11px] text-[var(--text-secondary)]/90"
          >
            · {readingMeta.readingMinutes} menit baca ·{" "}
            {readingMeta.wordCount.toLocaleString("id-ID")} kata ·{" "}
            {readingMeta.blockCount} blok
          </span>
        )}
        {extra && <span className="print-hidden">{extra}</span>}
      </div>
      {action && <div className="print-hidden">{action}</div>}
    </div>
  );
});
