import type { NextRequest } from "next/server";
import { documentsService } from "@/lib/container";
import { handleError, jsonError } from "@/lib/http";

/** GET /api/documents/:id — detalle de un documento. */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/documents/[id]">) {
  const { id } = await ctx.params;
  try {
    return Response.json(await documentsService.get(id));
  } catch (error) {
    return handleError(error, `GET /api/documents/${id}`);
  }
}

/** PATCH /api/documents/:id — actualiza título, descripción, etiquetas y metadatos (JSON). */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/documents/[id]">) {
  const { id } = await ctx.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("El cuerpo de la petición debe ser JSON válido.", 400);
  }
  try {
    return Response.json(await documentsService.update(id, body));
  } catch (error) {
    return handleError(error, `PATCH /api/documents/${id}`);
  }
}

/** DELETE /api/documents/:id — borra el fichero de S3 y sus metadatos de MongoDB. */
export async function DELETE(_request: NextRequest, ctx: RouteContext<"/api/documents/[id]">) {
  const { id } = await ctx.params;
  try {
    await documentsService.remove(id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error, `DELETE /api/documents/${id}`);
  }
}
