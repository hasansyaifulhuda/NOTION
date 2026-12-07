"use client";

import { Component, type ReactNode } from "react";

const CHUNK_RELOAD_KEY = "cloudnote_chunk_reload_at";

function isChunkLoadError(error: Error): boolean {
  return (
    error.name === "ChunkLoadError" ||
    /loading chunk|chunkloaderror|failed to fetch dynamically imported module/i.test(
      error.message
    )
  );
}

export class ChunkErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: Error): void {
    if (typeof window === "undefined" || !isChunkLoadError(error)) return;
    try {
      const last = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || "0");
      if (Date.now() - last > 15_000) {
        window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
        window.location.reload();
      }
    } catch {
      // sessionStorage may be blocked in strict privacy contexts.
    }
  }

  render(): ReactNode {
    if (this.state.failed) {
      return (
        <div
          role="alert"
          className="my-4 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--text-primary)]"
        >
          <span>Versi aplikasi diperbarui atau modul gagal dimuat.</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-[6px] bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
          >
            Muat Ulang
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
