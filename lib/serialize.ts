import type { DocumentDTO, DocumentRecord } from "./types";

/** Convierte el registro de MongoDB en el objeto que viaja a la UI (id como string, fechas ISO, sin s3Key). */
export function toDTO(doc: DocumentRecord): DocumentDTO {
  return {
    id: doc._id.toHexString(),
    title: doc.title,
    description: doc.description,
    fileName: doc.fileName,
    contentType: doc.contentType,
    size: doc.size,
    category: doc.category,
    tags: doc.tags,
    metadata: doc.metadata,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
