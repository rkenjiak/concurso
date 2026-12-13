import { describe, expect, it } from "vitest";
import {
  ACAO_ADMIN,
  ESCOLARIDADE,
  ESFERA,
  FASE,
  MOTIVO_SEM_ACESSO,
  ORIGEM_ACESSO,
  PAPEL,
  SITUACAO_FASE,
  STATUS,
  STATUS_FEEDBACK,
  TIPO_EVENTO,
  TIPO_FEEDBACK,
  TIPO_LINK,
  TIPO_LOCAL,
  UF,
} from "./enums";
import {
  DESCRICAO_STATUS,
  opcoes,
  ROTULO_ACAO_ADMIN,
  ROTULO_ESCOLARIDADE,
  ROTULO_ESFERA,
  ROTULO_FASE,
  ROTULO_LOCAL_TEXTO,
  ROTULO_MOTIVO_SEM_ACESSO,
  ROTULO_ORIGEM_ACESSO,
  ROTULO_PAPEL,
  ROTULO_SITUACAO_FASE,
  ROTULO_STATUS,
  ROTULO_STATUS_FEEDBACK,
  ROTULO_TIPO_EVENTO,
  ROTULO_TIPO_FEEDBACK,
  ROTULO_TIPO_LINK,
  ROTULO_TIPO_LOCAL,
  ROTULO_UF,
  rotuloTipoLocal,
} from "./labels";

const pares: [string, readonly string[], Readonly<Record<string, string>>][] = [
  ["Status", STATUS, ROTULO_STATUS],
  ["Status (descrição)", STATUS, DESCRICAO_STATUS],
  ["Esfera", ESFERA, ROTULO_ESFERA],
  ["Escolaridade", ESCOLARIDADE, ROTULO_ESCOLARIDADE],
  ["TipoLink", TIPO_LINK, ROTULO_TIPO_LINK],
  ["TipoEvento", TIPO_EVENTO, ROTULO_TIPO_EVENTO],
  ["TipoLocal", TIPO_LOCAL, ROTULO_TIPO_LOCAL],
  ["Fase", FASE, ROTULO_FASE],
  ["SituacaoFase", SITUACAO_FASE, ROTULO_SITUACAO_FASE],
  ["UF", UF, ROTULO_UF],
  ["Papel", PAPEL, ROTULO_PAPEL],
  ["AcaoAdmin", ACAO_ADMIN, ROTULO_ACAO_ADMIN],
  ["OrigemAcesso", ORIGEM_ACESSO, ROTULO_ORIGEM_ACESSO],
  ["MotivoSemAcesso", MOTIVO_SEM_ACESSO, ROTULO_MOTIVO_SEM_ACESSO],
  ["TipoFeedback", TIPO_FEEDBACK, ROTULO_TIPO_FEEDBACK],
  ["StatusFeedback", STATUS_FEEDBACK, ROTULO_STATUS_FEEDBACK],
];

describe("labels", () => {
  it.each(pares)("%s: todo valor tem rótulo não vazio e não há sobras", (_, valores, rotulos) => {
    expect(Object.keys(rotulos).sort()).toEqual([...valores].sort());
    for (const v of valores) expect(rotulos[v]?.trim()).not.toBe("");
  });

  it("rótulos de status são únicos e em pt-BR", () => {
    const valores = Object.values(ROTULO_STATUS);
    expect(new Set(valores).size).toBe(valores.length);
    expect(ROTULO_STATUS.NAO_INSCRITO).toBe("Não inscrito");
    expect(ROTULO_STATUS.AGUARDANDO_RESULTADO).toBe("Aguardando resultado");
  });

  it("UF tem as 27 unidades federativas", () => {
    expect(UF).toHaveLength(27);
    expect(ROTULO_UF.SP).toBe("São Paulo");
  });

  it("opcoes() mantém a ordem do enum", () => {
    expect(opcoes(ESFERA, ROTULO_ESFERA)).toEqual([
      { valor: "FEDERAL", rotulo: "Federal" },
      { valor: "ESTADUAL", rotulo: "Estadual" },
      { valor: "MUNICIPAL", rotulo: "Municipal" },
      { valor: "DISTRITAL", rotulo: "Distrital" },
    ]);
  });

  it("rotuloTipoLocal cobre Texto (null), Endereço e Link", () => {
    expect(ROTULO_LOCAL_TEXTO).toBe("Texto");
    expect(rotuloTipoLocal(null)).toBe("Texto");
    expect(rotuloTipoLocal("ENDERECO")).toBe("Endereço");
    expect(rotuloTipoLocal("LINK")).toBe("Link");
  });
});
