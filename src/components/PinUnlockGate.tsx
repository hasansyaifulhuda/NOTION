"use client";

import { useState } from "react";
import { ArrowLeft, KeyRound, Loader2 } from "lucide-react";
import { PageIcon } from "@/components/PageIcon";

interface PinUnlockGateProps {
  rootTitle: string;
  rootIcon: string | null;
  isFolder: boolean;
  onVerify: (pin: string) => Promise<void>;
  onGoHome: () => void;
}

export function PinUnlockGate({
  rootTitle,
  rootIcon,
  isFolder,
  onVerify,
  onGoHome,
}: PinUnlockGateProps) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = pin.trim();
    if (!/^\d{4,12}$/.test(cleaned)) {
      setError("PIN harus 4-12 digit angka.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onVerify(cleaned);
    } catch (err) {
      setError(err instanceof Error ? err.message : "PIN tidak sesuai.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] w-full items-center justify-center px-3 py-6">
      <section
        aria-label="Masukkan PIN"
        className="w-full max-w-sm rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6"
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] border border-[#cb912f]/35 bg-[#cb912f]/10 text-[#cb912f]">
            <KeyRound className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="flex min-w-0 items-center gap-1.5">
            <PageIcon
              icon={rootIcon}
              fallback={isFolder ? "folder" : "file"}
              className="h-4 w-4 shrink-0"
            />
            <h1 className="truncate font-editorial text-lg font-semibold text-[var(--text-primary)]">
              {rootTitle}
            </h1>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
          <input
            id="guest-pin-gate-input"
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="one-time-code"
            autoFocus
            maxLength={12}
            aria-label="Masukkan PIN"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            placeholder="Masukkan PIN"
            className="min-h-[42px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 font-code text-sm tracking-widest text-[var(--text-primary)] placeholder:tracking-normal focus:border-[var(--accent)] focus:outline-none"
          />

          {error && (
            <p role="alert" className="text-xs font-medium text-[var(--danger)]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Beranda</span>
            </button>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>Buka</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
