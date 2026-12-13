import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LocalEvento, urlGoogleMaps } from "./local-evento";

describe("urlGoogleMaps", () => {
  it("monta a URL universal do Google Maps codificando o endereço", () => {
    expect(urlGoogleMaps("Av. Paulista, 1000 — São Paulo/SP")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Av.%20Paulista%2C%201000%20%E2%80%94%20S%C3%A3o%20Paulo%2FSP",
    );
  });
});

describe("LocalEvento", () => {
  it("renderiza LINK válido como âncora externa com noopener noreferrer", () => {
    const html = renderToStaticMarkup(
      <LocalEvento local="https://banca.org.br/inscricao" localTipo="LINK" truncar />,
    );
    expect(html).toContain('href="https://banca.org.br/inscricao"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('title="https://banca.org.br/inscricao"');
    expect(html).toContain('class="truncate"');
  });

  it("neutraliza URL não-http em LINK por defesa em profundidade", () => {
    const html = renderToStaticMarkup(<LocalEvento local="javascript:alert(1)" localTipo="LINK" />);
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("href=");
    expect(html).toContain("javascript:alert(1)");
  });

  it("renderiza ENDERECO com texto e atalho acessível para o Google Maps", () => {
    const endereco = "Escola Estadual X — sala 12";
    const html = renderToStaticMarkup(
      <LocalEvento local={endereco} localTipo="ENDERECO" truncar />,
    );
    expect(html).toContain(`title="${endereco}"`);
    expect(html).toContain("truncate");
    expect(html).toContain(`href="${urlGoogleMaps(endereco).replaceAll("&", "&amp;")}"`);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain(`aria-label="Abrir ${endereco} no Google Maps (nova aba)"`);
    expect(html).toContain("Abrir no Google Maps");
    expect(html).toContain("focus-visible:outline-2");
    expect(html).toContain("max-md:min-h-11");
  });

  it("não aplica heurísticas: ENDERECO explícito sempre ganha Maps mesmo com texto curto", () => {
    const html = renderToStaticMarkup(<LocalEvento local="Online" localTipo="ENDERECO" />);
    expect(html).toContain("Abrir no Google Maps");
  });

  it("mantém dados legados (localTipo null) como texto puro, sem link nem Google Maps", () => {
    for (const valor of ["https://banca.org.br", "Rua das Flores, 123", "Online"]) {
      const html = renderToStaticMarkup(<LocalEvento local={valor} localTipo={null} truncar />);
      expect(html).not.toContain("<a ");
      expect(html).not.toContain("google.com/maps");
      expect(html).toContain(valor);
      expect(html).toContain(`title="${valor}"`);
    }
  });
});
