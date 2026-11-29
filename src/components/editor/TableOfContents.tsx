"use client";

import { BookOpen, List } from "lucide-react";
import { useActiveHeadingIndex } from "@/components/editor/HeadingMinibar";

export interface TocHeading {
  index: number;
  level: 1 | 2 | 3;
  text: string;
}

interface TableOfContentsProps {
  headings: TocHeading[];
  wordCount: number;
  onJumpToHeading: (headingIndex: number) => void;
}

export function TableOfContents({
  headings,
  wordCount,
  onJumpToHeading,
}: TableOfContentsProps) {
  const [activeIndex, setActiveIndex] = useActiveHeadingIndex(headings);
  const readingMinutes = wordCount === 0 ? 0 : Math.max(1, Math.ceil(wordCount / 200));

  return (
    <aside
      aria-label="Statistik dan daftar isi"
      className="mt-8 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
        <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
          <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
          <span>Statistik Bacaan</span>
        </span>
        <span>
          {wordCount.toLocaleString("id-ID")} kata · {readingMinutes} menit baca
        </span>
      </div>

      {headings.length > 0 && (
        <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <List className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Daftar Isi</span>
          </p>
          <ul className="mt-2 space-y-1">
            {headings.map((item) => {
              const isActive = item.index === activeIndex;
              return (
                <li
                  key={`${item.index}-${item.text}`}
                  style={{ paddingLeft: `${(item.level - 1) * 12}px` }}
                >
                  <button
                    type="button"
                    aria-current={isActive ? "location" : undefined}
                    onClick={() => {
                      setActiveIndex(item.index);
                      onJumpToHeading(item.index);
                    }}
                    className={`w-full truncate rounded-[4px] px-1.5 py-1 text-left text-xs transition-colors ${
                      isActive
                        ? "bg-[var(--bg-active)] font-medium text-[var(--accent)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {item.text || "Judul kosong"}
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
