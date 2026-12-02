"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { normalizeTags } from "@/lib/validation";

/** Campo de etiquetas: Intro o coma añaden la etiqueta; Retroceso con el campo vacío borra la última. */
export function TagInput({
  value,
  onChange,
  suggestions = [],
  label = "Etiquetas",
}: {
  value: string[];
  onChange(tags: string[]): void;
  suggestions?: string[];
  label?: string;
}) {
  const [draft, setDraft] = useState("");
  const inputId = useId();
  const listId = useId();
  const helpId = useId();

  function commit(text: string) {
    const next = normalizeTags([...value, ...text.split(",")]);
    if (next.length !== value.length) onChange(next);
    setDraft("");
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if ((e.key === "Enter" || e.key === ",") && draft.trim()) {
      e.preventDefault();
      commit(draft);
    } else if (e.key === "Enter") {
      e.preventDefault();
    } else if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  }

  return (
    <div>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2 py-1.5 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
        {value.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-accent-soft py-0.5 pl-2.5 pr-1 text-sm text-accent-strong">
            #{tag}
            <button
              type="button"
              onClick={() => onChange(value.filter((t) => t !== tag))}
              className="grid size-8 place-items-center rounded-full hover:bg-accent/15 sm:size-6"
              aria-label={`Quitar la etiqueta ${tag}`}
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </span>
        ))}
        <input
          id={inputId}
          aria-describedby={helpId}
          list={suggestions.length ? listId : undefined}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => draft.trim() && commit(draft)}
          placeholder={value.length ? "" : "contrato, 2026, cliente-acme…"}
          className="min-w-32 flex-1 bg-transparent px-1 py-1 text-sm outline-none placeholder:text-muted/70"
        />
        {suggestions.length > 0 && (
          <datalist id={listId}>
            {suggestions.filter((s) => !value.includes(s)).map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        )}
      </div>
      <p id={helpId} className="mt-1 text-xs text-muted">Pulsa Intro o coma para añadir cada etiqueta.</p>
    </div>
  );
}
