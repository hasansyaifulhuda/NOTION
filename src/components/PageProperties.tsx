"use client";

import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Clock, Link2 } from "lucide-react";

interface PagePropertiesProps {
  updatedAt: string;
  extra?: ReactNode;
  visibilityControl?: ReactNode;
  onCopyShareLink?: () => void;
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
  extra,
  visibilityControl,
  onCopyShareLink,
  action,
}: PagePropertiesProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  function handleShareClick() {
    if (!onCopyShareLink) return;
    onCopyShareLink();
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 1800);
  }

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] pb-3.5 text-xs">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[var(--text-secondary)]">
        <span className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Terakhir diubah</span>
        </span>
        <span className="text-[var(--text-primary)]">
          {formatNotionTimestamp(updatedAt)}
        </span>
        {visibilityControl && <span className="print-hidden">{visibilityControl}</span>}
        {onCopyShareLink && (
          <button
            type="button"
            onClick={handleShareClick}
            title="Salin tautan mode baca langsung ke papan klip"
            className="print-hidden inline-flex min-h-[28px] items-center gap-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-[var(--accent)]" strokeWidth={2} aria-hidden="true" />
                <span className="text-[var(--accent)]">Tersalin</span>
              </>
            ) : (
              <>
                <Link2 className="h-3 w-3 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Salin Link</span>
              </>
            )}
          </button>
        )}
        {extra && <span className="print-hidden">{extra}</span>}
      </div>
      {action && <div className="print-hidden max-w-full">{action}</div>}
    </div>
  );
});
