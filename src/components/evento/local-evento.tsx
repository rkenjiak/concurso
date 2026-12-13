import { ExternalLink } from "lucide-react";
import type { TipoLocal } from "@/domain/enums";
import { ehUrlHttp } from "@/lib/schemas/link";
import { cn } from "@/lib/utils";

/** URL universal do Google Maps (abre o app no celular e o site no desktop). */
export function urlGoogleMaps(endereco: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}`;
}

interface LocalEventoProps {
  local: string;
  localTipo: TipoLocal | null;
  /** Em listas compactas (aba Eventos), trunca o texto com `title` completo. */
  truncar?: boolean;
}

const CLASSE_LINK =
  "inline-flex items-center gap-1 rounded-sm text-primary underline underline-offset-4 hover:text-primary/80 focus-visible:outline-2 focus-visible:outline-ring max-md:-my-2 max-md:min-h-11 max-md:px-1 pointer-coarse:-my-2 pointer-coarse:min-h-11 pointer-coarse:px-1";

/**
 * Exibe `evento.local` de acordo com o tipo explícito `localTipo` (#142), sem heurísticas:
 * - `LINK`: link clicável (nova aba, `noopener noreferrer`, validado como http/https por defesa
 *   em profundidade);
 * - `ENDERECO`: texto + atalho "Abrir no Google Maps";
 * - `null` (dados legados / texto simples): texto puro, sem link e sem Maps.
 */
export function LocalEvento({ local, localTipo, truncar = false }: LocalEventoProps) {
  if (localTipo === "LINK" && ehUrlHttp(local)) {
    return (
      <a
        href={local}
        target="_blank"
        rel="noopener noreferrer"
        title={truncar ? local : undefined}
        className={cn(CLASSE_LINK, "min-w-0 max-w-full")}
      >
        <span className={truncar ? "truncate" : "break-words"}>{local}</span>
        <ExternalLink className="size-3.5 shrink-0" aria-hidden />
        <span className="sr-only"> (nova aba)</span>
      </a>
    );
  }

  if (localTipo === "ENDERECO") {
    return (
      <span
        className={cn(
          "inline-flex min-w-0 max-w-full items-center gap-x-2 gap-y-0.5",
          !truncar && "flex-wrap",
        )}
      >
        <span
          className={truncar ? "min-w-0 truncate" : "min-w-0 break-words"}
          title={truncar ? local : undefined}
        >
          {local}
        </span>
        <a
          href={urlGoogleMaps(local)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Abrir ${local} no Google Maps (nova aba)`}
          className={cn(CLASSE_LINK, "shrink-0 whitespace-nowrap font-medium")}
        >
          <span>Abrir no Google Maps</span>
          <ExternalLink className="size-3.5 shrink-0" aria-hidden />
        </a>
      </span>
    );
  }

  return (
    <span className={truncar ? "truncate" : "break-words"} title={truncar ? local : undefined}>
      {local}
    </span>
  );
}
