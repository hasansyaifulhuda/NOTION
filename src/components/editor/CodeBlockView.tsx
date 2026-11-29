"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Cpu,
  ListOrdered,
  Network,
  SquareTerminal,
  Terminal,
  WrapText,
} from "lucide-react";
import { renderMermaidSvg } from "@/lib/mermaidRender";
import { highlightCodeLine, TOKEN_COLOR_CLASS } from "@/lib/syntaxHighlight";
import type { EditorBlock } from "@/types/workspace";

export const PROGRAMMING_LANGUAGES = [
  { value: "bash", label: "Bash / Linux" },
  { value: "python", label: "Python" },
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
  { value: "sql", label: "SQL" },
  { value: "php", label: "PHP" },
  { value: "cpp", label: "C++" },
  { value: "java", label: "Java" },
  { value: "json", label: "JSON" },
  { value: "yaml", label: "YAML" },
  { value: "", label: "Plain Text" },
];

type TerminalPresetKey = "cisco" | "linux" | "mikrotik" | "output";

type TerminalPreset = {
  badge: string;
  placeholder: string;
  badgeClass: string;
  headerBg: string;
  bodyBg: string;
  Icon: typeof Terminal;
};

const TERMINAL_PRESETS: Record<TerminalPresetKey, TerminalPreset> = {
  cisco: {
    badge: "CISCO",
    placeholder:
      "Router> enable\nRouter# configure terminal\nRouter(config)# interface GigabitEthernet0/0\nRouter(config-if)# ip address 192.168.1.1 255.255.255.0\nRouter(config-if)# no shutdown",
    badgeClass: "border-[#38bdf8]/35 bg-[#38bdf8]/15 text-[#7dd3fc]",
    headerBg: "bg-[#151a22]",
    bodyBg: "bg-[#191816]",
    Icon: Network,
  },
  linux: {
    badge: "LINUX BASH",
    placeholder:
      "# Cek informasi antarmuka jaringan sebagai user biasa\nuser$ ip addr show\nuser$ ping -c 4 8.8.8.8\n\n# Konfigurasi sistem & paket sebagai root\nroot# apt update && apt upgrade -y\nroot# systemctl status networking",
    badgeClass: "border-[#34d399]/35 bg-[#34d399]/15 text-[#6ee7b7]",
    headerBg: "bg-[#141c18]",
    bodyBg: "bg-[#191816]",
    Icon: Terminal,
  },
  mikrotik: {
    badge: "MIKROTIK ROUTEROS",
    placeholder:
      "[admin@MikroTik] > /ip address add address=192.168.88.1/24 interface=ether2\n[admin@MikroTik] > /ip firewall nat add chain=srcnat out-interface=ether1 action=masquerade",
    badgeClass: "border-[#fbbf24]/35 bg-[#fbbf24]/15 text-[#fcd34d]",
    headerBg: "bg-[#1e1913]",
    bodyBg: "bg-[#191816]",
    Icon: Cpu,
  },
  output: {
    badge: "OUTPUT VERIFIKASI",
    placeholder:
      "PING 192.168.10.1 (192.168.10.1) 56(84) bytes of data.\n64 bytes from 192.168.10.1: icmp_seq=1 ttl=64 time=0.42 ms\n--- 192.168.10.1 ping statistics ---\n1 packets transmitted, 1 received, 0% packet loss",
    badgeClass: "border-[#2dd4bf]/35 bg-[#2dd4bf]/15 text-[#5eead4]",
    headerBg: "bg-[#121a1c]",
    bodyBg: "bg-[#14191a]",
    Icon: SquareTerminal,
  },
};

export function HighlightedCodeSurface({
  code,
  language,
  isAdmin,
  wordWrap,
  showLineNumbers = true,
  placeholder,
  ariaLabel,
  maxHeightClass = "max-h-[380px]",
  onChangeCode,
}: {
  code: string;
  language: string;
  isAdmin: boolean;
  wordWrap: boolean;
  showLineNumbers?: boolean;
  placeholder: string;
  ariaLabel: string;
  maxHeightClass?: string;
  onChangeCode: (nextCode: string) => void;
}) {
  const lines = useMemo(() => code.split("\n"), [code]);
  const highlightedLines = useMemo(
    () => lines.map((line) => highlightCodeLine(line, language)),
    [lines, language]
  );

  function handleTabKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Tab") return;
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const updated = `${code.slice(0, start)}  ${code.slice(end)}`;
    onChangeCode(updated);
    window.requestAnimationFrame(() => {
      el.selectionStart = start + 2;
      el.selectionEnd = start + 2;
    });
  }

  // Admin and Guest share the exact same layout: line numbers shown only when wrap is off.
  return (
    <div
      className={`${maxHeightClass} ${
        wordWrap ? "overflow-x-hidden overflow-y-auto" : "overflow-auto"
      }`}
    >
      <div
        className={`flex items-stretch ${
          wordWrap ? "w-full" : "w-max min-w-full"
        }`}
      >
        {showLineNumbers && !wordWrap && (
          <div
            aria-hidden="true"
            className="sticky left-0 z-10 shrink-0 select-none border-r border-white/8 bg-[#161513] py-3 pl-3 pr-2.5 text-right font-code text-[12px] leading-[22px] tabular-nums text-[#6d675c]"
          >
            {lines.map((_, idx) => (
              <div key={idx} className="h-[22px] leading-[22px]">
                {idx + 1}
              </div>
            ))}
          </div>
        )}

        <div className="relative min-w-0 flex-1 px-3.5 py-3">
          <pre
            aria-hidden={isAdmin ? "true" : undefined}
            className={`font-code m-0 text-[13px] leading-[22px] text-[#f1ede4] ${
              wordWrap ? "whitespace-pre-wrap break-words" : "whitespace-pre"
            }`}
          >
            {code.length === 0 ? (
              isAdmin ? (
                <span className="text-[#787266]">{placeholder}</span>
              ) : (
                " "
              )
            ) : (
              highlightedLines.map((tokens, lineIdx) => (
                <div
                  key={lineIdx}
                  className={
                    wordWrap
                      ? "min-h-[22px] leading-[22px]"
                      : "h-[22px] leading-[22px]"
                  }
                >
                  {tokens.length === 0
                    ? " "
                    : tokens.map((tok, tIdx) => (
                        <span key={tIdx} className={TOKEN_COLOR_CLASS[tok.kind]}>
                          {tok.text}
                        </span>
                      ))}
                </div>
              ))
            )}
          </pre>

          {isAdmin && (
            <textarea
              value={code}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              onChange={(e) => onChangeCode(e.target.value)}
              onKeyDown={handleTabKey}
              aria-label={ariaLabel}
              className={`font-code absolute inset-0 h-full w-full resize-none overflow-hidden bg-transparent px-3.5 py-3 text-[13px] leading-[22px] text-transparent caret-[#f1ede4] selection:bg-white/20 focus:outline-none ${
                wordWrap ? "whitespace-pre-wrap break-words" : "whitespace-pre"
              }`}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function MermaidDiagramPreview({ code }: { code: string }) {
  const uniqueId = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const source = code.trim();
    if (!source) {
      if (containerRef.current) containerRef.current.innerHTML = "";
      setErrorText(null);
      return;
    }

    async function renderDiagram() {
      try {
        const svg = await renderMermaidSvg(
          `mmd-${uniqueId}-${Date.now()}`,
          source
        );
        if (!cancelled && containerRef.current) {
          containerRef.current.innerHTML = svg;
          setErrorText(null);
        }
      } catch (error) {
        if (!cancelled) {
          setErrorText(
            error instanceof Error ? error.message : "Sintaks diagram Mermaid belum valid."
          );
        }
      }
    }

    const timer = window.setTimeout(() => void renderDiagram(), 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [code, uniqueId]);

  return (
    <div className="flex min-h-[240px] items-center overflow-x-auto bg-[#18181b] p-6 text-[#f3f4f6]">
      {errorText ? (
        <p className="mx-auto font-code text-xs text-rose-400">{errorText}</p>
      ) : (
        <div
          ref={containerRef}
          className="shanz-mermaid mx-auto min-w-fit [&_svg]:h-auto [&_svg]:max-w-none"
        />
      )}
    </div>
  );
}

function getTerminalKind(lang: string): TerminalPresetKey | null {
  const lower = lang.trim().toLowerCase();
  if (lower === "cisco") return "cisco";
  if (lower === "linux" || lower === "bash" || lower === "sh") return "linux";
  if (lower === "mikrotik" || lower === "routeros") return "mikrotik";
  if (lower === "output") return "output";
  return null;
}

export function CodeBlockView({
  block,
  isAdmin,
  onChange,
}: {
  block: EditorBlock;
  isAdmin: boolean;
  onChange: (patch: Partial<EditorBlock>) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [showLineNumbers, setShowLineNumbers] = useState(true);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const wordWrap = Boolean(block.wrap);
  const lang = block.language ?? "";
  const isMermaid = lang.toLowerCase() === "mermaid";
  const terminalKind = getTerminalKind(lang);
  const terminalPreset = terminalKind ? TERMINAL_PRESETS[terminalKind] : null;
  const codeText = block.code ?? "";

  async function handleCopy() {
    if (!codeText) return;
    try {
      await navigator.clipboard?.writeText(codeText);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      // Ignore clipboard denials.
    }
  }

  const TerminalIcon = terminalPreset?.Icon ?? Code2;

  return (
    <div
      className={`group/code my-2 overflow-hidden rounded-[8px] border border-[var(--border-subtle)] text-[#f1ede4] ${
        terminalPreset ? terminalPreset.bodyBg : "bg-[#191816]"
      }`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2 text-[11px] text-[#b8b1a3] ${
          terminalPreset ? terminalPreset.headerBg : "bg-[#201e1b]"
        }`}
      >
        <div className="flex items-center gap-2">
          {terminalPreset ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-[5px] border px-2 py-0.5 font-code text-[10px] font-semibold tracking-wider ${terminalPreset.badgeClass}`}
            >
              <TerminalIcon className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              <span>{terminalPreset.badge}</span>
            </span>
          ) : isMermaid ? (
            <span className="inline-flex items-center gap-1.5 font-code text-[11px] font-medium text-[#d6cfc2]">
              <Code2 className="h-3.5 w-3.5 text-[#6fb396]" strokeWidth={1.75} aria-hidden="true" />
              <span>Mermaid Diagram</span>
            </span>
          ) : isAdmin ? (
            <div className="flex items-center gap-1.5">
              <Code2 className="h-3.5 w-3.5 text-[#b8b1a3]" strokeWidth={1.75} aria-hidden="true" />
              <select
                aria-label="Bahasa pemrograman"
                value={
                  PROGRAMMING_LANGUAGES.some((opt) => opt.value === lang) ? lang : ""
                }
                onChange={(e) => onChange({ language: e.target.value })}
                className="rounded-[4px] border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] font-medium text-[#f1ede4] hover:bg-white/10 focus:outline-none"
              >
                {PROGRAMMING_LANGUAGES.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-[#201e1b] text-[#f1ede4]"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-code text-[11px] font-medium text-[#d6cfc2]">
              <Code2 className="h-3.5 w-3.5 text-[#b8b1a3]" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {PROGRAMMING_LANGUAGES.find((l) => l.value === lang)?.label ??
                  (lang || "Plain Text")}
              </span>
            </span>
          )}

          {isMermaid && (
            <button
              type="button"
              onClick={() => setShowSource((prev) => !prev)}
              className="rounded-[4px] bg-white/8 px-2 py-0.5 text-[11px] font-medium text-[#f1ede4] hover:bg-white/15"
            >
              {showSource ? "Diagram" : isAdmin ? "Edit Kode" : "Kode"}
            </button>
          )}
        </div>

        <div className="print-hidden flex items-center gap-1.5">
          {(!isMermaid || showSource) && !wordWrap && (
            <button
              type="button"
              onClick={() => setShowLineNumbers((prev) => !prev)}
              aria-pressed={showLineNumbers}
              aria-label={
                showLineNumbers
                  ? "Sembunyikan nomor baris"
                  : "Tampilkan nomor baris"
              }
              title={
                showLineNumbers
                  ? "Sembunyikan nomor baris"
                  : "Tampilkan nomor baris"
              }
              className={`flex h-6 items-center gap-1 rounded-[4px] border px-2 text-[11px] transition-colors ${
                showLineNumbers
                  ? "border-[#6fb396]/50 bg-[#6fb396]/20 text-[#83c2a7]"
                  : "border-white/10 bg-white/5 text-[#b8b1a3] hover:bg-white/15 hover:text-white"
              }`}
            >
              <ListOrdered className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">Baris</span>
            </button>
          )}

          {isAdmin && (!isMermaid || showSource) && (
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
            aria-label="Salin kode"
            title={copied ? "Tersalin!" : "Salin kode"}
            className="flex h-6 items-center gap-1 rounded-[4px] border border-white/10 bg-white/5 px-2 text-[11px] text-[#d6cfc2] transition-colors hover:bg-white/15 hover:text-white"
          >
            {copied ? (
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

      {isMermaid && (!showSource || isAdmin) && <MermaidDiagramPreview code={codeText} />}

      {(!isMermaid || showSource) && (
        <div className={isMermaid ? "border-t border-white/10" : ""}>
          <HighlightedCodeSurface
            code={codeText}
            language={lang}
            isAdmin={isAdmin}
            wordWrap={wordWrap}
            showLineNumbers={showLineNumbers}
            placeholder={
              terminalPreset?.placeholder ??
              (isMermaid
                ? "graph TD\n  A[Mulai] --> B[Selesai]"
                : "Tulis kode di sini...")
            }
            ariaLabel="Isi blok kode"
            onChangeCode={(nextCode) => onChange({ code: nextCode })}
          />
        </div>
      )}
    </div>
  );
}
