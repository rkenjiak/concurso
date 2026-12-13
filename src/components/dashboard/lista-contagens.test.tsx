// @vitest-environment happy-dom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvisosProvider } from "@/components/avisos/avisos";
import { ListaPrazos } from "@/components/dashboard/lista-prazos";
import { PainelEventoProvider } from "@/components/evento/painel-evento";
import { contagemRegressiva } from "@/domain/contagem";
import { contagemParaFonte, type EventoPainel, paraPainel } from "@/domain/painel-evento";
import { proximosPrazos } from "@/domain/prazos";
import { type ItemContagem, ListaContagens } from "./lista-contagens";

const acoes = vi.hoisted(() => ({
  alternarConcluido: vi.fn<
    (concursoId: number, eventoId: number, concluido: boolean) => Promise<unknown>
  >(async () => ({ ok: true as const, data: { pendencia: null } })),
  atualizarEventoAcao: vi.fn(async () => ({ ok: true as const, data: null })),
  criarEventoAcao: vi.fn(async () => ({ ok: true as const, data: null })),
  ocultarPrazoAcao: vi.fn(async () => ({ ok: true as const, data: null })),
  responderPendenciaAcao: vi.fn(async () => ({ ok: true as const, data: null })),
}));

vi.mock("@/server/actions/eventos", () => ({
  alternarConcluido: acoes.alternarConcluido,
  atualizarEventoAcao: acoes.atualizarEventoAcao,
  criarEventoAcao: acoes.criarEventoAcao,
}));
vi.mock("@/server/actions/dashboard", () => ({
  ocultarPrazoAcao: acoes.ocultarPrazoAcao,
}));
vi.mock("@/server/actions/sugestoes", () => ({
  responderPendenciaAcao: acoes.responderPendenciaAcao,
}));
vi.mock("next/link", () => ({
  default: ({ prefetch: _, ...props }: ComponentProps<"a"> & { prefetch?: unknown }) => (
    <a {...props} />
  ),
  useLinkStatus: () => ({ pending: false }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HOJE = "2026-11-10";

const concursoBase = {
  id: 7,
  orgao: "TRF-3",
  cargo: "Analista Judiciário",
  status: "PROVA_AGENDADA" as const,
  validadeFim: null,
  validadeOcultaDashboard: false,
  cor: "AZUL" as const,
  icone: null,
  notificacoesSilenciadas: false,
};

const eventoDentro = {
  id: 101,
  concursoId: 7,
  tipo: "PROVA_OBJETIVA" as const,
  titulo: "Prova objetiva",
  data: "2026-11-11",
  hora: "09:00",
  local: "Bloco A",
  localTipo: null as "ENDERECO" | "LINK" | null,
  observacao: "Chegar cedo",
  concluido: false,
  ocultoDashboard: false,
};

const eventoFora = {
  id: 202,
  concursoId: 8,
  tipo: "PROVA_OBJETIVA" as const,
  titulo: "Prova em 50 dias",
  data: "2026-12-30",
  hora: "14:00",
  local: "Bloco B",
  localTipo: null as "ENDERECO" | "LINK" | null,
  observacao: null,
  concluido: false,
  ocultoDashboard: false,
};

type EventoTeste = Omit<typeof eventoDentro, "observacao"> & { observacao: string | null };

function montarContagem(
  concurso: {
    id: number;
    orgao: string;
    cargo: string;
    status: "PROVA_AGENDADA";
    cor: "AZUL" | "VERDE";
    icone: string | null;
  },
  evento: EventoTeste,
): ItemContagem & { status: "PROVA_AGENDADA"; contagem: { evento: EventoTeste } } {
  const contagem = contagemRegressiva(concurso.status, [evento], HOJE);
  if (!contagem) throw new Error("contagem ausente");
  return {
    concursoId: concurso.id,
    orgao: concurso.orgao,
    cargo: concurso.cargo,
    status: concurso.status,
    cor: concurso.cor,
    icone: concurso.icone,
    contagem,
  };
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const renderizar = (elemento: React.ReactNode) => act(() => root.render(elemento));

describe("ListaContagens com PainelEventoProvider (#138)", () => {
  it("abre o painel do evento fora da janela de 30 dias, preserva acessibilidade e link com origem dashboard", () => {
    const concursoFora = {
      id: 8,
      orgao: "TRT-2",
      cargo: "Técnico Judiciário",
      status: "PROVA_AGENDADA" as const,
      cor: "VERDE" as const,
      icone: null,
    };
    const item = montarContagem(concursoFora, eventoFora);
    const itensPainel: EventoPainel[] = [paraPainel(contagemParaFonte(item), [])];

    renderizar(
      <AvisosProvider>
        <PainelEventoProvider itens={itensPainel} origem={{ de: "dashboard" }}>
          <ListaContagens itens={[item]} />
        </PainelEventoProvider>
      </AvisosProvider>,
    );

    const lista = container.querySelector('[data-testid="lista-contagens"]');
    const botao = lista?.querySelector("button");
    expect(botao).not.toBeNull();
    expect(lista?.querySelector("a")).toBeNull();
    expect(botao?.getAttribute("aria-haspopup")).toBe("dialog");
    expect(botao?.getAttribute("data-painel-chave")).toBe("evento-202");
    expect(botao?.textContent).toContain("50 dias");
    expect(botao?.textContent).toContain("TRT-2");
    expect(botao?.textContent).toContain("Técnico Judiciário.");
    expect(botao?.textContent).toContain("Prova em 50 dias em 50 dias, 30/12/2026.");

    act(() => botao?.click());

    const painel = document.querySelector('[data-testid="painel-evento"]');
    expect(painel).not.toBeNull();
    expect(painel?.textContent).toContain("Prova em 50 dias");
    expect(painel?.textContent).toContain("TRT-2 — Técnico Judiciário");
    expect(painel?.textContent).toContain("Bloco B");

    const linkConcurso = painel?.querySelector<HTMLAnchorElement>("a");
    expect(linkConcurso?.getAttribute("href")).toBe(
      "/concursos/8?aba=eventos&evento=202&de=dashboard",
    );
  });

  it("compartilha chave e estado otimista entre Próximos prazos e Próximas provas e sobrevive à saída do item", async () => {
    let resolverAcao: ((valor: { ok: true; data: { pendencia: null } }) => void) | undefined;
    acoes.alternarConcluido.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolverAcao = resolve;
        }),
    );

    const grupos = proximosPrazos([eventoDentro], [concursoBase], HOJE);
    const prazos = grupos.proximos;
    const itemContagem = montarContagem(concursoBase, eventoDentro);
    const itensPainel: EventoPainel[] = prazos.map((p) => paraPainel(p, []));

    const tela = (itens: EventoPainel[], mostrarContagem = true) => (
      <AvisosProvider>
        <PainelEventoProvider itens={itens} origem={{ de: "dashboard" }}>
          <ListaPrazos prazos={itens.length > 0 ? prazos : []} />
          {mostrarContagem ? <ListaContagens itens={[itemContagem]} /> : null}
        </PainelEventoProvider>
      </AvisosProvider>
    );

    renderizar(tela(itensPainel));

    const botaoContagem = container.querySelector<HTMLButtonElement>(
      '[data-testid="lista-contagens"] button',
    );
    expect(botaoContagem?.getAttribute("data-painel-chave")).toBe("evento-101");

    act(() => botaoContagem?.click());
    const painel = document.querySelector('[data-testid="painel-evento"]');
    expect(painel).not.toBeNull();

    const botaoConcluir = [...(painel?.querySelectorAll("button") ?? [])].find((b) =>
      b.textContent?.includes("Marcar como concluído"),
    );
    expect(botaoConcluir).not.toBeUndefined();

    act(() => botaoConcluir?.click());

    // Enquanto grava, o estado otimista vale nos dois cards (mesma chave).
    const liContagem = container.querySelector('[data-testid="lista-contagens"] li');
    const liPrazo = container.querySelector('ul:not([data-testid="lista-contagens"]) li');
    expect(liContagem?.getAttribute("data-concluido")).toBe("true");
    expect(liPrazo?.getAttribute("data-concluido")).toBe("true");

    await act(async () => {
      resolverAcao?.({ ok: true, data: { pendencia: null } });
    });

    // Simula a revalidação do servidor removendo o item das duas listas: o painel continua aberto.
    renderizar(tela([], false));
    const painelAposSaida = document.querySelector('[data-testid="painel-evento"]');
    expect(painelAposSaida).not.toBeNull();
    expect(painelAposSaida?.textContent).toContain("Reabrir");
    expect(document.body.textContent).toContain("“Prova objetiva” concluído.");

    const desfazer = [...document.querySelectorAll("button")].find(
      (b) => b.textContent === "Desfazer",
    );
    expect(desfazer).not.toBeUndefined();
    await act(async () => {
      desfazer?.click();
    });
    expect(acoes.alternarConcluido).toHaveBeenNthCalledWith(1, 7, 101, true);
    expect(acoes.alternarConcluido).toHaveBeenNthCalledWith(2, 7, 101, false);
  });

  it("devolve o foco ao item da contagem ao fechar o painel", async () => {
    const item = montarContagem(concursoBase, eventoDentro);
    const itensPainel: EventoPainel[] = [paraPainel(contagemParaFonte(item), [])];

    renderizar(
      <AvisosProvider>
        <PainelEventoProvider itens={itensPainel} origem={{ de: "dashboard" }}>
          <ListaContagens itens={[item]} />
        </PainelEventoProvider>
      </AvisosProvider>,
    );

    const botao = container.querySelector<HTMLButtonElement>(
      '[data-testid="lista-contagens"] button',
    );
    expect(botao).not.toBeNull();
    // happy-dom devolve getClientRects() vazio por padrão; simula elemento visível na tela.
    if (botao) {
      vi.spyOn(botao, "getClientRects").mockReturnValue([new DOMRect(0, 0, 100, 40)] as never);
    }

    act(() => botao?.click());
    const painel = document.querySelector('[data-testid="painel-evento"]');
    expect(painel).not.toBeNull();

    const fechar = [...(painel?.querySelectorAll("button") ?? [])].find(
      (b) => b.textContent === "Fechar" || b.getAttribute("aria-label") === "Fechar",
    );
    expect(fechar).not.toBeUndefined();
    await act(async () => {
      fechar?.click();
      await new Promise((r) => setTimeout(r, 0));
    });

    expect(document.querySelector('[data-testid="painel-evento"]')).toBeNull();
    expect(document.activeElement).toBe(botao);
  });
  it("com a prova nos dois cards, o foco volta à contagem mesmo após a linha sair e voltar", async () => {
    // happy-dom não faz layout: todo elemento conta como visível.
    const rects = vi
      .spyOn(Element.prototype, "getClientRects")
      .mockReturnValue([new DOMRect(0, 0, 100, 40)] as never);
    try {
      const grupos = proximosPrazos([eventoDentro], [concursoBase], HOJE);
      const prazos = grupos.proximos;
      const itemContagem = montarContagem(concursoBase, eventoDentro);
      const itensPainel: EventoPainel[] = prazos.map((p) => paraPainel(p, []));
      const tela = (visivel: boolean) => (
        <AvisosProvider>
          <PainelEventoProvider itens={visivel ? itensPainel : []} origem={{ de: "dashboard" }}>
            <ListaPrazos prazos={visivel ? prazos : []} />
            {visivel ? <ListaContagens itens={[itemContagem]} /> : null}
          </PainelEventoProvider>
        </AvisosProvider>
      );
      const botaoContagem = () =>
        container.querySelector<HTMLButtonElement>('[data-testid="lista-contagens"] button');

      renderizar(tela(true));
      const original = botaoContagem();
      act(() => original?.click());
      const painel = document.querySelector('[data-testid="painel-evento"]');
      const concluir = [...(painel?.querySelectorAll("button") ?? [])].find((b) =>
        b.textContent?.includes("Marcar como concluído"),
      );
      await act(async () => {
        concluir?.click();
      });

      // Revalidação: a prova sai dos dois cards; "Desfazer" e ela volta (novos nós).
      renderizar(tela(false));
      const desfazer = [...document.querySelectorAll("button")].find(
        (b) => b.textContent === "Desfazer",
      );
      await act(async () => {
        desfazer?.click();
      });
      renderizar(tela(true));
      const novo = botaoContagem();
      expect(novo).not.toBe(original);

      const fechar = [
        ...(document.querySelector('[data-testid="painel-evento"]')?.querySelectorAll("button") ??
          []),
      ].find((b) => b.textContent === "Fechar" || b.getAttribute("aria-label") === "Fechar");
      await act(async () => {
        fechar?.click();
        await new Promise((r) => setTimeout(r, 50));
      });

      expect(document.querySelector('[data-testid="painel-evento"]')).toBeNull();
      // Não a linha de "Próximos prazos", que vem antes no DOM com a mesma chave.
      expect(document.activeElement).toBe(novo);
    } finally {
      rects.mockRestore();
    }
  });

  it("ListaPrazos não aninha <a> dentro de <button>, e o painel exibe o atalho de Maps/link (#142)", () => {
    const eventoEndereco = {
      ...eventoDentro,
      id: 301,
      local: "Av. Paulista, 1000",
      localTipo: "ENDERECO" as const,
    };
    const eventoLink = {
      ...eventoDentro,
      id: 302,
      tipo: "FIM_INSCRICOES" as const,
      titulo: "Inscrições",
      data: "2026-11-12",
      local: "https://banca.org.br/inscricao",
      localTipo: "LINK" as const,
    };
    const grupos = proximosPrazos([eventoEndereco, eventoLink], [concursoBase], HOJE);
    const prazos = grupos.proximos;
    const itensPainel = prazos.map((p) => paraPainel(p, []));

    renderizar(
      <AvisosProvider>
        <PainelEventoProvider itens={itensPainel} origem={{ de: "dashboard" }}>
          <ListaPrazos prazos={prazos} />
        </PainelEventoProvider>
      </AvisosProvider>,
    );

    const botoes = container.querySelectorAll("button");
    for (const botao of botoes) {
      expect(botao.querySelector("a")).toBeNull();
    }

    const botaoEndereco = container.querySelector<HTMLButtonElement>(
      '[data-painel-chave="evento-301"]',
    );
    act(() => botaoEndereco?.click());
    const painel = document.querySelector('[data-testid="painel-evento"]');
    expect(painel?.querySelector('a[href*="google.com/maps"]')).not.toBeNull();
  });
});
