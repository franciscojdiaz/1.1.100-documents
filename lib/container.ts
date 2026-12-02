import "server-only";
import { createDocumentsService } from "./documents-service";
import { mongoDocumentsRepository } from "./documents-repository";
import { s3Storage } from "./storage";

/** Punto único donde se conectan las implementaciones reales (MongoDB + RustFS) al servicio. */
export const documentsService = createDocumentsService(mongoDocumentsRepository, s3Storage);
