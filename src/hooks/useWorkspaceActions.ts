"use client";

import { useCallback, useRef } from "react";
import {
  blocksToPlainText,
  cloneBlocksWithFreshIds,
  parseBlocksFromPage,
  serializeBlocksToDoc,
} from "@/lib/markdownSerializer";
import {
  collectDescendantIds,
  collectSubtreeIds,
  getAncestorChain,
  getFolderContentSections,
  getItemGroupSectionId,
  getPageDepth,
  isFolderPage,
  mergePageDocMeta,
} from "@/lib/pageHierarchy";
import {
  removeCachedPage,
  savePageVersionSnapshot,
  upsertCachedPage,
  upsertCachedPages,
} from "@/lib/storage/dexie";
import { saveOfflinePagesSnapshot } from "@/lib/storage/offlineCache";
import {
  buildSlug,
  createRemotePage,
  deleteRemotePagePermanently,
  setRemotePagesVisibility,
  updateRemotePage,
  updateRemotePagesPublishState,
} from "@/lib/storage/supabase";
import type {
  AccessRole,
  FolderContentSection,
  PageVersionSnapshot,
  PageVisibilityMode,
  TiptapDocument,
  WorkspacePage,
} from "@/types/workspace";

interface UseWorkspaceActionsOptions {
  role: AccessRole;
  supabaseReady: boolean;
  isOffline: boolean;
  activePage: WorkspacePage | null;
  activePageId: string | null;
  activePageIsFolder: boolean;
  pagesRef: React.MutableRefObject<WorkspacePage[]>;
  focusTitleOnIdRef: React.MutableRefObject<string | null>;
  setPages: React.Dispatch<React.SetStateAction<WorkspacePage[]>>;
  setSidePeekPage: React.Dispatch<React.SetStateAction<WorkspacePage | null>>;
  setSyncMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setEditorRevision: React.Dispatch<React.SetStateAction<number>>;
  navigateToPage: (pageId: string, pagesList?: WorkspacePage[]) => void;
  navigateToTarget: (targetId: string | null, pagesList?: WorkspacePage[]) => void;
  navigateToHome: () => void;
  ensurePageContentLoaded: (pageId: string) => Promise<WorkspacePage | null>;
  scheduleCloudSync: (
    pageId: string,
    patch: { title?: string; blocks?: TiptapDocument; content_md?: string }
  ) => void;
}

export function useWorkspaceActions({
  role,
  supabaseReady,
  isOffline,
  activePage,
  activePageId,
  activePageIsFolder,
  pagesRef,
  focusTitleOnIdRef,
  setPages,
  setSidePeekPage,
  setSyncMessage,
  setErrorMessage,
  setEditorRevision,
  navigateToPage,
  navigateToTarget,
  navigateToHome,
  ensurePageContentLoaded,
  scheduleCloudSync,
}: UseWorkspaceActionsOptions) {
  const inFlightPublishIdsRef = useRef<Set<string>>(new Set());

  const persistAdminCreate = useCallback(
    async (
      draft: Omit<WorkspacePage, "created_at" | "updated_at">,
      openAfterCreate = true,
      silent = false
    ): Promise<WorkspacePage | null> => {
      setErrorMessage(null);
      try {
        const created = supabaseReady
          ? await createRemotePage(draft)
          : {
              ...draft,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            };
        await upsertCachedPage(created, { force: true });
        const nextPages = [...pagesRef.current, created];
        setPages(nextPages);
        saveOfflinePagesSnapshot(nextPages);
        if (openAfterCreate) {
          if (!isFolderPage(created)) {
            focusTitleOnIdRef.current = created.id;
          }
          navigateToPage(created.id, nextPages);
        }
        if (!silent) {
          setSyncMessage(`"${created.title}" ditambahkan.`);
        }
        return created;
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : "Gagal membuat halaman."
        );
        return null;
      }
    },
    [
      supabaseReady,
      pagesRef,
      focusTitleOnIdRef,
      setPages,
      setErrorMessage,
      setSyncMessage,
      navigateToPage,
    ]
  );

  const persistAdminPatch = useCallback(
    async (
      page: WorkspacePage,
      patch: Partial<
        Pick<
          WorkspacePage,
          | "parent_id"
          | "title"
          | "icon"
          | "cover_url"
          | "content_md"
          | "blocks"
          | "position"
          | "is_published"
          | "deleted_at"
        >
      >,
      successLabel: string
    ) => {
      setErrorMessage(null);
      try {
        const updated = supabaseReady
          ? await updateRemotePage(page.id, patch)
          : { ...page, ...patch, updated_at: new Date().toISOString() };
        await upsertCachedPage(updated, { force: true });
        setPages((prev) => {
          const next = prev.map((item) =>
            item.id === updated.id ? updated : item
          );
          saveOfflinePagesSnapshot(next);
          return next;
        });
        if (patch.deleted_at && activePageId === page.id) {
          navigateToTarget(page.parent_id ?? null);
        }
        if (successLabel) {
          setSyncMessage(successLabel);
        }
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : "Gagal memperbarui halaman."
        );
      }
    },
    [
      supabaseReady,
      activePageId,
      setPages,
      setErrorMessage,
      setSyncMessage,
      navigateToTarget,
    ]
  );

  async function handleTogglePublish(target: WorkspacePage) {
    if (role !== "admin") return;
    if (inFlightPublishIdsRef.current.has(target.id)) return;
    if (supabaseReady && isOffline) {
      setErrorMessage(
        "Sedang offline. Status visibilitas hanya dapat diubah saat terhubung."
      );
      return;
    }
    setErrorMessage(null);
    const liveTarget =
      pagesRef.current.find((item) => item.id === target.id) ?? target;
    const nextPublished = !liveTarget.is_published;
    const allPages = pagesRef.current;
    const isFolder = isFolderPage(liveTarget);
    const affectedIds = isFolder
      ? new Set<string>([
          liveTarget.id,
          ...collectDescendantIds(liveTarget.id, allPages),
        ])
      : new Set<string>([liveTarget.id]);
    const targets = allPages.filter(
      (item) => affectedIds.has(item.id) && !item.deleted_at
    );
    if (targets.length === 0) return;

    inFlightPublishIdsRef.current.add(liveTarget.id);
    const now = new Date().toISOString();
    try {
      const targetIdList = targets.map((item) => item.id);
      const remoteRows = supabaseReady
        ? await updateRemotePagesPublishState(targetIdList, nextPublished)
        : [];
      const remoteById = new Map(remoteRows.map((row) => [row.id, row]));
      if (supabaseReady && remoteById.size === 0) {
        throw new Error("Tidak ada halaman yang diperbarui di Database.");
      }

      const updatedMap = new Map<string, WorkspacePage>();
      for (const item of targets) {
        if (supabaseReady && !remoteById.has(item.id)) continue;
        const remote = remoteById.get(item.id);
        const resolvedPublished = remote ? remote.is_published : nextPublished;
        const nextBlocks = mergePageDocMeta(item.blocks, {
          visibility: resolvedPublished ? "public" : "private",
          has_pin: false,
        });
        updatedMap.set(item.id, {
          ...item,
          is_published: resolvedPublished,
          blocks: nextBlocks,
          updated_at: remote ? remote.updated_at : now,
        });
      }

      await upsertCachedPages(Array.from(updatedMap.values()), { force: true });
      const nextPages = pagesRef.current.map(
        (item) => updatedMap.get(item.id) ?? item
      );
      pagesRef.current = nextPages;
      setPages(nextPages);
      saveOfflinePagesSnapshot(nextPages);
      setSidePeekPage((prev) =>
        prev ? updatedMap.get(prev.id) ?? prev : prev
      );

      const nextById = new Map(nextPages.map((p) => [p.id, p]));
      const hasPrivateAncestor =
        nextPublished &&
        getAncestorChain(liveTarget, nextById).some((anc) => !anc.is_published);
      const ancestorNote = hasPrivateAncestor
        ? " (catatan: folder induknya masih Pribadi)"
        : "";

      if (isFolder && updatedMap.size > 1) {
        setSyncMessage(
          nextPublished
            ? `Folder "${liveTarget.title}" & seluruh isinya diubah menjadi Public${ancestorNote}.`
            : `Folder "${liveTarget.title}" & seluruh isinya diubah menjadi Pribadi.`
        );
      } else {
        setSyncMessage(
          nextPublished
            ? `"${liveTarget.title}" diubah menjadi Public${ancestorNote}.`
            : `"${liveTarget.title}" diubah menjadi Pribadi (Lokal).`
        );
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Gagal memperbarui status visibilitas."
      );
    } finally {
      inFlightPublishIdsRef.current.delete(liveTarget.id);
    }
  }

  async function handleChangeVisibility(
    target: WorkspacePage,
    nextMode: PageVisibilityMode,
    options?: { pin?: string; keepExistingPin?: boolean }
  ) {
    if (role !== "admin") return;
    if (supabaseReady && isOffline) {
      throw new Error(
        "Sedang offline. Visibilitas hanya dapat diubah saat terhubung ke internet."
      );
    }

    const liveTarget =
      pagesRef.current.find((item) => item.id === target.id) ?? target;
    const allPages = pagesRef.current;
    const isFolder = isFolderPage(liveTarget);
    const affectedIds = isFolder
      ? new Set<string>([
          liveTarget.id,
          ...collectDescendantIds(liveTarget.id, allPages),
        ])
      : new Set<string>([liveTarget.id]);
    const targets = allPages.filter(
      (item) => affectedIds.has(item.id) && !item.deleted_at
    );
    if (targets.length === 0) return;

    const targetIds = targets.map((item) => item.id);
    const now = new Date().toISOString();
    const remoteRows = supabaseReady
      ? await setRemotePagesVisibility(targetIds, nextMode, options)
      : [];
    const remoteById = new Map(remoteRows.map((r) => [r.id, r]));

    const updatedMap = new Map<string, WorkspacePage>();
    for (const item of targets) {
      const remote = remoteById.get(item.id);
      const nextBlocks =
        remote?.blocks ??
        mergePageDocMeta(item.blocks, {
          visibility: nextMode,
          has_pin: nextMode === "pin",
        });
      updatedMap.set(item.id, {
        ...item,
        is_published: remote ? remote.is_published : nextMode === "public",
        blocks: nextBlocks,
        updated_at: remote ? remote.updated_at : now,
      });
    }

    await upsertCachedPages(Array.from(updatedMap.values()), { force: true });
    const nextPages = pagesRef.current.map(
      (item) => updatedMap.get(item.id) ?? item
    );
    pagesRef.current = nextPages;
    setPages(nextPages);
    saveOfflinePagesSnapshot(nextPages);
    setSidePeekPage((prev) =>
      prev ? updatedMap.get(prev.id) ?? prev : prev
    );

    const label =
      nextMode === "public"
        ? "Publik"
        : nextMode === "pin"
          ? "Dilindungi PIN"
          : "Pribadi";
    setSyncMessage(
      isFolder && updatedMap.size > 1
        ? `Visibilitas folder "${liveTarget.title}" & isinya diubah ke ${label}.`
        : `Visibilitas "${liveTarget.title}" diubah ke ${label}.`
    );
  }

  async function handleCreateFolderInline(title: string, isPublished: boolean) {
    if (role !== "admin" || isOffline) return;
    await persistAdminCreate(
      {
        id: crypto.randomUUID(),
        parent_id: null,
        slug: buildSlug(title),
        title,
        icon: "lucide:Folder",
        cover_url: null,
        content_md: "",
        blocks: { type: "doc", content: [{ type: "paragraph" }] },
        position: pagesRef.current.length,
        is_published: isPublished,
        deleted_at: null,
      },
      false
    );
  }

  async function reorderPair(
    items: WorkspacePage[],
    index: number,
    direction: "up" | "down",
    label: string
  ) {
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    const current = items[index];
    const neighbor = items[targetIdx];
    if (!current || !neighbor) return;

    const currentPos =
      current.position === neighbor.position ? index : current.position;
    const neighborPos =
      current.position === neighbor.position ? targetIdx : neighbor.position;

    await Promise.all([
      persistAdminPatch(current, { position: neighborPos }, label),
      persistAdminPatch(neighbor, { position: currentPos }, label),
    ]);
  }

  async function handleReorderFolder(
    orderedGroup: WorkspacePage[],
    index: number,
    direction: "up" | "down"
  ) {
    if (role !== "admin" || isOffline) return;
    await reorderPair(orderedGroup, index, direction, "Urutan folder diperbarui.");
  }

  async function handleReorderMaterial(
    groupItems: WorkspacePage[],
    index: number,
    direction: "up" | "down"
  ) {
    if (role !== "admin") return;
    await reorderPair(groupItems, index, direction, "Urutan materi diperbarui.");
  }

  function handleCreateMaterial(
    parentId: string,
    isPublished: boolean,
    title = "Materi Baru",
    icon: string | null = "lucide:FileText",
    kind: "file" | "folder" = "file",
    groupSectionId?: string
  ) {
    if (role !== "admin") return;
    const parentPage = pagesRef.current.find((p) => p.id === parentId);
    const inheritedPublished = parentPage ? parentPage.is_published : isPublished;
    const defaultTitle = kind === "folder" ? "Sub-Folder Baru" : "Materi Baru";
    const cleanTitle = title.trim() || defaultTitle;
    const meta: Record<string, unknown> = {};
    if (kind === "folder") meta.is_folder = true;
    if (groupSectionId) meta.group_section_id = groupSectionId;
    void persistAdminCreate({
      id: crypto.randomUUID(),
      parent_id: parentId,
      slug: buildSlug(cleanTitle),
      title: cleanTitle,
      icon: icon ?? (kind === "folder" ? "lucide:Folder" : "lucide:FileText"),
      cover_url: null,
      content_md: "",
      blocks:
        Object.keys(meta).length > 0
          ? { type: "doc", content: [], blocks: [], meta }
          : { type: "doc", content: [], blocks: [] },
      position: pagesRef.current.length,
      is_published: inheritedPublished,
      deleted_at: null,
    });
  }

  async function handleCreateFolderSection(title: string) {
    if (role !== "admin" || !activePage || !activePageIsFolder) return;
    const nextSections: FolderContentSection[] = [
      ...getFolderContentSections(activePage),
      { id: crypto.randomUUID(), title },
    ];
    const nextBlocks = mergePageDocMeta(activePage.blocks, {
      content_sections: nextSections,
    });
    await persistAdminPatch(
      activePage,
      { blocks: nextBlocks },
      `Section "${title}" ditambahkan.`
    );
  }

  async function handleRenameFolderSection(
    section: FolderContentSection,
    nextTitle: string
  ) {
    if (role !== "admin" || !activePage || !activePageIsFolder) return;
    const nextSections = getFolderContentSections(activePage).map((s) =>
      s.id === section.id ? { ...s, title: nextTitle } : s
    );
    const nextBlocks = mergePageDocMeta(activePage.blocks, {
      content_sections: nextSections,
    });
    await persistAdminPatch(
      activePage,
      { blocks: nextBlocks },
      `Judul section diubah ke "${nextTitle}".`
    );
  }

  async function handleMoveFolderSection(
    index: number,
    direction: "up" | "down"
  ) {
    if (role !== "admin" || !activePage || !activePageIsFolder) return;
    const current = [...getFolderContentSections(activePage)];
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= current.length) return;
    const [moved] = current.splice(index, 1);
    if (!moved) return;
    current.splice(targetIdx, 0, moved);
    const nextBlocks = mergePageDocMeta(activePage.blocks, {
      content_sections: current,
    });
    await persistAdminPatch(
      activePage,
      { blocks: nextBlocks },
      "Urutan section diperbarui."
    );
  }

  async function handleDeleteFolderSection(section: FolderContentSection) {
    if (role !== "admin" || !activePage || !activePageIsFolder) return;
    const affectedChildren = pagesRef.current.filter(
      (p) =>
        p.parent_id === activePage.id &&
        !p.deleted_at &&
        getItemGroupSectionId(p) === section.id
    );
    for (const child of affectedChildren) {
      const hydratedChild =
        child.content_loaded === false
          ? (await ensurePageContentLoaded(child.id)) ?? child
          : child;
      const nextChildBlocks = mergePageDocMeta(hydratedChild.blocks, {
        group_section_id: undefined,
      });
      await persistAdminPatch(hydratedChild, { blocks: nextChildBlocks }, "");
    }
    const nextSections = getFolderContentSections(activePage).filter(
      (s) => s.id !== section.id
    );
    const nextBlocks = mergePageDocMeta(activePage.blocks, {
      content_sections: nextSections,
    });
    await persistAdminPatch(
      activePage,
      { blocks: nextBlocks },
      `Section "${section.title}" dihapus. Seluruh file di dalamnya tetap aman.`
    );
  }

  async function handleDuplicatePage(page: WorkspacePage) {
    if (role !== "admin") return;
    const source =
      page.content_loaded === false
        ? (await ensurePageContentLoaded(page.id)) ?? page
        : page;
    const title = `${source.title} (Salinan)`;
    const existingMeta = !Array.isArray(source.blocks)
      ? source.blocks?.meta
      : undefined;
    const clonedBlocks = serializeBlocksToDoc(
      cloneBlocksWithFreshIds(parseBlocksFromPage(source)),
      existingMeta
    );
    await persistAdminCreate(
      {
        id: crypto.randomUUID(),
        parent_id: source.parent_id,
        slug: buildSlug(title),
        title,
        icon: source.icon,
        cover_url: source.cover_url,
        content_md: source.content_md,
        blocks: clonedBlocks,
        position: pagesRef.current.length,
        is_published: source.is_published,
        deleted_at: null,
      },
      false
    );
  }

  async function handleMoveToTrash(page: WorkspacePage) {
    if (role !== "admin") return;
    setErrorMessage(null);
    const allPages = pagesRef.current;
    const affectedIds = isFolderPage(page)
      ? collectSubtreeIds(allPages, [page.id])
      : new Set<string>([page.id]);
    const targets = allPages.filter(
      (item) => affectedIds.has(item.id) && !item.deleted_at
    );
    if (targets.length === 0) return;

    const deletedAt = new Date().toISOString();
    try {
      const updatedMap = new Map<string, WorkspacePage>();
      for (const item of targets) {
        const updated = supabaseReady
          ? await updateRemotePage(item.id, { deleted_at: deletedAt })
          : { ...item, deleted_at: deletedAt, updated_at: deletedAt };
        updatedMap.set(updated.id, updated);
      }

      await upsertCachedPages(Array.from(updatedMap.values()), { force: true });
      setPages((prev) => {
        const next = prev.map((item) => updatedMap.get(item.id) ?? item);
        saveOfflinePagesSnapshot(next);
        return next;
      });

      if (activePageId && affectedIds.has(activePageId)) {
        navigateToTarget(page.parent_id ?? null);
      }
      setSidePeekPage((prev) =>
        prev && affectedIds.has(prev.id) ? null : prev
      );

      const childCount = Math.max(0, targets.length - 1);
      setSyncMessage(
        childCount > 0
          ? `"${page.title}" beserta ${childCount} item di dalamnya dipindahkan ke Sampah.`
          : `"${page.title}" dipindahkan ke Sampah.`
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal memindahkan ke Sampah."
      );
    }
  }

  async function handleRestoreFromTrash(page: WorkspacePage) {
    if (role !== "admin") return;
    setErrorMessage(null);
    const allPages = pagesRef.current;
    const target = allPages.find((item) => item.id === page.id) ?? page;
    const activeFolders = allPages.filter(
      (item) => !item.deleted_at && isFolderPage(item)
    );
    const parentIsActive = Boolean(
      target.parent_id && activeFolders.some((f) => f.id === target.parent_id)
    );
    const fallbackFolder = activeFolders[0] ?? null;
    const now = new Date().toISOString();

    try {
      if (isFolderPage(target)) {
        const subtreeIds = collectSubtreeIds(allPages, [target.id]);
        const targets = allPages.filter(
          (item) => subtreeIds.has(item.id) && Boolean(item.deleted_at)
        );
        const updatedMap = new Map<string, WorkspacePage>();
        for (const item of targets) {
          const patch =
            item.id === target.id && target.parent_id !== null && !parentIsActive
              ? { deleted_at: null, parent_id: null }
              : { deleted_at: null };
          const updated = supabaseReady
            ? await updateRemotePage(item.id, patch)
            : { ...item, ...patch, updated_at: now };
          updatedMap.set(updated.id, updated);
        }
        await upsertCachedPages(Array.from(updatedMap.values()), { force: true });
        setPages((prev) => {
          const next = prev.map((item) => updatedMap.get(item.id) ?? item);
          saveOfflinePagesSnapshot(next);
          return next;
        });
        const childCount = Math.max(0, targets.length - 1);
        setSyncMessage(
          childCount > 0
            ? `Folder "${target.title}" beserta ${childCount} item di dalamnya dipulihkan dari Sampah.`
            : `"${target.title}" dipulihkan dari Sampah.`
        );
        return;
      }

      const patch = parentIsActive
        ? { deleted_at: null }
        : { deleted_at: null, parent_id: fallbackFolder ? fallbackFolder.id : null };
      const updated = supabaseReady
        ? await updateRemotePage(target.id, patch)
        : { ...target, ...patch, updated_at: now };
      await upsertCachedPage(updated, { force: true });
      setPages((prev) => {
        const next = prev.map((item) => (item.id === updated.id ? updated : item));
        saveOfflinePagesSnapshot(next);
        return next;
      });
      setSyncMessage(
        parentIsActive
          ? `"${target.title}" dipulihkan dari Sampah.`
          : fallbackFolder
            ? `"${target.title}" dipulihkan ke folder "${fallbackFolder.title}".`
            : `"${target.title}" dipulihkan dari Sampah.`
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal memulihkan halaman."
      );
    }
  }

  async function handleDeletePermanent(page: WorkspacePage) {
    if (role !== "admin") return;
    setErrorMessage(null);
    const allPages = pagesRef.current;
    const allById = new Map(allPages.map((p) => [p.id, p]));
    const idsToDelete = collectSubtreeIds(allPages, [page.id]);
    const orderedTargets = allPages
      .filter((item) => idsToDelete.has(item.id))
      .sort((a, b) => getPageDepth(b, allById) - getPageDepth(a, allById));

    try {
      for (const item of orderedTargets) {
        if (supabaseReady) {
          try {
            await deleteRemotePagePermanently(item.id);
          } catch {
            // Row may already be deleted via DB ON DELETE CASCADE.
          }
        }
        await removeCachedPage(item.id);
      }
      setPages((prev) => {
        const next = prev.filter((item) => !idsToDelete.has(item.id));
        saveOfflinePagesSnapshot(next);
        return next;
      });
      if (activePageId && idsToDelete.has(activePageId)) {
        navigateToHome();
      }
      setSidePeekPage((prev) =>
        prev && idsToDelete.has(prev.id) ? null : prev
      );
      const childCount = Math.max(0, orderedTargets.length - 1);
      setSyncMessage(
        childCount > 0
          ? `"${page.title}" beserta ${childCount} file materi dihapus permanen.`
          : `"${page.title}" dihapus permanen.`
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Gagal menghapus halaman."
      );
    }
  }

  async function handleSavePreAiSnapshot(
    reason: "ai-notes" | "bulk-replace",
    summary: string
  ) {
    if (!activePage || activePageIsFolder) return;
    const hydrated =
      activePage.content_loaded === false
        ? (await ensurePageContentLoaded(activePage.id)) ?? activePage
        : activePage;
    await savePageVersionSnapshot(hydrated, reason, summary);
  }

  async function handleRestoreVersion(snapshot: PageVersionSnapshot) {
    if (role !== "admin" || !activePage) return;
    const hydrated =
      activePage.content_loaded === false
        ? (await ensurePageContentLoaded(activePage.id)) ?? activePage
        : activePage;
    await savePageVersionSnapshot(
      hydrated,
      "restore",
      `Backup sebelum pulihkan versi ${new Date(snapshot.created_at).toLocaleTimeString("id-ID")}`
    );

    const restoredBlocks = cloneBlocksWithFreshIds(
      parseBlocksFromPage({
        ...hydrated,
        title: snapshot.title,
        content_md: snapshot.content_md,
        blocks: snapshot.blocks,
      })
    );
    const currentMeta = !Array.isArray(hydrated.blocks)
      ? hydrated.blocks?.meta
      : undefined;
    const nextDoc = serializeBlocksToDoc(restoredBlocks, currentMeta);
    const nextContentMd =
      blocksToPlainText(restoredBlocks) || snapshot.content_md;

    await persistAdminPatch(
      hydrated,
      {
        title: snapshot.title,
        blocks: nextDoc,
        content_md: nextContentMd,
      },
      `Versi "${snapshot.title}" berhasil dipulihkan.`
    );
    setEditorRevision((prev) => prev + 1);
  }

  const handleSaveEditorContent = useCallback(
    (pageId: string, json: TiptapDocument, plainText: string) => {
      const now = new Date().toISOString();
      const existing = pagesRef.current.find((item) => item.id === pageId);
      const existingMeta =
        existing && !Array.isArray(existing.blocks)
          ? existing.blocks?.meta
          : undefined;
      const mergedDoc: TiptapDocument = existingMeta
        ? { ...json, meta: existingMeta }
        : json;
      if (existing) {
        void upsertCachedPage({
          ...existing,
          blocks: mergedDoc,
          content_md: plainText,
          updated_at: now,
        });
      }
      setPages((prev) => {
        const next = prev.map((item) =>
          item.id === pageId
            ? {
                ...item,
                blocks: mergedDoc,
                content_md: plainText,
                updated_at: now,
              }
            : item
        );
        saveOfflinePagesSnapshot(next);
        return next;
      });
      scheduleCloudSync(pageId, { blocks: mergedDoc, content_md: plainText });
    },
    [pagesRef, setPages, scheduleCloudSync]
  );

  const handleTitleChange = useCallback(
    (page: WorkspacePage, nextTitle: string) => {
      const now = new Date().toISOString();
      const updated: WorkspacePage = {
        ...page,
        title: nextTitle,
        updated_at: now,
      };
      setPages((prev) =>
        prev.map((item) => (item.id === page.id ? updated : item))
      );
      void upsertCachedPage(updated);
      scheduleCloudSync(page.id, { title: nextTitle });
    },
    [setPages, scheduleCloudSync]
  );

  return {
    persistAdminCreate,
    persistAdminPatch,
    handleTogglePublish,
    handleChangeVisibility,
    handleCreateFolderInline,
    handleReorderFolder,
    handleReorderMaterial,
    handleCreateMaterial,
    handleCreateFolderSection,
    handleRenameFolderSection,
    handleMoveFolderSection,
    handleDeleteFolderSection,
    handleDuplicatePage,
    handleMoveToTrash,
    handleRestoreFromTrash,
    handleDeletePermanent,
    handleSavePreAiSnapshot,
    handleRestoreVersion,
    handleSaveEditorContent,
    handleTitleChange,
  };
}
