import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { CreatedDocuments, uniqueSuffix } from "./helpers";

const created = new CreatedDocuments();

test.afterEach(async ({ request }) => {
  await created.cleanup(request);
});

test("flujo completo: subir, buscar, filtrar, ver, editar, descargar y eliminar", async ({ page, request }) => {
  const suffix = uniqueSuffix();
  const title = `E2E Contrato ${suffix}`;
  const editedTitle = `E2E Contrato firmado ${suffix}`;
  const tag = `e2e-${suffix}`;
  const metaValue = `proyecto-${suffix}`;
  const fileName = `contrato-${suffix}.txt`;
  const content = `Contenido del contrato ${suffix}\n`;

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Subir un documento" })).toBeVisible();

  // --- Subir con etiquetas y un metadato ---
  await page.locator("#file").setInputFiles({ name: fileName, mimeType: "text/plain", buffer: Buffer.from(content) });
  await expect(page.locator("#title")).toHaveValue(`contrato ${suffix.replace(/-/g, " ")}`); // título propuesto a partir del nombre (guiones → espacios)
  await page.locator("#title").fill(title);
  await page.locator("#description").fill("Documento creado por los tests e2e");

  const tagsInput = page.getByLabel("Etiquetas", { exact: true });
  await tagsInput.fill(tag);
  await tagsInput.press("Enter");
  await tagsInput.fill("E2E Prueba");
  await tagsInput.press("Enter");
  await expect(page.getByRole("button", { name: `Quitar la etiqueta ${tag}` })).toBeVisible();
  await expect(page.getByRole("button", { name: "Quitar la etiqueta e2e-prueba" })).toBeVisible();

  await page.getByRole("button", { name: "Añadir metadato" }).click();
  await page.getByLabel("Clave del metadato 1").fill("proyecto");
  await page.getByLabel("Valor del metadato 1").fill(metaValue);

  const uploadResponse = page.waitForResponse((r) => r.url().endsWith("/api/documents") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Subir documento" }).click();
  const uploaded = await uploadResponse;
  expect(uploaded.status()).toBe(201);
  const doc = (await uploaded.json()) as { id: string; tags: string[]; metadata: unknown };
  created.add(doc.id);
  expect(doc.tags).toEqual([tag, "e2e-prueba"]);
  expect(doc.metadata).toEqual([{ key: "proyecto", value: metaValue }]);

  await expect(page.getByRole("status").filter({ hasText: `«${title}» se ha subido.` })).toBeVisible();
  // El formulario se vacía tras la subida.
  await expect(page.locator("#title")).toHaveValue("");

  // Tras subir se abre el detalle del documento nuevo; se cierra para volver a la lista.
  const drawer = page.getByRole("dialog");
  await expect(drawer.getByRole("heading", { name: title })).toBeVisible();
  await drawer.getByRole("button", { name: "Cerrar detalle" }).click();
  await expect(drawer).toBeHidden();

  const row = page.getByRole("listitem").getByRole("button", { name: new RegExp(title) });
  await expect(row).toBeVisible();

  // --- Buscar por el valor del metadato ---
  const search = page.getByRole("searchbox", { name: "Buscar documentos" });
  await search.fill(metaValue);
  await expect(page.getByText("1 documento", { exact: true })).toBeVisible();
  await expect(row).toBeVisible();

  await search.fill(`no-existe-${suffix}`);
  await expect(page.getByText("Ningún documento coincide")).toBeVisible();
  await search.fill("");
  await expect(row).toBeVisible();

  // --- Filtrar por etiqueta ---
  const tagChip = page
    .getByRole("group", { name: "Filtrar por etiqueta" })
    .getByRole("button", { name: new RegExp(`^#${tag}\\b`) });
  await expect(tagChip).toHaveAttribute("aria-pressed", "false");
  await tagChip.click();
  await expect(tagChip).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("1 documento", { exact: true })).toBeVisible();
  await expect(row).toBeVisible();

  // --- Abrir el detalle ---
  await row.click();
  await expect(drawer.getByRole("heading", { name: title })).toBeVisible();
  await expect(drawer.getByText(fileName).first()).toBeVisible();
  await expect(drawer.getByRole("listitem").filter({ hasText: `#${tag}` })).toBeVisible();
  await expect(drawer.getByRole("definition").filter({ hasText: metaValue })).toBeVisible();

  // --- Editar el título ---
  await drawer.getByRole("button", { name: "Editar" }).click();
  await drawer.getByLabel("Título").fill(editedTitle);
  const patchResponse = page.waitForResponse((r) => r.url().endsWith(`/api/documents/${doc.id}`) && r.request().method() === "PATCH");
  await drawer.getByRole("button", { name: "Guardar cambios" }).click();
  expect((await patchResponse).status()).toBe(200);
  await expect(page.getByRole("status").filter({ hasText: "Cambios guardados." })).toBeVisible();
  await expect(drawer.getByRole("heading", { name: editedTitle })).toBeVisible();
  // Las etiquetas y metadatos se conservan al editar solo el título.
  await expect(drawer.getByRole("definition").filter({ hasText: metaValue })).toBeVisible();

  const persisted = await request.get(`/api/documents/${doc.id}`);
  expect(persisted.status()).toBe(200);
  expect(await persisted.json()).toMatchObject({ title: editedTitle, tags: [tag, "e2e-prueba"] });

  // --- Descargar ---
  const downloadEvent = page.waitForEvent("download");
  await drawer.getByRole("link", { name: "Descargar" }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe(fileName);
  expect(await readFile(await download.path(), "utf8")).toBe(content);

  const raw = await request.get(`/api/documents/${doc.id}/download`);
  expect(raw.status()).toBe(200);
  expect(raw.headers()["content-type"]).toContain("text/plain");
  expect(raw.headers()["content-disposition"]).toMatch(/^attachment; /);
  expect(raw.headers()["x-content-type-options"]).toBe("nosniff");
  expect(await raw.text()).toBe(content);

  // --- Eliminar ---
  await drawer.getByRole("button", { name: "Eliminar", exact: true }).click();
  await expect(drawer.getByRole("alertdialog")).toBeVisible();
  const deleteResponse = page.waitForResponse((r) => r.url().endsWith(`/api/documents/${doc.id}`) && r.request().method() === "DELETE");
  await drawer.getByRole("button", { name: "Eliminar definitivamente" }).click();
  expect((await deleteResponse).status()).toBe(204);
  created.forget(doc.id);

  await expect(page.getByRole("status").filter({ hasText: `«${editedTitle}» se ha eliminado.` })).toBeVisible();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole("listitem").getByRole("button", { name: new RegExp(editedTitle) })).toHaveCount(0);

  expect((await request.get(`/api/documents/${doc.id}`)).status()).toBe(404);
  expect((await request.get(`/api/documents/${doc.id}/download`)).status()).toBe(404);
});

test("muestra los errores de validación del formulario sin llamar a la API", async ({ page }) => {
  let posted = false;
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/api/documents")) posted = true;
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Subir documento" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Selecciona un fichero para subir." })).toBeVisible();

  await page.locator("#file").setInputFiles({ name: "vacio.txt", mimeType: "text/plain", buffer: Buffer.alloc(0) });
  await expect(page.getByRole("alert").filter({ hasText: "El fichero está vacío." })).toBeVisible();

  await page.locator("#file").setInputFiles({ name: "nota.txt", mimeType: "text/plain", buffer: Buffer.from("hola") });
  await page.locator("#title").fill("   ");
  await page.getByRole("button", { name: "Subir documento" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "El título es obligatorio." })).toBeVisible();

  expect(posted).toBe(false);
});
