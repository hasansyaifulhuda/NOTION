"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";
import type { AuthState } from "@/lib/auth";
import type { ParsedBatchResult } from "@/lib/aiBatchParser";
import {
  getFolderContentSections,
  getItemGroupSectionId,
  getPageVisibility,
  isFolderPage,
} from "@/lib/blocks";
import type {
  AccessRole,
  DevicePreference,
  FolderContentSection,
  PageMark,
  PageVersionSnapshot,
  WorkspacePage,
} from "@/types/workspace";
import { ChunkErrorBoundary } from "@/components/ChunkErrorBoundary";
import { TopPillToast } from "@/components/TopPillToast";

export { ChunkErrorBoundary };

const AdminLoginModal = dynamic(
  () => import("@/components/AdminLoginModal").then((m) => m.AdminLoginModal),
  { ssr: false }
);
const AiNotesModal = dynamic(
  () => import("@/components/editor/AiNotesModal").then((m) => m.AiNotesModal),
  { ssr: false }
);
const AiFolderBatchModal = dynamic(
  () =>
    import("@/components/editor/AiFolderBatchModal").then(
      (m) => m.AiFolderBatchModal
    ),
  { ssr: false }
);
const CommandPalette = dynamic(
  () => import("@/components/CommandPalette").then((m) => m.CommandPalette),
  { ssr: false }
);
const FolderSectionModal = dynamic(
  () => import("@/components/FolderSectionModal").then((m) => m.FolderSectionModal),
  { ssr: false }
);
const IconPickerModal = dynamic(
  () => import("@/components/PageIcon").then((m) => m.IconPickerModal),
  { ssr: false }
);
const MaterialFormModal = dynamic(
  () => import("@/components/MaterialFormModal").then((m) => m.MaterialFormModal),
  { ssr: false }
);
const NetworkToolsModal = dynamic(
  () => import("@/components/tools/NetworkToolsModal").then((m) => m.NetworkToolsModal),
  { ssr: false }
);
const SidePeekDrawer = dynamic(
  () => import("@/components/SidePeekDrawer").then((m) => m.SidePeekDrawer),
  { ssr: false }
);
const StorageUsageModal = dynamic(
  () => import("@/components/StorageUsageModal").then((m) => m.StorageUsageModal),
  { ssr: false }
);
const TrashModal = dynamic(
  () => import("@/components/TrashModal").then((m) => m.TrashModal),
  { ssr: false }
);
const VersionHistoryModal = dynamic(
  () =>
    import("@/components/VersionHistoryModal").then(
      (m) => m.VersionHistoryModal
    ),
  { ssr: false }
);
const PklReportModal = dynamic(
  () =>
    import("@/components/modals/PklReportModal").then((m) => m.PklReportModal),
  { ssr: false }
);
const BackupModal = dynamic(
  () => import("@/components/BackupModal").then((m) => m.BackupModal),
  { ssr: false }
);

export type MaterialModalState =
  | { mode: "create"; kind: "file" | "folder"; parentId: string; isPublished: boolean }
  | { mode: "edit"; page: WorkspacePage }
  | null;

export type SectionModalState =
  | { mode: "create" }
  | { mode: "edit"; section: FolderContentSection }
  | null;

interface WorkspaceModalsProps {
  role: AccessRole;
  effectiveRole: AccessRole;
  isOffline: boolean;
  pages: WorkspacePage[];
  contentPages: WorkspacePage[];
  trashedPages: WorkspacePage[];
  activePage: WorkspacePage | null;
  activePageIsFolder: boolean;
  sidePeekPage: WorkspacePage | null;
  sidePeekChildPages: WorkspacePage[];
  trashModalOpen: boolean;
  storageUsageModalOpen: boolean;
  loginModalOpen: boolean;
  commandOpen: boolean;
  materialModal: MaterialModalState;
  modalParentSections: FolderContentSection[];
  sectionModal: SectionModalState;
  iconPickerPage: WorkspacePage | null;
  aiNotesModal: { open: boolean; afterBlockId: string | null };
  folderBatchModalOpen: boolean;
  versionHistoryOpen: boolean;
  toolsModalOpen: boolean;
  pklReportOpen: boolean;
  backupModalOpen: boolean;
  transferProgress: {
    mode: "export" | "import";
    current: number;
    total: number;
    label: string;
  } | null;
  syncMessage: string | null;
  onDismissSyncMessage: () => void;
  onNavigatePage: (id: string) => void;
  onSetSidePeekPage: (page: WorkspacePage | null) => void;
  onCloseTrash: () => void;
  onRestoreFromTrash: (page: WorkspacePage) => void;
  onDeletePermanent: (page: WorkspacePage) => void;
  onCloseStorageUsage: () => void;
  onHydratePage: (id: string) => Promise<WorkspacePage | null>;
  onCloseLogin: () => void;
  onAuthenticated: (state: AuthState) => void;
  onCloseCommand: () => void;
  onCloseMaterialModal: () => void;
  onSubmitMaterialModal: (title: string, icon: string | null, sectionId?: string) => void;
  onCloseSectionModal: () => void;
  onSubmitSectionModal: (title: string) => void;
  onCloseIconPicker: () => void;
  onSelectIcon: (page: WorkspacePage, icon: string | null) => void;
  onCloseAiNotes: () => void;
  onBeforeInsertAiNotes?: () => Promise<void>;
  onCloseFolderBatch: () => void;
  onApplyFolderBatch: (parsed: ParsedBatchResult) => Promise<void>;
  onCloseVersionHistory: () => void;
  onRestoreVersion: (snapshot: PageVersionSnapshot) => Promise<void>;
  onCloseTools: () => void;
  onClosePklReport: () => void;
  onCloseBackupModal: () => void;
  onRestoreBackupPages: (
    pages: WorkspacePage[],
    pageMarks?: PageMark[],
    preferences?: DevicePreference[]
  ) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function WorkspaceModals({
  role,
  effectiveRole,
  isOffline,
  pages,
  contentPages,
  trashedPages,
  activePage,
  activePageIsFolder,
  sidePeekPage,
  sidePeekChildPages,
  trashModalOpen,
  storageUsageModalOpen,
  loginModalOpen,
  commandOpen,
  materialModal,
  modalParentSections,
  sectionModal,
  iconPickerPage,
  aiNotesModal,
  folderBatchModalOpen,
  versionHistoryOpen,
  toolsModalOpen,
  pklReportOpen,
  backupModalOpen,
  transferProgress,
  syncMessage,
  onDismissSyncMessage,
  onNavigatePage,
  onSetSidePeekPage,
  onCloseTrash,
  onRestoreFromTrash,
  onDeletePermanent,
  onCloseStorageUsage,
  onHydratePage,
  onCloseLogin,
  onAuthenticated,
  onCloseCommand,
  onCloseMaterialModal,
  onSubmitMaterialModal,
  onCloseSectionModal,
  onSubmitSectionModal,
  onCloseIconPicker,
  onSelectIcon,
  onCloseAiNotes,
  onBeforeInsertAiNotes,
  onCloseFolderBatch,
  onApplyFolderBatch,
  onCloseVersionHistory,
  onRestoreVersion,
  onCloseTools,
  onClosePklReport,
  onCloseBackupModal,
  onRestoreBackupPages,
  onNotify,
}: WorkspaceModalsProps) {
  return (
    <>
      <ChunkErrorBoundary>
        {sidePeekPage && (
          <SidePeekDrawer
            page={sidePeekPage}
            allPages={contentPages}
            childPages={sidePeekChildPages}
            onOpenFull={onNavigatePage}
            onPeekPage={onSetSidePeekPage}
            onClose={() => onSetSidePeekPage(null)}
          />
        )}

        {trashModalOpen && (
          <TrashModal
            open={trashModalOpen}
            trashedPages={trashedPages}
            onRestore={onRestoreFromTrash}
            onDeletePermanent={onDeletePermanent}
            onClose={onCloseTrash}
          />
        )}

        {storageUsageModalOpen && role === "admin" && (
          <StorageUsageModal
            open={storageUsageModalOpen}
            pages={pages}
            isOffline={isOffline}
            onHydratePage={onHydratePage}
            onSelectPage={onNavigatePage}
            onClose={onCloseStorageUsage}
          />
        )}

        {loginModalOpen && (
          <AdminLoginModal
            open={loginModalOpen}
            onClose={onCloseLogin}
            onAuthenticated={onAuthenticated}
          />
        )}

        {commandOpen && (
          <CommandPalette
            open={commandOpen}
            pages={contentPages}
            onSelectPage={onNavigatePage}
            onClose={onCloseCommand}
          />
        )}

        {materialModal && (
          <MaterialFormModal
            open={Boolean(materialModal)}
            mode={materialModal.mode}
            kind={
              materialModal.mode === "create"
                ? materialModal.kind
                : isFolderPage(materialModal.page)
                  ? "folder"
                  : "file"
            }
            initialTitle={
              materialModal.mode === "edit" ? materialModal.page.title : ""
            }
            initialIcon={
              materialModal.mode === "edit"
                ? materialModal.page.icon
                : materialModal.kind === "folder"
                  ? "lucide:Folder"
                  : "lucide:FileText"
            }
            sections={modalParentSections}
            initialSectionId={
              materialModal.mode === "edit"
                ? getItemGroupSectionId(materialModal.page) ?? ""
                : ""
            }
            isPublicContext={
              materialModal.mode === "edit"
                ? materialModal.page.is_published &&
                  getPageVisibility(materialModal.page) === "public"
                : materialModal.isPublished
            }
            onSubmit={onSubmitMaterialModal}
            onClose={onCloseMaterialModal}
          />
        )}

        {sectionModal && (
          <FolderSectionModal
            open={Boolean(sectionModal)}
            mode={sectionModal.mode}
            initialTitle={
              sectionModal.mode === "edit" ? sectionModal.section.title : ""
            }
            onSubmit={onSubmitSectionModal}
            onClose={onCloseSectionModal}
          />
        )}

        {iconPickerPage && (
          <IconPickerModal
            open={Boolean(iconPickerPage)}
            currentIcon={iconPickerPage.icon ?? null}
            onSelect={(icon) => onSelectIcon(iconPickerPage, icon)}
            onClose={onCloseIconPicker}
          />
        )}

        {aiNotesModal.open && (
          <AiNotesModal
            open={aiNotesModal.open}
            onInsertBlocks={(blocks) => {
              void (async () => {
                await onBeforeInsertAiNotes?.();
                window.dispatchEvent(
                  new CustomEvent("shanz:insert-ai-blocks", {
                    detail: {
                      blocks,
                      afterBlockId: aiNotesModal.afterBlockId,
                    },
                  })
                );
              })();
            }}
            onClose={onCloseAiNotes}
          />
        )}

        {versionHistoryOpen && activePage && (
          <VersionHistoryModal
            open={versionHistoryOpen}
            page={activePage}
            onRestore={onRestoreVersion}
            onClose={onCloseVersionHistory}
          />
        )}

        {folderBatchModalOpen && activePage && activePageIsFolder && (
          <AiFolderBatchModal
            open={folderBatchModalOpen}
            folderTitle={activePage.title}
            existingSections={getFolderContentSections(activePage)}
            existingChildren={pages.filter(
              (p) => p.parent_id === activePage.id && !p.deleted_at
            )}
            onApplyBatch={onApplyFolderBatch}
            onClose={onCloseFolderBatch}
          />
        )}

        {toolsModalOpen && (
          <NetworkToolsModal
            open={toolsModalOpen}
            canInsertToPage={
              effectiveRole === "admin" && Boolean(activePage && !activePageIsFolder)
            }
            activePageTitle={activePage?.title}
            onInsertBlock={(block) => {
              window.dispatchEvent(
                new CustomEvent("shanz:insert-custom-block", {
                  detail: { block },
                })
              );
            }}
            onClose={onCloseTools}
          />
        )}

        {pklReportOpen && (
          <PklReportModal
            open={pklReportOpen}
            pages={pages}
            activeFolderId={
              activePage && activePageIsFolder
                ? activePage.id
                : activePage?.parent_id ?? null
            }
            onHydratePage={onHydratePage}
            onNotify={onNotify}
            onClose={onClosePklReport}
          />
        )}

        {backupModalOpen && (
          <BackupModal
            open={backupModalOpen}
            pages={pages}
            activePage={activePage}
            onRestorePages={onRestoreBackupPages}
            onClose={onCloseBackupModal}
          />
        )}
      </ChunkErrorBoundary>

      {transferProgress && (
        <div
          role="status"
          aria-live="polite"
          className="print-hidden fixed left-1/2 top-4 z-50 w-[min(92vw,360px)] -translate-x-1/2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 px-4 py-3 shadow-xl backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-primary)]">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" strokeWidth={2} aria-hidden="true" />
              <span>
                {transferProgress.mode === "export"
                  ? "Mengunduh Semua Database"
                  : "Memulihkan Database"}
              </span>
            </span>
            <span className="font-code text-[11px] text-[var(--accent)]">
              {transferProgress.current}/{transferProgress.total} (
              {Math.min(
                100,
                Math.round(
                  (transferProgress.current / Math.max(1, transferProgress.total)) *
                    100
                )
              )}
              %)
            </span>
          </div>
          <p className="mt-1 truncate text-[11px] text-[var(--text-secondary)]">
            {transferProgress.label}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-150 ease-out"
              style={{
                width: `${Math.min(
                  100,
                  Math.round(
                    (transferProgress.current /
                      Math.max(1, transferProgress.total)) *
                      100
                  )
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      <TopPillToast message={syncMessage} onDismiss={onDismissSyncMessage} />
    </>
  );
}
