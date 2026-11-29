import Link from "next/link";
import { BookOpen, FileQuestion, Home } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh w-full flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-12 text-[var(--text-primary)]">
      <div className="w-full max-w-md rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center shadow-sm sm:p-8">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--accent)]">
          <FileQuestion className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
        </div>

        <p className="font-code text-xs font-medium uppercase tracking-widest text-[var(--accent)]">
          404
        </p>
        <h1 className="mt-1.5 font-editorial text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          Halaman tidak ditemukan
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
          Tautan yang Anda buka tidak tersedia, telah dipindahkan, atau bersifat
          pribadi.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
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
