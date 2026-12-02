"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { apiClient } from "@/lib/api-client";
import type { DocumentDTO, DocumentFilters, DocumentInput, FileCategory, TagCount } from "@/lib/types";

export interface Toast {
  id: number;
  kind: "success" | "error";
  message: string;
}

interface DocumentsState {
  documents: DocumentDTO[];
  tags: TagCount[];
  filters: DocumentFilters;
  loading: boolean;
  loadError: string | null;
  selected: DocumentDTO | null;
  toasts: Toast[];
}

interface DocumentsActions {
  setQuery(q: string): void;
  toggleTag(tag: string): void;
  setCategory(category: FileCategory | undefined): void;
  clearFilters(): void;
  reload(): void;
  select(id: string | null): void;
  upload(file: File, input: DocumentInput, onProgress: (fraction: number) => void): Promise<DocumentDTO>;
  update(id: string, input: DocumentInput): Promise<DocumentDTO>;
  remove(id: string): Promise<void>;
  notify(kind: Toast["kind"], message: string): void;
  dismissToast(id: number): void;
}

const DocumentsContext = createContext<(DocumentsState & DocumentsActions) | null>(null);

const SEARCH_DEBOUNCE_MS = 250;

/**
 * Estado global de la aplicación: documentos, filtros, selección y avisos.
 * Evita pasar props de componente en componente; cada componente consume solo lo que necesita con `useDocuments()`.
 */
export function DocumentsProvider({
  initialDocuments,
  initialTags,
  children,
}: {
  initialDocuments: DocumentDTO[];
  initialTags: TagCount[];
  children: ReactNode;
}) {
  const [documents, setDocuments] = useState(initialDocuments);
  const [tags, setTags] = useState(initialTags);
  const [filters, setFilters] = useState<DocumentFilters>({});
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const isFirstRun = useRef(true);
  const toastSeq = useRef(0);

  // Recarga el listado cuando cambian los filtros (con debounce para la búsqueda de texto).
  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        setDocuments(await apiClient.list(filters, controller.signal));
        setLoadError(null);
      } catch (error) {
        if (!controller.signal.aborted) setLoadError((error as Error).message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filters, reloadKey]);

  const refreshTags = useCallback(async () => {
    try {
      setTags(await apiClient.tags());
    } catch {
      /* la nube de etiquetas no es crítica: se conserva la anterior */
    }
  }, []);

  const notify = useCallback((kind: Toast["kind"], message: string) => {
    const id = ++toastSeq.current;
    setToasts((current) => [...current, { id, kind, message }]);
    setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), kind === "error" ? 7000 : 4000);
  }, []);

  const value = useMemo(() => {
    const selected = documents.find((d) => d.id === selectedId) ?? null;
    return {
      documents,
      tags,
      filters,
      loading,
      loadError,
      selected,
      toasts,
      setQuery: (q: string) => setFilters((f) => ({ ...f, q })),
      toggleTag: (tag: string) =>
        setFilters((f) => {
          const current = f.tags ?? [];
          const next = current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag];
          return { ...f, tags: next.length ? next : undefined };
        }),
      setCategory: (category: FileCategory | undefined) => setFilters((f) => ({ ...f, category })),
      clearFilters: () => setFilters({}),
      reload: () => setReloadKey((k) => k + 1),
      select: setSelectedId,
      async upload(file: File, input: DocumentInput, onProgress: (fraction: number) => void) {
        const created = await apiClient.upload(file, input, onProgress);
        // Se recarga con los filtros actuales en lugar de insertar a mano, por si el nuevo documento no cumple el filtro.
        setReloadKey((k) => k + 1);
        void refreshTags();
        return created;
      },
      async update(id: string, input: DocumentInput) {
        const updated = await apiClient.update(id, input);
        setDocuments((current) => current.map((d) => (d.id === id ? updated : d)));
        void refreshTags();
        return updated;
      },
      async remove(id: string) {
        await apiClient.remove(id);
        setDocuments((current) => current.filter((d) => d.id !== id));
        setSelectedId((current) => (current === id ? null : current));
        void refreshTags();
      },
      notify,
      dismissToast: (id: number) => setToasts((current) => current.filter((t) => t.id !== id)),
    };
  }, [documents, tags, filters, loading, loadError, selectedId, toasts, notify, refreshTags]);

  return <DocumentsContext.Provider value={value}>{children}</DocumentsContext.Provider>;
}

export function useDocuments() {
  const ctx = useContext(DocumentsContext);
  if (!ctx) throw new Error("useDocuments debe usarse dentro de <DocumentsProvider>.");
  return ctx;
}
