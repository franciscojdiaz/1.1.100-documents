import { randomUUID } from "node:crypto";
import type { DocumentsRepository } from "./documents-repository";
import type { FileStorage } from "./storage";
import { toDTO } from "./serialize";
import { categorize } from "./categories";
import { ServiceError } from "./errors";
import { LIMITS, sanitizeFileName, validateDocumentInput, validateFile } from "./validation";
import type { DocumentDTO, DocumentFilters, TagCount } from "./types";

export { ServiceError };

export interface UploadRequest {
  file: { name: string; size: number; type: string; bytes: () => Promise<Uint8Array> } | null;
  fields: unknown;
}

/** Clave única en S3: documents/AAAA/MM/<uuid>-<nombre-saneado>. */
export function buildS3Key(fileName: string, now: Date, id: string = randomUUID()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `documents/${year}/${month}/${id}-${sanitizeFileName(fileName)}`;
}

/**
 * Casos de uso de los documentos. Coordina el fichero (storage) y sus metadatos (repositorio)
 * y garantiza que no queden huérfanos si uno de los dos pasos falla.
 */
export function createDocumentsService(repo: DocumentsRepository, storage: FileStorage) {
  async function getRecord(id: string) {
    const doc = await repo.findById(id);
    if (!doc) throw new ServiceError("El documento no existe o ya se ha eliminado.", 404);
    return doc;
  }

  return {
    async list(filters: DocumentFilters): Promise<DocumentDTO[]> {
      return (await repo.list(filters)).map(toDTO);
    },

    async get(id: string): Promise<DocumentDTO> {
      return toDTO(await getRecord(id));
    },

    async tags(): Promise<TagCount[]> {
      return repo.tagCounts();
    },

    async upload({ file, fields }: UploadRequest): Promise<DocumentDTO> {
      const fileCheck = validateFile(file);
      if (!fileCheck.ok || !file) {
        // Demasiado grande → 413 (igual que el corte por Content-Length de la ruta); el resto de fallos → 400.
        const status = file && file.size > LIMITS.maxFileBytes ? 413 : 400;
        throw new ServiceError(fileCheck.ok ? "Fichero no válido." : fileCheck.error, status);
      }
      const input = validateDocumentInput(fields);
      if (!input.ok) throw new ServiceError(input.error, 400);

      const now = new Date();
      // El tipo lo declara el cliente: solo se acepta si tiene forma "tipo/subtipo".
      const contentType = /^[\w.+-]+\/[\w.+-]+$/.test(file.type) ? file.type.toLowerCase() : "application/octet-stream";
      const s3Key = buildS3Key(file.name, now);

      await storage.put(s3Key, await file.bytes(), contentType);
      try {
        const record = await repo.insert({
          ...input.value,
          fileName: file.name,
          contentType,
          size: file.size,
          category: categorize(contentType, file.name),
          s3Key,
          createdAt: now,
          updatedAt: now,
        });
        return toDTO(record);
      } catch (error) {
        // Si MongoDB falla, se borra el objeto ya subido para no dejar ficheros sin metadatos.
        await storage
          .remove(s3Key)
          .catch((cleanupError: unknown) => console.error(`[upload] objeto huérfano en S3: ${s3Key}`, cleanupError));
        throw error;
      }
    },

    async update(id: string, fields: unknown): Promise<DocumentDTO> {
      const input = validateDocumentInput(fields);
      if (!input.ok) throw new ServiceError(input.error, 400);
      const updated = await repo.update(id, input.value);
      if (!updated) throw new ServiceError("El documento no existe o ya se ha eliminado.", 404);
      return toDTO(updated);
    },

    async remove(id: string): Promise<void> {
      const doc = await getRecord(id);
      // Primero el fichero: si S3 falla, los metadatos siguen ahí y el usuario puede reintentar.
      // Si falla MongoDB después, reintentar también funciona: DeleteObject no falla si la clave ya no existe.
      await storage.remove(doc.s3Key);
      await repo.remove(id);
    },

    async download(id: string) {
      const doc = await getRecord(id);
      const object = await storage.get(doc.s3Key);
      if (!object) throw new ServiceError("El fichero ya no está disponible en el almacenamiento.", 404);
      return { doc: toDTO(doc), ...object };
    },
  };
}

export type DocumentsService = ReturnType<typeof createDocumentsService>;
