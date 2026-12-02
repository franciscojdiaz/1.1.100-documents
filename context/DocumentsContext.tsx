"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { apiClient } from "@/lib/api-client";
import type { DocumentDTO, DocumentFilters, DocumentInput, FileCategory, TagCount } from "@/lib/types";

interface DocumentsContextValue {
  documents: DocumentDTO[];
  tags: TagCount[];
  filters: DocumentFilters;
  loading: boolean;
  loadError: string | null;
  selected: DocumentDTO | null;
  setQuery(q: string): void;
  toggleTag(tag: string): void;
  setCategory(category: FileCategory | undefined): void;
  clearFilters(): void;
  reload(): void;
  select(doc: DocumentDTO | null): void;
  upload(file: File, input: DocumentInput, onProgress: (fraction: number) => void): Promise<DocumentDTO>;
  update(id: string, input: DocumentInput): Promise<DocumentDTO>;
  remove(id: string): Promise<void>;
}

const DocumentsContext = createContext<DocumentsContextValue | null>(null);

const SEARCH_DEBOUNCE_MS = 250;

/**
 * Estado global de los documentos: listado, filtros y documento seleccionado.
 * Evita pasar props de componente en componente; cada componente consume lo que necesita con `useDocuments()`.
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
  // Se guarda el documento entero (no solo el id) para que el panel no dependa de que siga en la lista filtrada.
  const [selected, setSelected] = useState<DocumentDTO | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const isFirstRun = useRef(true);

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

  /** Tras un cambio se vuelve a pedir el listado con los filtros actuales, por si el documento ya no los cumple. */
  const afterMutation = useCallback(() => {
    setReloadKey((k) => k + 1);
    void refreshTags();
  }, [refreshTags]);

  const actions = useMemo(
    () => ({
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
      select: setSelected,
      async upload(file: File, input: DocumentInput, onProgress: (fraction: number) => void) {
        const created = await apiClient.upload(file, input, onProgress);
        afterMutation();
        return created;
      },
      async update(id: string, input: DocumentInput) {
        const updated = await apiClient.update(id, input);
        setDocuments((current) => current.map((d) => (d.id === id ? updated : d)));
        setSelected((current) => (current?.id === id ? updated : current));
        afterMutation();
        return updated;
      },
      async remove(id: string) {
        await apiClient.remove(id);
        setDocuments((current) => current.filter((d) => d.id !== id));
        setSelected((current) => (current?.id === id ? null : current));
        void refreshTags();
      },
    }),
    [afterMutation, refreshTags],
  );

  const value = useMemo(
    () => ({ documents, tags, filters, loading, loadError, selected, ...actions }),
    [documents, tags, filters, loading, loadError, selected, actions],
  );

  return <DocumentsContext.Provider value={value}>{children}</DocumentsContext.Provider>;
}

export function useDocuments() {
  const ctx = useContext(DocumentsContext);
  if (!ctx) throw new Error("useDocuments debe usarse dentro de <DocumentsProvider>.");
  return ctx;
}
