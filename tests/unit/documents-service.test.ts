import { ObjectId } from "mongodb";
import { buildS3Key, createDocumentsService, ServiceError, type UploadRequest } from "@/lib/documents-service";
import type { DocumentsRepository } from "@/lib/documents-repository";
import type { FileStorage } from "@/lib/storage";
import { LIMITS } from "@/lib/validation";
import type { DocumentFilters, DocumentInput, DocumentRecord } from "@/lib/types";

/** Repositorio en memoria con la misma interfaz que el de MongoDB. */
class InMemoryRepository implements DocumentsRepository {
  readonly docs = new Map<string, DocumentRecord>();

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- el repositorio en memoria no filtra
  list = jest.fn(async (_filters: DocumentFilters) => [...this.docs.values()]);
  findById = jest.fn(async (id: string) => this.docs.get(id) ?? null);
  insert = jest.fn(async (doc: Omit<DocumentRecord, "_id">) => {
    const record = { ...doc, _id: new ObjectId() };
    this.docs.set(record._id.toHexString(), record);
    return record;
  });
  update = jest.fn(async (id: string, input: DocumentInput) => {
    const current = this.docs.get(id);
    if (!current) return null;
    const updated = { ...current, ...input, updatedAt: new Date() };
    this.docs.set(id, updated);
    return updated;
  });
  remove = jest.fn(async (id: string) => {
    const current = this.docs.get(id) ?? null;
    this.docs.delete(id);
    return current;
  });
  tagCounts = jest.fn(async () => [{ tag: "legal", count: 2 }]);
}

/** Almacenamiento de objetos en memoria con la misma interfaz que el de S3. */
class InMemoryStorage implements FileStorage {
  readonly objects = new Map<string, { body: Uint8Array; contentType: string }>();

  put = jest.fn(async (key: string, body: Uint8Array, contentType: string) => {
    this.objects.set(key, { body, contentType });
  });
  get = jest.fn(async (key: string) => {
    const object = this.objects.get(key);
    if (!object) return null;
    return { stream: new Blob([new Uint8Array(object.body)]).stream(), contentLength: object.body.byteLength };
  });
  remove = jest.fn(async (key: string) => {
    this.objects.delete(key);
  });
}

function fakeFile(name: string, content: string, type = "text/plain"): NonNullable<UploadRequest["file"]> {
  const bytes = new TextEncoder().encode(content);
  return { name, size: bytes.byteLength, type, bytes: async () => bytes };
}

const validFields = {
  title: "  Contrato ACME ",
  description: "Firmado",
  tags: ["#Legal", "legal", "2026"],
  metadata: [{ key: "cliente", value: "ACME" }],
};

let repo: InMemoryRepository;
let storage: InMemoryStorage;
let service: ReturnType<typeof createDocumentsService>;

beforeEach(() => {
  repo = new InMemoryRepository();
  storage = new InMemoryStorage();
  service = createDocumentsService(repo, storage);
});

async function uploadSample(name = "Contrato final.pdf", type = "application/pdf") {
  return service.upload({ file: fakeFile(name, "%PDF-1.7 contenido", type), fields: validFields });
}

function onlyRecord(): DocumentRecord {
  expect(repo.docs.size).toBe(1);
  return [...repo.docs.values()][0];
}

async function expectServiceError(promise: Promise<unknown>, status: number, message?: string | RegExp) {
  const error = await promise.then(
    () => {
      throw new Error("Se esperaba un ServiceError y la operación terminó bien.");
    },
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ServiceError);
  expect((error as ServiceError).status).toBe(status);
  if (message) expect((error as ServiceError).message).toMatch(message);
}

describe("buildS3Key", () => {
  it("genera documents/AAAA/MM/<id>-<nombre saneado> usando la fecha UTC", () => {
    const key = buildS3Key("../Informe café.pdf", new Date("2026-01-31T23:30:00.000Z"), "abc-123");
    expect(key).toBe("documents/2026/01/abc-123-Informe-cafe.pdf");
  });

  it("genera claves distintas para el mismo nombre de fichero", () => {
    const now = new Date();
    expect(buildS3Key("a.pdf", now)).not.toBe(buildS3Key("a.pdf", now));
  });
});

describe("upload", () => {
  it("guarda el fichero en el almacenamiento y los metadatos normalizados en el repositorio", async () => {
    const dto = await uploadSample();

    const record = onlyRecord();
    expect(record.s3Key).toMatch(/^documents\/\d{4}\/\d{2}\/[0-9a-f-]{36}-Contrato-final\.pdf$/);
    expect(storage.put).toHaveBeenCalledTimes(1);
    expect(storage.put).toHaveBeenCalledWith(record.s3Key, expect.any(Uint8Array), "application/pdf");
    expect(new TextDecoder().decode(storage.objects.get(record.s3Key)!.body)).toBe("%PDF-1.7 contenido");

    expect(dto).toMatchObject({
      id: record._id.toHexString(),
      title: "Contrato ACME",
      description: "Firmado",
      fileName: "Contrato final.pdf",
      contentType: "application/pdf",
      size: "%PDF-1.7 contenido".length,
      category: "pdf",
      tags: ["legal", "2026"],
      metadata: [{ key: "cliente", value: "ACME" }],
    });
    expect(dto.createdAt).toBe(dto.updatedAt);
    expect(dto).not.toHaveProperty("s3Key");
  });

  it("usa application/octet-stream si el navegador no envía tipo y deduce la categoría por la extensión", async () => {
    const dto = await uploadSample("datos.xlsx", "");
    expect(dto.contentType).toBe("application/octet-stream");
    expect(dto.category).toBe("spreadsheet");
    expect(storage.put).toHaveBeenCalledWith(expect.any(String), expect.any(Uint8Array), "application/octet-stream");
  });

  it.each([
    ["text/html<script>", "application/octet-stream"],
    ["texto plano", "application/octet-stream"],
    ["Image/PNG", "image/png"],
    ["application/vnd.ms-excel", "application/vnd.ms-excel"],
  ])("solo acepta el tipo declarado %p si tiene forma tipo/subtipo", async (declared, stored) => {
    const dto = await service.upload({ file: fakeFile("f.bin", "x", declared), fields: validFields });
    expect(dto.contentType).toBe(stored);
  });

  it.each([
    ["sin fichero", null, "Selecciona un fichero para subir."],
    ["fichero vacío", fakeFile("vacio.txt", ""), "El fichero está vacío."],
  ])("devuelve 400 si el fichero no es válido (%s) sin tocar el almacenamiento", async (_case, file, message) => {
    await expectServiceError(service.upload({ file, fields: validFields }), 400, message);
    expect(storage.put).not.toHaveBeenCalled();
    expect(repo.insert).not.toHaveBeenCalled();
  });

  it("devuelve 413 si el fichero supera el tamaño máximo, sin tocar el almacenamiento", async () => {
    const file = { ...fakeFile("enorme.iso", "x"), size: LIMITS.maxFileBytes + 1 };
    await expectServiceError(service.upload({ file, fields: validFields }), 413, /supera el tamaño máximo/);
    expect(storage.put).not.toHaveBeenCalled();
  });

  it("devuelve 400 si los campos no son válidos y no sube el fichero", async () => {
    await expectServiceError(
      service.upload({ file: fakeFile("a.txt", "hola"), fields: { ...validFields, title: "   " } }),
      400,
      "El título es obligatorio.",
    );
    expect(storage.put).not.toHaveBeenCalled();
    expect(repo.docs.size).toBe(0);
  });

  it("borra el fichero subido (rollback) si falla el guardado en el repositorio", async () => {
    const dbError = new Error("MongoDB caído");
    repo.insert.mockRejectedValueOnce(dbError);

    await expect(uploadSample()).rejects.toBe(dbError);

    const uploadedKey = storage.put.mock.calls[0][0];
    expect(storage.remove).toHaveBeenCalledWith(uploadedKey);
    expect(storage.objects.size).toBe(0);
    expect(repo.docs.size).toBe(0);
  });

  it("propaga el error original del repositorio aunque el rollback también falle", async () => {
    const dbError = new Error("MongoDB caído");
    repo.insert.mockRejectedValueOnce(dbError);
    storage.remove.mockRejectedValueOnce(new Error("S3 caído"));
    const log = jest.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(uploadSample()).rejects.toBe(dbError);
    // El objeto huérfano queda registrado para poder limpiarlo a mano.
    expect(log).toHaveBeenCalledWith(expect.stringContaining(storage.put.mock.calls[0][0]), expect.any(Error));
    log.mockRestore();
  });

  it("no guarda metadatos si falla la subida del fichero", async () => {
    storage.put.mockRejectedValueOnce(new Error("S3 caído"));

    await expect(uploadSample()).rejects.toThrow("S3 caído");
    expect(repo.insert).not.toHaveBeenCalled();
  });
});

describe("list, get y tags", () => {
  it("lista los documentos como DTO y pasa los filtros al repositorio", async () => {
    await uploadSample("a.pdf");
    await uploadSample("b.png", "image/png");
    const filters = { q: "acme", tags: ["legal"] };

    const list = await service.list(filters);

    expect(repo.list).toHaveBeenCalledWith(filters);
    expect(list.map((d) => d.fileName)).toEqual(["a.pdf", "b.png"]);
    list.forEach((d) => {
      expect(typeof d.id).toBe("string");
      expect(d).not.toHaveProperty("s3Key");
    });
  });

  it("devuelve el detalle de un documento existente", async () => {
    const created = await uploadSample();
    await expect(service.get(created.id)).resolves.toEqual(created);
  });

  it("devuelve 404 si el documento no existe", async () => {
    await expectServiceError(service.get(new ObjectId().toHexString()), 404, /no existe/);
  });

  it("devuelve el recuento de etiquetas del repositorio", async () => {
    await expect(service.tags()).resolves.toEqual([{ tag: "legal", count: 2 }]);
  });
});

describe("update", () => {
  it("actualiza los campos editables normalizados", async () => {
    const created = await uploadSample();

    const updated = await service.update(created.id, {
      title: " Nuevo título ",
      description: "",
      tags: ["Nueva"],
      metadata: [{ key: "estado", value: "firmado" }],
    });

    expect(repo.update).toHaveBeenCalledWith(created.id, {
      title: "Nuevo título",
      description: "",
      tags: ["nueva"],
      metadata: [{ key: "estado", value: "firmado" }],
    });
    expect(updated).toMatchObject({ id: created.id, title: "Nuevo título", tags: ["nueva"], fileName: created.fileName });
  });

  it("devuelve 400 con datos no válidos sin llamar al repositorio", async () => {
    const created = await uploadSample();
    await expectServiceError(service.update(created.id, { title: "" }), 400, "El título es obligatorio.");
    await expectServiceError(service.update(created.id, null), 400);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it("devuelve 404 si el documento no existe", async () => {
    await expectServiceError(service.update(new ObjectId().toHexString(), { title: "Algo" }), 404);
  });
});

describe("remove", () => {
  it("borra el fichero del almacenamiento con su s3Key y después los metadatos", async () => {
    const created = await uploadSample();
    const { s3Key } = onlyRecord();

    await service.remove(created.id);

    expect(storage.remove).toHaveBeenCalledWith(s3Key);
    expect(repo.remove).toHaveBeenCalledWith(created.id);
    expect(storage.remove.mock.invocationCallOrder[0]).toBeLessThan(repo.remove.mock.invocationCallOrder[0]);
    expect(storage.objects.size).toBe(0);
    expect(repo.docs.size).toBe(0);
  });

  it("conserva los metadatos si falla el borrado del fichero, para poder reintentar", async () => {
    const created = await uploadSample();
    storage.remove.mockRejectedValueOnce(new Error("S3 caído"));

    await expect(service.remove(created.id)).rejects.toThrow("S3 caído");
    expect(repo.remove).not.toHaveBeenCalled();
    expect(repo.docs.size).toBe(1);
  });

  it("devuelve 404 si el documento no existe y no toca el almacenamiento", async () => {
    await expectServiceError(service.remove(new ObjectId().toHexString()), 404);
    expect(storage.remove).not.toHaveBeenCalled();
  });
});

describe("download", () => {
  it("devuelve el DTO, el contenido y su tamaño", async () => {
    const created = await uploadSample("notas.txt", "text/plain");

    const result = await service.download(created.id);

    expect(result.doc).toEqual(created);
    expect(result.contentLength).toBe("%PDF-1.7 contenido".length);
    await expect(new Response(result.stream).text()).resolves.toBe("%PDF-1.7 contenido");
  });

  it("devuelve 404 si el objeto ya no está en el almacenamiento", async () => {
    const created = await uploadSample();
    storage.objects.clear();

    await expectServiceError(service.download(created.id), 404, "El fichero ya no está disponible en el almacenamiento.");
  });

  it("devuelve 404 si el documento no existe", async () => {
    await expectServiceError(service.download(new ObjectId().toHexString()), 404);
    expect(storage.get).not.toHaveBeenCalled();
  });
});
