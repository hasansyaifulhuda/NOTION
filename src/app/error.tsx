"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle, BookOpen, Home, RotateCcw } from "lucide-react";

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      console.error("[cloudnote] Unhandled application error:", error);
    }
  }, [error]);

  return (
    <main className="flex min-h-dvh w-full flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-12 text-[var(--text-primary)]">
      <div className="w-full max-w-md rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center shadow-sm sm:p-8">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[var(--danger)]/35 bg-[var(--danger-bg)] text-[var(--danger)]">
          <AlertTriangle className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
        </div>

        <h1 className="font-editorial text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          Terjadi kesalahan tak terduga
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
          Halaman mengalami gangguan saat dimuat. Anda dapat mencoba memuat ulang
          atau kembali ke beranda.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-4 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>

          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-[6px] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)]"
          >
            <Home className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Kembali ke Beranda</span>
          </Link>
        </div>

        <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-secondary)]">
          <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
          <span className="font-editorial font-semibold tracking-wider">cloudnote</span>
        </div>
      </div>
    </main>
  );
}
