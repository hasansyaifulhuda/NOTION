"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Globe, KeyRound, Loader2, Lock } from "lucide-react";
import type { PageVisibilityMode } from "@/types/workspace";

interface VisibilitySelectorProps {
  visibility: PageVisibilityMode;
  hasPin?: boolean;
  isFolder?: boolean;
  disabled?: boolean;
  onApply: (
    nextMode: PageVisibilityMode,
    options?: { pin?: string; keepExistingPin?: boolean }
  ) => Promise<void>;
}

const MODE_LABELS: Record<PageVisibilityMode, string> = {
  public: "Publik",
  private: "Pribadi",
  pin: "Dilindungi PIN",
};

export function VisibilitySelector({
  visibility,
  hasPin = false,
  isFolder = false,
  disabled = false,
  onApply,
}: VisibilitySelectorProps) {
  const [open, setOpen] = useState(false);
  const [selectedMode, setSelectedMode] = useState<PageVisibilityMode>(visibility);
  const [pinInput, setPinInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelectedMode(visibility);
  }, [visibility]);

  useEffect(() => {
    if (!open) {
      setPinInput("");
      setErrorMsg(null);
      return;
    }
    function handleOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        if (!saving) setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape" && !saving) setOpen(false);
    }
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [open, saving]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedPin = pinInput.trim();
    if (selectedMode === "pin") {
      if (trimmedPin && !/^\d{4,12}$/.test(trimmedPin)) {
        setErrorMsg("PIN harus 4 hingga 12 digit angka.");
        return;
      }
      if (!trimmedPin && !hasPin) {
        setErrorMsg("Masukkan 4 hingga 12 digit PIN numerik.");
        return;
      }
    }

    setSaving(true);
    try {
      await onApply(selectedMode, {
        pin: trimmedPin || undefined,
        keepExistingPin: selectedMode === "pin" && !trimmedPin && hasPin,
      });
      setOpen(false);
      setPinInput("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memperbarui visibilitas."
      );
    } finally {
      setSaving(false);
    }
  }

  const badgeTone =
    visibility === "public"
      ? "border-[var(--accent)]/35 bg-[var(--accent)]/10 text-[var(--accent)]"
      : visibility === "pin"
        ? "border-[#cb912f]/40 bg-[#cb912f]/10 text-[#cb912f]"
        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]";

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Atur visibilitas: Publik, Pribadi, atau Dilindungi PIN"
        className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-[6px] border px-2 text-xs font-medium transition-colors hover:opacity-90 disabled:opacity-50 ${badgeTone}`}
      >
        {visibility === "public" ? (
          <Globe className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
        ) : visibility === "pin" ? (
          <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Lock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
        )}
        <span>{MODE_LABELS[visibility]}</span>
      </button>

      {open && (
        <form
          onSubmit={(e) => void handleSave(e)}
          role="dialog"
          aria-label="Pengaturan visibilitas halaman"
          className="absolute left-0 top-9 z-40 w-[290px] max-w-[calc(100vw-2rem)] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 shadow-lg"
        >
          <p className="text-xs font-semibold text-[var(--text-primary)]">
            Visibilitas {isFolder ? "Folder & Isinya" : "Halaman"}
          </p>

          <div className="mt-2 space-y-1.5">
            {(
              [
                {
                  value: "public" as const,
                  title: "Publik",
                  desc: "Tampil di halaman depan dan bisa dibaca semua pengunjung.",
                  Icon: Globe,
                },
                {
                  value: "pin" as const,
                  title: "Dilindungi PIN",
                  desc: "Tersembunyi dari halaman depan; hanya bisa dibuka lewat link langsung + PIN.",
                  Icon: KeyRound,
                },
                {
                  value: "private" as const,
                  title: "Privat",
                  desc: "Hanya bisa diakses oleh Admin.",
                  Icon: Lock,
                },
              ]
            ).map(({ value, title, desc, Icon }) => {
              const active = selectedMode === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setSelectedMode(value);
                    setErrorMsg(null);
                  }}
                  className={`flex w-full items-start gap-2 rounded-[7px] border px-2.5 py-2 text-left transition-colors ${
                    active
                      ? "border-[var(--accent)] bg-[var(--bg-active)]"
                      : "border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <Icon
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      active ? "text-[var(--accent)]" : "text-[var(--text-secondary)]"
                    }`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--text-primary)]">
                        {title}
                      </span>
                      {active && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-secondary)]">
                      {desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {selectedMode === "pin" && (
            <div className="mt-2.5">
              <label
                htmlFor="visibility-pin-input"
                className="block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                {hasPin ? "Ubah PIN Numerik (opsional)" : "PIN Numerik (4-12 digit)"}
              </label>
              <input
                id="visibility-pin-input"
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="new-password"
                maxLength={12}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
                placeholder={hasPin ? "Kosongkan jika tetap pakai PIN lama" : "Contoh: 2501"}
                className="mt-1 min-h-[36px] w-full rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 font-code text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          )}

          {errorMsg && (
            <p role="alert" className="mt-2 text-[11px] font-medium text-[var(--danger)]">
              {errorMsg}
            </p>
          )}

          <div className="mt-3 flex items-center justify-end gap-1.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => setOpen(false)}
              className="min-h-[32px] rounded-[6px] px-2.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[6px] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>Simpan</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
