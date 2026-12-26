import { describe, expect, it } from "vitest";
import { conferirBranch, notasDaVersao, validarVersao } from "./release";

const CHANGELOG = `# Changelog

## [Unreleased]

## [1.10.0] - 2026-02-01

### Adicionado

- Item novo
  com continuação.

## [1.1.0] - 2026-01-01

## [1.0.0] - 2025-12-01

- Primeira versão.
`;

describe("validarVersao", () => {
  it("aceita X.Y.Z", () => {
    expect(validarVersao("2.12.2")).toBe("2.12.2");
  });

  it.each(["v2.12.2", "2.12", "02.1.0", "2.0.0-beta.1", "", undefined])("recusa %s", (versao) => {
    expect(() => validarVersao(versao)).toThrow(/Versão inválida/);
  });
});

describe("notasDaVersao", () => {
  it("extrai só a seção pedida, sem o título", () => {
    expect(notasDaVersao(CHANGELOG, "1.10.0")).toBe(
      "### Adicionado\n\n- Item novo\n  com continuação.",
    );
  });

  it("extrai a última seção do arquivo", () => {
    expect(notasDaVersao(CHANGELOG, "1.0.0")).toBe("- Primeira versão.");
  });

  it("falha se a seção não existir", () => {
    expect(() => notasDaVersao(CHANGELOG, "1.1")).toThrow(/não encontrada/);
  });

  it("falha se a seção estiver sem itens", () => {
    expect(() => notasDaVersao(CHANGELOG, "1.1.0")).toThrow(/sem itens/);
  });
});

describe("conferirBranch", () => {
  it("exige a mesma versão em release/*", () => {
    expect(() => conferirBranch("release/1.10.0", "1.10.0")).not.toThrow();
    expect(() => conferirBranch("release/1.11.0", "1.10.0")).toThrow(/não corresponde/);
  });

  it("deixa livre o nome de hotfix/*", () => {
    expect(() => conferirBranch("hotfix/login", "1.10.1")).not.toThrow();
  });
});
