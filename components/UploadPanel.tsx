"use client";

import { useRef, useState, type DragEvent, type FormEvent } from "react";
import clsx from "clsx";
import { UploadCloud } from "lucide-react";
import { useDocuments } from "@/context/DocumentsContext";
import { useToasts } from "@/context/ToastContext";
import { FileTile } from "./FileTile";
import { MetadataEditor } from "./MetadataEditor";
import { TagInput } from "./TagInput";
import { categorize } from "@/lib/categories";
import { formatBytes } from "@/lib/format";
import { LIMITS, validateDocumentInput, validateFile } from "@/lib/validation";
import type { MetadataEntry } from "@/lib/types";

const inputClass =
  "w-full rounded-lg border border-line-strong bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";

function titleFromFileName(name: string): string {
  return name
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim();
}

/** Formulario de subida: fichero (arrastrar o elegir), título, descripción, etiquetas y metadatos. */
export function UploadPanel() {
  const { upload, tags: tagCounts } = useDocuments();
  const { notify } = useToasts();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [metadata, setMetadata] = useState<MetadataEntry[]>([]);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<"file" | "title" | null>(null);

  const uploading = progress !== null;

  /** Muestra el error junto al formulario, lo asocia al campo que falla y le lleva el foco. */
  function fail(message: string, field: "file" | "title" | null) {
    setError(message);
    setErrorField(field);
    if (field) document.getElementById(field)?.focus();
  }

  function clearError() {
    setError(null);
    setErrorField(null);
  }

  function chooseFile(next: File | undefined) {
    if (!next) return;
    const check = validateFile(next);
    if (check.ok) clearError();
    else fail(check.error, "file");
    if (!check.ok) return;
    setFile(next);
    if (!title.trim()) setTitle(titleFromFileName(next.name));
  }

  function onDrop(e: DragEvent<HTMLElement>) {
    e.preventDefault();
    setDragging(false);
    if (!uploading) chooseFile(e.dataTransfer.files[0]);
  }

  function reset() {
    setFile(null);
    setTitle("");
    setDescription("");
    setTags([]);
    setMetadata([]);
    clearError();
    if (fileInput.current) fileInput.current.value = "";
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      fail("Selecciona un fichero para subir.", "file");
      return;
    }
    const input = validateDocumentInput({ title, description, tags, metadata });
    if (!input.ok) {
      fail(input.error, input.error.startsWith("El título") ? "title" : null);
      return;
    }
    clearError();
    setProgress(0);
    try {
      // No se abre el detalle automáticamente: así se pueden subir varios ficheros seguidos sin interrupciones.
      const created = await upload(file, input.value, setProgress);
      notify("success", `«${created.title}» se ha subido.`);
      reset();
    } catch (err) {
      fail((err as Error).message, null);
    } finally {
      setProgress(null);
    }
  }

  return (
    <section aria-labelledby="upload-heading" className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <h2 id="upload-heading" className="font-display text-xl font-bold">
        Subir un documento
      </h2>
      <p className="mt-1 text-sm text-muted">Añade etiquetas y metadatos para encontrarlo después.</p>

      <form onSubmit={onSubmit} className="mt-5" noValidate>
        {/* Durante la subida se bloquea el formulario: lo que se escribiera se perdería al reiniciarlo. */}
        <fieldset disabled={uploading} className="space-y-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={clsx(
              "rounded-xl border-2 border-dashed transition-colors",
              "has-[input:focus-visible]:border-accent has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-accent/30",
              errorField === "file" && "border-danger",
              dragging ? "border-accent bg-accent-soft" : "border-line-strong bg-paper",
            )}
          >
            <input
              ref={fileInput}
              id="file"
              type="file"
              className="sr-only"
              aria-invalid={errorField === "file" || undefined}
              aria-describedby={errorField === "file" ? "upload-error" : undefined}
              onChange={(e) => chooseFile(e.target.files?.[0])}
            />
            {file ? (
              <div className="flex items-center gap-3 p-4">
                <FileTile category={categorize(file.type, file.name)} fileName={file.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={file.name}>
                    {file.name}
                  </p>
                  <p className="text-xs text-muted">{formatBytes(file.size)}</p>
                </div>
                <label
                  htmlFor="file"
                  className={clsx(
                    "cursor-pointer rounded-lg px-3 py-2 text-sm font-medium text-accent hover:bg-accent-soft",
                    uploading && "pointer-events-none opacity-50",
                  )}
                >
                  Cambiar
                </label>
              </div>
            ) : (
              <label htmlFor="file" className="flex cursor-pointer flex-col items-center gap-2 px-4 py-8 text-center">
                <UploadCloud className="size-8 text-accent" aria-hidden />
                <span className="text-sm">
                  <span className="font-semibold text-accent">Elige un fichero</span> o arrástralo aquí
                </span>
                <span className="text-xs text-muted">
                  PDF, imágenes, vídeo, audio, ofimática… hasta {formatBytes(LIMITS.maxFileBytes)}
                </span>
              </label>
            )}
          </div>

          <div>
            <label htmlFor="title" className="mb-1.5 block text-sm font-medium">
              Título
            </label>
            <input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={LIMITS.titleMax}
              required
              aria-invalid={errorField === "title" || undefined}
              aria-describedby={errorField === "title" ? "upload-error" : undefined}
              className={clsx(inputClass, "h-11", errorField === "title" && "border-danger")}
            />
          </div>

          <div>
            <label htmlFor="description" className="mb-1.5 block text-sm font-medium">
              Descripción <span className="font-normal text-muted">(opcional)</span>
            </label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={LIMITS.descriptionMax}
              rows={3}
              className={clsx(inputClass, "resize-y py-2")}
            />
          </div>

          <TagInput value={tags} onChange={setTags} suggestions={tagCounts.map((t) => t.tag)} />
          <MetadataEditor value={metadata} onChange={setMetadata} />

          {error && (
            <p id="upload-error" role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}

          <div className="space-y-2">
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-strong disabled:cursor-progress disabled:opacity-70"
            >
              {uploading ? `Subiendo… ${Math.round((progress ?? 0) * 100)} %` : "Subir documento"}
            </button>
            {uploading && (
              <div
                role="progressbar"
                aria-label="Progreso de la subida"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round((progress ?? 0) * 100)}
                className="h-1.5 overflow-hidden rounded-full bg-line"
              >
                <div className="h-full bg-accent transition-[width]" style={{ width: `${(progress ?? 0) * 100}%` }} />
              </div>
            )}
          </div>
        </fieldset>
      </form>
    </section>
  );
}
