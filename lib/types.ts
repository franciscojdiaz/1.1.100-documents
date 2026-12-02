import type { ObjectId } from "mongodb";

/** Par clave/valor libre asociado a un documento. */
export interface MetadataEntry {
  key: string;
  value: string;
}

/** Familia de fichero, derivada del tipo MIME y la extensión. Solo se usa para la presentación y los filtros. */
export const FILE_CATEGORIES = [
  "pdf",
  "text",
  "spreadsheet",
  "presentation",
  "image",
  "video",
  "audio",
  "archive",
  "other",
] as const;
export type FileCategory = (typeof FILE_CATEGORIES)[number];

/** Documento tal y como se guarda en MongoDB (colección `documents`). */
export interface DocumentRecord {
  _id: ObjectId;
  title: string;
  description: string;
  fileName: string;
  contentType: string;
  size: number;
  category: FileCategory;
  s3Key: string;
  tags: string[];
  metadata: MetadataEntry[];
  createdAt: Date;
  updatedAt: Date;
}

/** Documento serializado para la API y los componentes (sin `s3Key`, que es un detalle interno). */
export interface DocumentDTO {
  id: string;
  title: string;
  description: string;
  fileName: string;
  contentType: string;
  size: number;
  category: FileCategory;
  tags: string[];
  metadata: MetadataEntry[];
  createdAt: string;
  updatedAt: string;
}

/** Campos editables de un documento. */
export interface DocumentInput {
  title: string;
  description: string;
  tags: string[];
  metadata: MetadataEntry[];
}

/** Filtros de búsqueda del listado. */
export interface DocumentFilters {
  q?: string;
  tags?: string[];
  category?: FileCategory;
}

export interface TagCount {
  tag: string;
  count: number;
}

/** Resultado de una validación: o un valor correcto o un mensaje de error para el usuario. */
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
