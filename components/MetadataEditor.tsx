"use client";

import { Plus, Trash2 } from "lucide-react";
import type { MetadataEntry } from "@/lib/types";

/** Editor de pares clave/valor. Las filas sin clave se ignoran al guardar. */
export function MetadataEditor({ value, onChange }: { value: MetadataEntry[]; onChange(entries: MetadataEntry[]): void }) {
  function setRow(index: number, patch: Partial<MetadataEntry>) {
    onChange(value.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">Metadatos</legend>
      {value.length === 0 ? (
        <p className="text-sm text-muted">Añade datos propios del documento, como autor, cliente o fecha de firma.</p>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-[1fr_1.4fr_2.75rem] gap-2 text-xs text-muted" aria-hidden>
            <span>Clave</span>
            <span>Valor</span>
          </div>
          {value.map((row, index) => (
            <div key={index} className="grid grid-cols-[1fr_1.4fr_2.75rem] gap-2">
              <input
                aria-label={`Clave del metadato ${index + 1}`}
                value={row.key}
                onChange={(e) => setRow(index, { key: e.target.value })}
                placeholder="autor"
                className="h-11 min-w-0 rounded-lg border border-line-strong bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
              <input
                aria-label={`Valor del metadato ${index + 1}`}
                value={row.value}
                onChange={(e) => setRow(index, { value: e.target.value })}
                placeholder="Ana García"
                className="h-11 min-w-0 rounded-lg border border-line-strong bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
              <button
                type="button"
                onClick={() => onChange(value.filter((_, i) => i !== index))}
                aria-label={`Quitar el metadato ${row.key || index + 1}`}
                className="grid size-11 place-items-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </div>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => onChange([...value, { key: "", value: "" }])}
        className="mt-2 inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-accent hover:bg-accent-soft"
      >
        <Plus className="size-4" aria-hidden />
        Añadir metadato
      </button>
    </fieldset>
  );
}
