// Confere a versão a liberar e extrai as notas do CHANGELOG. Usado no CI (PRs para a master) e no
// release.yml. Roda direto no Node, sem `pnpm install`: só importa módulos nativos.
//
//   node scripts/release.ts versao                  # versão do package.json (ex.: 2.12.2)
//   node scripts/release.ts notas                   # notas dessa versão no CHANGELOG.md
//   node scripts/release.ts conferir release/2.12.2 # falha se a versão não puder ser liberada
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function validarVersao(versao: unknown): string {
  if (typeof versao !== "string" || !SEMVER.test(versao)) {
    throw new Error(`Versão inválida no package.json: "${versao}" (use X.Y.Z).`);
  }
  return versao;
}

/** Conteúdo da seção `## [X.Y.Z]`; falha se ela não existir ou não tiver nenhum item. */
export function notasDaVersao(changelog: string, versao: string): string {
  const linhas = changelog.split(/\r?\n/);
  const inicio = linhas.findIndex((linha) => linha.startsWith(`## [${versao}]`));
  if (inicio < 0) throw new Error(`Seção [${versao}] não encontrada no CHANGELOG.md.`);

  const resto = linhas.slice(inicio + 1);
  const fim = resto.findIndex((linha) => linha.startsWith("## ["));
  const secao = fim < 0 ? resto : resto.slice(0, fim);
  if (!secao.some((linha) => /^\s*[-*] \S/.test(linha))) {
    throw new Error(`Seção [${versao}] do CHANGELOG.md está sem itens.`);
  }
  return secao.join("\n").trim();
}

/** `release/X.Y.Z` tem que trazer a mesma versão do package.json; `hotfix/*` tem nome livre. */
export function conferirBranch(branch: string, versao: string): void {
  if (branch.startsWith("release/") && branch !== `release/${versao}`) {
    throw new Error(`A branch "${branch}" não corresponde à versão ${versao} do package.json.`);
  }
}

function executar([comando, branch]: string[]): string {
  const versao = validarVersao(JSON.parse(readFileSync("package.json", "utf8")).version);
  if (comando === "versao") return versao;

  const notas = notasDaVersao(readFileSync("CHANGELOG.md", "utf8"), versao);
  if (comando === "notas") return notas;
  if (comando === "conferir" && branch) {
    conferirBranch(branch, versao);
    return `OK: ${versao} pode ser liberada.`;
  }
  throw new Error("Uso: node scripts/release.ts versao | notas | conferir <branch>");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(executar(process.argv.slice(2)));
  } catch (erro) {
    console.error(`::error::${erro instanceof Error ? erro.message : erro}`);
    process.exitCode = 1;
  }
}
