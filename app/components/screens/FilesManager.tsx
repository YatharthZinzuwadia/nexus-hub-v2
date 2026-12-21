"use client";

/**
 * FILES — a plain file browser over Supabase Storage. Folders nest, files can
 * be dropped anywhere on the page, and every action lives in one row menu
 * that is always visible on touch screens and appears on hover with a mouse.
 */

import { useCallback, useMemo, useRef, useState, type DragEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronRight,
  Download,
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileCode,
  FileImage,
  FileText,
  FileVideo,
  Folder,
  FolderInput,
  FolderPlus,
  HardDrive,
  Info,
  LayoutGrid,
  Link2,
  List,
  Loader2,
  MoreHorizontal,
  PenLine,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/lib/store/auth-store";
import { createClient } from "@/lib/supabase/client";
import {
  createFolder,
  deleteFile,
  getDownloadUrl,
  getFiles,
  getStorageQuota,
  updateFile,
  uploadFile,
} from "@/lib/api/files";
import type { File as DBFile } from "@/lib/types/database";
import { ConfirmDialog, Dialog, EmptyState, Menu, PageHeader, enter, relativeTime } from "../ui/kit";

interface FilesManagerProps {
  onNavigate: (screen: string) => void;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024;

type SortKey = "name" | "updated" | "size";
type Pending =
  | { kind: "new-folder" }
  | { kind: "rename"; file: DBFile }
  | { kind: "move"; file: DBFile }
  | { kind: "details"; file: DBFile }
  | { kind: "delete"; file: DBFile }
  | null;

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

export function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const n = bytes / 1024 ** i;
  return `${n >= 10 || i === 0 ? Math.round(n) : n.toFixed(1)} ${units[i]}`;
}

/** Icon + tint per kind, so a folder of mixed files scans at a glance. */
function kindOf(file: DBFile): { icon: typeof FileIcon; label: string; tint: string } {
  if (file.type === "folder") return { icon: Folder, label: "Folder", tint: "text-signal" };
  const mime = file.mime_type ?? "";
  const ext = (file.extension ?? file.name.split(".").pop() ?? "").toLowerCase();
  if (mime.startsWith("image/")) return { icon: FileImage, label: "Image", tint: "text-[var(--info)]" };
  if (mime.startsWith("video/")) return { icon: FileVideo, label: "Video", tint: "text-[var(--warning)]" };
  if (mime.startsWith("audio/")) return { icon: FileAudio, label: "Audio", tint: "text-[var(--warning)]" };
  if (/zip|tar|gzip|rar|7z/.test(mime) || ["zip", "tar", "gz", "rar", "7z"].includes(ext))
    return { icon: FileArchive, label: "Archive", tint: "text-ink-2" };
  if (
    /javascript|typescript|json|xml|x-sh|x-python/.test(mime) ||
    ["ts", "tsx", "js", "jsx", "json", "py", "rs", "go", "sh", "css", "html", "sql", "md", "yml", "yaml"].includes(ext)
  )
    return { icon: FileCode, label: "Code", tint: "text-[var(--success)]" };
  if (/pdf|word|document|text|rtf/.test(mime) || ["pdf", "doc", "docx", "txt"].includes(ext))
    return { icon: FileText, label: "Document", tint: "text-ink-2" };
  return { icon: FileIcon, label: ext ? ext.toUpperCase() : "File", tint: "text-ink-2" };
}

/* -------------------------------------------------------------------------- */
/* Screen                                                                     */
/* -------------------------------------------------------------------------- */

export default function FilesManager({ onNavigate }: FilesManagerProps) {
  const { user } = useAuthStore();
  const uid = user?.id;
  const queryClient = useQueryClient();

  const [folderId, setFolderId] = useState<string | null>(null);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("name");
  const [pending, setPending] = useState<Pending>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploads, setUploads] = useState<{ name: string; done: boolean }[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  /* ---------------------------------------------------------------- data */

  const filesQuery = useQuery({
    queryKey: ["files", uid, folderId],
    queryFn: () => getFiles(uid!, folderId),
    enabled: !!uid,
  });

  const quotaQuery = useQuery({
    queryKey: ["storage-quota", uid],
    queryFn: () => getStorageQuota(uid!),
    enabled: !!uid,
  });

  // Every folder the user owns: drives the breadcrumb trail and the move dialog.
  const foldersQuery = useQuery({
    queryKey: ["all-folders", uid],
    queryFn: async () => {
      const { data } = await createClient()
        .from("files")
        .select("*")
        .eq("user_id", uid!)
        .eq("type", "folder")
        .order("name");
      return (data ?? []) as DBFile[];
    },
    enabled: !!uid,
  });

  const folderById = useMemo(() => {
    const map = new Map<string, DBFile>();
    foldersQuery.data?.forEach((f) => map.set(f.id, f));
    return map;
  }, [foldersQuery.data]);

  const trail = useMemo(() => {
    const list: { id: string | null; name: string }[] = [];
    let cursor = folderId ? folderById.get(folderId) : undefined;
    let guard = 0;
    while (cursor && guard++ < 32) {
      list.unshift({ id: cursor.id, name: cursor.name });
      cursor = cursor.parent_folder_id ? folderById.get(cursor.parent_folder_id) : undefined;
    }
    return [{ id: null, name: "All files" }, ...list];
  }, [folderId, folderById]);

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["files", uid] });
    queryClient.invalidateQueries({ queryKey: ["all-folders", uid] });
    queryClient.invalidateQueries({ queryKey: ["storage-quota", uid] });
    queryClient.invalidateQueries({ queryKey: ["profile-stats", uid] });
  }, [queryClient, uid]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (filesQuery.data ?? []).filter((f) => !q || f.name.toLowerCase().includes(q));
    const cmp: Record<SortKey, (a: DBFile, b: DBFile) => number> = {
      name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
      updated: (a, b) => +new Date(b.updated_at) - +new Date(a.updated_at),
      size: (a, b) => (b.size_bytes ?? 0) - (a.size_bytes ?? 0),
    };
    // Folders always first, then the chosen order.
    return [...list].sort((a, b) =>
      a.type !== b.type ? (a.type === "folder" ? -1 : 1) : cmp[sort](a, b),
    );
  }, [filesQuery.data, query, sort]);

  /* ------------------------------------------------------------ actions */

  const createFolderM = useMutation({
    mutationFn: (name: string) => createFolder(uid!, name, folderId),
    onSuccess: (folder) => {
      invalidate();
      setPending(null);
      toast.success(`Created “${folder.name}”`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const renameM = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => updateFile(id, { name }),
    onSuccess: () => {
      invalidate();
      setPending(null);
      toast.success("Renamed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const moveM = useMutation({
    mutationFn: ({ id, to }: { id: string; to: string | null }) => updateFile(id, { parent_folder_id: to }),
    onSuccess: (_d, vars) => {
      invalidate();
      setPending(null);
      const dest = vars.to ? folderById.get(vars.to)?.name : "All files";
      toast.success(`Moved to ${dest ?? "folder"}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteM = useMutation({
    mutationFn: (file: DBFile) => deleteFile(file),
    onSuccess: (_d, file) => {
      invalidate();
      setPending(null);
      toast.success(`Deleted “${file.name}”`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const upload = useCallback(
    async (list: FileList | File[]) => {
      if (!uid) return;
      const files = Array.from(list);
      const tooBig = files.filter((f) => f.size > MAX_FILE_SIZE);
      const ok = files.filter((f) => f.size <= MAX_FILE_SIZE);
      if (tooBig.length) {
        toast.error(
          tooBig.length === 1
            ? `${tooBig[0].name} is over 5 MB`
            : `${tooBig.length} files are over the 5 MB limit`,
        );
      }
      if (!ok.length) return;
      setUploads(ok.map((f) => ({ name: f.name, done: false })));
      let failed = 0;
      for (let i = 0; i < ok.length; i++) {
        try {
          await uploadFile(uid, ok[i], folderId);
        } catch (e) {
          failed++;
          toast.error(e instanceof Error ? e.message : `Couldn't upload ${ok[i].name}`);
        }
        setUploads((u) => u.map((x, j) => (j === i ? { ...x, done: true } : x)));
      }
      invalidate();
      const done = ok.length - failed;
      if (done) toast.success(done === 1 ? `Uploaded ${ok[0].name}` : `Uploaded ${done} files`);
      window.setTimeout(() => setUploads([]), 600);
    },
    [uid, folderId, invalidate],
  );

  const copyLink = async (file: DBFile) => {
    try {
      const url = await getDownloadUrl(file);
      await navigator.clipboard.writeText(url);
      toast.success("Link copied", { description: "Anyone with the link can download it for a limited time." });
    } catch {
      toast.error("Couldn't create a link");
    }
  };

  const download = async (file: DBFile) => {
    try {
      const url = await getDownloadUrl(file);
      window.open(url, "_blank", "noopener");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Download failed");
    }
  };

  const openItem = (file: DBFile) => {
    if (file.type === "folder") {
      setFolderId(file.id);
      setQuery("");
    } else {
      setPending({ kind: "details", file });
    }
  };

  const menuFor = (file: DBFile) => [
    ...(file.type === "folder"
      ? [{ label: "Open", icon: Folder, onSelect: () => openItem(file) }]
      : [
          { label: "Download", icon: Download, onSelect: () => download(file) },
          { label: "Copy link", icon: Link2, onSelect: () => copyLink(file) },
          { label: "Details", icon: Info, onSelect: () => setPending({ kind: "details", file }) },
        ]),
    "divider" as const,
    {
      label: "Rename",
      icon: PenLine,
      onSelect: () => {
        setNameDraft(file.name);
        setPending({ kind: "rename", file });
      },
    },
    { label: "Move to…", icon: FolderInput, onSelect: () => setPending({ kind: "move", file }) },
    "divider" as const,
    { label: "Delete", icon: Trash2, danger: true, onSelect: () => setPending({ kind: "delete", file }) },
  ];

  /* ------------------------------------------------------- drag and drop */

  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
  const onDragEnter = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth.current++;
    setDragging(true);
  };
  const onDragLeave = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  };
  const onDrop = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (e.dataTransfer.files.length) upload(e.dataTransfer.files);
  };

  /* ------------------------------------------------------------- render */

  const quota = quotaQuery.data;
  const usedPct = quota ? Math.min(100, (quota.used_bytes / Math.max(1, quota.quota_bytes)) * 100) : 0;
  const loading = filesQuery.isLoading;
  const busyUpload = uploads.length > 0 && uploads.some((u) => !u.done);
  const here = trail[trail.length - 1];

  return (
    <div
      className="page relative"
      onDragEnter={onDragEnter}
      onDragOver={(e) => hasFiles(e) && e.preventDefault()}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <input
        ref={fileInput}
        type="file"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          if (e.target.files?.length) upload(e.target.files);
          e.target.value = "";
        }}
      />

      <PageHeader
        eyebrow="04 · Files"
        title="Files"
        description="Assets, exports and docs for your projects. Drop files anywhere on this page to upload."
        actions={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setNameDraft("");
                setPending({ kind: "new-folder" });
              }}
            >
              <FolderPlus className="h-4 w-4" aria-hidden />
              New folder
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => fileInput.current?.click()}
              disabled={busyUpload}
            >
              {busyUpload ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Upload className="h-4 w-4" aria-hidden />}
              {busyUpload ? "Uploading" : "Upload"}
            </button>
          </>
        }
      />

      {/* Storage meter + toolbar */}
      <motion.div {...enter(0.06)} className="mb-5 grid gap-3 lg:grid-cols-[minmax(240px,300px)_1fr]">
        <div className="panel flex items-center gap-4 p-4">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[var(--radius-md)] border border-line bg-surface-2">
            <HardDrive className="h-4 w-4 text-ink-2" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="eyebrow">Storage</span>
              <span className="font-mono text-xs tabular-nums text-ink-3">
                {quota ? `${formatBytes(quota.used_bytes)} / ${formatBytes(quota.quota_bytes)}` : "—"}
              </span>
            </div>
            <div
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3"
              role="meter"
              aria-label="Storage used"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(usedPct)}
            >
              <div
                className={`h-full rounded-full ${usedPct > 85 ? "bg-signal" : "bg-ink-2"}`}
                style={{ width: `${Math.max(usedPct, quota?.used_bytes ? 1.5 : 0)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="panel flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden />
            <label htmlFor="files-search" className="sr-only">
              Search this folder
            </label>
            <input
              id="files-search"
              type="search"
              className="field pl-9"
              placeholder={`Search ${here.name.toLowerCase() === "all files" ? "files" : here.name}`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="files-sort" className="sr-only">
              Sort by
            </label>
            <select
              id="files-sort"
              className="field w-auto min-w-0 flex-1 sm:flex-none"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
            >
              <option value="name">Name</option>
              <option value="updated">Last changed</option>
              <option value="size">Size</option>
            </select>
            <div className="segmented shrink-0" role="group" aria-label="Layout">
              <button type="button" aria-pressed={view === "grid"} onClick={() => setView("grid")} aria-label="Grid">
                <LayoutGrid className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")} aria-label="List">
                <List className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Breadcrumb */}
      <motion.nav {...enter(0.1)} aria-label="Folder path" className="mb-4 -mx-1 overflow-x-auto">
        <ol className="flex min-w-max items-center gap-0.5 px-1">
          {trail.map((crumb, i) => {
            const last = i === trail.length - 1;
            return (
              <li key={crumb.id ?? "root"} className="flex items-center">
                {i > 0 && <ChevronRight className="mx-0.5 h-3.5 w-3.5 text-ink-3" aria-hidden />}
                <button
                  type="button"
                  onClick={() => setFolderId(crumb.id)}
                  aria-current={last ? "page" : undefined}
                  className={`min-h-9 max-w-[200px] truncate rounded-[var(--radius-xs)] px-2 font-mono text-[13px] transition-colors hover:bg-surface-2 ${
                    last ? "text-ink" : "text-ink-3 hover:text-ink"
                  }`}
                >
                  {crumb.name}
                </button>
              </li>
            );
          })}
          {!loading && (
            <li className="ml-2 font-mono text-xs text-ink-3">
              {items.length} item{items.length === 1 ? "" : "s"}
            </li>
          )}
        </ol>
      </motion.nav>

      {/* Upload progress */}
      <AnimatePresence>
        {uploads.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
            className="panel mb-4 p-3"
            role="status"
          >
            <p className="mb-2 font-mono text-xs text-ink-3">
              Uploading {uploads.filter((u) => u.done).length}/{uploads.length}
            </p>
            <ul className="space-y-1">
              {uploads.slice(0, 4).map((u) => (
                <li key={u.name} className="flex items-center gap-2 text-sm text-ink-2">
                  {u.done ? (
                    <span className="status-dot bg-success" aria-hidden />
                  ) : (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-ink-3" aria-hidden />
                  )}
                  <span className="truncate">{u.name}</span>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Content */}
      <motion.div {...enter(0.12)}>
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 3xl:grid-cols-7">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="skeleton h-[132px] rounded-[var(--radius-lg)]" />
            ))}
          </div>
        ) : filesQuery.error ? (
          <EmptyState
            icon={HardDrive}
            title="Couldn't load this folder"
            body={filesQuery.error instanceof Error ? filesQuery.error.message : undefined}
            action={
              <button className="btn btn-secondary" onClick={() => filesQuery.refetch()}>
                Try again
              </button>
            }
          />
        ) : items.length === 0 ? (
          query ? (
            <EmptyState
              icon={Search}
              title={`Nothing matches “${query}”`}
              body="Search looks at names in this folder only."
              action={
                <button className="btn btn-secondary" onClick={() => setQuery("")}>
                  Clear search
                </button>
              }
            />
          ) : (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="flex w-full flex-col items-center justify-center rounded-[var(--radius-lg)] border border-dashed border-line-strong px-6 py-16 text-center transition-colors hover:border-signal hover:bg-signal-soft"
            >
              <span className="mb-4 grid h-12 w-12 place-items-center rounded-[var(--radius-md)] border border-line bg-surface-2">
                <Upload className="h-5 w-5 text-ink-2" aria-hidden />
              </span>
              <span className="text-base font-semibold text-ink">
                {folderId ? "This folder is empty" : "No files yet"}
              </span>
              <span className="mt-1.5 max-w-sm text-sm text-ink-2">
                Drop files here or tap to choose. Up to 5 MB each.
              </span>
            </button>
          )
        ) : view === "grid" ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 3xl:grid-cols-7">
            {items.map((file) => (
              <GridItem key={file.id} file={file} onOpen={() => openItem(file)} menu={menuFor(file)} />
            ))}
          </ul>
        ) : (
          <div className="panel">
            <div className="hidden grid-cols-[1fr_110px_120px_44px] gap-3 border-b border-line px-4 py-2.5 md:grid">
              <span className="eyebrow">Name</span>
              <span className="eyebrow text-right">Size</span>
              <span className="eyebrow text-right">Changed</span>
              <span className="sr-only">Actions</span>
            </div>
            <ul className="divide-y divide-line">
              {items.map((file) => (
                <ListItem key={file.id} file={file} onOpen={() => openItem(file)} menu={menuFor(file)} />
              ))}
            </ul>
          </div>
        )}
      </motion.div>

      {/* Drop overlay */}
      <AnimatePresence>
        {dragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ duration: 0.15 }}
            className="pointer-events-none fixed inset-0 z-[70] grid place-items-center bg-[color-mix(in_oklch,var(--surface-0)_80%,transparent)] p-6"
          >
            <div className="flex flex-col items-center rounded-[var(--radius-lg)] border-2 border-dashed border-signal bg-surface px-10 py-12 text-center">
              <Upload className="mb-3 h-6 w-6 text-signal" aria-hidden />
              <p className="text-base font-semibold text-ink">Drop to upload</p>
              <p className="mt-1 font-mono text-xs text-ink-3">into {here.name}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* New folder / rename */}
      <Dialog
        open={pending?.kind === "new-folder" || pending?.kind === "rename"}
        onClose={() => setPending(null)}
        title={pending?.kind === "rename" ? "Rename" : "New folder"}
        description={pending?.kind === "new-folder" ? `Inside ${here.name}` : undefined}
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setPending(null)}>
              Cancel
            </button>
            <button
              type="submit"
              form="name-form"
              className="btn btn-primary"
              disabled={!nameDraft.trim() || createFolderM.isPending || renameM.isPending}
            >
              {pending?.kind === "rename" ? "Rename" : "Create folder"}
            </button>
          </>
        }
      >
        <form
          id="name-form"
          onSubmit={(e) => {
            e.preventDefault();
            const name = nameDraft.trim();
            if (!name) return;
            if (pending?.kind === "rename") renameM.mutate({ id: pending.file.id, name });
            else createFolderM.mutate(name);
          }}
        >
          <label htmlFor="name-input" className="field-label">
            Name
          </label>
          <input
            id="name-input"
            className="field"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            placeholder="Design assets"
            data-autofocus
            autoComplete="off"
          />
        </form>
      </Dialog>

      {/* Move */}
      <Dialog
        open={pending?.kind === "move"}
        onClose={() => setPending(null)}
        title={pending?.kind === "move" ? `Move “${pending.file.name}”` : "Move"}
        size="sm"
      >
        {pending?.kind === "move" && (
          <MoveList
            file={pending.file}
            folders={foldersQuery.data ?? []}
            busy={moveM.isPending}
            onPick={(to) => moveM.mutate({ id: pending.file.id, to })}
          />
        )}
      </Dialog>

      {/* Details */}
      <Dialog
        open={pending?.kind === "details"}
        onClose={() => setPending(null)}
        title={pending?.kind === "details" ? pending.file.name : "Details"}
        size="sm"
        footer={
          pending?.kind === "details" ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => copyLink(pending.file)}>
                <Link2 className="h-4 w-4" aria-hidden />
                Copy link
              </button>
              <button type="button" className="btn btn-primary" onClick={() => download(pending.file)} data-autofocus>
                <Download className="h-4 w-4" aria-hidden />
                Download
              </button>
            </>
          ) : undefined
        }
      >
        {pending?.kind === "details" && (
          <Details file={pending.file} location={pending.file.parent_folder_id ? folderById.get(pending.file.parent_folder_id)?.name : "All files"} />
        )}
      </Dialog>

      <ConfirmDialog
        open={pending?.kind === "delete"}
        onClose={() => setPending(null)}
        title={pending?.kind === "delete" ? `Delete “${pending.file.name}”?` : "Delete?"}
        body={
          pending?.kind === "delete" && pending.file.type === "folder"
            ? "The folder and everything inside it will be removed. This can't be undone."
            : "The file is removed from storage. This can't be undone."
        }
        busy={deleteM.isPending}
        onConfirm={() => pending?.kind === "delete" && deleteM.mutate(pending.file)}
      />

      {/* Dashboard link for wayfinding on phones, where the header is compact */}
      <div className="mt-10 flex justify-center md:hidden">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate("dashboard")}>
          Back to dashboard
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Items                                                                      */
/* -------------------------------------------------------------------------- */

type MenuItems = Parameters<typeof Menu>[0]["items"];

function GridItem({ file, onOpen, menu }: { file: DBFile; onOpen: () => void; menu: MenuItems }) {
  const k = kindOf(file);
  const isFolder = file.type === "folder";
  return (
    <li className="group relative">
      <button
        type="button"
        onClick={onOpen}
        className="card-link flex h-full min-h-[132px] w-full flex-col justify-between p-4 text-left"
        aria-label={`${isFolder ? "Open folder" : "View"} ${file.name}`}
      >
        <span
          className={`grid h-10 w-10 place-items-center rounded-[var(--radius-md)] border border-line ${
            isFolder ? "bg-signal-soft" : "bg-surface-2"
          }`}
        >
          <k.icon className={`h-[18px] w-[18px] ${k.tint}`} strokeWidth={1.75} aria-hidden />
        </span>
        <span className="mt-4 block min-w-0">
          <span className="block truncate text-sm font-medium text-ink" title={file.name}>
            {file.name}
          </span>
          <span className="mt-1 block truncate font-mono text-[11px] text-ink-3">
            {isFolder ? "Folder" : `${formatBytes(file.size_bytes)} · ${k.label}`}
          </span>
        </span>
      </button>
      <div className="reveal-on-hover absolute right-2 top-2">
        <Menu label={`Actions for ${file.name}`} trigger={<MoreHorizontal className="h-4 w-4" />} items={menu} />
      </div>
    </li>
  );
}

function ListItem({ file, onOpen, menu }: { file: DBFile; onOpen: () => void; menu: MenuItems }) {
  const k = kindOf(file);
  const isFolder = file.type === "folder";
  return (
    <li className="group grid grid-cols-[1fr_44px] items-center gap-3 px-2 md:grid-cols-[1fr_110px_120px_44px] md:px-4">
      <button
        type="button"
        onClick={onOpen}
        className="-mx-2 flex min-h-14 min-w-0 items-center gap-3 rounded-[var(--radius-sm)] px-2 text-left transition-colors hover:bg-surface-2 md:-mx-2"
      >
        <k.icon className={`h-[18px] w-[18px] shrink-0 ${k.tint}`} strokeWidth={1.75} aria-hidden />
        <span className="min-w-0">
          <span className="block truncate text-sm text-ink">{file.name}</span>
          <span className="block truncate font-mono text-[11px] text-ink-3 md:hidden">
            {isFolder ? "Folder" : formatBytes(file.size_bytes)} · {relativeTime(file.updated_at)}
          </span>
        </span>
      </button>
      <span className="hidden text-right font-mono text-xs tabular-nums text-ink-3 md:block">
        {isFolder ? "—" : formatBytes(file.size_bytes)}
      </span>
      <span className="hidden text-right font-mono text-xs text-ink-3 md:block">{relativeTime(file.updated_at)}</span>
      <div className="reveal-on-hover justify-self-end">
        <Menu label={`Actions for ${file.name}`} trigger={<MoreHorizontal className="h-4 w-4" />} items={menu} />
      </div>
    </li>
  );
}

function MoveList({
  file,
  folders,
  busy,
  onPick,
}: {
  file: DBFile;
  folders: DBFile[];
  busy: boolean;
  onPick: (to: string | null) => void;
}) {
  // A folder can't move into itself or anything below it.
  const blocked = useMemo(() => {
    const set = new Set<string>([file.id]);
    if (file.type === "folder") {
      let grew = true;
      while (grew) {
        grew = false;
        for (const f of folders) {
          if (f.parent_folder_id && set.has(f.parent_folder_id) && !set.has(f.id)) {
            set.add(f.id);
            grew = true;
          }
        }
      }
    }
    return set;
  }, [file, folders]);

  const options = [
    { id: null as string | null, name: "All files" },
    ...folders.filter((f) => !blocked.has(f.id)).map((f) => ({ id: f.id as string | null, name: f.name })),
  ];

  return (
    <ul className="-mx-2 max-h-[50dvh] space-y-0.5 overflow-y-auto">
      {options.map((o) => {
        const current = o.id === file.parent_folder_id;
        return (
          <li key={o.id ?? "root"}>
            <button
              type="button"
              disabled={current || busy}
              onClick={() => onPick(o.id)}
              className="flex min-h-11 w-full items-center gap-3 rounded-[var(--radius-sm)] px-3 text-left text-sm text-ink transition-colors hover:bg-surface-2 disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent"
            >
              {o.id ? (
                <Folder className="h-4 w-4 text-signal" aria-hidden />
              ) : (
                <HardDrive className="h-4 w-4 text-ink-3" aria-hidden />
              )}
              <span className="flex-1 truncate">{o.name}</span>
              {current && <span className="font-mono text-[11px] text-ink-3">current</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Details({ file, location }: { file: DBFile; location?: string }) {
  const k = kindOf(file);
  const rows: [string, string][] = [
    ["Type", file.mime_type || k.label],
    ["Size", formatBytes(file.size_bytes)],
    ["Location", location || "All files"],
    ["Uploaded", new Date(file.uploaded_at || file.created_at).toLocaleString()],
    ["Changed", relativeTime(file.updated_at)],
  ];
  return (
    <div>
      <div className="mb-5 grid h-28 place-items-center rounded-[var(--radius-md)] border border-line bg-surface-2">
        <k.icon className={`h-8 w-8 ${k.tint}`} strokeWidth={1.5} aria-hidden />
      </div>
      <dl className="divide-y divide-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4 py-2.5">
            <dt className="eyebrow">{label}</dt>
            <dd className="truncate text-right font-mono text-[13px] text-ink-2">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
