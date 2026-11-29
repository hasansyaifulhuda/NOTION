"use client";

import { useState } from "react";
import { Image as ImageIcon, X } from "lucide-react";
import { sanitizeCoverUrl } from "@/lib/sanitize";

export const COVER_PRESETS: Array<{
  id: string;
  label: string;
  style: string;
}> = [
  {
    id: "preset:sand",
    label: "Kertas Pasir",
    style: "linear-gradient(120deg, #e9e2d0 0%, #dcd2bc 100%)",
  },
  {
    id: "preset:sage",
    label: "Daun Sage",
    style: "linear-gradient(120deg, #d7e3db 0%, #b7cebf 100%)",
  },
  {
    id: "preset:moss",
    label: "Lumut Hutan",
    style: "linear-gradient(120deg, #2f5d4a 0%, #44725e 100%)",
  },
  {
    id: "preset:terracotta",
    label: "Tanah Liat",
    style: "linear-gradient(120deg, #d6b6a5 0%, #c19782 100%)",
  },
  {
    id: "preset:stone",
    label: "Batu Hangat",
    style: "#cfc8ba",
  },
  {
    id: "preset:olive-mist",
    label: "Kabut Zaitun",
    style: "linear-gradient(120deg, #cfd6c4 0%, #e5e1d5 100%)",
  },
];

const COVER_PRESET_IDS = new Set(COVER_PRESETS.map((item) => item.id));

function resolveCoverStyle(coverUrl: string): string | null {
  const safe = sanitizeCoverUrl(coverUrl, COVER_PRESET_IDS);
  if (!safe) return null;
  const preset = COVER_PRESETS.find((item) => item.id === safe);
  if (preset) return preset.style;
  return `url("${safe}") center / cover no-repeat`;
}

interface CoverBannerProps {
  coverUrl: string | null;
  editable: boolean;
  onChangeCover: (coverUrl: string | null) => void;
}

export function CoverBanner({
  coverUrl,
  editable,
  onChangeCover,
}: CoverBannerProps) {
  const [pickerOpen, setPickerOpen] = useState(false);

  const resolvedCover = coverUrl ? resolveCoverStyle(coverUrl) : null;

  if (!resolvedCover && !editable) return null;

  return (
    <div className="mb-6">
      {resolvedCover ? (
        <div className="relative h-44 w-full overflow-hidden rounded-[10px] border border-[var(--border-subtle)] sm:h-52">
          <div
            className="h-full w-full"
            style={{ background: resolvedCover }}
          />
          {editable && (
            <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPickerOpen((prev) => !prev)}
                className="min-h-[36px] rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                Ganti Sampul
              </button>
              <button
                type="button"
                onClick={() => {
                  setPickerOpen(false);
                  onChangeCover(null);
                }}
                aria-label="Hapus sampul halaman"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      ) : (
        editable && (
          <button
            type="button"
            onClick={() => setPickerOpen((prev) => !prev)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] px-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Tambah Sampul</span>
          </button>
        )
      )}

      {editable && pickerOpen && (
        <div className="mt-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Pilih Sampul Organik
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {COVER_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onChangeCover(preset.id);
                  setPickerOpen(false);
                }}
                title={preset.label}
                aria-label={`Pilih sampul ${preset.label}`}
                style={{ background: preset.style }}
                className={`h-10 rounded-[6px] border transition-transform hover:scale-[1.02] ${
                  coverUrl === preset.id
                    ? "border-2 border-[var(--accent)]"
                    : "border-[var(--border-subtle)]"
                }`}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
