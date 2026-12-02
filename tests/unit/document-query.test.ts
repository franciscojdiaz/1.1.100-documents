import { buildFilter, parseFilters } from "@/lib/document-query";

describe("parseFilters", () => {
  it("devuelve filtros vacíos si no hay parámetros", () => {
    expect(parseFilters(new URLSearchParams())).toEqual({ q: undefined, tags: undefined, category: undefined });
  });

  it("lee el texto, las etiquetas y la categoría", () => {
    const params = new URLSearchParams("q=%20contrato%20acme%20&tag=Legal&tag=2026&category=pdf");
    expect(parseFilters(params)).toEqual({ q: "contrato acme", tags: ["legal", "2026"], category: "pdf" });
  });

  it("normaliza las etiquetas: minúsculas, sin vacías y sin duplicados", () => {
    const params = new URLSearchParams("tag=A&tag=a&tag=%20b%20&tag=&tag=%20");
    expect(parseFilters(params).tags).toEqual(["a", "b"]);
  });

  it("ignora un texto formado solo por espacios", () => {
    expect(parseFilters(new URLSearchParams("q=%20%20%20")).q).toBeUndefined();
  });

  it("ignora categorías desconocidas", () => {
    expect(parseFilters(new URLSearchParams("category=exe")).category).toBeUndefined();
    expect(parseFilters(new URLSearchParams("category=PDF")).category).toBeUndefined();
  });

  it.each(["pdf", "image", "video", "audio", "text", "spreadsheet", "presentation", "archive", "other"])(
    "acepta la categoría %s",
    (category) => {
      expect(parseFilters(new URLSearchParams({ category })).category).toBe(category);
    },
  );
});

describe("buildFilter", () => {
  function textClause(q: string) {
    const filter = buildFilter({ q }) as { $and: Array<{ $or: Array<Record<string, RegExp>> }> };
    return filter.$and[0].$or;
  }

  it("devuelve un filtro vacío (todos los documentos) sin criterios", () => {
    expect(buildFilter({})).toEqual({});
    expect(buildFilter({ q: "   ", tags: [] })).toEqual({});
  });

  it("busca el texto en título, descripción, nombre de fichero, etiquetas y metadatos", () => {
    const fields = textClause("acme").map((clause) => Object.keys(clause)[0]);
    expect(fields).toEqual(["title", "description", "fileName", "tags", "metadata.key", "metadata.value"]);
  });

  it("la búsqueda de texto no distingue mayúsculas y encuentra subcadenas", () => {
    const regex = textClause("Acme")[0].title;
    expect(regex.test("Contrato ACME 2026")).toBe(true);
    expect(regex.test("otro cliente")).toBe(false);
  });

  it("trata los caracteres especiales del texto de forma literal (sin inyección de regex)", () => {
    const regex = textClause("v1.0 (final)")[0].title;
    expect(regex.test("Informe v1.0 (final)")).toBe(true);
    expect(regex.test("Informe v100 final")).toBe(false);
    expect(() => buildFilter({ q: "[(*" })).not.toThrow();
  });

  it("exige todas las etiquetas pedidas", () => {
    expect(buildFilter({ tags: ["legal", "2026"] })).toEqual({ $and: [{ tags: { $all: ["legal", "2026"] } }] });
  });

  it("filtra por categoría", () => {
    expect(buildFilter({ category: "image" })).toEqual({ $and: [{ category: "image" }] });
  });

  it("combina todos los criterios con $and", () => {
    const filter = buildFilter({ q: "acme", tags: ["legal"], category: "pdf" }) as { $and: unknown[] };
    expect(filter.$and).toHaveLength(3);
    expect(filter.$and[1]).toEqual({ tags: { $all: ["legal"] } });
    expect(filter.$and[2]).toEqual({ category: "pdf" });
  });
});

describe("parseFilters — normalización de etiquetas", () => {
  it("normaliza las etiquetas igual que al guardarlas ('#', mayúsculas, espacios)", () => {
    const params = new URLSearchParams([
      ["tag", "#Mi Etiqueta"],
      ["tag", "mi-etiqueta"],
      ["tag", "  URGENTE "],
    ]);
    expect(parseFilters(params).tags).toEqual(["mi-etiqueta", "urgente"]);
  });
});
