import { Suspense } from "react";
import { connection } from "next/server";
import { documentsService } from "@/lib/container";
import { DocumentsProvider } from "@/context/DocumentsContext";
import { ToastProvider } from "@/context/ToastContext";
import { DocumentDrawer } from "@/components/DocumentDrawer";
import { DocumentList } from "@/components/DocumentList";
import { SearchFilters } from "@/components/SearchFilters";
import { Toaster } from "@/components/Toaster";
import { UploadPanel } from "@/components/UploadPanel";

export default function Home() {
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-4 sm:px-6">
          <span
            aria-hidden
            className="grid size-9 place-items-center rounded-lg bg-accent font-display text-lg font-bold text-white"
          >
            ia
          </span>
          <div>
            <h1 className="font-display text-xl font-bold leading-none">IA Documents</h1>
            <p className="mt-1 text-sm text-muted">Tus documentos, localizables por etiqueta y metadato</p>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
        <Suspense fallback={<WorkspaceSkeleton />}>
          <Workspace />
        </Suspense>
      </main>
    </>
  );
}

/** Server Component: lee el listado inicial directamente de MongoDB y lo entrega al estado global del cliente. */
async function Workspace() {
  await connection();
  let initial;
  try {
    initial = await Promise.all([documentsService.list({}), documentsService.tags()]);
  } catch (error) {
    console.error("[page] No se pudo cargar el listado inicial:", error);
    return <ServiceUnavailable />;
  }
  const [documents, tags] = initial;

  return (
    <ToastProvider>
      <DocumentsProvider initialDocuments={documents} initialTags={tags}>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-8">
          <div className="lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto lg:rounded-2xl">
            <UploadPanel />
          </div>
          <section aria-labelledby="library-heading" className="min-w-0 space-y-4">
            <h2 id="library-heading" tabIndex={-1} className="font-display text-xl font-bold outline-none">
              Biblioteca
            </h2>
            <SearchFilters />
            <DocumentList />
          </section>
        </div>
        <DocumentDrawer />
        <Toaster />
      </DocumentsProvider>
    </ToastProvider>
  );
}

function ServiceUnavailable() {
  return (
    <div role="alert" className="mx-auto max-w-xl rounded-2xl border border-danger/30 bg-surface p-6">
      <h2 className="font-display text-xl font-bold text-danger">No se puede conectar con los servicios</h2>
      <p className="mt-2 text-sm">
        La aplicación necesita MongoDB y RustFS. Comprueba que los contenedores de <code>micro-infra</code> están en
        marcha y que <code>.env.local</code> tiene las credenciales correctas; después recarga la página.
      </p>
    </div>
  );
}

function WorkspaceSkeleton() {
  return (
    <div
      className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-8"
      aria-busy="true"
      aria-label="Cargando documentos"
    >
      <div className="h-[32rem] animate-pulse rounded-2xl border border-line bg-surface" />
      <div className="space-y-3">
        <div className="h-7 w-32 animate-pulse rounded bg-line" />
        <div className="h-11 animate-pulse rounded-lg bg-line" />
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-16 animate-pulse rounded-lg bg-surface" />
        ))}
      </div>
    </div>
  );
}
