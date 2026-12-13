// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvisosProvider } from "@/components/avisos/avisos";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { type EventoItem, EventosConcurso, FormularioEvento } from "./eventos-concurso";

const acoes = vi.hoisted(() => ({
  salvarEvento: vi.fn(async () => ({ ok: true as const, data: { id: 1 } })),
  excluirEvento: vi.fn(async () => ({ ok: true as const, data: null })),
  alternarConcluido: vi.fn(async () => ({ ok: true as const, data: { pendencia: null } })),
}));

vi.mock("@/server/actions/eventos", () => ({
  salvarEvento: acoes.salvarEvento,
  excluirEvento: acoes.excluirEvento,
  alternarConcluido: acoes.alternarConcluido,
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn() }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

const renderizar = (el: React.ReactNode) => act(() => root.render(el));

/** Atualiza um input controlado/registrado no React 19 + happy-dom. */
function digitar(input: HTMLInputElement, valor: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, valor);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function montarFormulario(evento: EventoItem | null = null) {
  const aoConcluir = vi.fn();
  const aoCancelar = vi.fn();
  renderizar(
    <Dialog open>
      <DialogContent>
        <FormularioEvento
          concursoId={7}
          evento={evento}
          aoConcluir={aoConcluir}
          aoCancelar={aoCancelar}
        />
      </DialogContent>
    </Dialog>,
  );
  return { aoConcluir, aoCancelar };
}

const botaoTipoLocal = (rotulo: "Endereço" | "Link") =>
  [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Tipo de local"] button')].find(
    (b) => b.textContent?.trim() === rotulo,
  );

describe("FormularioEvento — local tipado (#142)", () => {
  it("adapta tipo, inputMode e placeholder ao alternar entre Endereço e Link", () => {
    montarFormulario(null);
    const input = document.getElementById("evento-local") as HTMLInputElement;
    const btnEndereco = botaoTipoLocal("Endereço");
    const btnLink = botaoTipoLocal("Link");

    expect(btnEndereco?.getAttribute("aria-pressed")).toBe("true");
    expect(btnLink?.getAttribute("aria-pressed")).toBe("false");
    expect(input.type).toBe("text");
    expect(input.getAttribute("inputmode")).toBe("text");
    expect(input.placeholder).toContain("Escola");

    act(() => btnLink?.click());
    expect(btnEndereco?.getAttribute("aria-pressed")).toBe("false");
    expect(btnLink?.getAttribute("aria-pressed")).toBe("true");
    expect(input.type).toBe("url");
    expect(input.getAttribute("inputmode")).toBe("url");
    expect(input.placeholder).toContain("https://");
  });

  it("rejeita javascript: quando o tipo é Link e aceita URL https válida", async () => {
    const { aoConcluir } = montarFormulario(null);
    const data = document.getElementById("evento-data") as HTMLInputElement;
    const local = document.getElementById("evento-local") as HTMLInputElement;
    const form = document.querySelector("form") as HTMLFormElement;

    act(() => {
      digitar(data, "2026-12-10");
      botaoTipoLocal("Link")?.click();
      digitar(local, "javascript:alert(1)");
    });

    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(acoes.salvarEvento).not.toHaveBeenCalled();
    expect(document.getElementById("evento-local-erro")?.textContent).toContain("http://");

    act(() => digitar(local, "https://banca.org.br/inscricao"));
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(acoes.salvarEvento).toHaveBeenCalledWith(
      7,
      null,
      expect.objectContaining({
        local: "https://banca.org.br/inscricao",
        localTipo: "LINK",
      }),
    );
    expect(aoConcluir).toHaveBeenCalled();
  });

  it("preserva evento legado sem tipo até o usuário escolher Endereço ou Link", async () => {
    montarFormulario({
      id: 42,
      tipo: "PROVA_OBJETIVA",
      titulo: null,
      data: "2026-12-10",
      hora: "09:00",
      local: "Online",
      localTipo: null,
      observacao: null,
      concluido: false,
    });

    expect(botaoTipoLocal("Endereço")?.getAttribute("aria-pressed")).toBe("false");
    expect(botaoTipoLocal("Link")?.getAttribute("aria-pressed")).toBe("false");
    expect(document.getElementById("evento-local-dica")?.textContent).toContain(
      "Sem tipo definido",
    );

    const form = document.querySelector("form") as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(acoes.salvarEvento).toHaveBeenCalledWith(
      7,
      42,
      expect.objectContaining({ local: "Online", localTipo: "" }),
    );
  });
});

describe("EventosConcurso — exibição de local e observação (#142)", () => {
  it("renderiza link, endereço com Maps, legado sem link e observação em Markdown com quebras", () => {
    const eventos: EventoItem[] = [
      {
        id: 1,
        tipo: "INICIO_INSCRICOES",
        titulo: null,
        data: "2026-12-01",
        hora: null,
        local: "https://banca.org.br/inscricao",
        localTipo: "LINK",
        observacao: "Abrir https://banca.org.br/edital\nTaxa até 18h",
        concluido: false,
      },
      {
        id: 2,
        tipo: "PROVA_OBJETIVA",
        titulo: null,
        data: "2026-12-10",
        hora: "13:00",
        local: "Av. Paulista, 1000",
        localTipo: "ENDERECO",
        observacao: null,
        concluido: false,
      },
      {
        id: 3,
        tipo: "OUTRO",
        titulo: "Reunião",
        data: "2026-12-15",
        hora: null,
        local: "A definir",
        localTipo: null,
        observacao: null,
        concluido: false,
      },
    ];

    renderizar(
      <AvisosProvider>
        <EventosConcurso concursoId={7} eventos={eventos} />
      </AvisosProvider>,
    );

    const liLink = container.querySelector("#evento-1");
    const linkLocal = liLink?.querySelector<HTMLAnchorElement>(
      'a[href="https://banca.org.br/inscricao"]',
    );
    expect(linkLocal).not.toBeNull();
    expect(linkLocal?.getAttribute("title")).toBe("https://banca.org.br/inscricao");
    expect(linkLocal?.getAttribute("target")).toBe("_blank");
    expect(linkLocal?.getAttribute("rel")).toBe("noopener noreferrer");

    const linkObs = liLink?.querySelector<HTMLAnchorElement>(
      'a[href="https://banca.org.br/edital"]',
    );
    expect(linkObs).not.toBeNull();
    expect(liLink?.querySelector("br")).not.toBeNull();

    const liEndereco = container.querySelector("#evento-2");
    const linkMaps = liEndereco?.querySelector<HTMLAnchorElement>('a[href*="google.com/maps"]');
    expect(linkMaps).not.toBeNull();
    expect(linkMaps?.getAttribute("aria-label")).toBe(
      "Abrir Av. Paulista, 1000 no Google Maps (nova aba)",
    );

    const liLegado = container.querySelector("#evento-3");
    expect(liLegado?.textContent).toContain("A definir");
    expect(liLegado?.querySelector("a")).toBeNull();
  });
});
