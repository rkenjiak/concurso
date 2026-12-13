/** Schema de evento do concurso (RF04). */
import { z } from "zod";
import { TIPO_EVENTO, TIPO_LOCAL } from "@/domain/enums";
import { ehDataISO } from "../tz";
import { enumOpcional, textoOpcional } from "./comum";
import { ehUrlHttp } from "./link";

const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Limite do campo `local` quando é endereço ou texto simples sem tipo. */
export const MAX_LOCAL_ENDERECO = 200;
/** Limite do campo `local` quando é URL (`localTipo = "LINK"`), alinhado a `linkSchema`. */
export const MAX_LOCAL_LINK = 2000;

export const eventoSchema = z
  .object({
    tipo: z.enum(TIPO_EVENTO, { error: "Selecione o tipo." }),
    titulo: textoOpcional(120),
    data: z
      .string({ error: "Informe a data." })
      .trim()
      .min(1, "Informe a data.")
      .refine(ehDataISO, "Data inválida."),
    hora: z
      .string()
      .trim()
      .refine((v) => v === "" || RE_HORA.test(v), "Hora inválida (use HH:mm).")
      .transform((v) => (v === "" ? null : v)),
    local: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : v)),
    localTipo: enumOpcional(TIPO_LOCAL, "Tipo de local inválido."),
    observacao: textoOpcional(1000),
    concluido: z.boolean(),
  })
  .superRefine((dados, ctx) => {
    if (dados.local === null) return;
    if (dados.localTipo === "LINK") {
      if (dados.local.length > MAX_LOCAL_LINK) {
        ctx.addIssue({
          code: "custom",
          path: ["local"],
          message: "URL longa demais.",
        });
      } else if (!ehUrlHttp(dados.local)) {
        ctx.addIssue({
          code: "custom",
          path: ["local"],
          message: "Informe uma URL começando com http:// ou https://.",
        });
      }
      return;
    }
    if (dados.localTipo === "ENDERECO" && ehUrlHttp(dados.local)) {
      ctx.addIssue({
        code: "custom",
        path: ["local"],
        message: "Parece um link; selecione Link.",
      });
      return;
    }
    if (dados.local.length > MAX_LOCAL_ENDERECO) {
      ctx.addIssue({
        code: "custom",
        path: ["local"],
        message: `Use no máximo ${MAX_LOCAL_ENDERECO} caracteres.`,
      });
    }
  })
  .transform((dados) => ({
    ...dados,
    // Sem local preenchido, descarta o tipo para não persistir `local_tipo` órfão.
    localTipo: dados.local === null ? null : dados.localTipo,
  }));

export type EventoFormValores = z.input<typeof eventoSchema>;
export type EventoDados = z.output<typeof eventoSchema>;

export const VALORES_INICIAIS_EVENTO: EventoFormValores = {
  tipo: "INICIO_INSCRICOES",
  titulo: "",
  data: "",
  hora: "",
  local: "",
  localTipo: "",
  observacao: "",
  concluido: false,
};

export const concluidoSchema = z.boolean({ error: "Valor inválido." });
