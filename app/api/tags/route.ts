import { documentsService } from "@/lib/container";
import { handleError } from "@/lib/http";

/** GET /api/tags — etiquetas en uso con el número de documentos de cada una. */
export async function GET() {
  try {
    return Response.json(await documentsService.tags());
  } catch (error) {
    return handleError(error, "GET /api/tags");
  }
}
