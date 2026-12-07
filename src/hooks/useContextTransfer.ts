"use client";

import { useRef, useState } from "react";
import type { ParsedBatchResult } from "@/lib/aiBatchParser";
import { parseAiMarkdownToBlocks } from "@/lib/markdownParser";
import {
  blocksToPlainText,
  cloneBlocksWithFreshIds,
  parseBlocksFromPage,
  serializeBlocksToDoc,
} from "@/lib/markdownSerializer";
import {
  collectDescendantIds,
  getFolderContentSections,
  getItemGroupSectionId,
  isFolderPage,
  mergePageDocMeta,
} from "@/lib/pageHierarchy";
import {
  getAllDevicePreferences,
  getAllPageMarks,
  mergeRemotePageSummaries,
  replaceCachedPages,
  replacePageMarksAndPreferences,
  savePageVersionSnapshot,
  upsertCachedPages,
} from "@/lib/storage/dexie";
import {
  buildExportFilename,
  buildJsonBackup,
  parseBackupSnapshotFull,
} from "@/lib/storage/gdrive";
import { saveOfflinePagesSnapshot } from "@/lib/storage/offlineCache";
import {
  buildSlug,
  createRemotePage,
  fetchRemotePageSummaries,
  updateRemotePage,
  upsertRemotePage,
} from "@/lib/storage/supabase";
import { downloadTextFile } from "@/lib/workspaceExports";
import type { HomeTab } from "@/components/HomeDirectoryView";
import type {
  AccessRole,
  FolderContentSection,
  PageMark,
  ThemeMode,
  TiptapDocument,
  WorkspacePage,
} from "@/types/workspace";

interface UseContextTransferOptions {
  role: AccessRole;
  supabaseReady: boolean;
  isOffline: boolean;
  homeTab: HomeTab;
  activePage: WorkspacePage | null;
  activePageIsFolder: boolean;
  pagesRef: React.MutableRefObject<WorkspacePage[]>;
  setPages: React.Dispatch<React.SetStateAction<WorkspacePage[]>>;
  setPageMarks: React.Dispatch<React.SetStateAction<Record<string, PageMark>>>;
  setSyncMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setEditorRevision: React.Dispatch<React.SetStateAction<number>>;
  applyTheme: (theme: ThemeMode) => void;
  ensurePageContentLoaded: (pageId: string) => Promise<WorkspacePage | null>;
  persistAdminPatch: (
    page: WorkspacePage,
    patch: Partial<Pick<WorkspacePage, "title" | "icon" | "blocks" | "content_md">>,
    successLabel: string
  ) => Promise<void>;
}

export function useContextTransfer({
  role,
  supabaseReady,
  isOffline,
  homeTab,
  activePage,
  activePageIsFolder,
  pagesRef,
  setPages,
  setPageMarks,
  setSyncMessage,
  setErrorMessage,
  setEditorRevision,
  applyTheme,
  ensurePageContentLoaded,
  persistAdminPatch,
}: UseContextTransferOptions) {
  const [transferProgress, setTransferProgress] = useState<{
    mode: "export" | "import";
    current: number;
    total: number;
    label: string;
  } | null>(null);
  const inFlightTransferRef = useRef(false);

  async function hydratePagesList(
    targets: WorkspacePage[],
    onProgress?: (done: number, total: number, label: string) => void
  ): Promise<WorkspacePage[]> {
    const out: WorkspacePage[] = [];
    const total = targets.length;
    const BATCH_SIZE = 3;
    let done = 0;

    for (let i = 0; i < total; i += BATCH_SIZE) {
      const slice = targets.slice(i, i + BATCH_SIZE);
      const hydratedBatch = await Promise.all(
        slice.map(async (page) => {
          const result =
            page.content_loaded === false
              ? (await ensurePageContentLoaded(page.id)) ?? page
              : page;
          done += 1;
          onProgress?.(done, total, result.title);
          return result;
        })
      );
      out.push(...hydratedBatch);
    }
    return out;
  }

  async function handleApplyFolderBatch(parsed: ParsedBatchResult) {
    if (role !== "admin" || !activePage || !activePageIsFolder) return;
    if (parsed.items.length === 0) return;
    if (supabaseReady && isOffline) {
      setErrorMessage(
        "Sedang offline. Menerapkan struktur AI ke Supabase membutuhkan koneksi internet."
      );
      return;
    }

    setErrorMessage(null);
    const hydratedFolder =
      activePage.content_loaded === false
        ? (await ensurePageContentLoaded(activePage.id)) ?? activePage
        : activePage;

    await savePageVersionSnapshot(
      hydratedFolder,
      "ai-batch",
      `Sebelum menerapkan ${parsed.items.length} file struktur AI`
    );

    const nextSections: FolderContentSection[] = [
      ...getFolderContentSections(hydratedFolder),
    ];
    const sectionByName = new Map<string, FolderContentSection>();
    for (const sec of nextSections) {
      sectionByName.set(sec.title.trim().toLowerCase(), sec);
    }

    let createdSections = 0;
    for (const group of parsed.sections) {
      const cleanName = group.section.trim();
      if (!cleanName) continue;
      const key = cleanName.toLowerCase();
      if (!sectionByName.has(key)) {
        const created: FolderContentSection = {
          id: crypto.randomUUID(),
          title: cleanName,
        };
        nextSections.push(created);
        sectionByName.set(key, created);
        createdSections += 1;
      }
    }

    const touchedPages: WorkspacePage[] = [];
    const nowIso = new Date().toISOString();

    try {
      if (createdSections > 0) {
        const nextFolderBlocks = mergePageDocMeta(hydratedFolder.blocks, {
          content_sections: nextSections,
        });
        const savedFolder = supabaseReady
          ? await updateRemotePage(hydratedFolder.id, { blocks: nextFolderBlocks })
          : {
              ...hydratedFolder,
              blocks: nextFolderBlocks,
              updated_at: nowIso,
              content_loaded: true,
            };
        touchedPages.push({ ...savedFolder, content_loaded: true });
      }

      const existingChildren = pagesRef.current.filter(
        (p) =>
          p.parent_id === hydratedFolder.id &&
          !p.deleted_at &&
          !isFolderPage(p)
      );
      const existingByKey = new Map<string, WorkspacePage>();
      let maxChildPos = -1;
      for (const child of existingChildren) {
        if (child.position > maxChildPos) maxChildPos = child.position;
        const secId = getItemGroupSectionId(child) ?? "";
        existingByKey.set(`${secId}::${child.title.trim().toLowerCase()}`, child);
      }

      let nextFallbackPos = maxChildPos + 1;
      let createdFiles = 0;
      let updatedFiles = 0;

      for (const group of parsed.sections) {
        const cleanSecName = group.section.trim();
        const targetSectionId = cleanSecName
          ? sectionByName.get(cleanSecName.toLowerCase())?.id ?? ""
          : "";

        for (const item of group.items) {
          const lookupKey = `${targetSectionId}::${item.title.trim().toLowerCase()}`;
          const existing = existingByKey.get(lookupKey);
          const contentMd = blocksToPlainText(item.blocks);
          const targetPosition =
            item.order !== null
              ? Math.max(0, Math.round(item.order))
              : nextFallbackPos++;

          if (existing) {
            const hydratedExisting =
              existing.content_loaded === false
                ? (await ensurePageContentLoaded(existing.id)) ?? existing
                : existing;
            await savePageVersionSnapshot(
              hydratedExisting,
              "ai-batch",
              `Sebelum diperbarui oleh Struktur AI (${hydratedFolder.title})`
            );
            const existingMeta = !Array.isArray(hydratedExisting.blocks)
              ? { ...(hydratedExisting.blocks?.meta ?? {}) }
              : {};
            if (targetSectionId) {
              existingMeta.group_section_id = targetSectionId;
            } else {
              delete existingMeta.group_section_id;
            }
            const nextDoc = serializeBlocksToDoc(
              item.blocks,
              Object.keys(existingMeta).length > 0 ? existingMeta : undefined
            );
            const patch = {
              title: item.title,
              icon: item.iconSpec,
              content_md: contentMd,
              blocks: nextDoc,
              position: targetPosition,
            };
            const saved = supabaseReady
              ? await updateRemotePage(hydratedExisting.id, patch)
              : {
                  ...hydratedExisting,
                  ...patch,
                  updated_at: new Date().toISOString(),
                  content_loaded: true,
                };
            const savedWithLoaded = { ...saved, content_loaded: true };
            touchedPages.push(savedWithLoaded);
            existingByKey.set(lookupKey, savedWithLoaded);
            updatedFiles += 1;
          } else {
            const nextDoc = serializeBlocksToDoc(
              item.blocks,
              targetSectionId ? { group_section_id: targetSectionId } : undefined
            );
            const draft = {
              id: crypto.randomUUID(),
              parent_id: hydratedFolder.id,
              slug: buildSlug(item.title),
              title: item.title,
              icon: item.iconSpec,
              cover_url: null,
              content_md: contentMd,
              blocks: nextDoc,
              position: targetPosition,
              is_published: hydratedFolder.is_published,
              deleted_at: null,
            };
            const created = supabaseReady
              ? await createRemotePage(draft)
              : {
                  ...draft,
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                  content_loaded: true,
                };
            const createdWithLoaded = { ...created, content_loaded: true };
            touchedPages.push(createdWithLoaded);
            existingByKey.set(lookupKey, createdWithLoaded);
            createdFiles += 1;
          }
        }
      }

      const summaryParts: string[] = [];
      if (createdFiles > 0) summaryParts.push(`${createdFiles} file dibuat`);
      if (updatedFiles > 0) summaryParts.push(`${updatedFiles} file diperbarui`);
      if (createdSections > 0) summaryParts.push(`${createdSections} section baru`);
      setSyncMessage(
        `Struktur AI diterapkan di "${hydratedFolder.title}": ${summaryParts.join(", ")}.`
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Gagal menerapkan struktur batch AI ke folder."
      );
      throw error;
    } finally {
      if (touchedPages.length > 0) {
        try {
          await upsertCachedPages(touchedPages, { force: true });
        } catch {
          // Local cache write failure should not mask primary operation result.
        }
        const touchedById = new Map(touchedPages.map((p) => [p.id, p]));
        setPages((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const merged = prev.map((p) => touchedById.get(p.id) ?? p);
          for (const page of touchedPages) {
            if (!existingIds.has(page.id)) merged.push(page);
          }
          pagesRef.current = merged;
          saveOfflinePagesSnapshot(merged);
          return merged;
        });
      }
    }
  }

  async function handleRestoreBackupPages(
    restoredPages: WorkspacePage[],
    restoredMarks?: PageMark[],
    restoredPrefs?: Array<{ key: string; value: string; updated_at: string }>
  ) {
    if (role !== "admin" || inFlightTransferRef.current) return;
    if (supabaseReady && isOffline) {
      setErrorMessage(
        "Sedang offline. Restore database ke Supabase membutuhkan koneksi internet."
      );
      return;
    }
    inFlightTransferRef.current = true;
    setErrorMessage(null);
    try {
      const byId = new Map(restoredPages.map((p) => [p.id, p]));
      const depthCache = new Map<string, number>();
      const calcDepth = (id: string, seen = new Set<string>()): number => {
        if (depthCache.has(id)) return depthCache.get(id)!;
        const node = byId.get(id);
        if (!node || !node.parent_id || !byId.has(node.parent_id) || seen.has(id)) {
          depthCache.set(id, 0);
          return 0;
        }
        seen.add(id);
        const d = 1 + calcDepth(node.parent_id, seen);
        depthCache.set(id, d);
        return d;
      };
      const ordered = [...restoredPages].sort(
        (a, b) => calcDepth(a.id) - calcDepth(b.id) || a.position - b.position
      );

      setTransferProgress({
        mode: "import",
        current: 0,
        total: ordered.length,
        label: "Menyiapkan pemulihan database...",
      });

      const finalPages: WorkspacePage[] = [];
      for (let i = 0; i < ordered.length; i += 1) {
        const item = ordered[i]!;
        setTransferProgress({
          mode: "import",
          current: i + 1,
          total: ordered.length,
          label: item.title,
        });

        if (supabaseReady) {
          const saved = await upsertRemotePage({
            id: item.id,
            parent_id: item.parent_id,
            slug: item.slug,
            title: item.title,
            icon: item.icon,
            cover_url: item.cover_url,
            content_md: item.content_md,
            blocks: item.blocks,
            position: item.position,
            is_published: item.is_published,
            deleted_at: item.deleted_at,
          });
          finalPages.push(saved);
        } else {
          finalPages.push({ ...item, content_loaded: true });
        }
      }

      await replaceCachedPages(finalPages);
      pagesRef.current = finalPages;
      setPages(finalPages);
      saveOfflinePagesSnapshot(finalPages);

      if (
        (restoredMarks && restoredMarks.length > 0) ||
        (restoredPrefs && restoredPrefs.length > 0)
      ) {
        await replacePageMarksAndPreferences(
          restoredMarks ?? [],
          restoredPrefs ?? []
        );
        const reloadedMarks = await getAllPageMarks();
        setPageMarks(reloadedMarks);
        const themePref = restoredPrefs?.find((p) => p.key === "theme")?.value;
        if (themePref === "light" || themePref === "dark") {
          applyTheme(themePref);
        }
      }

      setSyncMessage(
        `Restore selesai: ${finalPages.length} item database berhasil dipulihkan.`
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Sebagian halaman gagal dipulihkan ke Database."
      );
    } finally {
      inFlightTransferRef.current = false;
      setTransferProgress(null);
    }
  }

  async function handleExportContextJson() {
    if (inFlightTransferRef.current) return;
    inFlightTransferRef.current = true;
    setErrorMessage(null);

    try {
      if (!activePage) {
        setTransferProgress({
          mode: "export",
          current: 0,
          total: Math.max(1, pagesRef.current.length),
          label: "Mengambil daftar database...",
        });

        const includeDrafts = role === "admin";
        const sourceList =
          supabaseReady && !isOffline
            ? await mergeRemotePageSummaries(
                await fetchRemotePageSummaries(includeDrafts)
              )
            : pagesRef.current;

        setTransferProgress({
          mode: "export",
          current: 0,
          total: Math.max(1, sourceList.length),
          label: "Mengunduh konten halaman...",
        });

        const hydratedAll = await hydratePagesList(
          sourceList,
          (done, count, title) => {
            setTransferProgress({
              mode: "export",
              current: done,
              total: count,
              label: title,
            });
          }
        );

        const [marksMap, preferences] = await Promise.all([
          getAllPageMarks(),
          getAllDevicePreferences(),
        ]);

        await replaceCachedPages(hydratedAll);
        pagesRef.current = hydratedAll;
        setPages(hydratedAll);
        saveOfflinePagesSnapshot(hydratedAll);

        const json = buildJsonBackup(hydratedAll, {
          scope: "workspace",
          rootTitle: "CLOUDNOTE Full Database",
          pageMarks: Object.values(marksMap),
          preferences,
        });
        downloadTextFile(
          buildExportFilename("workspace"),
          json,
          "application/json"
        );
        setSyncMessage(
          `Export semua database selesai (${hydratedAll.length} item lengkap).`
        );
        return;
      }

      if (activePageIsFolder) {
        const descendantIds = collectDescendantIds(activePage.id, pagesRef.current);
        const subtreeIds = new Set<string>([activePage.id, ...descendantIds]);
        const subtree = pagesRef.current.filter(
          (item) => subtreeIds.has(item.id) && !item.deleted_at
        );
        setTransferProgress({
          mode: "export",
          current: 0,
          total: Math.max(1, subtree.length),
          label: activePage.title,
        });
        const hydratedSubtree = await hydratePagesList(
          subtree,
          (done, count, title) => {
            setTransferProgress({
              mode: "export",
              current: done,
              total: count,
              label: title,
            });
          }
        );
        const json = buildJsonBackup(hydratedSubtree, {
          scope: "folder",
          rootTitle: activePage.title,
        });
        downloadTextFile(
          buildExportFilename("folder", activePage.title),
          json,
          "application/json"
        );
        setSyncMessage(
          `Export folder "${activePage.title}" (${hydratedSubtree.length} item lengkap) berhasil diunduh.`
        );
        return;
      }

      const hydrated =
        activePage.content_loaded === false
          ? (await ensurePageContentLoaded(activePage.id)) ?? activePage
          : activePage;
      const json = buildJsonBackup([hydrated], {
        scope: "file",
        rootTitle: hydrated.title,
      });
      downloadTextFile(
        buildExportFilename("file", hydrated.title),
        json,
        "application/json"
      );
      setSyncMessage(`Export file "${hydrated.title}" berhasil diunduh.`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal mengekspor data JSON."
      );
    } finally {
      inFlightTransferRef.current = false;
      setTransferProgress(null);
    }
  }

  async function importPagesUnderFolder(
    targetFolder: WorkspacePage | null,
    importedPages: WorkspacePage[],
    scope?: "workspace" | "folder" | "file",
    defaultGroupSectionId?: string
  ): Promise<number> {
    const liveImported = importedPages.filter((p) => !p.deleted_at);
    if (liveImported.length === 0) return 0;

    const importedIdSet = new Set(liveImported.map((p) => p.id));
    const bundleRoots = liveImported.filter(
      (p) => !p.parent_id || !importedIdSet.has(p.parent_id)
    );
    const inheritedPublished = targetFolder
      ? targetFolder.is_published
      : homeTab === "public";

    let itemsToCreate = liveImported;
    let flattenedRootId: string | null = null;
    const sectionIdRemap = new Map<string, string>();

    if (
      targetFolder &&
      scope === "folder" &&
      bundleRoots.length === 1 &&
      isFolderPage(bundleRoots[0]!) &&
      (liveImported.length > 1 ||
        getFolderContentSections(bundleRoots[0]!).length > 0)
    ) {
      const rootFolder = bundleRoots[0]!;
      flattenedRootId = rootFolder.id;
      itemsToCreate = liveImported.filter((p) => p.id !== rootFolder.id);

      const importedSections = getFolderContentSections(rootFolder);
      if (importedSections.length > 0) {
        const existingSections = getFolderContentSections(targetFolder);
        const addedSections: FolderContentSection[] = importedSections.map(
          (sec) => {
            const newSecId = crypto.randomUUID();
            sectionIdRemap.set(sec.id, newSecId);
            return { id: newSecId, title: sec.title };
          }
        );
        const nextFolderBlocks = mergePageDocMeta(targetFolder.blocks, {
          content_sections: [...existingSections, ...addedSections],
        });
        await persistAdminPatch(targetFolder, { blocks: nextFolderBlocks }, "");
      }
    }

    if (itemsToCreate.length === 0) return 0;

    const idMap = new Map<string, string>();
    for (const item of itemsToCreate) {
      idMap.set(item.id, crypto.randomUUID());
    }

    const itemById = new Map(itemsToCreate.map((item) => [item.id, item]));
    const depthCache = new Map<string, number>();
    const calcDepth = (id: string, seen = new Set<string>()): number => {
      if (depthCache.has(id)) return depthCache.get(id)!;
      const node = itemById.get(id);
      if (!node || !node.parent_id || !itemById.has(node.parent_id) || seen.has(id)) {
        depthCache.set(id, 0);
        return 0;
      }
      seen.add(id);
      const d = 1 + calcDepth(node.parent_id, seen);
      depthCache.set(id, d);
      return d;
    };
    const ordered = [...itemsToCreate].sort(
      (a, b) => calcDepth(a.id) - calcDepth(b.id) || a.position - b.position
    );

    const basePosition = pagesRef.current.length;
    const createdList: WorkspacePage[] = [];

    for (let idx = 0; idx < ordered.length; idx += 1) {
      const item = ordered[idx]!;
      const newId = idMap.get(item.id)!;
      const isDirectUnderTarget =
        !item.parent_id ||
        item.parent_id === flattenedRootId ||
        !idMap.has(item.parent_id);
      const nextParentId = isDirectUnderTarget
        ? targetFolder?.id ?? null
        : idMap.get(item.parent_id!) ?? targetFolder?.id ?? null;

      let parsedBlocks = parseBlocksFromPage(item);
      if (parsedBlocks.length === 0 && (item.content_md ?? "").trim()) {
        parsedBlocks = parseAiMarkdownToBlocks(item.content_md);
      }
      const freshBlocks = cloneBlocksWithFreshIds(parsedBlocks);
      const existingMeta = !Array.isArray(item.blocks)
        ? item.blocks?.meta
        : undefined;
      const nextMeta: Record<string, unknown> = existingMeta
        ? { ...existingMeta }
        : {};

      if (isDirectUnderTarget && targetFolder) {
        if (isFolderPage(item)) {
          nextMeta.is_folder = true;
        }
        const origSecId = getItemGroupSectionId(item);
        if (origSecId && sectionIdRemap.has(origSecId)) {
          nextMeta.group_section_id = sectionIdRemap.get(origSecId);
        } else if (defaultGroupSectionId && !origSecId) {
          nextMeta.group_section_id = defaultGroupSectionId;
        } else if (origSecId && !sectionIdRemap.has(origSecId)) {
          delete nextMeta.group_section_id;
        }
      }

      const nextDoc = serializeBlocksToDoc(
        freshBlocks,
        Object.keys(nextMeta).length > 0
          ? (nextMeta as TiptapDocument["meta"])
          : undefined
      );
      const plainText =
        blocksToPlainText(freshBlocks) || (item.content_md ?? "").trim();

      const draft: Omit<WorkspacePage, "created_at" | "updated_at"> = {
        id: newId,
        parent_id: nextParentId,
        slug: buildSlug(item.title),
        title: item.title,
        icon: item.icon,
        cover_url: item.cover_url,
        content_md: plainText,
        blocks: nextDoc,
        position: basePosition + idx,
        is_published: inheritedPublished,
        deleted_at: null,
      };

      const created = supabaseReady
        ? await createRemotePage(draft)
        : {
            ...draft,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            content_loaded: true,
          };
      createdList.push(created);
    }

    await upsertCachedPages(createdList, { force: true });
    setPages((prev) => {
      const next = [...prev, ...createdList];
      pagesRef.current = next;
      saveOfflinePagesSnapshot(next);
      return next;
    });
    return createdList.length;
  }

  async function handleContextJsonFileSelected(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || role !== "admin") return;
    if (supabaseReady && isOffline) {
      setErrorMessage(
        "Sedang offline. Import JSON hanya dapat dilakukan saat terhubung."
      );
      return;
    }

    setErrorMessage(null);
    try {
      const rawText = await file.text();
      const {
        scope,
        pages: importedPages,
        pageMarks: importedMarks,
        preferences: importedPrefs,
      } = parseBackupSnapshotFull(rawText);
      const liveImported = importedPages.filter((p) => !p.deleted_at);

      if (!activePage) {
        await handleRestoreBackupPages(importedPages, importedMarks, importedPrefs);
        return;
      }

      if (liveImported.length === 0) {
        throw new Error("File JSON tidak berisi halaman aktif untuk diimpor.");
      }

      if (activePageIsFolder) {
        const count = await importPagesUnderFolder(
          activePage,
          liveImported,
          scope
        );
        setSyncMessage(
          `Berhasil mengimpor ${count} item ke folder "${activePage.title}".`
        );
        return;
      }

      const contentCandidates = liveImported.filter((p) => !isFolderPage(p));
      if (liveImported.length === 1 || contentCandidates.length === 1) {
        const source = contentCandidates[0] ?? liveImported[0]!;
        let importedBlocks = parseBlocksFromPage(source);
        if (importedBlocks.length === 0 && (source.content_md ?? "").trim()) {
          importedBlocks = parseAiMarkdownToBlocks(source.content_md);
        }
        const freshBlocks = cloneBlocksWithFreshIds(importedBlocks);
        const existingMeta = !Array.isArray(activePage.blocks)
          ? activePage.blocks?.meta
          : undefined;
        const nextDoc = serializeBlocksToDoc(freshBlocks, existingMeta);
        const plainText =
          blocksToPlainText(freshBlocks) || (source.content_md ?? "").trim();

        await persistAdminPatch(
          activePage,
          { blocks: nextDoc, content_md: plainText },
          `Isi "${activePage.title}" diperbarui dari JSON (${freshBlocks.length} blok).`
        );
        setEditorRevision((prev) => prev + 1);
      } else {
        const parentFolder = activePage.parent_id
          ? pagesRef.current.find((p) => p.id === activePage.parent_id) ?? null
          : null;
        const count = await importPagesUnderFolder(
          parentFolder,
          liveImported,
          scope,
          getItemGroupSectionId(activePage)
        );
        setSyncMessage(
          parentFolder
            ? `Berhasil mengimpor ${count} item ke folder "${parentFolder.title}".`
            : `Berhasil mengimpor ${count} item ke Beranda.`
        );
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal mengimpor file JSON."
      );
    }
  }

  return {
    transferProgress,
    handleApplyFolderBatch,
    handleRestoreBackupPages,
    handleExportContextJson,
    handleContextJsonFileSelected,
  };
}
