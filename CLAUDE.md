# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

This is a course project (Máster Ing. de Software, "1.1.100-documents"): a document manager built with Next.js + MongoDB + S3-compatible storage. **At the time of writing the repo contains only `README.md`** — the application has not been scaffolded yet. The README (in Spanish) is the spec; the assignment statement ("enunciado") is the primary grading guide, so don't add features it doesn't ask for. Grading weighs, in order: working functionality that meets the spec, code quality/structure, then documentation and design decisions (plus a demo video). Keep the README in Spanish and update it when design decisions change; don't edit the block between `<!-- BEGIN cc:que-se-valora -->` and `<!-- END cc:que-se-valora -->` (it's maintained upstream).

## Stack (as specified)

- Next.js 16 (App Router), React 19, Tailwind CSS 4, TypeScript
- MongoDB via the **native driver** (no ORM/Mongoose)
- S3-compatible storage (RustFS / MinIO / AWS) via `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`

## Commands

Once scaffolded (standard Next.js scripts):

```bash
npm install
npm run dev      # http://localhost:3000
npm run build
npm run lint
```

Local dependencies: a MongoDB instance and an S3-compatible server (e.g. RustFS or MinIO in Docker). Configuration goes in `.env.local`:

```env
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=documents
S3_ENDPOINT=http://localhost:9001
S3_ACCESS_KEY_ID=rustfsadmin
S3_SECRET_ACCESS_KEY=rustfsadmin
S3_BUCKET=documents
S3_REGION=us-east-1
```

With a non-AWS endpoint (RustFS/MinIO) the S3 client typically needs `forcePathStyle: true`.

## Architecture

Core design principle: **binary files and metadata live in separate stores.**

- **Upload** (`POST /api/documents`): the API route receives the file, puts it in S3 under a unique key, then inserts a MongoDB document with metadata (`nombre`, `descripción`, `s3Key`, size, date).
- **List/search** (`GET /api/documents`): queries MongoDB only — never touches S3.
- **Detail / delete** (`GET`/`DELETE /api/documents/[id]`): delete must remove both the S3 object and the MongoDB record.
- **Download** (`GET /api/documents/[id]/download`): goes through the API, which fetches from S3 server-side (or issues a presigned URL) so S3 credentials never reach the browser.
- Metadata editing of an existing document is also required (via `components/MetadataEditor.tsx`).

Planned layout:

- `app/api/documents/...` — API routes (the backend)
- `components/` — client components (`UploadForm`, `MetadataEditor`, `SearchBar`, `DocumentCard`, `DocumentList`) that call the API via `fetch`
- `lib/mongodb.ts` — **singleton** MongoDB client (cache it on `globalThis` so dev hot-reload doesn't open a connection per request)
- `lib/s3.ts` — S3 client and helpers
- `lib/types.ts` — shared TypeScript types between API and components
