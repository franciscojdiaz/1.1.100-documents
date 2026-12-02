# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Project

Course project (Máster Ing. de Software, "1.1.100-documents"): a document manager. Files are uploaded to RustFS (S3-compatible) in the bucket `ia-documents`; title, description, tags and key/value metadata are stored in MongoDB. No authentication (explicit requirement). UI copy, README and docs are in Spanish. The assignment statement ("enunciado") is the grading guide: don't add features it doesn't ask for. Don't edit the README block between `<!-- BEGIN cc:que-se-valora -->` and `<!-- END cc:que-se-valora -->`.

Project conventions come from `.claude/skills/SKILL.md` (the "microprompt" skill): Next.js + TypeScript, native MongoDB driver, global React Context (no prop drilling), `proxy.ts` instead of `middleware.ts` if ever needed, Jest for unit tests and Playwright for e2e, `npm run build` once at the end of a coding task (not after every edit), feature branches + descriptive commits, light background with one accent color, no images. Subagents for reviews live in `.claude/agents/` (experto-nextjs-mongodb, experto-testing, experto-ux-ui, experto-solid, experto-documentacion).

## Commands

```bash
npm run dev            # http://localhost:3000
npm run build
npm run lint
npx tsc --noEmit
npm test               # Jest unit tests (tests/unit)
npx jest tests/unit/documents-service.test.ts -t "rollback"   # single test
npm run test:e2e       # Playwright (tests/e2e); starts its own server on :3200, needs the containers running
```

Local infrastructure runs in Docker (compose project `micro-infra`): MongoDB `cc-mongodb` on `localhost:27018` (user `mongo`, `authSource=admin`) and RustFS `cc-rustfs` with the S3 API on `localhost:10000` (console on `10001`). Config is in `.env.local` (template: `.env.example`). The bucket is created on first use.

## Architecture

Next.js 16.4 App Router with `cacheComponents: true` — request-time data must be inside `<Suspense>` (see `app/page.tsx`: static shell + `Workspace` that calls `connection()`). Route handlers type params with the global `RouteContext<'/api/...'>` helper. Read `node_modules/next/dist/docs/` before using an unfamiliar Next API.

Server layers (`lib/`), all server modules import `server-only`:
- `config.ts` (lazy env getters) → `db.ts` (MongoClient promise cached on `globalThis`) and `storage.ts` (`FileStorage` interface, S3 client with `forcePathStyle`, `ensureBucket` memoized).
- `documents-repository.ts`: the only module with MongoDB queries (`DocumentsRepository` interface; creates indexes once). Filter building is the pure `document-query.ts`.
- `documents-service.ts`: use cases via `createDocumentsService(repo, storage)` — dependency-injected so unit tests use in-memory fakes. Keeps S3 and MongoDB consistent: upload writes S3 then Mongo and deletes the S3 object if the insert fails; delete removes S3 first, then Mongo. Throws `ServiceError` (`errors.ts`) with 400/404.
- `container.ts` wires the real implementations; route handlers and `page.tsx` import `documentsService` from there. `http.ts` maps errors to `{ error: string }` responses.

Shared/client-safe modules: `types.ts` (`FILE_CATEGORIES` is the single source for file categories), `validation.ts` (same validation on client and server), `categories.ts`, `format.ts`, `serialize.ts` (`toDTO` — never exposes `s3Key`), `api-client.ts` (client fetch wrapper; upload uses XHR for progress).

Client: `context/DocumentsContext.tsx` (documents, filters with 250 ms debounce, selected document, mutations that reload with current filters) and `context/ToastContext.tsx` (kept separate so toasts don't re-render the list). The detail panel is a modal `<dialog>`; because the rest of the page is inert while it's open, toasts render inside it (`<Toaster inDrawer />`).

Security-relevant: downloads stream through `/api/documents/[id]/download`; `?inline=1` is honored only for `isSafeInlineType` (never HTML/SVG) and responses carry `CSP: sandbox` + `nosniff`. Uploads over 100 MB are rejected by `content-length` before the body is read.
