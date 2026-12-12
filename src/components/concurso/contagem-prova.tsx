"use client";

import { CalendarClock } from "lucide-react";
import { MarcadorConcurso } from "@/components/concurso/marcador-concurso";
import { NomeEvento } from "@/components/evento/nome-evento";
import { BotaoAbrirEvento, usePainelEvento } from "@/components/evento/painel-evento";
import { COR_URGENCIA } from "@/components/evento/urgencia";
import { type Contagem, type DestaqueContagem, urgenciaContagem } from "@/domain/contagem";
import type { CorConcurso } from "@/domain/cores";
import { nomePrazo } from "@/domain/prazos";
import { formatarData } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Cores do destaque a partir do mapa único de urgência (#100). */
function estiloDestaque(destaque: DestaqueContagem): string {
  const cor = COR_URGENCIA[urgenciaContagem(destaque)];
  return cn(cor.borda, cor.fundo);
}

/** Número grande + legenda ("12 dias", "hoje", "amanhã"). */
function Numero({ contagem }: { contagem: Contagem }) {
  if (contagem.destaque === "HOJE") return <span className="font-semibold">Hoje</span>;
  if (contagem.destaque === "AMANHA") return <span className="font-semibold">Amanhã</span>;
  return (
    <span>
      <span className="font-semibold tabular-nums">{contagem.dias}</span> dias
    </span>
  );
}

/**
 * Contagem regressiva até a próxima prova do concurso (#84), para a página do concurso. O texto
 * acessível ("Prova objetiva em 12 dias, 14/11/2026") vai num trecho `sr-only`: `aria-label` em
 * elemento estático nem sempre é lido.
 */
export function ContagemProva({ contagem, className }: { contagem: Contagem; className?: string }) {
  return (
    <p
      role="note"
      data-testid="contagem-prova"
      data-destaque={contagem.destaque}
      className={cn(
        "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm",
        estiloDestaque(contagem.destaque),
        className,
      )}
    >
      <CalendarClock className="size-4 shrink-0" aria-hidden />
      <span className="sr-only">{contagem.rotulo}</span>
      <span aria-hidden>
        {nomePrazo(contagem.evento)}: {contagem.texto} ·{" "}
        <span className="tabular-nums">{formatarData(contagem.evento.data)}</span>
        {contagem.evento.hora ? ` às ${contagem.evento.hora}` : null}
      </span>
    </p>
  );
}

export interface ItemContagem {
  concursoId: number;
  orgao: string;
  cargo: string;
  cor: CorConcurso;
  icone: string | null;
  contagem: Contagem;
}

/**
 * Lista das próximas provas no dashboard (#84), da mais próxima para a mais distante. Cada item
 * abre o painel do evento (#138); precisa de um `PainelEventoProvider` acima.
 */
export function ListaContagens({ itens }: { itens: readonly ItemContagem[] }) {
  const painel = usePainelEvento();
  return (
    <ul className="space-y-2" data-testid="lista-contagens">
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
