import type { NextRequest } from "next/server";
import { documentsService } from "@/lib/container";
import { parseFilters } from "@/lib/document-query";
import { handleError, jsonError } from "@/lib/http";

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
