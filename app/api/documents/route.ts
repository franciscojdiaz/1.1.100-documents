import type { NextRequest } from "next/server";
import { documentsService } from "@/lib/container";
import { parseFilters } from "@/lib/document-query";
import { handleError, jsonError } from "@/lib/http";
import { formatBytes } from "@/lib/format";
import { LIMITS } from "@/lib/validation";

/** Margen para los campos de texto y los separadores del multipart, además del propio fichero. */
const MULTIPART_OVERHEAD_BYTES = 1024 * 1024;

/** GET /api/documents?q=texto&tag=a&tag=b&category=pdf — lista y busca documentos (solo MongoDB). */
export async function GET(request: NextRequest) {
  try {
    const documents = await documentsService.list(parseFilters(request.nextUrl.searchParams));
    return Response.json(documents);
  } catch (error) {
    return handleError(error, "GET /api/documents");
  }
}

function parseJsonField(value: FormDataEntryValue | null): unknown {
  if (typeof value !== "string" || !value) return [];
  return JSON.parse(value);
}

/**
 * POST /api/documents (multipart/form-data)
 * Campos: file (obligatorio), title, description, tags (JSON string[]), metadata (JSON {key,value}[]).
 */
export async function POST(request: NextRequest) {
  // Se rechaza por la cabecera antes de leer el cuerpo, para no cargar en memoria peticiones enormes.
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > LIMITS.maxFileBytes + MULTIPART_OVERHEAD_BYTES) {
    return jsonError(`El fichero supera el tamaño máximo de ${formatBytes(LIMITS.maxFileBytes)}.`, 413);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("La petición debe enviarse como multipart/form-data.", 400);
  }

  const file = form.get("file");
  let fields: unknown;
  try {
    fields = {
      title: form.get("title"),
      description: form.get("description") ?? "",
      tags: parseJsonField(form.get("tags")),
      metadata: parseJsonField(form.get("metadata")),
    };
  } catch {
    return jsonError("Las etiquetas y los metadatos deben enviarse como JSON válido.", 400);
  }

  try {
    const document = await documentsService.upload({
      file:
        file instanceof File
          ? {
              name: file.name,
              size: file.size,
              type: file.type,
              bytes: async () => new Uint8Array(await file.arrayBuffer()),
            }
          : null,
      fields,
    });
    return Response.json(document, { status: 201 });
  } catch (error) {
    return handleError(error, "POST /api/documents");
  }
}
