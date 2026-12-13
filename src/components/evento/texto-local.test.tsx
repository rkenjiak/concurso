// @vitest-environment happy-dom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvisosProvider } from "@/components/avisos/avisos";
import { type EventoItem, EventosConcurso } from "@/components/concurso/eventos-concurso";
import { ListaPrazos } from "@/components/dashboard/lista-prazos";
import { PainelEventoProvider } from "@/components/evento/painel-evento";
import { type EventoPainel, paraPainel } from "@/domain/painel-evento";
import { proximosPrazos } from "@/domain/prazos";
import { TextoComLinks, TextoLocal } from "./texto-local";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ prefetch: _, ...props }: ComponentProps<"a"> & { prefetch?: unknown }) => (
    <a {...props} />
  ),
  useLinkStatus: () => ({ pending: false }),
}));
vi.mock("@/server/actions/eventos", () => ({
  alternarConcluido: vi.fn(async () => ({ ok: true as const, data: { pendencia: null } })),
  excluirEvento: vi.fn(async () => ({ ok: true as const, data: null })),
  salvarEvento: vi.fn(async () => ({ ok: true as const, data: null })),
}));
vi.mock("@/server/actions/dashboard", () => ({
  ocultarPrazoAcao: vi.fn(async () => ({ ok: true as const, data: null })),
}));
vi.mock("@/server/actions/sugestoes", () => ({
  responderPendenciaAcao: vi.fn(async () => ({ ok: true as const, data: null })),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("TextoLocal", () => {
  it("renderiza URL pura como link clicável em nova aba com segurança e suporte a truncate", () => {
    const html = renderToStaticMarkup(<TextoLocal valor="https://banca.org/inscricao" truncar />);
    expect(html).toContain('href="https://banca.org/inscricao"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('title="https://banca.org/inscricao"');
    expect(html).toContain("truncate");

    const htmlSemTruncar = renderToStaticMarkup(<TextoLocal valor="https://banca.org/inscricao" />);
    expect(htmlSemTruncar).toContain('href="https://banca.org/inscricao"');
    expect(htmlSemTruncar).toContain('target="_blank"');
    expect(htmlSemTruncar).toContain('rel="noopener noreferrer"');
    expect(htmlSemTruncar).toContain("wrap-anywhere");
    expect(htmlSemTruncar).toContain("max-md:min-h-11");
    expect(htmlSemTruncar).not.toContain("truncate");

    const htmlMaiuscula = renderToStaticMarkup(<TextoLocal valor="HTTPS://Banca.org/Prova" />);
    expect(htmlMaiuscula).toContain('href="https://Banca.org/Prova"');
    expect(htmlMaiuscula).toContain("HTTPS://Banca.org/Prova");

    const htmlWww = renderToStaticMarkup(<TextoLocal valor="WWW.CEBRASPE.ORG.BR/concursos" />);
    expect(htmlWww).toContain('href="https://WWW.CEBRASPE.ORG.BR/concursos"');
    expect(htmlWww).toContain("WWW.CEBRASPE.ORG.BR/concursos");

    const htmlComPonto = renderToStaticMarkup(
      <TextoLocal valor="https://banca.org/inscricao." truncar />,
    );
    expect(htmlComPonto).toContain('href="https://banca.org/inscricao"');
    expect(htmlComPonto).toContain('title="https://banca.org/inscricao"');
    expect(htmlComPonto).toContain("max-md:min-h-11");
    expect(htmlComPonto).toContain("<svg");
  });

  it("trunca texto misto mantendo links fora do container truncado e linkifica inline sem truncar", () => {
    const valor = "Online — https://banca.org/inscricao";
    const html = renderToStaticMarkup(<TextoLocal valor={valor} truncar />);
    expect(html).toContain(`title="${valor}"`);
    expect(html).toContain("Online — https://banca.org/inscricao");
    expect(html).toContain('href="https://banca.org/inscricao"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('aria-label="Abrir https://banca.org/inscricao (nova aba)"');
    expect(html).toContain("focus-visible:outline-2");
    expect(html).toContain("max-md:min-h-11");
    expect(html).toContain("max-md:min-w-11");
    expect(html).toContain("truncate");
    expect(html).not.toContain("line-clamp-");

    const htmlSemTruncar = renderToStaticMarkup(<TextoLocal valor={valor} />);
    expect(htmlSemTruncar).toContain("Online — ");
    expect(htmlSemTruncar).toContain('href="https://banca.org/inscricao"');
    expect(htmlSemTruncar).toContain("wrap-anywhere");
    expect(htmlSemTruncar).not.toContain("truncate");
    expect(htmlSemTruncar).not.toContain("line-clamp-");
  });

  it("nunca coloca <a> dentro de um container com truncate ou line-clamp no modo truncar", () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    const valores = [
      "https://banca.org/inscricao",
      "https://banca.org/inscricao.",
      "Rua das Flores, 123 - Centro",
      "Escola Estadual Professor Fulano de Tal, Rua das Acácias 123, Bairro Jardim — inscrição e ensalamento em https://banca.org/ensalamento-final",
      "Inscrição em https://banca.org/inscricao e edital em www.banca.org/edital",
    ];

    try {
      for (const valor of valores) {
        act(() => root.render(<TextoLocal valor={valor} truncar />));
        const links = Array.from(container.querySelectorAll("a"));
        expect(links.length, valor).toBeGreaterThan(0);

        for (const link of links) {
          let atual: Element | null = link;
          while (atual && atual !== container) {
            const classes = Array.from(atual.classList);
            expect(classes, `${valor} (${atual.tagName})`).not.toContain("truncate");
            expect(
              classes.some((c) => c.startsWith("line-clamp-")),
              `${valor} (${atual.tagName})`,
            ).toBe(false);
            atual = atual.parentElement;
          }
        }
      }
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  });

  it("mantém endereço como texto comum e separa atalho do Google Maps com ícone MapPin", () => {
    const endereco = "Rua das Flores, 123 - Centro";
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    try {
      // Modo truncar (aba Eventos): texto truncado separado + atalho só com ícone MapPin.
      act(() => root.render(<TextoLocal valor={endereco} truncar />));
      const linkTruncado = container.querySelector("a");
      expect(linkTruncado).not.toBeNull();
      expect(linkTruncado?.getAttribute("href")).toBe(
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}`,
      );
      expect(linkTruncado?.getAttribute("target")).toBe("_blank");
      expect(linkTruncado?.getAttribute("rel")).toBe("noopener noreferrer");
      expect(linkTruncado?.getAttribute("title")).toBe("Abrir no Google Maps");
      expect(linkTruncado?.getAttribute("aria-label")).toBe(
        `Abrir ${endereco} no Google Maps (nova aba)`,
      );
      expect(linkTruncado?.textContent).toBe("");
      expect(linkTruncado?.className).toContain("shrink-0");
      expect(linkTruncado?.className).toContain("focus-visible:outline-2");
      expect(linkTruncado?.className).toContain("max-md:min-h-11");
      expect(linkTruncado?.className).toContain("max-md:min-w-11");
      expect(linkTruncado?.querySelector("svg.lucide-map-pin")).not.toBeNull();

      const textoTruncado = container.querySelector("span.truncate");
      expect(textoTruncado?.textContent).toBe(endereco);
      expect(textoTruncado?.getAttribute("title")).toBe(endereco);
      expect(textoTruncado?.closest("a")).toBeNull();

      // Modo sem truncar (painel do evento): endereço fora do <a> + atalho rotulado.
      act(() => root.render(<TextoLocal valor={endereco} />));
      const linkPainel = container.querySelector("a");
      expect(linkPainel).not.toBeNull();
      expect(linkPainel?.getAttribute("title")).toBe("Abrir no Google Maps");
      expect(linkPainel?.getAttribute("aria-label")).toBe(
        `Abrir ${endereco} no Google Maps (nova aba)`,
      );
      expect(linkPainel?.textContent).toBe("Abrir no Google Maps");
      expect(linkPainel?.className).toContain("focus-visible:outline-2");
      expect(linkPainel?.className).toContain("max-md:min-h-11");
      expect(linkPainel?.querySelector("svg.lucide-map-pin")).not.toBeNull();
      expect(container.textContent).toContain(endereco);
      expect(linkPainel?.textContent).not.toContain(endereco);
      expect(container.querySelector("span.truncate")).toBeNull();
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  });

  it("não cria link nem atalho do Maps para termos ignorados ou javascript:", () => {
    for (const valor of ["Online", "A definir", "Site da banca", "javascript:alert(1)"]) {
      const html = renderToStaticMarkup(<TextoLocal valor={valor} truncar />);
      expect(html, valor).not.toContain("<a ");
      expect(html, valor).not.toContain("href=");
      expect(html, valor).toContain(valor);
    }
  });
});

describe("TextoComLinks", () => {
  it("linkifica URLs seguras preservando quebras de linha e neutralizando javascript:", () => {
    const texto =
      "Acesse https://banca.org/edital.\nSala: www.banca.org/sala\nIgnorar javascript:alert(1)";
    const html = renderToStaticMarkup(<TextoComLinks texto={texto} />);
    expect(html).toContain('href="https://banca.org/edital"');
    expect(html).toContain('href="https://www.banca.org/sala"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("\nSala: ");
    expect(html).not.toContain('href="javascript:');
  });

  it("linkifica URLs coladas por vírgula na observação", () => {
    const html = renderToStaticMarkup(
      <TextoComLinks texto="Links: https://banca.org,https://outra.org" />,
    );
    expect(html).toContain('href="https://banca.org"');
    expect(html).toContain('href="https://outra.org"');
  });
});

describe("integração em EventosConcurso, PainelEvento e ListaPrazos (#142)", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const renderizar = (el: React.ReactNode) => act(() => root.render(el));

  it("aba Eventos torna local e observação clicáveis mantendo whitespace-pre-line", () => {
    const eventos: EventoItem[] = [
      {
        id: 1,
        tipo: "INICIO_INSCRICOES",
        titulo: "Inscrições online",
        data: "2026-11-15",
        hora: null,
        local: "https://banca.org/inscricao",
        observacao: "Edital em https://banca.org/edital.\nLevar RG.",
        concluido: false,
      },
      {
        id: 2,
        tipo: "PROVA_OBJETIVA",
        titulo: "Prova presencial",
        data: "2026-12-01",
        hora: "09:00",
        local: "Escola Estadual X — sala 12",
        observacao: null,
        concluido: false,
      },
      {
        id: 3,
        tipo: "RESULTADO_FINAL",
        titulo: "Resultado",
        data: "2026-12-20",
        hora: null,
        local: "Online",
        observacao: null,
        concluido: false,
      },
      {
        id: 4,
        tipo: "OUTRO",
        titulo: "Entrevista online",
        data: "2026-12-22",
        hora: null,
        local: "Sala virtual — https://banca.org/entrevista",
        observacao: null,
        concluido: false,
      },
    ];

    renderizar(
      <AvisosProvider>
        <EventosConcurso concursoId={10} eventos={eventos} />
      </AvisosProvider>,
    );

    const item1 = container.querySelector("#evento-1");
    const linksItem1 = item1?.querySelectorAll("a") ?? [];
    expect(linksItem1).toHaveLength(2);
    expect(linksItem1[0]?.getAttribute("href")).toBe("https://banca.org/inscricao");
    expect(linksItem1[0]?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(linksItem1[1]?.getAttribute("href")).toBe("https://banca.org/edital");
    expect(item1?.querySelector("p.whitespace-pre-line")?.textContent).toContain("Levar RG.");
    expect(item1?.querySelector("svg.lucide-link-2")).not.toBeNull();
    expect(item1?.querySelector("svg.lucide-map-pin")).toBeNull();

    const item2 = container.querySelector("#evento-2");
    const linkMaps = item2?.querySelector("a");
    expect(linkMaps?.getAttribute("href")).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Escola Estadual X — sala 12")}`,
    );
    expect(linkMaps?.getAttribute("title")).toBe("Abrir no Google Maps");
    expect(linkMaps?.getAttribute("aria-label")).toBe(
      "Abrir Escola Estadual X — sala 12 no Google Maps (nova aba)",
    );
    expect(linkMaps?.textContent).toBe("");
    expect(item2?.querySelector("svg.lucide-map-pin")).not.toBeNull();
    expect(item2?.querySelector("svg.lucide-link-2")).toBeNull();

    const item3 = container.querySelector("#evento-3");
    expect(item3?.querySelector("a")).toBeNull();
    expect(item3?.textContent).toContain("Online");
    expect(item3?.querySelector("svg.lucide-map-pin")).not.toBeNull();
    expect(item3?.querySelector("svg.lucide-link-2")).toBeNull();

    const item4 = container.querySelector("#evento-4");
    expect(item4?.querySelector("a")?.getAttribute("href")).toBe("https://banca.org/entrevista");
    expect(item4?.querySelector("svg.lucide-link-2")).not.toBeNull();
    expect(item4?.querySelector("svg.lucide-map-pin")).toBeNull();
  });

  it("ListaPrazos nunca aninha <a> em <button>, e o PainelEvento exibe o link/Maps ao abrir", () => {
    const concurso = {
      id: 7,
      orgao: "TRF-3",
      cargo: "Analista Judiciário",
      status: "INSCRITO" as const,
      validadeFim: null,
      validadeOcultaDashboard: false,
      cor: "AZUL" as const,
      icone: null,
      notificacoesSilenciadas: false,
    };
    const eventos = [
      {
        id: 101,
        concursoId: 7,
        tipo: "FIM_INSCRICOES" as const,
        titulo: "Fim das inscrições",
        data: "2026-11-12",
        hora: null,
        local: "https://banca.org/inscricao",
        observacao: null,
        concluido: false,
        ocultoDashboard: false,
      },
      {
        id: 102,
        concursoId: 7,
        tipo: "PROVA_OBJETIVA" as const,
        titulo: "Prova objetiva",
        data: "2026-11-20",
        hora: "09:00",
        local: "Av. Paulista, 1000 - São Paulo",
        observacao: null,
        concluido: false,
        ocultoDashboard: false,
      },
    ];
    const prazos = proximosPrazos(eventos, [concurso], "2026-11-10").proximos;
    const itensPainel: EventoPainel[] = prazos.map((p) => paraPainel(p, []));

    renderizar(
      <AvisosProvider>
        <PainelEventoProvider itens={itensPainel} origem={{ de: "dashboard" }}>
          <ListaPrazos prazos={prazos} />
        </PainelEventoProvider>
      </AvisosProvider>,
    );

    // Nenhum <a> dentro de <button> na lista de prazos.
    expect(container.querySelectorAll("button a")).toHaveLength(0);
    expect(container.textContent).toContain("https://banca.org/inscricao");
    expect(container.textContent).toContain("Av. Paulista, 1000 - São Paulo");

    // Clicar no evento com endereço abre o painel com o atalho do Google Maps.
    const botaoProva = container.querySelector<HTMLButtonElement>(
      '[data-painel-chave="evento-102"]',
    );
    act(() => botaoProva?.click());

    const painel = document.querySelector('[data-testid="painel-evento"]');
    const linkMaps = painel?.querySelector<HTMLAnchorElement>(
      'a[href^="https://www.google.com/maps/search/"]',
    );
    expect(linkMaps).not.toBeNull();
    expect(linkMaps?.getAttribute("target")).toBe("_blank");
    expect(linkMaps?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(linkMaps?.getAttribute("aria-label")).toBe(
      "Abrir Av. Paulista, 1000 - São Paulo no Google Maps (nova aba)",
    );
  });
});
