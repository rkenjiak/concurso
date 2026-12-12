import { CalendarClock } from "lucide-react";
import { COR_URGENCIA } from "@/components/evento/urgencia";
import { type Contagem, type DestaqueContagem, urgenciaContagem } from "@/domain/contagem";
import { nomePrazo } from "@/domain/prazos";
import { formatarData } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Cores do destaque a partir do mapa único de urgência (#100). */
export function estiloDestaque(destaque: DestaqueContagem): string {
  const cor = COR_URGENCIA[urgenciaContagem(destaque)];
  return cn(cor.borda, cor.fundo);
}

/** Número grande + legenda ("12 dias", "hoje", "amanhã"). */
export function Numero({ contagem }: { contagem: Contagem }) {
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
