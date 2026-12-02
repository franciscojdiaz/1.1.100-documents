import { expect, test } from "@playwright/test";
import { CreatedDocuments, uniqueSuffix, uploadViaApi } from "./helpers";

const created = new CreatedDocuments();

test.afterEach(async ({ request }) => {
  await created.cleanup(request);
});

test.describe("API /api/documents", () => {
  test("crea un documento (201) y lo devuelve en el listado, la búsqueda y las etiquetas", async ({ request }) => {
    const suffix = uniqueSuffix();
    const tag = `api-${suffix}`;
    const res = await uploadViaApi(request, {
      name: `informe-${suffix}.pdf`,
      mimeType: "application/pdf",
      content: "%PDF-1.4 prueba",
      title: `API Informe ${suffix}`,
      tags: [tag, "#API-E2E"],
    });
    expect(res.status()).toBe(201);
    const doc = await res.json();
    created.add(doc.id);
    expect(doc).toMatchObject({ title: `API Informe ${suffix}`, category: "pdf", tags: [tag, "api-e2e"] });
    expect(typeof doc.id).toBe("string");
    expect(doc).not.toHaveProperty("s3Key");

    const byText = await (await request.get(`/api/documents?q=${encodeURIComponent(suffix)}`)).json();
    expect(byText.map((d: { id: string }) => d.id)).toEqual([doc.id]);

    const byTag = await (await request.get(`/api/documents?tag=${tag}&category=pdf`)).json();
    expect(byTag.map((d: { id: string }) => d.id)).toEqual([doc.id]);

    const byOtherCategory = await (await request.get(`/api/documents?tag=${tag}&category=image`)).json();
    expect(byOtherCategory).toEqual([]);

    const tags = await (await request.get("/api/tags")).json();
    expect(tags).toContainEqual({ tag, count: 1 });
  });

  test("rechaza una subida sin fichero (400)", async ({ request }) => {
    const res = await request.post("/api/documents", { multipart: { title: "Sin fichero" } });
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ error: "Selecciona un fichero para subir." });
  });

  test("rechaza una subida que no es multipart (400)", async ({ request }) => {
    const res = await request.post("/api/documents", { data: { title: "json" } });
    expect(res.status()).toBe(400);
  });

  test("rechaza etiquetas o metadatos que no son JSON válido (400)", async ({ request }) => {
    const res = await request.post("/api/documents", {
      multipart: {
        file: { name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("hola") },
        title: "JSON roto",
        tags: "[no-es-json",
      },
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toMatch(/JSON válido/);
  });

  test("devuelve 404 para ids inexistentes o con formato inválido", async ({ request }) => {
    for (const id of ["000000000000000000000000", "no-es-un-id"]) {
      expect((await request.get(`/api/documents/${id}`)).status()).toBe(404);
      expect((await request.patch(`/api/documents/${id}`, { data: { title: "x" } })).status()).toBe(404);
      expect((await request.delete(`/api/documents/${id}`)).status()).toBe(404);
      expect((await request.get(`/api/documents/${id}/download`)).status()).toBe(404);
    }
  });

  test("PATCH valida los datos (400) y actualiza los campos (200)", async ({ request }) => {
    const suffix = uniqueSuffix();
    const res = await uploadViaApi(request, { name: "nota.txt", mimeType: "text/plain", content: "hola", title: `API Nota ${suffix}` });
    const { id } = await res.json();
    created.add(id);

    const empty = await request.patch(`/api/documents/${id}`, { data: { title: "  " } });
    expect(empty.status()).toBe(400);

    const notJson = await request.patch(`/api/documents/${id}`, {
      headers: { "Content-Type": "application/json" },
      data: "{roto",
    });
    expect(notJson.status()).toBe(400);

    const ok = await request.patch(`/api/documents/${id}`, {
      data: { title: `API Nota editada ${suffix}`, tags: ["Uno"], metadata: [{ key: "autor", value: "Ana" }] },
    });
    expect(ok.status()).toBe(200);
    expect(await ok.json()).toMatchObject({
      id,
      title: `API Nota editada ${suffix}`,
      tags: ["uno"],
      metadata: [{ key: "autor", value: "Ana" }],
    });
  });

  test("la vista previa solo se sirve inline para tipos seguros", async ({ request }) => {
    const suffix = uniqueSuffix();
    const html = await uploadViaApi(request, {
      name: "pagina.html",
      mimeType: "text/html",
      content: "<script>alert(1)</script>",
      title: `API HTML ${suffix}`,
    });
    const png = await uploadViaApi(request, { name: "foto.png", mimeType: "image/png", content: "png", title: `API PNG ${suffix}` });
    const htmlId = (await html.json()).id;
    const pngId = (await png.json()).id;
    created.add(htmlId);
    created.add(pngId);

    const htmlInline = await request.get(`/api/documents/${htmlId}/download?inline=1`);
    expect(htmlInline.headers()["content-disposition"]).toMatch(/^attachment; /);
    expect(htmlInline.headers()["content-security-policy"]).toContain("sandbox");

    const pngInline = await request.get(`/api/documents/${pngId}/download?inline=1`);
    expect(pngInline.headers()["content-disposition"]).toMatch(/^inline; /);
  });
});
