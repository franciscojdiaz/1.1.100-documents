import type { DocumentDTO, DocumentFilters, DocumentInput, TagCount } from "./types";

/** Cliente HTTP de la API para los Client Components. Lanza `Error` con el mensaje que devuelve el servidor. */

const NETWORK_ERROR = "No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";

/** `fetch` con un mensaje de error en español si falla la red (en lugar de "Failed to fetch"). */
async function request(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new Error(NETWORK_ERROR);
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T;
  let message = `El servidor respondió con un error (${res.status}). Inténtalo de nuevo en unos segundos.`;
  try {
    const body: unknown = await res.json();
    if (body && typeof body === "object" && "error" in body && typeof body.error === "string") message = body.error;
  } catch {
    /* respuesta sin JSON: se mantiene el mensaje genérico */
  }
  throw new Error(message);
}

export function filtersToQuery({ q, tags, category }: DocumentFilters): string {
  const params = new URLSearchParams();
  if (q?.trim()) params.set("q", q.trim());
  tags?.forEach((t) => params.append("tag", t));
  if (category) params.set("category", category);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export const apiClient = {
  async list(filters: DocumentFilters, signal?: AbortSignal): Promise<DocumentDTO[]> {
    return parse(await request(`/api/documents${filtersToQuery(filters)}`, { signal, cache: "no-store" }));
  },

  async tags(): Promise<TagCount[]> {
    return parse(await request("/api/tags", { cache: "no-store" }));
  },

  async update(id: string, input: DocumentInput): Promise<DocumentDTO> {
    return parse(
      await request(`/api/documents/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }),
    );
  },

  async remove(id: string): Promise<void> {
    return parse(await request(`/api/documents/${id}`, { method: "DELETE" }));
  },

  /** Sube con XMLHttpRequest porque `fetch` no informa del progreso de subida. */
  upload(file: File, input: DocumentInput, onProgress: (fraction: number) => void): Promise<DocumentDTO> {
    const form = new FormData();
    form.append("file", file);
    form.append("title", input.title);
    form.append("description", input.description);
    form.append("tags", JSON.stringify(input.tags));
    form.append("metadata", JSON.stringify(input.metadata));

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/documents");
      xhr.responseType = "json";
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(e.loaded / e.total);
      };
      xhr.onload = () => {
        const body = xhr.response as (DocumentDTO & { error?: string }) | null;
        if (xhr.status >= 200 && xhr.status < 300 && body) resolve(body);
        else reject(new Error(body?.error ?? `No se pudo subir el fichero (error ${xhr.status}). Inténtalo de nuevo.`));
      };
      xhr.onerror = () => reject(new Error(NETWORK_ERROR));
      xhr.send(form);
    });
  },

  downloadUrl(id: string, inline = false): string {
    return `/api/documents/${id}/download${inline ? "?inline=1" : ""}`;
  },
};
