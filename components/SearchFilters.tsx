"use client";

import clsx from "clsx";
import { Search, X } from "lucide-react";
import { useDocuments } from "@/context/DocumentsContext";
import { CATEGORIES, CATEGORY_INFO } from "@/lib/categories";
import type { FileCategory } from "@/lib/types";

/** Búsqueda por texto libre, filtro por tipo de fichero y nube de etiquetas (todas las marcadas deben coincidir). */
export function SearchFilters() {
  const { filters, tags, setQuery, toggleTag, setCategory, clearFilters } = useDocuments();
  const activeTags = filters.tags ?? [];
  const hasFilters = Boolean(filters.q || activeTags.length || filters.category);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <label htmlFor="search" className="sr-only">
            Buscar documentos
          </label>
          <input
            id="search"
            type="search"
            value={filters.q ?? ""}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por título, descripción, etiqueta o metadato"
            className="h-11 w-full rounded-lg border border-line-strong bg-surface pl-9 pr-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
        </div>
        <label htmlFor="category" className="sr-only">
          Tipo de fichero
        </label>
        <select
          id="category"
          value={filters.category ?? ""}
          onChange={(e) => setCategory((e.target.value || undefined) as FileCategory | undefined)}
          className="h-11 rounded-lg border border-line-strong bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
        >
          <option value="">Todos los tipos</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_INFO[c].label}
            </option>
          ))}
        </select>
        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-1 rounded-lg px-3 text-sm font-medium text-muted hover:bg-surface hover:text-ink"
          >
            <X className="size-4" aria-hidden />
            Quitar filtros
          </button>
        )}
      </div>

      {tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-labelledby="tag-filter-label">
          <span id="tag-filter-label" className="mr-1 text-sm text-muted">
            Etiquetas (deben coincidir todas):
          </span>
          {tags.slice(0, 24).map(({ tag, count }) => {
            const active = activeTags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={active}
                onClick={() => toggleTag(tag)}
                className={clsx(
                  "inline-flex h-10 items-center gap-1 rounded-full border px-3 sm:h-8 text-sm transition-colors",
                  active
                    ? "border-accent bg-accent text-white"
                    : "border-line-strong bg-surface text-ink hover:border-accent hover:text-accent",
                )}
              >
                #{tag}
                <span className={clsx("text-xs", active ? "text-white/80" : "text-muted")}>{count}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
