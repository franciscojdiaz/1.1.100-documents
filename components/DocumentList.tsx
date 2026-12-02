"use client";

import clsx from "clsx";
import { FileSearch, Inbox, RotateCw } from "lucide-react";
import { useDocuments } from "@/context/DocumentsContext";
import { formatBytes, formatDate } from "@/lib/format";
import { FileTile } from "./FileTile";

/** Listado de documentos como filas compactas; al pulsar una se abre el panel de detalle. */
export function DocumentList() {
  const { documents, loading, filters } = useDocuments();
  const filtered = Boolean(filters.q || filters.tags?.length || filters.category);

  // Región viva permanente: anuncia el número de resultados también cuando llega a cero.
  const announcement = loading
    ? "Buscando…"
    : documents.length === 0
      ? filtered
        ? "Ningún documento coincide"
        : "No hay documentos"
      : documents.length === 1
        ? "1 documento"
        : `${documents.length} documentos`;

  return (
    <>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
      <ListBody filtered={filtered} />
    </>
  );
}

function ListBody({ filtered }: { filtered: boolean }) {
  const { documents, loading, loadError, select, selected, reload, clearFilters } = useDocuments();

  if (loadError) {
    return (
      <div role="alert" className="rounded-xl border border-danger/30 bg-danger-soft p-6 text-sm text-danger">
        <p className="font-semibold">No se ha podido cargar el listado.</p>
        <p className="mt-1">{loadError}</p>
        <button
          type="button"
          onClick={reload}
          className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-lg bg-surface px-3 font-medium text-ink"
        >
          <RotateCw className="size-4" aria-hidden />
          Reintentar
        </button>
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div
        aria-busy={loading}
        className={clsx(
          "flex flex-col items-center rounded-xl border border-dashed border-line-strong px-6 py-14 text-center transition-opacity",
          loading && "opacity-60",
        )}
      >
        {filtered ? (
          <FileSearch className="size-8 text-muted" aria-hidden />
        ) : (
          <Inbox className="size-8 text-muted" aria-hidden />
        )}
        <p className="mt-3 font-display text-lg font-bold">
          {filtered ? "Ningún documento coincide" : "Todavía no hay documentos"}
        </p>
        <p className="mt-1 max-w-sm text-sm text-muted">
          {filtered
            ? "Prueba con otras palabras o quita algún filtro."
            : "Sube el primero desde el formulario; podrás encontrarlo por sus etiquetas y metadatos."}
        </p>
        {filtered && (
          <button
            type="button"
            onClick={clearFilters}
            className="mt-4 h-10 rounded-lg px-3 text-sm font-medium text-accent hover:bg-accent-soft"
          >
            Quitar filtros
          </button>
        )}
      </div>
    );
  }

  return (
    <div aria-busy={loading} className={clsx("transition-opacity", loading && "opacity-60")}>
      <p className="mb-2 text-sm text-muted" aria-hidden>
        {documents.length === 1 ? "1 documento" : `${documents.length} documentos`}
      </p>
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        {documents.map((doc) => (
          <li key={doc.id}>
            <button
              type="button"
              onClick={() => select(doc)}
              aria-current={selected?.id === doc.id ? "true" : undefined}
              className={clsx(
                "flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-paper focus-visible:-outline-offset-2",
                selected?.id === doc.id && "bg-accent-soft hover:bg-accent-soft",
              )}
            >
              <FileTile category={doc.category} fileName={doc.fileName} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{doc.title}</span>
                <span className="flex gap-3 text-xs text-muted">
                  <span className="min-w-0 truncate">{doc.fileName}</span>
                  <span className="shrink-0">{formatBytes(doc.size)}</span>
                  <span className="hidden shrink-0 sm:inline">{formatDate(doc.createdAt)}</span>
                </span>
                {doc.tags.length > 0 && (
                  <span className="mt-1.5 flex flex-wrap gap-1">
                    {doc.tags.slice(0, 5).map((t) => (
                      <span
                        key={t}
                        className="rounded-full border border-line bg-surface px-2 py-0.5 text-xs text-muted"
                      >
                        #{t}
                      </span>
                    ))}
                    {doc.tags.length > 5 && <span className="px-1 text-xs text-muted">+{doc.tags.length - 5}</span>}
                  </span>
                )}
              </span>
              {doc.metadata.length > 0 && (
                <span className="hidden shrink-0 text-xs text-muted sm:block">
                  {doc.metadata.length === 1 ? "1 metadato" : `${doc.metadata.length} metadatos`}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
