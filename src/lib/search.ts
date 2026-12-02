import {
  blocksToPlainText,
  getAncestorChain,
  isFolderPage,
  isSectionPage,
  parseBlocksFromPage,
} from "@/lib/blocks";
import type { WorkspacePage } from "@/types/workspace";

export interface SearchHit {
  page: WorkspacePage;
  isFolder: boolean;
  pathLabel: string;
  snippet: string;
  score: number;
}

export interface HighlightPart {
  text: string;
  matched: boolean;
}

export function splitHighlightParts(text: string, rawQuery: string): HighlightPart[] {
  const terms = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 0);
  if (!text || terms.length === 0) {
    return [{ text, matched: false }];
  }

  const escaped = terms
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .sort((a, b) => b.length - a.length);
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const pieces = text.split(regex);

  return pieces
    .filter((p) => p.length > 0)
    .map((piece) => ({
      text: piece,
      matched: terms.some((t) => piece.toLowerCase() === t),
    }));
}

function stripSnippetMarkup(raw: string): string {
  return raw
    .replace(/\[color:#[0-9a-fA-F]{3,8}\]/g, "")
    .replace(/\[\/color\]/g, "")
    .replace(/<\/?sup>/g, "")
    .replace(/\[\[(?:[^|\]]+\|)?([^\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/(\*\*|__|~~|\*|`|\$\$?)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSnippet(content: string, query: string): string {
  const clean = stripSnippetMarkup(content);
  if (!clean) return "";
  if (!query) {
    return clean.length > 110 ? `${clean.slice(0, 110)}...` : clean;
  }

  const lower = clean.toLowerCase();
  const qLower = query.toLowerCase();
  let idx = lower.indexOf(qLower);
  if (idx === -1) {
    const firstWord = qLower.split(/\s+/).find((w) => w.length > 0);
    if (firstWord) idx = lower.indexOf(firstWord);
  }

  if (idx === -1) {
    return clean.length > 110 ? `${clean.slice(0, 110)}...` : clean;
  }

  const start = Math.max(0, idx - 34);
  const end = Math.min(clean.length, idx + qLower.length + 86);
  const prefix = start > 0 ? "..." : "";
  const suffix = end < clean.length ? "..." : "";
  return `${prefix}${clean.slice(start, end)}${suffix}`;
}

export function searchWorkspacePages(
  pages: WorkspacePage[],
  rawQuery: string,
  limit = 8
): SearchHit[] {
  const active = pages.filter((p) => !p.deleted_at && !isSectionPage(p));
  const byId = new Map(active.map((p) => [p.id, p]));
  const query = rawQuery.trim();
  const qLower = query.toLowerCase();
  const words = qLower.split(/\s+/).filter(Boolean);

  const hits: SearchHit[] = [];

  for (const page of active) {
    const isFolder = isFolderPage(page);
    const ancestors = getAncestorChain(page, byId);
    const ancestorPath = ancestors.map((a) => a.title).join(" / ");
    const pathLabel = isFolder
      ? ancestorPath
        ? `${ancestorPath} / Sub-Folder`
        : "Folder"
      : ancestorPath
        ? `${ancestorPath} / ${page.title}`
        : page.title;

    const rawBody =
      (page.content_md ?? "").trim() || blocksToPlainText(parseBlocksFromPage(page));

    if (!query) {
      hits.push({
        page,
        isFolder,
        pathLabel,
        snippet: isFolder
          ? "Folder materi pembelajaran"
          : extractSnippet(rawBody, "") || "Halaman materi",
        score: new Date(page.updated_at).getTime() || 0,
      });
      continue;
    }

    const titleLower = page.title.toLowerCase();
    const parentLower = ancestorPath.toLowerCase();
    const bodyLower = rawBody.toLowerCase();

    let score = 0;
    if (titleLower === qLower) score += 140;
    else if (titleLower.startsWith(qLower)) score += 110;
    else if (titleLower.includes(qLower)) score += 85;

    if (parentLower && parentLower.includes(qLower)) score += 45;
    if (bodyLower.includes(qLower)) score += 35;

    if (words.length > 1) {
      const combined = `${titleLower} ${parentLower} ${bodyLower}`;
      const matchedAll = words.every((w) => combined.includes(w));
      if (matchedAll) {
        score += 40;
      } else {
        for (const w of words) {
          if (titleLower.includes(w)) score += 20;
          else if (bodyLower.includes(w)) score += 10;
        }
      }
    }

    if (score > 0) {
      hits.push({
        page,
        isFolder,
        pathLabel,
        snippet: isFolder
          ? `Folder · ${extractSnippet(rawBody, query) || "Klik untuk melihat daftar materi"}`
          : extractSnippet(rawBody, query) || "Buka halaman materi",
        score,
      });
    }
  }

  hits.sort((a, b) => b.score - a.score || b.page.updated_at.localeCompare(a.page.updated_at));
  return hits.slice(0, limit);
}
