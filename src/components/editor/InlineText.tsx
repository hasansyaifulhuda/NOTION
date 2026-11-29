"use client";

import type { ReactNode } from "react";
import { isFolderPage } from "@/lib/blocks";
import { normalizeAndSanitizeUrl } from "@/lib/sanitize";
import type { WorkspacePage } from "@/types/workspace";
import { PageIcon } from "@/components/PageIcon";

interface InlineTextProps {
  text: string;
  allPages: WorkspacePage[];
  onSelectPageById: (pageId: string) => void;
}

const TOKEN_REGEX =
  /(\[color:(#[0-9a-fA-F]{3,8})\]([\s\S]*?)\[\/color\]|\[([^\]]+)\]\(([^)\s]+)\)|\[\[([^\[\]]+)\]\]|`([^`]+)`|\*\*([^*]+)\*\*|__([^_]+)__|~~([^~]+)~~|\*([^*]+)\*)/g;

function renderTokens(
  input: string,
  allPages: WorkspacePage[],
  onSelectPageById: (pageId: string) => void,
  depth = 0
): ReactNode[] {
  if (!input || depth > 4) return [input];

  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(TOKEN_REGEX.source, "g");

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(input.slice(lastIndex, match.index));
    }

    const key = `${depth}-${match.index}`;
    const [
      full,
      ,
      colorHex,
      colorInner,
      linkLabel,
      linkHref,
      wikiRaw,
      codeInner,
      boldInner,
      underlineInner,
      strikeInner,
      italicInner,
    ] = match;

    if (colorHex && colorInner !== undefined) {
      nodes.push(
        <span key={key} style={{ color: colorHex }}>
          {renderTokens(colorInner, allPages, onSelectPageById, depth + 1)}
        </span>
      );
    } else if (linkLabel !== undefined && linkHref !== undefined) {
      const safeHref = normalizeAndSanitizeUrl(linkHref);
      if (!safeHref) {
        nodes.push(full);
      } else if (safeHref.startsWith("?page=")) {
        const slug = safeHref.slice("?page=".length);
        const target = allPages.find((p) => p.slug === slug && !p.deleted_at);
        nodes.push(
          <button
            key={key}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (target) onSelectPageById(target.id);
            }}
            className="inline cursor-pointer text-[var(--accent)] underline decoration-[var(--accent)]/60 underline-offset-3 transition-colors hover:decoration-[var(--accent)]"
          >
            {renderTokens(linkLabel, allPages, onSelectPageById, depth + 1)}
          </button>
        );
      } else {
        nodes.push(
          <a
            key={key}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="cursor-pointer text-[var(--accent)] underline decoration-[var(--accent)]/60 underline-offset-3 transition-colors hover:decoration-[var(--accent)]"
          >
            {renderTokens(linkLabel, allPages, onSelectPageById, depth + 1)}
          </a>
        );
      }
    } else if (wikiRaw !== undefined) {
      const pipeIdx = wikiRaw.indexOf("|");
      const targetId = pipeIdx !== -1 ? wikiRaw.slice(0, pipeIdx).trim() : null;
      const displayLabel =
        pipeIdx !== -1 ? wikiRaw.slice(pipeIdx + 1).trim() : wikiRaw.trim();
      const target = targetId
        ? allPages.find((p) => !p.deleted_at && p.id === targetId) ??
          allPages.find(
            (p) => !p.deleted_at && p.title.toLowerCase() === displayLabel.toLowerCase()
          )
        : allPages.find(
            (p) => !p.deleted_at && p.title.toLowerCase() === displayLabel.toLowerCase()
          );

      if (target) {
        const isFolder = isFolderPage(target);
        nodes.push(
          <button
            key={key}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectPageById(target.id);
            }}
            title={`Buka ${target.title}`}
            className="mx-0.5 inline-flex cursor-pointer items-center gap-1 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 align-baseline text-[0.92em] font-medium text-[var(--text-primary)] underline decoration-[var(--accent)]/45 underline-offset-2 transition-colors hover:border-[var(--accent)] hover:bg-[var(--bg-hover)] hover:decoration-[var(--accent)]"
          >
            <PageIcon
              icon={target.icon}
              fallback={isFolder ? "folder" : "file"}
              className="h-3 w-3 shrink-0 text-[var(--accent)]"
            />
            <span>{target.title || displayLabel}</span>
          </button>
        );
      } else {
        nodes.push(full);
      }
    } else if (codeInner !== undefined) {
      nodes.push(
        <code key={key} className="shanz-inline-code">
          {codeInner}
        </code>
      );
    } else if (boldInner !== undefined) {
      nodes.push(
        <strong key={key} className="font-semibold">
          {renderTokens(boldInner, allPages, onSelectPageById, depth + 1)}
        </strong>
      );
    } else if (underlineInner !== undefined) {
      nodes.push(
        <u key={key} className="underline underline-offset-2">
          {renderTokens(underlineInner, allPages, onSelectPageById, depth + 1)}
        </u>
      );
    } else if (strikeInner !== undefined) {
      nodes.push(
        <s key={key} className="line-through opacity-80">
          {renderTokens(strikeInner, allPages, onSelectPageById, depth + 1)}
        </s>
      );
    } else if (italicInner !== undefined) {
      nodes.push(
        <em key={key} className="italic">
          {renderTokens(italicInner, allPages, onSelectPageById, depth + 1)}
        </em>
      );
    } else {
      nodes.push(full);
    }

    lastIndex = match.index + full.length;
  }

  if (lastIndex < input.length) {
    nodes.push(input.slice(lastIndex));
  }

  return nodes;
}

export function InlineText({ text, allPages, onSelectPageById }: InlineTextProps) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, idx) => (
        <span key={idx}>
          {idx > 0 && <br />}
          {renderTokens(line, allPages, onSelectPageById)}
        </span>
      ))}
    </>
  );
}
