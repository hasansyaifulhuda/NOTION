"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, RotateCcw, Trash2 } from "lucide-react";

interface TopPillToastProps {
  message: string | null;
  onDismiss: () => void;
}

function pickToastIcon(message: string) {
  const lower = message.toLowerCase();
  if (lower.includes("reset")) {
    return { Icon: RotateCcw, colorClass: "text-[var(--accent)]" };
  }
  if (lower.includes("sampah") || lower.includes("hapus")) {
    return { Icon: Trash2, colorClass: "text-[var(--danger)]" };
  }
  if (lower.includes("gagal") || lower.includes("belum")) {
    return { Icon: AlertCircle, colorClass: "text-[var(--text-secondary)]" };
  }
  return { Icon: CheckCircle2, colorClass: "text-[var(--accent)]" };
}

export function TopPillToast({ message, onDismiss }: TopPillToastProps) {
  const [renderedMessage, setRenderedMessage] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [progressKey, setProgressKey] = useState(0);
  const manualDismissTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (manualDismissTimerRef.current !== null) {
        window.clearTimeout(manualDismissTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!message) {
      setVisible(false);
      const cleanup = window.setTimeout(() => setRenderedMessage(null), 260);
      return () => window.clearTimeout(cleanup);
    }

    setRenderedMessage(message);
    setProgressKey((prev) => prev + 1);
    const enterFrame = window.requestAnimationFrame(() => setVisible(true));

    const hideTimer = window.setTimeout(() => {
      setVisible(false);
    }, 1500);

    const removeTimer = window.setTimeout(() => {
      onDismiss();
    }, 1760);

    return () => {
      window.cancelAnimationFrame(enterFrame);
      window.clearTimeout(hideTimer);
      window.clearTimeout(removeTimer);
    };
  }, [message, onDismiss]);

  if (!renderedMessage) return null;

  const { Icon, colorClass } = pickToastIcon(renderedMessage);

  return (
    <div
      aria-live="polite"
      className="print-hidden pointer-events-none fixed left-1/2 top-4 z-50 -translate-x-1/2 px-4"
    >
      <button
        type="button"
        onClick={() => {
          setVisible(false);
          if (manualDismissTimerRef.current !== null) {
            window.clearTimeout(manualDismissTimerRef.current);
          }
          manualDismissTimerRef.current = window.setTimeout(() => {
            manualDismissTimerRef.current = null;
            onDismiss();
          }, 220);
        }}
        style={{
          transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
        }}
        className={`pointer-events-auto relative overflow-hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 px-4 py-2 shadow-lg backdrop-blur-md transition-all duration-250 ${
          visible
            ? "translate-y-0 scale-100 opacity-100"
            : "-translate-y-6 scale-95 opacity-0"
        }`}
      >
        <span className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
          <Icon className={`h-3.5 w-3.5 shrink-0 ${colorClass}`} strokeWidth={1.75} aria-hidden="true" />
          <span className="max-w-[75vw] truncate sm:max-w-md">{renderedMessage}</span>
        </span>
        <span
          key={progressKey}
          aria-hidden="true"
          className="absolute bottom-0 left-0 right-0 h-[2px] origin-left bg-[var(--accent)]/70"
          style={{
            animation: "shanz-toast-shrink 1.5s linear forwards",
          }}
        />
      </button>
    </div>
  );
}
