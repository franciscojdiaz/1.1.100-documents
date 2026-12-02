import "server-only";
import { ServiceError } from "./errors";

/** Respuesta de error homogénea de la API: `{ error: string }` con el código HTTP adecuado. */
export function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

/** Traduce cualquier excepción a una respuesta HTTP; los errores no previstos se registran y devuelven 500. */
export function handleError(error: unknown, context: string): Response {
  if (error instanceof ServiceError) return jsonError(error.message, error.status);
  console.error(`[api] ${context}:`, error);
  return jsonError("Error interno del servidor. Comprueba que MongoDB y RustFS están en marcha.", 500);
}

/** Cabecera Content-Disposition compatible con nombres no ASCII (RFC 6266 / RFC 5987). */
export function contentDisposition(fileName: string, inline = false): string {
  const fallback = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${inline ? "inline" : "attachment"}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
