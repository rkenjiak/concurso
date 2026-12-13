import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "./markdown";

const html = (md: string) => renderToStaticMarkup(<Markdown>{md}</Markdown>);

describe("Markdown", () => {
  it("renderiza tabelas GFM como <table> dentro de wrapper com rolagem horizontal", () => {
    const saida = html("| Cargo | Vagas |\n| --- | --- |\n| Analista | 10 |");
    expect(saida).toContain('<div class="overflow-x-auto');
    expect(saida).toContain("<table");
    expect(saida).toMatch(/<thead class="bg-muted">/);
    expect(saida).toMatch(/<th[^>]*>Cargo<\/th>/);
    expect(saida).toMatch(/<td[^>]*>Analista<\/td>/);
    expect(saida).not.toContain("| Cargo |");
  });

  it("usa apenas tokens do tema (sem cores fixas) na tabela", () => {
    const saida = html("| a |\n| - |\n| b |");
    expect(saida).not.toMatch(/(bg|border|text)-(gray|slate|zinc|neutral|white|black)/);
  });

  it("suporta tachado do GFM", () => {
    expect(html("~~antigo~~")).toContain("<del>antigo</del>");
  });

  it("continua descartando HTML bruto, inclusive dentro de tabelas", () => {
    const saida = html(
      '<script>alert(1)</script>\n\n| a |\n| - |\n| <img src=x onerror="alert(1)"> |',
    );
    expect(saida).not.toContain("<script");
    expect(saida).not.toContain("<img");
    expect(saida).not.toContain("onerror");
  });

  it("neutraliza URLs perigosas e abre links em nova aba", () => {
    const saida = html("[x](javascript:alert(1)) https://exemplo.com");
    expect(saida).not.toContain("javascript:");
    expect(saida).toContain('href="https://exemplo.com"');
    expect(saida).toContain('rel="noopener noreferrer"');
  });

  it("com quebrasSimples, preserva quebras únicas com <br> junto de autolinks GFM", () => {
    const saida = renderToStaticMarkup(
      <Markdown quebrasSimples>{"Linha 1\nVeja https://banca.org/edital\nLinha 3"}</Markdown>,
    );
    expect(saida).toMatch(/Linha 1<br\/>\s*Veja /);
    expect(saida).toContain('href="https://banca.org/edital"');
    expect(saida).toContain('target="_blank"');
    expect(saida).toContain('rel="noopener noreferrer"');
    expect(saida).toMatch(/<\/a><br\/>\s*Linha 3/);
  });

  it("sem quebrasSimples, mantém o comportamento CommonMark padrão", () => {
    const saida = html("Linha 1\nLinha 2");
    expect(saida).not.toContain("<br");
  });

  it("com elementosPermitidos, neutraliza títulos e hr mantendo o texto, sem afetar o uso padrão", () => {
    const permitidos = ["p", "br", "a", "strong", "em", "del", "code", "ul", "ol", "li"] as const;
    const amostra = "# Atenção\n\nSubtítulo\n---\n\n---\n\n**Negrito** e https://banca.org/x";
    const restrito = renderToStaticMarkup(
      <Markdown quebrasSimples elementosPermitidos={permitidos}>
        {amostra}
      </Markdown>,
    );
    expect(restrito).not.toContain("<h1");
    expect(restrito).not.toContain("<h2");
    expect(restrito).not.toContain("<hr");
    expect(restrito).toContain("Atenção");
    expect(restrito).toContain("Subtítulo");
    expect(restrito).toContain("<strong>Negrito</strong>");
    expect(restrito).toContain('href="https://banca.org/x"');

    // Uso padrão (observações gerais do concurso) segue renderizando títulos e separadores.
    const completo = html("# Título\n\n---");
    expect(completo).toContain("<h1>Título</h1>");
    expect(completo).toContain("<hr/>");
  });
});
