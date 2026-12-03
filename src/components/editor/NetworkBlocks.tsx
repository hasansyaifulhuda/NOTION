"use client";

import { memo, useEffect, useRef, useState } from "react";
import { Check, Copy, Cpu, Network, Terminal, WrapText } from "lucide-react";
import type {
  EditorBlock,
  MultiPlatformSnippets,
  WorkspacePage,
} from "@/types/workspace";
import { HighlightedCodeSurface } from "@/components/editor/CodeBlockView";
import { InlineText } from "@/components/editor/InlineText";
import { AutoGrowCellTextarea } from "@/components/editor/SpecialBlocks";

type PlatformKey = keyof MultiPlatformSnippets;

const PLATFORM_TABS: Array<{
  key: PlatformKey;
  label: string;
  activeClass: string;
  placeholder: string;
  Icon: typeof Terminal;
}> = [
  {
    key: "cisco",
    label: "Cisco",
    activeClass: "border-[#38bdf8] text-[#7dd3fc] bg-[#38bdf8]/12",
    placeholder:
      "Router(config)# interface GigabitEthernet0/0\nRouter(config-if)# ip address 192.168.10.1 255.255.255.0\nRouter(config-if)# no shutdown",
    Icon: Network,
  },
  {
    key: "mikrotik",
    label: "MikroTik",
    activeClass: "border-[#fbbf24] text-[#fcd34d] bg-[#fbbf24]/12",
    placeholder:
      "[admin@MikroTik] > /ip address add address=192.168.10.1/24 interface=ether2\n[admin@MikroTik] > /ip address print",
    Icon: Cpu,
  },
  {
    key: "linux",
    label: "Linux",
    activeClass: "border-[#34d399] text-[#6ee7b7] bg-[#34d399]/12",
    placeholder:
      "user@ubuntu:~$ sudo ip addr add 192.168.10.1/24 dev eth0\nuser@ubuntu:~$ sudo ip link set eth0 up",
    Icon: Terminal,
  },
];

export const MultiPlatformConfigBlockView = memo(function MultiPlatformConfigBlockView({
  block,
  isAdmin,
  onChange,
}: {
  block: EditorBlock;
  isAdmin: boolean;
  onChange: (patch: Partial<EditorBlock>) => void;
}) {
  const [activeTab, setActiveTab] = useState<PlatformKey>("cisco");
  const [copiedTab, setCopiedTab] = useState<PlatformKey | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const wordWrap = Boolean(block.wrap);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const platforms: MultiPlatformSnippets = {
    cisco: block.platforms?.cisco ?? "",
    mikrotik: block.platforms?.mikrotik ?? "",
    linux: block.platforms?.linux ?? "",
  };

  const activeMeta =
    PLATFORM_TABS.find((t) => t.key === activeTab) ?? PLATFORM_TABS[0]!;
  const activeCode = platforms[activeTab];

  async function handleCopy() {
    if (!activeCode) return;
    try {
      await navigator.clipboard?.writeText(activeCode);
      setCopiedTab(activeTab);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedTab((prev) => (prev === activeTab ? null : prev));
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      // Ignore clipboard denials.
    }
  }

  return (
    <div className="my-3 overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[#191816] text-[#f1ede4]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#201e1b] px-2.5 py-1.5">
        <div role="tablist" aria-label="Pilih platform konfigurasi" className="flex flex-wrap items-center gap-1">
          {PLATFORM_TABS.map((tab) => {
            const Icon = tab.Icon;
            const isSelected = activeTab === tab.key;
            const hasContent = platforms[tab.key].trim().length > 0;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-[5px] border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  isSelected
                    ? tab.activeClass
                    : "border-transparent text-[#b8b1a3] hover:bg-white/8 hover:text-[#f1ede4]"
                }`}
              >
                <Icon className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                <span>{tab.label}</span>
                {isAdmin && hasContent && !isSelected && (
                  <span className="h-1.5 w-1.5 rounded-full bg-white/40" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        <div className="print-hidden flex items-center gap-1.5">
          {isAdmin && (
            <button
              type="button"
              onClick={() => onChange({ wrap: !wordWrap })}
              aria-pressed={wordWrap}
              aria-label="Bungkus teks (Word Wrap)"
              title={wordWrap ? "Matikan bungkus teks" : "Aktifkan bungkus teks (Word Wrap)"}
              className={`flex h-6 items-center gap-1 rounded-[4px] border px-2 text-[11px] transition-colors ${
                wordWrap
                  ? "border-[#6fb396]/50 bg-[#6fb396]/20 text-[#83c2a7]"
                  : "border-white/10 bg-white/5 text-[#b8b1a3] hover:bg-white/15 hover:text-white"
              }`}
            >
              <WrapText className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">Wrap</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label={`Salin konfigurasi ${activeMeta.label}`}
            title={copiedTab === activeTab ? "Tersalin!" : `Salin ${activeMeta.label}`}
            className="flex h-6 items-center gap-1 rounded-[4px] border border-white/10 bg-white/5 px-2 text-[11px] text-[#d6cfc2] transition-colors hover:bg-white/15 hover:text-white"
          >
            {copiedTab === activeTab ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#6ee7b7]" strokeWidth={1.75} aria-hidden="true" />
                <span className="text-[#6ee7b7]">Tersalin!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Salin</span>
              </>
            )}
          </button>
        </div>
      </div>

      <HighlightedCodeSurface
        code={activeCode}
        language={activeTab}
        isAdmin={isAdmin}
        wordWrap={wordWrap}
        placeholder={activeMeta.placeholder}
        ariaLabel={`Konfigurasi ${activeMeta.label}`}
        onChangeCode={(nextCode) =>
          onChange({
            platforms: {
              ...platforms,
              [activeTab]: nextCode,
            },
          })
        }
      />
    </div>
  );
});

export const LabStepBlockView = memo(function LabStepBlockView({
  block,
  stepNumber,
  isAdmin,
  allPages,
  onSelectPageById,
  onChange,
  onSelectText,
}: {
  block: EditorBlock;
  stepNumber: number;
  isAdmin: boolean;
  allPages: WorkspacePage[];
  onSelectPageById: (pageId: string) => void;
  onChange: (patch: Partial<EditorBlock>) => void;
  onSelectText: (el: HTMLTextAreaElement) => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const stepBadge = `Step ${String(stepNumber).padStart(2, "0")}`;
  const textValue = block.text ?? "";

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(44, el.scrollHeight)}px`;
  }, [textValue, isAdmin]);

  return (
    <div className="my-3 rounded-[10px] border border-[var(--border-subtle)] border-l-[3px] border-l-[var(--accent)] bg-[var(--bg-surface)]/75 px-4 py-3.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="inline-flex shrink-0 items-center rounded-full bg-[var(--accent)] px-2.5 py-0.5 font-code text-[11px] font-semibold tracking-wide text-[var(--accent-contrast)]">
          {stepBadge}
        </span>

        {isAdmin ? (
          <AutoGrowCellTextarea
            id={`lab-step-title-${block.id}`}
            name={`lab-step-title-${block.id}`}
            value={block.title ?? ""}
            onChange={(val) => onChange({ title: val })}
            placeholder="Judul langkah praktikum (mis. Konfigurasi IP Interface)..."
            ariaLabel={`Judul ${stepBadge}`}
            className="min-w-0 flex-1 text-sm font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 sm:text-[15px]"
          />
        ) : (
          <h4 className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm font-semibold leading-snug text-[var(--text-primary)] sm:text-[15px]">
            {block.title?.trim() || stepBadge}
          </h4>
        )}
      </div>

      <div className="mt-2 text-sm leading-[1.7] text-[var(--text-primary)]">
        {isAdmin ? (
          <textarea
            ref={textareaRef}
            id={`lab-step-body-${block.id}`}
            name={`lab-step-body-${block.id}`}
            autoComplete="off"
            rows={2}
            value={textValue}
            onChange={(e) => onChange({ text: e.target.value })}
            onSelect={(e) => onSelectText(e.currentTarget)}
            onMouseUp={(e) => onSelectText(e.currentTarget)}
            onKeyUp={(e) => onSelectText(e.currentTarget)}
            placeholder="Tulis deskripsi instruksi praktikum di sini..."
            aria-label={`Instruksi ${stepBadge}`}
            className="block w-full resize-none overflow-hidden border-none bg-transparent text-sm leading-[1.7] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none"
          />
        ) : textValue.trim() ? (
          <div className="break-words">
            <InlineText
              text={textValue}
              allPages={allPages}
              onSelectPageById={onSelectPageById}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
});
