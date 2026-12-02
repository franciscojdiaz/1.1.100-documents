"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

export interface Toast {
  id: number;
  kind: "success" | "error";
  message: string;
}

interface ToastContextValue {
  toasts: Toast[];
  notify(kind: Toast["kind"], message: string): void;
  dismissToast(id: number): void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

/**
 * Avisos temporales, separados del estado de documentos: un aviso que aparece o desaparece
 * no debe volver a renderizar el listado ni los formularios.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);

  const dismissToast = useCallback((id: number) => setToasts((current) => current.filter((t) => t.id !== id)), []);

  const notify = useCallback(
    (kind: Toast["kind"], message: string) => {
      const id = ++seq.current;
      setToasts((current) => [...current, { id, kind, message }]);
      setTimeout(() => dismissToast(id), kind === "error" ? 7000 : 4000);
    },
    [dismissToast],
  );

  const value = useMemo(() => ({ toasts, notify, dismissToast }), [toasts, notify, dismissToast]);
  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

export function useToasts() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToasts debe usarse dentro de <ToastProvider>.");
  return ctx;
}
