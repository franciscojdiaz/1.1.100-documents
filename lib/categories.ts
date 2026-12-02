import type { FileCategory } from "./types";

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

export const CATEGORIES = Object.keys(CATEGORY_INFO) as FileCategory[];
