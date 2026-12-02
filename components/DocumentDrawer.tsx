"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Download, Eye, Pencil, Trash2, X } from "lucide-react";
import { useDocuments } from "@/context/DocumentsContext";
import { apiClient } from "@/lib/api-client";
import { CATEGORY_INFO } from "@/lib/categories";
import { formatDateTime } from "@/lib/format";
import { formatBytes, isSafeInlineType, LIMITS, validateDocumentInput } from "@/lib/validation";
import type { DocumentDTO, MetadataEntry } from "@/lib/types";
import { FileTile } from "./FileTile";
import { MetadataEditor } from "./MetadataEditor";
import { TagInput } from "./TagInput";

const inputClass =
  "w-full rounded-lg border border-line-strong bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";
const secondaryButton =
  "inline-flex h-10 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 text-sm font-medium hover:border-ink";

/** Panel lateral con el detalle del documento seleccionado: descarga, vista previa, edición y borrado. */
export function DocumentDrawer() {
  const { selected, select } = useDocuments();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (selected && !el.open) el.showModal();
    if (!selected && el.open) el.close();
  }, [selected]);

  return (
    <dialog
      ref={dialog}
      onClose={() => select(null)}
      onClick={(e) => e.target === e.currentTarget && select(null)}
      aria-labelledby="drawer-title"
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-xl bg-transparent p-0 text-ink"
    >
      {selected && <DrawerBody key={selected.id} doc={selected} onClose={() => select(null)} />}
    </dialog>
  );
}

function DrawerBody({ doc, onClose }: { doc: DocumentDTO; onClose(): void }) {
  const [mode, setMode] = useState<"view" | "edit" | "confirm-delete">("view");

  return (
    <div className="flex h-full animate-slide-in flex-col overflow-y-auto border-l border-line bg-surface shadow-2xl shadow-ink/20">
      <header className="flex items-start gap-4 border-b border-line p-5 sm:p-6">
        <FileTile category={doc.category} fileName={doc.fileName} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 id="drawer-title" className="font-display text-xl font-bold leading-tight break-words">
            {doc.title}
          </h2>
          <p className="mt-1 truncate text-sm text-muted" title={doc.fileName}>
            {doc.fileName}
          </p>
        </div>
        <button type="button" onClick={onClose} className="-mr-2 -mt-1 grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-paper hover:text-ink" aria-label="Cerrar detalle">
          <X className="size-5" aria-hidden />
        </button>
      </header>

      {mode === "edit" ? (
        <EditForm doc={doc} onDone={() => setMode("view")} />
      ) : (
        <DetailView doc={doc} confirming={mode === "confirm-delete"} onMode={setMode} />
      )}
    </div>
  );
}

function DetailView({
  doc,
  confirming,
  onMode,
}: {
  doc: DocumentDTO;
  confirming: boolean;
  onMode(mode: "view" | "edit" | "confirm-delete"): void;
}) {
  const { remove, notify } = useDocuments();
  const [deleting, setDeleting] = useState(false);

  async function onDelete() {
    setDeleting(true);
    try {
      await remove(doc.id);
      notify("success", `«${doc.title}» se ha eliminado.`);
    } catch (err) {
      notify("error", (err as Error).message);
      setDeleting(false);
      onMode("view");
    }
  }

  return (
    <div className="flex-1 space-y-7 p-5 sm:p-6">
      <div className="flex flex-wrap gap-2">
        <a href={apiClient.downloadUrl(doc.id)} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-strong">
          <Download className="size-4" aria-hidden />
          Descargar
        </a>
        {isSafeInlineType(doc.contentType) && (
          <a href={apiClient.downloadUrl(doc.id, true)} target="_blank" rel="noopener" className={secondaryButton}>
            <Eye className="size-4" aria-hidden />
            Abrir en otra pestaña
          </a>
        )}
        <button type="button" onClick={() => onMode("edit")} className={secondaryButton}>
          <Pencil className="size-4" aria-hidden />
          Editar
        </button>
        <button
          type="button"
          onClick={() => onMode("confirm-delete")}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-danger hover:bg-danger-soft"
        >
          <Trash2 className="size-4" aria-hidden />
          Eliminar
        </button>
      </div>

      {confirming && (
        <div role="alertdialog" aria-labelledby="confirm-title" aria-describedby="confirm-desc" className="rounded-xl border border-danger/30 bg-danger-soft p-4">
          <p id="confirm-title" className="font-semibold text-danger">
            ¿Eliminar este documento?
          </p>
          <p id="confirm-desc" className="mt-1 text-sm">
            Se borrará el fichero de RustFS y sus etiquetas y metadatos de MongoDB. No se puede deshacer.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => onMode("view")}
              disabled={deleting}
              className={secondaryButton}
            >
              Conservar
            </button>
            <button
              type="button"
              onClick={onDelete}
              disabled={deleting}
              className="inline-flex h-10 items-center rounded-lg bg-danger px-4 text-sm font-semibold text-white hover:bg-danger/90 disabled:opacity-70"
            >
              {deleting ? "Eliminando…" : "Eliminar definitivamente"}
            </button>
          </div>
        </div>
      )}

      {doc.description && <p className="whitespace-pre-line text-[15px] leading-relaxed">{doc.description}</p>}

      <section aria-labelledby="tags-heading">
        <h3 id="tags-heading" className="font-display text-base font-bold">
          Etiquetas
        </h3>
        {doc.tags.length ? (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {doc.tags.map((t) => (
              <li key={t} className="rounded-full bg-accent-soft px-2.5 py-0.5 text-sm text-accent-strong">
                #{t}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted">Sin etiquetas.</p>
        )}
      </section>

      <section aria-labelledby="meta-heading">
        <h3 id="meta-heading" className="font-display text-base font-bold">
          Metadatos
        </h3>
        {doc.metadata.length ? (
          <dl className="mt-2 divide-y divide-line rounded-lg border border-line">
            {doc.metadata.map((m) => (
              <div key={m.key} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-3 py-2 text-sm">
                <dt className="truncate text-muted" title={m.key}>
                  {m.key}
                </dt>
                <dd className="break-words">{m.value || <span className="text-muted">—</span>}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-1 text-sm text-muted">Sin metadatos.</p>
        )}
      </section>

      <section aria-labelledby="file-heading">
        <h3 id="file-heading" className="font-display text-base font-bold">
          Fichero
        </h3>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
          <dt className="text-muted">Tipo</dt>
          <dd>
            {CATEGORY_INFO[doc.category].label} <span className="text-muted">({doc.contentType})</span>
          </dd>
          <dt className="text-muted">Tamaño</dt>
          <dd>{formatBytes(doc.size)}</dd>
          <dt className="text-muted">Subido</dt>
          <dd>{formatDateTime(doc.createdAt)}</dd>
          {doc.updatedAt !== doc.createdAt && (
            <>
              <dt className="text-muted">Editado</dt>
              <dd>{formatDateTime(doc.updatedAt)}</dd>
            </>
          )}
        </dl>
      </section>
    </div>
  );
}

function EditForm({ doc, onDone }: { doc: DocumentDTO; onDone(): void }) {
  const { update, notify, tags: tagCounts } = useDocuments();
  const [title, setTitle] = useState(doc.title);
  const [description, setDescription] = useState(doc.description);
  const [tags, setTags] = useState(doc.tags);
  const [metadata, setMetadata] = useState<MetadataEntry[]>(doc.metadata);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const input = validateDocumentInput({ title, description, tags, metadata });
    if (!input.ok) {
      setError(input.error);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await update(doc.id, input.value);
      notify("success", "Cambios guardados.");
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex-1 space-y-5 p-5 sm:p-6" noValidate>
      <div>
        <label htmlFor="edit-title" className="mb-1.5 block text-sm font-medium">
          Título
        </label>
        <input id="edit-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.titleMax} className={`${inputClass} h-11`} />
      </div>
      <div>
        <label htmlFor="edit-description" className="mb-1.5 block text-sm font-medium">
          Descripción
        </label>
        <textarea
          id="edit-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={LIMITS.descriptionMax}
          rows={4}
          className={`${inputClass} resize-y py-2`}
        />
      </div>
      <TagInput value={tags} onChange={setTags} suggestions={tagCounts.map((t) => t.tag)} />
      <MetadataEditor value={metadata} onChange={setMetadata} />

      {error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="inline-flex h-11 items-center rounded-lg bg-accent px-5 text-sm font-semibold text-white hover:bg-accent-strong disabled:opacity-70">
          {saving ? "Guardando…" : "Guardar cambios"}
        </button>
        <button type="button" onClick={onDone} disabled={saving} className={`${secondaryButton} h-11`}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
