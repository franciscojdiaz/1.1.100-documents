import { FILE_CATEGORIES, type FileCategory } from "./types";

/** Etiqueta en español y clase de color de cada familia de fichero (solo presentación). */
export const CATEGORY_INFO: Record<FileCategory, { label: string; color: string }> = {
  pdf: { label: "PDF", color: "bg-cat-pdf" },
  text: { label: "Texto", color: "bg-cat-text" },
  spreadsheet: { label: "Hojas de cálculo", color: "bg-cat-spreadsheet" },
  presentation: { label: "Presentaciones", color: "bg-cat-presentation" },
  image: { label: "Imágenes", color: "bg-cat-image" },
  video: { label: "Vídeo", color: "bg-cat-video" },
  audio: { label: "Audio", color: "bg-cat-audio" },
  archive: { label: "Comprimidos", color: "bg-cat-archive" },
  other: { label: "Otros", color: "bg-cat-other" },
};

export const CATEGORIES = FILE_CATEGORIES;

/** Extensión en minúsculas sin punto, o cadena vacía. */
export function fileExtension(name: string): string {
  const match = /\.([a-z0-9]{1,8})$/i.exec(name);
  return match ? match[1].toLowerCase() : "";
}

const EXTENSION_CATEGORIES: Record<string, FileCategory> = {
  pdf: "pdf",
  doc: "text", docx: "text", txt: "text", md: "text", rtf: "text", odt: "text", json: "text", csv: "spreadsheet",
  xls: "spreadsheet", xlsx: "spreadsheet", ods: "spreadsheet",
  ppt: "presentation", pptx: "presentation", odp: "presentation", key: "presentation",
  zip: "archive", rar: "archive", "7z": "archive", tar: "archive", gz: "archive",
};

/** Deduce la familia del fichero a partir del tipo MIME y, si no basta, de la extensión. */
export function categorize(contentType: string, fileName: string): FileCategory {
  const type = contentType.toLowerCase();
  if (type === "application/pdf") return "pdf";
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("audio/")) return "audio";
  return EXTENSION_CATEGORIES[fileExtension(fileName)] ?? (type.startsWith("text/") ? "text" : "other");
}

/**
 * Tipos que el navegador puede mostrar sin riesgo. HTML, SVG o XML quedan fuera a propósito:
 * servidos "inline" desde nuestro dominio podrían ejecutar scripts (XSS almacenado).
 */
export function isSafeInlineType(contentType: string): boolean {
  const type = contentType.toLowerCase().split(";")[0].trim();
  if (type === "application/pdf" || type === "text/plain") return true;
  if (type === "image/svg+xml") return false;
  return /^(image|video|audio)\//.test(type);
}
