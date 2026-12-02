import clsx from "clsx";
import { CATEGORY_INFO } from "@/lib/categories";
import { fileExtension } from "@/lib/validation";
import type { FileCategory } from "@/lib/types";

/** Ficha de color con la extensión del fichero: identifica el tipo de un vistazo sin usar imágenes. */
export function FileTile({
  category,
  fileName,
  size = "md",
}: {
  category: FileCategory;
  fileName: string;
  size?: "md" | "lg";
}) {
  const ext = fileExtension(fileName) || "file";
  return (
    <span
      aria-hidden="true"
      className={clsx(
        "relative inline-flex shrink-0 items-end justify-start overflow-hidden rounded-[6px] font-display font-bold uppercase text-white",
        "[clip-path:polygon(0_0,calc(100%-10px)_0,100%_10px,100%_100%,0_100%)]",
        CATEGORY_INFO[category].color,
        size === "md" ? "h-12 w-10 p-1 text-[10px] leading-none" : "h-20 w-16 p-1.5 text-sm leading-none",
      )}
    >
      <span className="absolute right-0 top-0 size-[10px] bg-white/35" />
      {ext.slice(0, 4)}
    </span>
  );
}
