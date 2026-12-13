import { expect, test } from "@playwright/test";
import { ehMesISO } from "../src/domain/calendario";
import { formatarMes } from "../src/lib/format";
import { cadastrarConcurso, emDias, unico } from "./utils";

// Fluxo de cadastro de eventos (#100, Fase 1c: D9 e D13).

test("concurso novo abre na aba Eventos com estado vazio; salvar e adicionar outro; cancelar", async ({
  page,
}) => {
  const id = unico();
  const url = await cadastrarConcurso(page, { orgao: `Fluxo eventos ${id}`, cargo: "Analista" });

  // Aba Eventos selecionada, estado vazio orientativo e nenhum modal aberto sozinho.
  await expect(page.getByRole("tab", { name: /^Eventos/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const vazio = page.getByRole("region", { name: "Cadastre as datas deste concurso" });
  await expect(vazio).toContainText("dashboard, o calendário e os avisos");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // "Salvar e adicionar outro": salva, limpa o formulário e devolve o foco ao 1º campo.
  await vazio.getByRole("button", { name: "Adicionar evento" }).click();
  const dialogo = page.getByRole("dialog", { name: "Novo evento" });
  await dialogo.getByLabel("Tipo").selectOption({ label: "Fim das inscrições" });
  await dialogo.getByLabel("Título").fill(`Inscrições ${id}`);
  await dialogo.getByLabel("Data").fill(emDias(10));
  await dialogo.getByRole("button", { name: "Salvar e adicionar outro" }).click();
  await expect(dialogo.getByRole("status")).toHaveText(
    `“Inscrições ${id}” salvo. Preencha o próximo evento.`,
  );
  await expect(dialogo.getByLabel("Tipo")).toBeFocused();
  await expect(dialogo.getByLabel("Título")).toHaveValue("");
  await expect(dialogo.getByLabel("Data")).toHaveValue("");
  await expect(
    page.locator('li[id^="evento-"]').filter({ hasText: `Inscrições ${id}` }),
  ).toBeAttached();

  await dialogo.getByLabel("Tipo").selectOption({ label: "Prova objetiva" });
  await dialogo.getByLabel("Título").fill(`Prova ${id}`);
  await dialogo.getByLabel("Data").fill(emDias(40));
  await dialogo.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(dialogo).toBeHidden();
  await expect(page.getByText(`Inscrições ${id}`, { exact: true })).toBeVisible();
  await expect(page.getByText(`Prova ${id}`, { exact: true })).toBeVisible();
  await expect(vazio).toBeHidden();

  // Cancelar fecha o modal sem salvar (com alterações, depois de confirmar o descarte, D10); na
  // edição não há "Salvar e adicionar outro".
  await page.getByRole("button", { name: "Adicionar evento" }).click();
  await dialogo.getByLabel("Título").fill(`Descartado ${id}`);
  await dialogo.getByRole("button", { name: "Cancelar" }).click();
  await page
    .getByRole("alertdialog", { name: "Descartar alterações?" })
    .getByRole("button", { name: "Descartar e sair" })
    .click();
  await expect(dialogo).toBeHidden();
  await expect(page.getByText(`Descartado ${id}`)).toHaveCount(0);
  await page.getByRole("button", { name: `Editar evento Prova ${id}` }).click();
  const edicao = page.getByRole("dialog", { name: "Editar evento" });
  await expect(edicao.getByRole("button", { name: "Salvar e adicionar outro" })).toHaveCount(0);
  await edicao.getByRole("button", { name: "Cancelar" }).click();
  await expect(edicao).toBeHidden();

  // Cancelar do formulário do concurso vai para rota fixa, mesmo sem histórico.
  const detalhe = new URL(url).pathname;
  await page.goto(`${detalhe}/editar`);
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page).toHaveURL(url);
  await page.goto("/concursos/novo");
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page).toHaveURL(/\/concursos$/);
});

test("dashboard: “Ver mais” das próximas provas abre o calendário no mês da 7ª (#100)", async ({
  page,
}) => {
  // Garante mais de 6 contagens (uma por concurso em andamento com prova futura).
  const id = unico();
  for (let i = 0; i < 7; i++) {
    await cadastrarConcurso(page, { orgao: `Ver mais ${id} ${i}`, cargo: "Analista" });
    await page.getByRole("button", { name: "Adicionar evento" }).click();
    const dialogo = page.getByRole("dialog", { name: "Novo evento" });
    await dialogo.getByLabel("Tipo").selectOption({ label: "Prova objetiva" });
    await dialogo.getByLabel("Data").fill(emDias(20 + i * 15));
    await dialogo.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(dialogo).toBeHidden();
  }

  await page.goto("/");
  await expect(page.getByTestId("lista-contagens").getByRole("listitem")).toHaveCount(6);
  const link = page.getByRole("link", { name: /^Ver mais \d+ a partir de / });
  const href = (await link.getAttribute("href")) ?? "";
  const mes = /^\/calendario\?mes=(\d{4}-\d{2})$/.exec(href)?.[1] ?? "";
  expect(ehMesISO(mes)).toBe(true);
  await expect(link).toHaveText(new RegExp(` a partir de ${formatarMes(mes)}$`));
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/calendario\\?mes=${mes}$`));
});

test("eventos: local tipado (Texto / Endereço / Link), navegação por setas e observação em Markdown (#142)", async ({
  page,
}) => {
  const id = unico();
  await cadastrarConcurso(page, { orgao: `Local tipado ${id}`, cargo: "Analista" });

  // 1) Evento novo começa em Texto: "A definir" não ganha atalho do Google Maps.
  await page.getByRole("button", { name: "Adicionar evento" }).click();
  const dialogo = page.getByRole("dialog", { name: "Novo evento" });
  const radTexto = dialogo.getByRole("radio", { name: "Texto" });
  const radEndereco = dialogo.getByRole("radio", { name: "Endereço" });
  const radLink = dialogo.getByRole("radio", { name: "Link" });
  await expect(radTexto).toBeChecked();

  await dialogo.getByLabel("Tipo").selectOption({ label: "Outro" });
  await dialogo.getByLabel("Título").fill(`Reunião ${id}`);
  await dialogo.getByLabel("Data").fill(emDias(5));
  await dialogo.getByLabel("Local").fill("A definir");
  await dialogo.getByRole("button", { name: "Salvar e adicionar outro" }).click();
  await expect(dialogo.getByRole("status")).toContainText(`Reunião ${id}`);
  await expect(radTexto).toBeChecked();

  // 2) Navegação por setas no grupo de rádio: Texto → Endereço; URL marcada como Endereço é recusada.
  await radTexto.focus();
  await page.keyboard.press("ArrowRight");
  await expect(radEndereco).toBeChecked();
  await dialogo.getByLabel("Tipo").selectOption({ label: "Prova objetiva" });
  await dialogo.getByLabel("Título").fill(`Prova ${id}`);
  await dialogo.getByLabel("Data").fill(emDias(15));
  await dialogo.getByLabel("Local").fill("https://banca.org.br/prova");
  await dialogo.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(dialogo.getByText("Parece um link; selecione Link.")).toBeVisible();

  // Corrige para um endereço real e salva.
  await dialogo.getByLabel("Local").fill("Av. Paulista, 1000");
  await dialogo.getByRole("button", { name: "Salvar e adicionar outro" }).click();
  await expect(dialogo.getByRole("status")).toContainText(`Prova ${id}`);

  // 3) Modo Link + observação com link clicável e cabeçalho neutralizado.
  await dialogo.getByText("Link", { exact: true }).click();
  await expect(radLink).toBeChecked();
  await dialogo.getByLabel("Tipo").selectOption({ label: "Início das inscrições" });
  await dialogo.getByLabel("Título").fill(`Portal ${id}`);
  await dialogo.getByLabel("Data").fill(emDias(2));
  await dialogo.getByLabel("Local").fill("https://banca.org.br/inscricao");
  await dialogo
    .getByLabel("Observação")
    .fill("# Atenção\nVeja https://banca.org.br/edital\nLevar documento");
  await dialogo.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(dialogo).toBeHidden();

  const itemTexto = page.locator('li[id^="evento-"]').filter({ hasText: `Reunião ${id}` });
  await expect(itemTexto).toContainText("A definir");
  await expect(itemTexto.getByRole("link")).toHaveCount(0);

  const itemEndereco = page.locator('li[id^="evento-"]').filter({ hasText: `Prova ${id}` });
  await expect(
    itemEndereco.getByRole("link", { name: /Abrir Av\. Paulista, 1000 no Google Maps/ }),
  ).toBeVisible();

  const itemLink = page.locator('li[id^="evento-"]').filter({ hasText: `Portal ${id}` });
  await expect(
    itemLink.getByRole("link", { name: /https:\/\/banca\.org\.br\/inscricao/ }),
  ).toBeVisible();
  await expect(itemLink.getByRole("link", { name: "https://banca.org.br/edital" })).toBeVisible();
  await expect(itemLink.locator("h1, h2, hr")).toHaveCount(0);
  await expect(itemLink).toContainText("Atenção");
});
