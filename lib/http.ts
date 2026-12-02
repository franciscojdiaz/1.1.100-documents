import "server-only";
import { ServiceError } from "./documents-service";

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
