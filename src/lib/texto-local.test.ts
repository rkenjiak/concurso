import { describe, expect, it } from "vitest";
import {
  classificarLocal,
  normalizarUrlHttp,
  pareceEndereco,
  segmentarTextoComLinks,
  urlGoogleMaps,
} from "./texto-local";

describe("normalizarUrlHttp", () => {
  it("aceita http://, https:// e normaliza www. para https://", () => {
    expect(normalizarUrlHttp("https://banca.org/inscricao")).toBe("https://banca.org/inscricao");
    expect(normalizarUrlHttp("http://cebraspe.org.br/concursos?a=1#topo")).toBe(
      "http://cebraspe.org.br/concursos?a=1#topo",
    );
    expect(normalizarUrlHttp("HTTPS://Banca.org/Prova")).toBe("https://Banca.org/Prova");
    expect(normalizarUrlHttp("www.fgv.br/concursos")).toBe("https://www.fgv.br/concursos");
    expect(normalizarUrlHttp("http://localhost:3000/prova")).toBe("http://localhost:3000/prova");
  });

  it("rejeita esquemas perigosos e URLs malformadas", () => {
    for (const invalida of [
      "",
      "   ",
      "javascript:alert(1)",
      "JAVASCRIPT:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "ftp://arquivos.banca.org",
      "mailto:contato@banca.org",
      "https://",
      "https://.",
      "https://apenas-um-rotulo",
      "www.",
      "www.semtld",
      "https://banca.org com espaco",
      "https://banca.org/inscricao\u200B",
      "http://300.1.1.1",
      "https://banca.org:99999",
    ]) {
      expect(normalizarUrlHttp(invalida), invalida).toBeNull();
    }
  });
});

describe("urlGoogleMaps", () => {
  it("gera URL universal api=1 com query codificada", () => {
    expect(urlGoogleMaps("  Rua São João, 45 — Centro  ")).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Rua São João, 45 — Centro")}`,
    );
  });
});

describe("segmentarTextoComLinks", () => {
  it("retorna lista vazia para string vazia e texto único sem URLs", () => {
    expect(segmentarTextoComLinks("")).toEqual([]);
    expect(segmentarTextoComLinks("Trazer caneta preta.")).toEqual([
      { tipo: "texto", texto: "Trazer caneta preta." },
    ]);
  });

  it("linkifica URL no meio de texto preservando o restante", () => {
    expect(segmentarTextoComLinks("Online — https://banca.org/inscricao")).toEqual([
      { tipo: "texto", texto: "Online — " },
      { tipo: "link", texto: "https://banca.org/inscricao", href: "https://banca.org/inscricao" },
    ]);
  });

  it("apara pontuação final sem quebrar parênteses balanceados na URL", () => {
    expect(
      segmentarTextoComLinks(
        "Veja (https://pt.wikipedia.org/wiki/Concurso_(Brasil)). E também www.banca.org/edital!",
      ),
    ).toEqual([
      { tipo: "texto", texto: "Veja (" },
      {
        tipo: "link",
        texto: "https://pt.wikipedia.org/wiki/Concurso_(Brasil)",
        href: "https://pt.wikipedia.org/wiki/Concurso_(Brasil)",
      },
      { tipo: "texto", texto: "). E também " },
      {
        tipo: "link",
        texto: "www.banca.org/edital",
        href: "https://www.banca.org/edital",
      },
      { tipo: "texto", texto: "!" },
    ]);
  });

  it("preserva quebras de linha e múltiplas URLs em observações", () => {
    expect(
      segmentarTextoComLinks(
        "Inscrição: https://banca.org/inscricao\nEdital: www.banca.org/edital.pdf.",
      ),
    ).toEqual([
      { tipo: "texto", texto: "Inscrição: " },
      { tipo: "link", texto: "https://banca.org/inscricao", href: "https://banca.org/inscricao" },
      { tipo: "texto", texto: "\nEdital: " },
      { tipo: "link", texto: "www.banca.org/edital.pdf", href: "https://www.banca.org/edital.pdf" },
      { tipo: "texto", texto: "." },
    ]);
  });

  it("separa URLs coladas por vírgula, ponto e vírgula ou barra vertical", () => {
    expect(segmentarTextoComLinks("Links: https://banca.org,https://outra.org")).toEqual([
      { tipo: "texto", texto: "Links: " },
      { tipo: "link", texto: "https://banca.org", href: "https://banca.org" },
      { tipo: "texto", texto: "," },
      { tipo: "link", texto: "https://outra.org", href: "https://outra.org" },
    ]);
    expect(segmentarTextoComLinks("https://banca.org;www.outra.org|https://terceira.org")).toEqual([
      { tipo: "link", texto: "https://banca.org", href: "https://banca.org" },
      { tipo: "texto", texto: ";" },
      { tipo: "link", texto: "www.outra.org", href: "https://www.outra.org" },
      { tipo: "texto", texto: "|" },
      { tipo: "link", texto: "https://terceira.org", href: "https://terceira.org" },
    ]);
  });

  it("não linkifica esquemas perigosos nem www. colado em palavra ou e-mail", () => {
    expect(segmentarTextoComLinks("javascript:alert(1)")).toEqual([
      { tipo: "texto", texto: "javascript:alert(1)" },
    ]);
    expect(segmentarTextoComLinks("javascript:https://evil.test")).toEqual([
      { tipo: "texto", texto: "javascript:https://evil.test" },
    ]);
    expect(segmentarTextoComLinks("javascript:www.evil.test")).toEqual([
      { tipo: "texto", texto: "javascript:www.evil.test" },
    ]);
    expect(segmentarTextoComLinks("JavaScript :https://evil.test")).toEqual([
      { tipo: "texto", texto: "JavaScript :https://evil.test" },
    ]);
    expect(segmentarTextoComLinks("java\tscript:https://evil.test")).toEqual([
      { tipo: "texto", texto: "java\tscript:https://evil.test" },
    ]);
    expect(segmentarTextoComLinks("java\u0000script: https://evil.test")).toEqual([
      { tipo: "texto", texto: "java\u0000script: https://evil.test" },
    ]);
    expect(segmentarTextoComLinks("Não use java\tscript:https://evil.test")).toEqual([
      { tipo: "texto", texto: "Não use java\tscript:https://evil.test" },
    ]);
    expect(segmentarTextoComLinks("Data: https://banca.org/sala")).toEqual([
      { tipo: "texto", texto: "Data: " },
      { tipo: "link", texto: "https://banca.org/sala", href: "https://banca.org/sala" },
    ]);
    expect(segmentarTextoComLinks("contato@www.banca.org e abcwww.banca.org")).toEqual([
      { tipo: "texto", texto: "contato@www.banca.org e abcwww.banca.org" },
    ]);
    expect(
      segmentarTextoComLinks("Não use javascript:alert(1); acesse https://banca.org."),
    ).toEqual([
      { tipo: "texto", texto: "Não use javascript:alert(1); acesse " },
      { tipo: "link", texto: "https://banca.org", href: "https://banca.org" },
      { tipo: "texto", texto: "." },
    ]);
  });
});

describe("pareceEndereco", () => {
  it("reconhece endereços físicos e locais de prova", () => {
    for (const endereco of [
      "Rua das Flores, 123 - Centro",
      "Av. Paulista, 1000",
      "Av. Paulista",
      "Escola Estadual X — sala 12",
      "Universidade de São Paulo",
      "Campus Darcy Ribeiro, Brasília - DF",
      "Brasília - DF",
      "SQN 205 Bloco C",
      "Av. Portal do Morumbi, 120",
      "Rua Casa Branca, 50",
      "Pça da Sé",
      "Pç. da Sé",
      "Pc. da Sé",
      "Pc da Sé 5",
      "Estr. do Coco",
      "Rod. Anhanguera",
      "Tv. do Ouvidor",
      "Tv. São José, 10",
      "Tv São José, 10",
      "Centro de Eventos do Ceará",
      "Rua Teams, 10",
      "Escola Online Ltda, Rua X 10",
      "Tel: (11) 3333-4444 — Rua X, 10",
      "Tel:(11) 3333-4444 — Rua X, 10",
      "Av. Paulista, 1000 - São Paulo/SP",
      "SQN 210 Bloco A",
      "Rua X, 10, sala 3",
      "Escola Estadual Y - Prova 2",
      "BR-101, km 10",
      "Quadra 5, Lote 3",
      "São Paulo, SP",
    ]) {
      expect(pareceEndereco(endereco), endereco).toBe(true);
    }
  });

  it("ignora termos virtuais, indefinidos, genéricos e esquemas não-HTTP", () => {
    for (const ignorado of [
      "",
      "SP",
      "Online",
      "On-line",
      "ONLINE",
      "Online (sala 2)",
      "Remoto",
      "À distância",
      "EAD",
      "Internet",
      "Pela internet",
      "A definir",
      "A definir — 2ª fase",
      "A confirmar",
      "A divulgar",
      "Não informado",
      "Em breve",
      "Site da banca",
      "Site da banca (v2)",
      "Portal do candidato",
      "Área do candidato",
      "Página oficial",
      "Diário Oficial",
      "DOU",
      "Casa",
      "Bloco B",
      "Confirmar no cartão",
      "2ª fase",
      "1ª etapa",
      "Turno 1",
      "Prova 2",
      "Sala 3",
      "Edital nº 1/2026",
      "Até 10/12",
      "Em até 30 dias",
      "Manhã, 8h",
      "Manhã, tarde",
      "Objetiva, discursiva",
      "Presencial, nas capitais",
      "Tarde, noite",
      "PC do candidato",
      "PC do candidato — 2ª fase",
      "TV Cultura",
      "TV Cultura (sala 3)",
      "No PC.",
      "Ver na TV.",
      "Data: 12/11",
      "Data:12/11",
      "javascript:alert(1)",
      "javascript: alert(1)",
      "JavaScript :alert(1)",
      "\u200Bjavascript:alert(1)",
      "\uFEFFjavascript:alert(1)",
      "\u200Ejavascript:alert(1)",
      "\u2060javascript:alert(1)",
      "\u00ADjavascript:alert(1)",
      "\u0001javascript:alert(1)",
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
      "java\rscript:alert(1)",
      "java\u0000script:alert(1)",
      "java\u200Bscript:alert(1)",
      "java script:alert(1)",
      "vbscript :msgbox(1)",
      "vb\tscript:msgbox(1)",
      "data:text/html,123",
      "data: text/html,<script>alert(1)</script>",
      "da\tta:text/html,123",
      "file:///etc/passwd",
      "f\tile:///etc/passwd",
      "mailto:contato@banca.org",
      "tel:+551133334444",
      "tel:1133334444",
      "tel: +55 11 3333",
      "t\tel:+551133334444",
      "ht\ttps://banca.org/123",
      "http://300.1.1.1",
      "https://banca.org:99999",
    ]) {
      expect(pareceEndereco(ignorado), ignorado).toBe(false);
    }
  });
});

describe("classificarLocal", () => {
  it("classifica URL pura (http, https e www.)", () => {
    expect(classificarLocal("  https://banca.org/inscricao  ")).toEqual({
      tipo: "url",
      texto: "https://banca.org/inscricao",
      href: "https://banca.org/inscricao",
    });
    expect(classificarLocal("www.cebraspe.org.br/concursos")).toEqual({
      tipo: "url",
      texto: "www.cebraspe.org.br/concursos",
      href: "https://www.cebraspe.org.br/concursos",
    });
    expect(classificarLocal("HTTPS://Banca.org/Prova")).toEqual({
      tipo: "url",
      texto: "HTTPS://Banca.org/Prova",
      href: "https://Banca.org/Prova",
    });
    expect(classificarLocal("WWW.FGV.BR/concursos")).toEqual({
      tipo: "url",
      texto: "WWW.FGV.BR/concursos",
      href: "https://WWW.FGV.BR/concursos",
    });
  });

  it("apara pontuação final e caracteres invisíveis (Cf) e devolve url quando o local inteiro é URL", () => {
    for (const sufixo of [".", ",", ")", ").", "'", "\u200B", "\u200B."]) {
      expect(classificarLocal(`https://banca.org/inscricao${sufixo}`), sufixo).toEqual({
        tipo: "url",
        texto: "https://banca.org/inscricao",
        href: "https://banca.org/inscricao",
      });
    }
    expect(classificarLocal("www.banca.org/inscricao.")).toEqual({
      tipo: "url",
      texto: "www.banca.org/inscricao",
      href: "https://www.banca.org/inscricao",
    });
  });

  it("não confunde rótulos Data: e Tel: (com ou sem espaço) com esquemas URI não-HTTP", () => {
    expect(classificarLocal("Data: 12/11 — https://banca.org/sala")).toEqual({
      tipo: "texto-com-links",
      segmentos: [
        { tipo: "texto", texto: "Data: 12/11 — " },
        { tipo: "link", texto: "https://banca.org/sala", href: "https://banca.org/sala" },
      ],
    });
    expect(classificarLocal("Data:12/11 — https://banca.org/sala")).toEqual({
      tipo: "texto-com-links",
      segmentos: [
        { tipo: "texto", texto: "Data:12/11 — " },
        { tipo: "link", texto: "https://banca.org/sala", href: "https://banca.org/sala" },
      ],
    });
    expect(classificarLocal("Tel: (11) 3333-4444 — Rua X, 10")).toEqual({
      tipo: "endereco",
      texto: "Tel: (11) 3333-4444 — Rua X, 10",
      hrefMaps: urlGoogleMaps("Tel: (11) 3333-4444 — Rua X, 10"),
    });
    expect(classificarLocal("Tel:(11) 3333-4444 — Rua X, 10")).toEqual({
      tipo: "endereco",
      texto: "Tel:(11) 3333-4444 — Rua X, 10",
      hrefMaps: urlGoogleMaps("Tel:(11) 3333-4444 — Rua X, 10"),
    });
  });

  it("linkifica URLs coladas por vírgula e nunca classifica URL inválida como endereço", () => {
    expect(classificarLocal("https://banca.org,https://outra.org")).toEqual({
      tipo: "texto-com-links",
      segmentos: [
        { tipo: "link", texto: "https://banca.org", href: "https://banca.org" },
        { tipo: "texto", texto: "," },
        { tipo: "link", texto: "https://outra.org", href: "https://outra.org" },
      ],
    });
    expect(classificarLocal("http://300.1.1.1")).toEqual({
      tipo: "texto",
      texto: "http://300.1.1.1",
    });
    expect(classificarLocal("https://banca.org:99999")).toEqual({
      tipo: "texto",
      texto: "https://banca.org:99999",
    });
    expect(classificarLocal("https://banca.org:99999,https://outra.org:99999")).toEqual({
      tipo: "texto",
      texto: "https://banca.org:99999,https://outra.org:99999",
    });
  });

  it("classifica texto com URL no meio", () => {
    expect(classificarLocal("Online — https://banca.org/inscricao")).toEqual({
      tipo: "texto-com-links",
      segmentos: [
        { tipo: "texto", texto: "Online — " },
        {
          tipo: "link",
          texto: "https://banca.org/inscricao",
          href: "https://banca.org/inscricao",
        },
      ],
    });
  });

  it("classifica endereço físico com link do Google Maps", () => {
    expect(classificarLocal("Rua das Flores, 123 - Centro")).toEqual({
      tipo: "endereco",
      texto: "Rua das Flores, 123 - Centro",
      hrefMaps:
        "https://www.google.com/maps/search/?api=1&query=Rua%20das%20Flores%2C%20123%20-%20Centro",
    });
  });

  it("mantém termos ignorados e esquemas perigosos como texto puro", () => {
    expect(classificarLocal("Online")).toEqual({ tipo: "texto", texto: "Online" });
    expect(classificarLocal("A definir")).toEqual({ tipo: "texto", texto: "A definir" });
    expect(classificarLocal("Site da banca")).toEqual({ tipo: "texto", texto: "Site da banca" });
    expect(classificarLocal("javascript:alert(1)")).toEqual({
      tipo: "texto",
      texto: "javascript:alert(1)",
    });
    expect(classificarLocal("javascript:https://banca.org")).toEqual({
      tipo: "texto",
      texto: "javascript:https://banca.org",
    });
    for (const perigoso of [
      "data: text/html,<script>alert(1)</script>",
      "tel: +55 11 3333",
      "tel:+551133334444",
      "tel:1133334444",
      "JavaScript :alert(1)",
      "vbscript :msgbox(1)",
      "file:///etc/passwd",
      "blob:https://banca.org/123",
      "mailto:contato@banca.org",
      "ftp://arquivos.banca.org",
    ]) {
      expect(classificarLocal(perigoso), perigoso).toEqual({
        tipo: "texto",
        texto: perigoso,
      });
    }
    expect(classificarLocal("   ")).toEqual({ tipo: "texto", texto: "" });
    expect(classificarLocal("\u200B  \u2060")).toEqual({ tipo: "texto", texto: "" });
  });

  it("remove caracteres Cf das bordas e bloqueia esquemas ofuscados com controles ou espaços", () => {
    for (const prefixo of ["\u200B", "\uFEFF", "\u200E", "\u2060", "\u00AD"]) {
      expect(classificarLocal(`${prefixo}javascript:alert(1)`), prefixo).toEqual({
        tipo: "texto",
        texto: "javascript:alert(1)",
      });
      expect(classificarLocal(`${prefixo}https://banca.org/inscricao${prefixo}`), prefixo).toEqual({
        tipo: "url",
        texto: "https://banca.org/inscricao",
        href: "https://banca.org/inscricao",
      });
    }

    for (const ofuscado of [
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
      "java\rscript:alert(1)",
      "java\u0000script:alert(1)",
      "java\u200Bscript:alert(1)",
      "java script:alert(1)",
      "java\tscript:https://evil.test",
      "\u0001javascript:alert(1)",
      "vb\tscript:msgbox(1)",
      "da\tta:text/html,123",
      "f\tile:///etc/passwd",
      "t\tel:+551133334444",
      "ht\ttps://banca.org/123",
    ]) {
      expect(classificarLocal(ofuscado), ofuscado).toEqual({
        tipo: "texto",
        texto: ofuscado,
      });
    }
  });
});

describe("limitações conhecidas da heurística de endereço", () => {
  it("falsos negativos aceitos permanecem como texto (preferência conservadora)", () => {
    for (const local of [
      "São Paulo",
      "Asa Norte, Brasília",
      "UnB - ICC Norte",
      "Hospital Universitário",
    ]) {
      expect(pareceEndereco(local), local).toBe(false);
      expect(classificarLocal(local), local).toEqual({ tipo: "texto", texto: local });
    }
  });

  it("falsos positivos conhecidos viram endereço por conterem número fora da lista de ruído", () => {
    for (const local of ["Bloco 2", "Item 12.3 do edital", "Anexo 1"]) {
      expect(pareceEndereco(local), local).toBe(true);
      expect(classificarLocal(local), local).toEqual({
        tipo: "endereco",
        texto: local,
        hrefMaps: urlGoogleMaps(local),
      });
    }
  });
});
