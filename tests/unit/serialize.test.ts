import { ObjectId } from "mongodb";
import { toDTO } from "@/lib/serialize";
import type { DocumentRecord } from "@/lib/types";

describe("toDTO", () => {
  it("convierte el _id en string, las fechas a ISO y oculta la clave de S3", () => {
    const _id = new ObjectId();
    const record: DocumentRecord = {
      _id,
      title: "Contrato",
      description: "desc",
      fileName: "contrato.pdf",
      contentType: "application/pdf",
      size: 1234,
      category: "pdf",
      s3Key: "documents/2026/03/uuid-contrato.pdf",
      tags: ["legal"],
      metadata: [{ key: "cliente", value: "ACME" }],
      createdAt: new Date("2026-03-01T10:00:00.000Z"),
      updatedAt: new Date("2026-03-02T11:30:00.000Z"),
    };

    const dto = toDTO(record);

    expect(dto).toEqual({
      id: _id.toHexString(),
      title: "Contrato",
      description: "desc",
      fileName: "contrato.pdf",
      contentType: "application/pdf",
      size: 1234,
      category: "pdf",
      tags: ["legal"],
      metadata: [{ key: "cliente", value: "ACME" }],
      createdAt: "2026-03-01T10:00:00.000Z",
      updatedAt: "2026-03-02T11:30:00.000Z",
    });
    expect(dto).not.toHaveProperty("s3Key");
    expect(dto).not.toHaveProperty("_id");
  });
});
