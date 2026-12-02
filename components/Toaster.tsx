"use client";

import clsx from "clsx";
import { CheckCircle2, AlertCircle, X } from "lucide-react";
import { useDocuments } from "@/context/DocumentsContext";
import { useToasts } from "@/context/ToastContext";

/**
 * Avisos temporales de las acciones (subida, guardado, borrado).
 * Con el panel de detalle abierto, el resto de la página queda inerte bajo el <dialog> modal,
 * así que se pinta una instancia dentro del panel y la de la página se oculta.
 */
export function Toaster({ inDrawer = false }: { inDrawer?: boolean }) {
  const { toasts, dismissToast } = useToasts();
  const { selected } = useDocuments();
  if (Boolean(selected) !== inDrawer) return null;
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 sm:items-end sm:px-6">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === "error" ? "alert" : "status"}
          className={clsx(
            "pointer-events-auto flex w-full max-w-sm animate-toast-in items-start gap-2 rounded-xl border bg-surface p-3 text-sm shadow-lg shadow-ink/10",
            t.kind === "error" ? "border-danger/30" : "border-line",
          )}
        >
          {t.kind === "error" ? (
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
          ) : (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          )}
          <p className="flex-1">{t.message}</p>
          <button type="button" onClick={() => dismissToast(t.id)} className="-m-1 grid size-10 place-items-center sm:size-7 rounded-md text-muted hover:text-ink" aria-label="Cerrar aviso">
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}
