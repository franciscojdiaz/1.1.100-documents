import type { APIRequestContext } from "@playwright/test";

/** Sufijo único por ejecución para no chocar con datos existentes. */
export function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Registra los documentos creados durante un test y los borra al terminar (ignora los que ya no existen). */
export class CreatedDocuments {
  private readonly ids = new Set<string>();

  add(id: string) {
    this.ids.add(id);
  }

  forget(id: string) {
    this.ids.delete(id);
  }

  async cleanup(request: APIRequestContext) {
    for (const id of this.ids) {
      const res = await request.delete(`/api/documents/${id}`);
      if (![204, 404].includes(res.status())) {
        throw new Error(`No se pudo limpiar el documento ${id}: HTTP ${res.status()}`);
      }
    }
    this.ids.clear();
  }
}

/** Sube un documento directamente por la API (multipart) y devuelve su id. */
export async function uploadViaApi(
  request: APIRequestContext,
  { name, mimeType, content, title, tags = [] }: { name: string; mimeType: string; content: string; title: string; tags?: string[] },
) {
  return request.post("/api/documents", {
    multipart: {
      file: { name, mimeType, buffer: Buffer.from(content) },
      title,
      description: "",
      tags: JSON.stringify(tags),
      metadata: "[]",
    },
  });
}
