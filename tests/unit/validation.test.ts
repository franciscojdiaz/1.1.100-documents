import { categorize, fileExtension, isSafeInlineType } from "@/lib/categories";
import { escapeRegex } from "@/lib/document-query";
import { formatBytes } from "@/lib/format";
import { contentDisposition } from "@/lib/http";
import {
  LIMITS,
  normalizeMetadata,
  normalizeTags,
  sanitizeFileName,
  validateDocumentInput,
  validateFile,
} from "@/lib/validation";

describe("normalizeTags", () => {
  it("pasa a minúsculas, recorta, quita '#' inicial, cambia espacios por guiones y elimina duplicados", () => {
    const tags = normalizeTags(["  Contrato ", "#urgente", "##2026", "Cliente  ACME", "contrato", "URGENTE"]);
    expect(tags).toEqual(["contrato", "urgente", "2026", "cliente-acme"]);
  });

  it("descarta valores vacíos y los que no son texto", () => {
    expect(normalizeTags(["", "   ", "#", 5, null, undefined, { tag: "x" }, "ok"])).toEqual(["ok"]);
  });

  it("devuelve una lista vacía si la entrada no es un array", () => {
    expect(normalizeTags("contrato")).toEqual([]);
    expect(normalizeTags(undefined)).toEqual([]);
    expect(normalizeTags({ 0: "a" })).toEqual([]);
  });
});

describe("normalizeMetadata", () => {
  it("recorta claves y valores y descarta filas sin clave", () => {
    const result = normalizeMetadata([
      { key: " Autor ", value: "  Ana García " },
      { key: "", value: "huérfano" },
      { key: "   ", value: "huérfano" },
      { value: "sin clave" },
    ]);
    expect(result).toEqual([{ key: "Autor", value: "Ana García" }]);
  });

  it("fusiona claves repetidas sin distinguir mayúsculas: gana la última", () => {
    const result = normalizeMetadata([
      { key: "Autor", value: "Ana" },
      { key: "cliente", value: "ACME" },
      { key: "autor", value: "Luis" },
    ]);
    expect(result).toEqual([
      { key: "autor", value: "Luis" },
      { key: "cliente", value: "ACME" },
    ]);
  });

  it("convierte valores no textuales a texto y los ausentes a cadena vacía", () => {
    expect(normalizeMetadata([{ key: "año", value: 2026 }, { key: "firmado", value: true }, { key: "notas" }])).toEqual([
      { key: "año", value: "2026" },
      { key: "firmado", value: "true" },
      { key: "notas", value: "" },
    ]);
  });

  it("ignora elementos que no son objetos y entradas que no son arrays", () => {
    expect(normalizeMetadata([null, "autor=Ana", 3, { key: "ok", value: "sí" }])).toEqual([{ key: "ok", value: "sí" }]);
    expect(normalizeMetadata({ key: "autor", value: "Ana" })).toEqual([]);
  });
});

describe("validateDocumentInput", () => {
  const valid = { title: "Contrato", description: "", tags: [], metadata: [] };

  it("devuelve los campos normalizados cuando la entrada es válida", () => {
    const result = validateDocumentInput({
      title: "  Contrato ACME  ",
      description: "  Firmado en marzo ",
      tags: ["#Legal", "legal", "2026"],
      metadata: [{ key: " cliente ", value: " ACME " }, { key: "", value: "x" }],
      extra: "se ignora",
    });
    expect(result).toEqual({
      ok: true,
      value: {
        title: "Contrato ACME",
        description: "Firmado en marzo",
        tags: ["legal", "2026"],
        metadata: [{ key: "cliente", value: "ACME" }],
      },
    });
  });

  it("acepta la ausencia de descripción, etiquetas y metadatos", () => {
    expect(validateDocumentInput({ title: "Solo título" })).toEqual({
      ok: true,
      value: { title: "Solo título", description: "", tags: [], metadata: [] },
    });
  });

  it.each([null, undefined, "texto", 42])("rechaza un cuerpo que no es un objeto (%p)", (raw) => {
    expect(validateDocumentInput(raw)).toEqual({ ok: false, error: "El cuerpo de la petición no es válido." });
  });

  it.each([undefined, "", "    ", 123])("exige un título (%p)", (title) => {
    expect(validateDocumentInput({ ...valid, title })).toEqual({ ok: false, error: "El título es obligatorio." });
  });

  it("acepta un título en el límite y rechaza uno que lo supera", () => {
    expect(validateDocumentInput({ ...valid, title: "a".repeat(LIMITS.titleMax) }).ok).toBe(true);
    const result = validateDocumentInput({ ...valid, title: "a".repeat(LIMITS.titleMax + 1) });
    expect(result).toEqual({ ok: false, error: `El título no puede superar ${LIMITS.titleMax} caracteres.` });
  });

  it("rechaza una descripción demasiado larga", () => {
    const result = validateDocumentInput({ ...valid, description: "a".repeat(LIMITS.descriptionMax + 1) });
    expect(result.ok).toBe(false);
  });

  it("rechaza más etiquetas de las permitidas (contando tras eliminar duplicados)", () => {
    const many = Array.from({ length: LIMITS.tagsMax + 1 }, (_, i) => `t${i}`);
    expect(validateDocumentInput({ ...valid, tags: many })).toEqual({
      ok: false,
      error: `Máximo ${LIMITS.tagsMax} etiquetas por documento.`,
    });
    const duplicated = [...Array.from({ length: LIMITS.tagsMax }, (_, i) => `t${i}`), "T0", "#t1"];
    expect(validateDocumentInput({ ...valid, tags: duplicated }).ok).toBe(true);
  });

  it("rechaza una etiqueta demasiado larga", () => {
    const longTag = "x".repeat(LIMITS.tagMax + 1);
    expect(validateDocumentInput({ ...valid, tags: [longTag] })).toEqual({
      ok: false,
      error: `La etiqueta "${longTag}" supera ${LIMITS.tagMax} caracteres.`,
    });
  });

  it("rechaza demasiados metadatos, claves largas y valores largos", () => {
    const many = Array.from({ length: LIMITS.metadataMax + 1 }, (_, i) => ({ key: `k${i}`, value: "v" }));
    expect(validateDocumentInput({ ...valid, metadata: many }).ok).toBe(false);

    const longKey = validateDocumentInput({ ...valid, metadata: [{ key: "k".repeat(LIMITS.metadataKeyMax + 1), value: "v" }] });
    expect(longKey.ok).toBe(false);

    const longValue = validateDocumentInput({ ...valid, metadata: [{ key: "autor", value: "v".repeat(LIMITS.metadataValueMax + 1) }] });
    expect(longValue).toEqual({ ok: false, error: `El valor de "autor" supera ${LIMITS.metadataValueMax} caracteres.` });
  });
});

describe("validateFile", () => {
  it("acepta un fichero con nombre y tamaño dentro del límite", () => {
    expect(validateFile({ name: "a.pdf", size: 1 })).toEqual({ ok: true, value: true });
    expect(validateFile({ name: "a.pdf", size: LIMITS.maxFileBytes })).toEqual({ ok: true, value: true });
  });

  it("rechaza la ausencia de fichero o de nombre", () => {
    expect(validateFile(null)).toEqual({ ok: false, error: "Selecciona un fichero para subir." });
    expect(validateFile({ name: "", size: 10 })).toEqual({ ok: false, error: "Selecciona un fichero para subir." });
  });

  it("rechaza un fichero vacío", () => {
    expect(validateFile({ name: "vacio.txt", size: 0 })).toEqual({ ok: false, error: "El fichero está vacío." });
  });

  it("rechaza un fichero que supera el tamaño máximo", () => {
    expect(validateFile({ name: "grande.iso", size: LIMITS.maxFileBytes + 1 })).toEqual({
      ok: false,
      error: "El fichero supera el tamaño máximo de 100 MB.",
    });
  });
});

describe("sanitizeFileName", () => {
  it("elimina rutas (de Unix y de Windows) para evitar path traversal", () => {
    expect(sanitizeFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFileName("C:\\Users\\ana\\informe.pdf")).toBe("informe.pdf");
  });

  it("quita acentos y sustituye caracteres problemáticos por guiones", () => {
    expect(sanitizeFileName("Año café.txt")).toBe("Ano-cafe.txt");
    expect(sanitizeFileName("Informe final (v2).pdf")).toBe("Informe-final-v2-.pdf");
    expect(sanitizeFileName("a   b???c.doc")).toBe("a-b-c.doc");
  });

  it("no deja puntos ni guiones al principio", () => {
    expect(sanitizeFileName(".env")).toBe("env");
    expect(sanitizeFileName("--¿hola?")).toBe("hola");
  });

  it("usa un nombre por defecto si no queda nada utilizable", () => {
    expect(sanitizeFileName("")).toBe("fichero");
    expect(sanitizeFileName("....")).toBe("fichero");
    expect(sanitizeFileName("日本語")).toBe("fichero");
  });

  it("limita la longitud a 120 caracteres conservando la extensión", () => {
    const result = sanitizeFileName(`${"a".repeat(300)}.pdf`);
    expect(result).toHaveLength(120);
    expect(result.endsWith(".pdf")).toBe(true);
  });
});

describe("fileExtension", () => {
  it.each([
    ["informe.PDF", "pdf"],
    ["copia.tar.gz", "gz"],
    ["foto.jpeg", "jpeg"],
    ["sin-extension", ""],
    ["raro.abcdefghi", ""],
    ["acaba-en-punto.", ""],
  ])("%s → '%s'", (name, ext) => {
    expect(fileExtension(name)).toBe(ext);
  });
});

describe("categorize", () => {
  it.each([
    ["application/pdf", "x.bin", "pdf"],
    ["APPLICATION/PDF", "x", "pdf"],
    ["image/png", "foto.png", "image"],
    ["video/mp4", "clip.mp4", "video"],
    ["audio/mpeg", "tema.mp3", "audio"],
    ["application/octet-stream", "datos.xlsx", "spreadsheet"],
    ["text/csv", "datos.csv", "spreadsheet"],
    ["", "notas.md", "text"],
    ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "carta.docx", "text"],
    ["application/octet-stream", "slides.pptx", "presentation"],
    ["application/zip", "copia.zip", "archive"],
    ["text/html", "index.html", "text"],
    ["application/octet-stream", "binario", "other"],
  ])("(%s, %s) → %s", (type, name, category) => {
    expect(categorize(type, name)).toBe(category);
  });
});

describe("formatBytes", () => {
  it.each([
    [0, "0 B"],
    [1023, "1023 B"],
    [1024, "1 KB"],
    [1536, "1,5 KB"],
    [10 * 1024 + 300, "10 KB"],
    [100 * 1024 * 1024, "100 MB"],
    [3.25 * 1024 ** 3, "3,3 GB"],
    [1024 ** 5, "1024 TB"],
  ])("%d → %s", (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text);
  });

  it("devuelve una raya para valores no válidos", () => {
    expect(formatBytes(-1)).toBe("—");
    expect(formatBytes(Number.NaN)).toBe("—");
    expect(formatBytes(Number.POSITIVE_INFINITY)).toBe("—");
  });
});

describe("escapeRegex", () => {
  it("escapa los caracteres especiales para que coincidan literalmente", () => {
    const special = "a.b*c+d?(e)[f]{g}|h^i$j\\k";
    const regex = new RegExp(`^${escapeRegex(special)}$`);
    expect(regex.test(special)).toBe(true);
    expect(new RegExp(escapeRegex("a.b")).test("axb")).toBe(false);
  });

  it("deja intacto el texto normal", () => {
    expect(escapeRegex("contrato 2026")).toBe("contrato 2026");
  });
});

describe("contentDisposition", () => {
  it("genera una descarga como adjunto por defecto", () => {
    expect(contentDisposition("informe.pdf")).toBe(`attachment; filename="informe.pdf"; filename*=UTF-8''informe.pdf`);
  });

  it("permite la visualización en línea", () => {
    expect(contentDisposition("foto.png", true)).toMatch(/^inline; /);
  });

  it("codifica nombres no ASCII (RFC 5987) con un nombre alternativo ASCII", () => {
    expect(contentDisposition("Año 2026.pdf")).toBe(
      `attachment; filename="A_o 2026.pdf"; filename*=UTF-8''A%C3%B1o%202026.pdf`,
    );
  });

  it("neutraliza comillas, barras invertidas y saltos de línea (inyección de cabeceras)", () => {
    const header = contentDisposition('a"b\\c\r\nSet-Cookie: x.pdf');
    expect(header).not.toMatch(/[\r\n]/);
    expect(header).toContain('filename="a_b_c__Set-Cookie: x.pdf"');
  });
});

describe("isSafeInlineType", () => {
  it.each(["application/pdf", "text/plain", "text/plain; charset=utf-8", "image/png", "IMAGE/JPEG", "video/mp4", "audio/ogg"])(
    "permite mostrar %s en el navegador",
    (type) => {
      expect(isSafeInlineType(type)).toBe(true);
    },
  );

  it.each(["image/svg+xml", "IMAGE/SVG+XML", "text/html", "application/xhtml+xml", "application/xml", "application/javascript", ""])(
    "obliga a descargar %p (podría ejecutar scripts o no es seguro)",
    (type) => {
      expect(isSafeInlineType(type)).toBe(false);
    },
  );
});
