"use client";

import { useMemo, useState } from "react";
import {
  CalendarDays,
  FileText,
  Kanban,
  PanelRight,
  Plus,
  Search,
  Table2,
} from "lucide-react";
import type {
  AccessRole,
  KanbanStatus,
  SubpageViewMode,
  TiptapDocument,
  WorkspacePage,
} from "@/types/workspace";
import { PageIcon } from "@/components/PageIcon";
import { formatNotionTimestamp } from "@/components/PageProperties";

interface SubpageDatabaseViewProps {
  parentPage: WorkspacePage;
  subpages: WorkspacePage[];
  role: AccessRole;
  onSelectPage: (pageId: string) => void;
  onSidePeekPage: (page: WorkspacePage) => void;
  onCreateSubpage: () => void;
  onChangeParentView: (mode: SubpageViewMode) => void;
  onChangeSubpageStatus: (page: WorkspacePage, status: KanbanStatus) => void;
}

const VIEW_MODES: Array<{
  mode: SubpageViewMode;
  label: string;
  Icon: typeof FileText;
}> = [
  { mode: "document", label: "Dokumen Biasa", Icon: FileText },
  { mode: "kanban", label: "Papan Kanban", Icon: Kanban },
  { mode: "table", label: "Tabel Properti", Icon: Table2 },
  { mode: "calendar", label: "Kalender Jurnal", Icon: CalendarDays },
];

const KANBAN_COLUMNS: Array<{ status: KanbanStatus; label: string }> = [
  { status: "todo", label: "Belum Dikerjakan" },
  { status: "doing", label: "Sedang Berjalan" },
  { status: "done", label: "Selesai" },
];

const STATUS_LABELS: Record<KanbanStatus, string> = {
  todo: "Belum Dikerjakan",
  doing: "Sedang Berjalan",
  done: "Selesai",
};

export function getPageViewMode(page: WorkspacePage): SubpageViewMode {
  if (!Array.isArray(page.blocks) && page.blocks?.meta?.view_mode) {
    return page.blocks.meta.view_mode;
  }
  return page.parent_id === null ? "table" : "document";
}

export function getPageKanbanStatus(page: WorkspacePage): KanbanStatus {
  if (!Array.isArray(page.blocks) && page.blocks?.meta?.kanban_status) {
    return page.blocks.meta.kanban_status;
  }
  return "todo";
}

export function withPageMeta(
  page: WorkspacePage,
  metaPatch: Partial<{
    view_mode: SubpageViewMode;
    kanban_status: KanbanStatus;
  }>
): TiptapDocument {
  const baseDoc: TiptapDocument = !Array.isArray(page.blocks) && page.blocks?.type === "doc"
    ? page.blocks
    : { type: "doc", content: [{ type: "paragraph" }] };

  return {
    ...baseDoc,
    meta: {
      ...(baseDoc.meta ?? {}),
      ...metaPatch,
    },
  };
}

export function SubpageDatabaseView({
  parentPage,
  subpages,
  role,
  onSelectPage,
  onSidePeekPage,
  onCreateSubpage,
  onChangeParentView,
  onChangeSubpageStatus,
}: SubpageDatabaseViewProps) {
  const viewMode = getPageViewMode(parentPage);
  const [filterText, setFilterText] = useState("");
  const [statusFilter, setStatusFilter] = useState<KanbanStatus | "all">("all");

  const filteredSubpages = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return subpages.filter((item) => {
      const matchesQuery = !q || item.title.toLowerCase().includes(q);
      const itemStatus = getPageKanbanStatus(item);
      const matchesStatus = statusFilter === "all" || itemStatus === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [subpages, filterText, statusFilter]);

  const calendarGroups = useMemo(() => {
    const groups = new Map<string, WorkspacePage[]>();
    const sorted = [...filteredSubpages].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    for (const item of sorted) {
      const dateLabel = new Date(item.created_at).toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
      const list = groups.get(dateLabel) ?? [];
      list.push(item);
      groups.set(dateLabel, list);
    }
    return Array.from(groups.entries());
  }, [filteredSubpages]);

  if (subpages.length === 0 && role !== "admin") return null;

  return (
    <section
      aria-label="Sub-halaman dan tampilan database"
      className="mt-8 border-t border-[var(--border-subtle)] pt-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-medium text-[var(--text-primary)]">
            Sub-Halaman ({subpages.length})
          </h2>
          {role === "admin" && (
            <button
              type="button"
              onClick={onCreateSubpage}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
              <span>New page</span>
            </button>
          )}
        </div>

        {role === "admin" && (
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Mode tampilan sub-halaman">
            {VIEW_MODES.map(({ mode, label, Icon }) => {
              const active = viewMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeParentView(mode)}
                  className={`flex min-h-[36px] items-center gap-1.5 rounded-[6px] border px-2.5 text-xs transition-colors ${
                    active
                      ? "border-[var(--accent)] bg-[var(--bg-active)] font-medium text-[var(--accent)]"
                      : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {viewMode !== "document" && subpages.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              id="subpage-filter-text"
              name="subpage-filter-text"
              type="text"
              autoComplete="off"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter sub-halaman..."
              aria-label="Filter sub-halaman"
              className="min-h-[36px] w-full rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-8 pr-3 text-xs text-[var(--text-primary)]"
            />
          </div>

          <select
            id="subpage-status-filter"
            name="subpage-status-filter"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as KanbanStatus | "all")
            }
            aria-label="Filter status"
            className="min-h-[36px] rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
          >
            <option value="all">Semua Status</option>
            <option value="todo">Belum Dikerjakan</option>
            <option value="doing">Sedang Berjalan</option>
            <option value="done">Selesai</option>
          </select>
        </div>
      )}

      {subpages.length === 0 ? (
        <div className="mt-3 flex flex-col items-start gap-2">
          <p className="text-xs text-[var(--text-secondary)]">No pages yet</p>
          {role === "admin" && (
            <button
              type="button"
              onClick={onCreateSubpage}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
              <span>New page</span>
            </button>
          )}
        </div>
      ) : viewMode === "document" ? (
        <ul className="mt-3 space-y-1">
          {subpages.map((item) => (
            <li key={item.id} className="group">
              <div className="flex min-h-[40px] items-center justify-between gap-2 rounded-[6px] px-2.5 transition-colors hover:bg-[var(--bg-hover)]">
                <button
                  type="button"
                  onClick={() => onSelectPage(item.id)}
                  title={(item.content_md ?? "").trim().slice(0, 140) || item.title}
                  className="flex min-w-0 flex-1 items-center gap-2.5 py-1.5 text-left text-sm text-[var(--text-primary)]"
                >
                  <PageIcon icon={item.icon} />
                  <span className="truncate font-medium underline decoration-[var(--border-subtle)] underline-offset-4 group-hover:decoration-[var(--accent)]">
                    {item.title}
                  </span>
                </button>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSidePeekPage(item)}
                    className="inline-flex min-h-[28px] items-center gap-1 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] font-medium text-[var(--text-secondary)] opacity-0 transition-opacity hover:text-[var(--text-primary)] group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <PanelRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                    <span>OPEN</span>
                  </button>
                  {!item.is_published && (
                    <span className="text-xs text-[var(--text-secondary)]">
                      Pribadi
                    </span>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : viewMode === "kanban" ? (
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {KANBAN_COLUMNS.map((col) => {
            const colItems = filteredSubpages.filter(
              (item) => getPageKanbanStatus(item) === col.status
            );
            return (
              <div
                key={col.status}
                className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
              >
                <div className="flex items-center justify-between text-xs font-medium text-[var(--text-primary)]">
                  <span>{col.label}</span>
                  <span className="text-[var(--text-secondary)]">{colItems.length}</span>
                </div>
                <div className="mt-2.5 space-y-2">
                  {colItems.length === 0 ? (
                    <p className="text-xs text-[var(--text-secondary)]">Kosong</p>
                  ) : (
                    colItems.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectPage(item.id)}
                          className="flex w-full items-center gap-2 text-left text-sm font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
                        >
                          <PageIcon icon={item.icon} />
                          <span className="truncate">{item.title}</span>
                        </button>
                        {role === "admin" && (
                          <div className="mt-2">
                            <label htmlFor={`kanban-status-${item.id}`} className="sr-only">
                              Ubah status {item.title}
                            </label>
                            <select
                              id={`kanban-status-${item.id}`}
                              name={`kanban-status-${item.id}`}
                              value={col.status}
                              onChange={(e) =>
                                onChangeSubpageStatus(
                                  item,
                                  e.target.value as KanbanStatus
                                )
                              }
                              className="w-full rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-secondary)]"
                            >
                              {KANBAN_COLUMNS.map((opt) => (
                                <option key={opt.status} value={opt.status}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === "table" ? (
        <div className="mt-4 overflow-x-auto rounded-[8px] border border-[var(--border-subtle)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-3 py-2.5 font-medium">Aa Name</th>
                <th className="px-3 py-2.5 font-medium">Last edited time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredSubpages.map((item) => (
                <tr key={item.id} className="group hover:bg-[var(--bg-hover)]">
                  <td className="px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectPage(item.id)}
                        className="flex min-w-0 items-center gap-2 font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
                      >
                        <PageIcon icon={item.icon} />
                        <span className="truncate">{item.title}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSidePeekPage(item)}
                        className="inline-flex min-h-[26px] shrink-0 items-center gap-1 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] font-medium text-[var(--text-secondary)] opacity-0 transition-opacity hover:text-[var(--text-primary)] group-hover:opacity-100 focus-visible:opacity-100"
                      >
                        <PanelRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                        <span>OPEN</span>
                      </button>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                    {formatNotionTimestamp(item.updated_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {calendarGroups.map(([dateLabel, items]) => (
            <div
              key={dateLabel}
              className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
            >
              <h3 className="text-xs font-medium text-[var(--text-secondary)]">
                {dateLabel}
              </h3>
              <ul className="mt-2 space-y-1.5">
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelectPage(item.id)}
                      className="flex w-full items-center justify-between gap-2 rounded-[6px] bg-[var(--bg-canvas)] px-3 py-2 text-left text-sm text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    >
                      <span className="flex items-center gap-2 truncate font-medium">
                        <PageIcon icon={item.icon} />
                        <span className="truncate">{item.title}</span>
                      </span>
                      <span className="shrink-0 text-xs text-[var(--text-secondary)]">
                        {STATUS_LABELS[getPageKanbanStatus(item)]}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
