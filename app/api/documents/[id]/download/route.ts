import type { NextRequest } from "next/server";
import { documentsService } from "@/lib/container";
import { isSafeInlineType } from "@/lib/categories";
import { contentDisposition, handleError } from "@/lib/http";

/**
 * GET /api/documents/:id/download[?inline=1]
 * Sirve el fichero desde S3 a través del servidor, de modo que las credenciales nunca llegan al navegador.
 * Con `inline=1` el navegador lo muestra (vista previa) en lugar de descargarlo, solo para tipos seguros.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/documents/[id]/download">) {
  const { id } = await ctx.params;
  try {
    const { doc, stream, contentLength } = await documentsService.download(id);
    const inline = request.nextUrl.searchParams.get("inline") === "1" && isSafeInlineType(doc.contentType);
    const headers = new Headers({
      "Content-Type": doc.contentType,
      "Content-Disposition": contentDisposition(doc.fileName, inline),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'",
    });
    if (contentLength !== undefined) headers.set("Content-Length", String(contentLength));
    return new Response(stream, { headers });
  } catch (error) {
    return handleError(error, `GET /api/documents/${id}/download`);
  }
}
