import "server-only";
import { ObjectId, type Collection } from "mongodb";
import { getDb } from "./db";
import { buildFilter } from "./document-query";
import type { DocumentFilters, DocumentInput, DocumentRecord, TagCount } from "./types";

/** Acceso a la colección `documents`. Es el único módulo que conoce las consultas de MongoDB. */
export interface DocumentsRepository {
  list(filters: DocumentFilters): Promise<DocumentRecord[]>;
  findById(id: string): Promise<DocumentRecord | null>;
  insert(doc: Omit<DocumentRecord, "_id">): Promise<DocumentRecord>;
  update(id: string, input: DocumentInput): Promise<DocumentRecord | null>;
  remove(id: string): Promise<DocumentRecord | null>;
  tagCounts(): Promise<TagCount[]>;
}

const COLLECTION = "documents";
const LIST_LIMIT = 500;

const globalForIndexes = globalThis as typeof globalThis & { _documentIndexes?: Promise<void> };

async function collection(): Promise<Collection<DocumentRecord>> {
  const col = (await getDb()).collection<DocumentRecord>(COLLECTION);
  globalForIndexes._documentIndexes ??= col
    .createIndexes([
      { key: { createdAt: -1 } },
      { key: { tags: 1 } },
      { key: { category: 1 } },
      { key: { "metadata.key": 1, "metadata.value": 1 } },
    ])
    .then(() => undefined)
    .catch((error: unknown) => {
      globalForIndexes._documentIndexes = undefined;
      throw error;
    });
  await globalForIndexes._documentIndexes;
  return col;
}

/** Convierte un id de la URL en ObjectId; devuelve null si no tiene el formato correcto. */
function toObjectId(id: string): ObjectId | null {
  return ObjectId.isValid(id) && /^[a-f0-9]{24}$/i.test(id) ? new ObjectId(id) : null;
}

export const mongoDocumentsRepository: DocumentsRepository = {
  async list(filters) {
    const col = await collection();
    return col.find(buildFilter(filters)).sort({ createdAt: -1 }).limit(LIST_LIMIT).toArray();
  },

  async findById(id) {
    const _id = toObjectId(id);
    if (!_id) return null;
    return (await collection()).findOne({ _id });
  },

  async insert(doc) {
    const col = await collection();
    const { insertedId } = await col.insertOne(doc as DocumentRecord);
    return { ...doc, _id: insertedId };
  },

  async update(id, input) {
    const _id = toObjectId(id);
    if (!_id) return null;
    return (await collection()).findOneAndUpdate(
      { _id },
      { $set: { ...input, updatedAt: new Date() } },
      { returnDocument: "after" },
    );
  },

  async remove(id) {
    const _id = toObjectId(id);
    if (!_id) return null;
    return (await collection()).findOneAndDelete({ _id });
  },

  async tagCounts() {
    const col = await collection();
    return col
      .aggregate<TagCount>([
        { $unwind: "$tags" },
        { $group: { _id: "$tags", count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $project: { _id: 0, tag: "$_id", count: 1 } },
      ])
      .toArray();
  },
};
