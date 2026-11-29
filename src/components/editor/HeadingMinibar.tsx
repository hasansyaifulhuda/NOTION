"use client";

import { useEffect, useRef, useState } from "react";
import { ListTree } from "lucide-react";

export interface TocHeading {
  index: number;
  level: 1 | 2 | 3;
  text: string;
}

interface HeadingMinibarProps {
  headings: TocHeading[];
  onJumpToHeading: (headingIndex: number) => void;
}

const BAR_WIDTH: Record<1 | 2 | 3, string> = {
  1: "w-5",
  2: "w-3.5",
  3: "w-2.5",
};

export function useActiveHeadingIndex(headings: TocHeading[]): [number, (idx: number) => void] {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (headings.length === 0 || typeof window === "undefined") {
      return;
    }

    const elements = Array.from(
      document.querySelectorAll<HTMLElement>("[data-heading-block]")
    );
    if (elements.length === 0) return;

    let rafId: number | null = null;
    function syncActiveHeading() {
      rafId = null;
      const offsetTop = 104;
      let current = 0;
      for (let i = 0; i < elements.length; i++) {
        const rect = elements[i]!.getBoundingClientRect();
        if (rect.top <= offsetTop) {
          current = i;
        } else {
          break;
        }
      }
      setActiveIndex(current);
    }

    function onScroll() {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(syncActiveHeading);
    }

    syncActiveHeading();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [headings]);

  return [activeIndex, setActiveIndex];
}

export function HeadingMinibar({
  headings,
  onJumpToHeading,
}: HeadingMinibarProps) {
  const [hovered, setHovered] = useState(false);
  const [activeIndex, setActiveIndex] = useActiveHeadingIndex(headings);

  if (headings.length === 0) return null;

  return (
    <aside
      aria-label="Navigasi cepat heading"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="fixed right-5 top-1/2 z-20 hidden -translate-y-1/2 flex-col items-end xl:flex"
    >
      <div className="flex flex-col items-end gap-1.5 py-2 pl-4">
        {headings.map((h) => {
          const isActive = h.index === activeIndex;
          return (
            <button
              key={`${h.index}-${h.text}`}
              type="button"
              onClick={() => {
                setActiveIndex(h.index);
                onJumpToHeading(h.index);
              }}
              aria-label={`Lompat ke ${h.text}`}
              title={h.text}
              className="group flex h-2.5 items-center justify-end"
            >
              <span
                className={`block rounded-full transition-all ${BAR_WIDTH[h.level]} ${
                  isActive
                    ? "h-[3px] bg-[var(--accent)]"
                    : "h-[2px] bg-[var(--border-control)]/70 group-hover:bg-[var(--accent)]"
                }`}
              />
            </button>
          );
        })}
      </div>

      {hovered && (
        <div className="absolute right-8 top-1/2 w-64 -translate-y-1/2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2 shadow-lg">
          <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Daftar Isi
          </p>
          <ul className="max-h-72 space-y-0.5 overflow-y-auto">
            {headings.map((h) => {
              const isActive = h.index === activeIndex;
              return (
                <li
                  key={`popover-${h.index}-${h.text}`}
                  style={{ paddingLeft: `${(h.level - 1) * 10}px` }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveIndex(h.index);
                      setHovered(false);
                      onJumpToHeading(h.index);
                    }}
                    className={`w-full truncate rounded-[5px] px-2 py-1.5 text-left text-xs transition-colors ${
                      isActive
                        ? "bg-[var(--bg-active)] font-medium text-[var(--accent)]"
                        : "text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    {h.text || "Judul kosong"}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </aside>
  );
}

export function MobileTocButton({
  headings,
  onJumpToHeading,
}: HeadingMinibarProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useActiveHeadingIndex(headings);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (headings.length === 0) return null;

  return (
    <div ref={rootRef} className="relative xl:hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Buka Daftar Isi halaman"
        title="Daftar Isi"
        className="inline-flex min-h-[30px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
      >
        <ListTree className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
        <span>Daftar Isi</span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Daftar isi halaman"
          className="absolute left-0 top-full z-40 mt-1.5 w-64 max-w-[calc(100vw-2rem)] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2 shadow-lg"
        >
          <p className="border-b border-[var(--border-subtle)] px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Daftar Isi ({headings.length})
          </p>
          <ul className="mt-1.5 max-h-64 space-y-0.5 overflow-y-auto">
            {headings.map((h) => {
              const isActive = h.index === activeIndex;
              return (
                <li
                  key={`mob-${h.index}-${h.text}`}
                  style={{ paddingLeft: `${(h.level - 1) * 10}px` }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActiveIndex(h.index);
                      setOpen(false);
                      onJumpToHeading(h.index);
                    }}
                    className={`w-full truncate rounded-[5px] px-2 py-1.5 text-left text-xs transition-colors ${
                      isActive
                        ? "bg-[var(--bg-active)] font-medium text-[var(--accent)]"
                        : "text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    {h.text || "Judul kosong"}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
