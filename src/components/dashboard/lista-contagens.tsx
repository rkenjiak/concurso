"use client";

import { estiloDestaque, Numero } from "@/components/concurso/contagem-prova";
import { MarcadorConcurso } from "@/components/concurso/marcador-concurso";
import { NomeEvento } from "@/components/evento/nome-evento";
import { BotaoAbrirEvento, usePainelEvento } from "@/components/evento/painel-evento";
import type { Contagem } from "@/domain/contagem";
import type { CorConcurso } from "@/domain/cores";
import { nomePrazo } from "@/domain/prazos";
import { formatarData } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Item de "Próximas provas": só o que a linha exibe (o painel recebe o resto via provider). */
export interface ItemContagem {
  concursoId: number;
  orgao: string;
  cargo: string;
  cor: CorConcurso;
  icone: string | null;
  contagem: Contagem;
}

/** Escopo dos gatilhos da contagem: o foco volta a esta lista quando a prova está nos dois cards. */
export const LISTA_CONTAGENS = "contagens";

/**
 * Lista das próximas provas no dashboard (#84), da mais próxima para a mais distante. Cada item
 * abre o painel do evento (#138); precisa de um `PainelEventoProvider` acima.
 */
export function ListaContagens({ itens }: { itens: readonly ItemContagem[] }) {
  const painel = usePainelEvento();
  return (
    <ul className="space-y-2" data-testid="lista-contagens" data-painel-lista={LISTA_CONTAGENS}>
      {itens.map((c) => {
        const chave = `evento-${c.contagem.evento.id}`;
        // A contagem só lista provas pendentes: concluído aqui é o estado otimista do painel.
        const concluido = painel.concluido(chave, false);
        return (
          <li key={c.concursoId} data-concluido={concluido || undefined}>
            <BotaoAbrirEvento
              chave={chave}
              data-destaque={c.contagem.destaque}
              className={cn(
                "flex w-full cursor-pointer items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-ring",
                c.contagem.destaque !== "NORMAL" && estiloDestaque(c.contagem.destaque),
                concluido && "opacity-60",
              )}
            >
              {/* Nome acessível = texto visível + complemento (WCAG 2.5.3, comando de voz). */}
              <span className="block w-16 shrink-0 text-center text-sm leading-tight">
                <Numero contagem={c.contagem} />
              </span>
              <span className="block min-w-0 flex-1 space-y-0.5 text-foreground">
                <span className="flex items-center gap-1.5 truncate font-medium text-sm">
                  <MarcadorConcurso cor={c.cor} icone={c.icone} tamanho="sm" />
                  <span className="truncate">{c.orgao}</span>
                </span>
                <span className="sr-only">
                  {c.cargo}. {c.contagem.rotulo}.
                </span>
                <span className="block truncate text-muted-foreground text-xs">
                  <NomeEvento nome={nomePrazo(c.contagem.evento)} concluido={concluido} /> ·{" "}
                  {formatarData(c.contagem.evento.data)}
                  {c.contagem.evento.hora ? ` às ${c.contagem.evento.hora}` : null}
                </span>
              </span>
            </BotaoAbrirEvento>
          </li>
        );
      })}
    </ul>
  );
}
