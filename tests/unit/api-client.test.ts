import { apiClient, filtersToQuery } from "@/lib/api-client";
import { parseFilters } from "@/lib/document-query";
import type { DocumentFilters } from "@/lib/types";

describe("filtersToQuery", () => {
  it("devuelve una cadena vacía sin filtros", () => {
    expect(filtersToQuery({})).toBe("");
    expect(filtersToQuery({ q: "   ", tags: [] })).toBe("");
  });

  it("incluye el texto recortado y codificado", () => {
    expect(filtersToQuery({ q: "  contrato acme & co " })).toBe("?q=contrato+acme+%26+co");
  });

  it("repite el parámetro tag por cada etiqueta", () => {
    expect(filtersToQuery({ tags: ["legal", "2026"] })).toBe("?tag=legal&tag=2026");
  });

  it("combina texto, etiquetas y categoría", () => {
    expect(filtersToQuery({ q: "acme", tags: ["legal"], category: "pdf" })).toBe("?q=acme&tag=legal&category=pdf");
  });

  it("produce una query que el servidor interpreta igual (ida y vuelta con parseFilters)", () => {
    const filters: DocumentFilters = { q: "año 2026 #1", tags: ["cliente-acme", "legal"], category: "spreadsheet" };
    const query = filtersToQuery(filters);
    expect(parseFilters(new URLSearchParams(query.slice(1)))).toEqual(filters);
  });
});

describe("apiClient.downloadUrl", () => {
  it("apunta a la ruta de descarga, con vista previa opcional", () => {
    expect(apiClient.downloadUrl("abc")).toBe("/api/documents/abc/download");
    expect(apiClient.downloadUrl("abc", true)).toBe("/api/documents/abc/download?inline=1");
  });
});
