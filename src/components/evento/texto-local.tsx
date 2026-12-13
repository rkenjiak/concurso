import { ExternalLink } from "lucide-react";
import { Fragment } from "react";
import { classificarLocal, type SegmentoTexto, segmentarTextoComLinks } from "@/lib/texto-local";
import { cn } from "@/lib/utils";

const CLASSES_LINK =
  "rounded-sm text-primary underline underline-offset-4 transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-ring";

function renderizarSegmentos(segmentos: readonly SegmentoTexto[]) {
  let deslocamento = 0;
  return segmentos.map((seg) => {
    const chave = `${deslocamento}-${seg.tipo}`;
    deslocamento += seg.texto.length;
    if (seg.tipo === "texto") {
      return <Fragment key={chave}>{seg.texto}</Fragment>;
    }
    return (
      <a
        key={chave}
        href={seg.href}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(CLASSES_LINK, "wrap-anywhere")}
      >
        {seg.texto}
        <span className="sr-only"> (abre em nova aba)</span>
      </a>
    );
  });
}

/**
 * Renderiza texto livre linkificando URLs `http`/`https` (e `www.`) com segurança, mantendo o
 * restante do conteúdo (incluindo quebras de linha) intacto para uso com `whitespace-pre-line`.
 */
export function TextoComLinks({ texto }: { texto: string }) {
  return <>{renderizarSegmentos(segmentarTextoComLinks(texto))}</>;
}

interface TextoLocalProps {
  valor: string;
  /** Em listas compactas (aba Eventos), trunca em uma linha com `title` do valor completo. */
  truncar?: boolean;
}

/**
 * Exibe `evento.local` (#142): URL vira link clicável, texto com URL linkifica só o trecho da
 * URL, endereço físico ganha atalho para o Google Maps (`api=1`), e termos como "Online" ou
 * "A definir" ficam como texto puro.
 */
export function TextoLocal({ valor, truncar = false }: TextoLocalProps) {
  const classificado = classificarLocal(valor);

  if (classificado.tipo === "url") {
    return (
      <a
        href={classificado.href}
        target="_blank"
        rel="noopener noreferrer"
        title={classificado.texto}
        className={cn(
          CLASSES_LINK,
          truncar
            ? "inline-flex min-w-0 max-w-full items-center gap-1 max-md:-my-2 max-md:min-h-11"
            : "inline-block max-w-full wrap-anywhere max-md:-my-3 max-md:min-h-11 max-md:py-3",
        )}
      >
        {truncar ? (
          <>
            <span className="truncate">{classificado.texto}</span>
            <ExternalLink className="size-3.5 shrink-0" aria-hidden />
          </>
        ) : (
          <>
            {classificado.texto}
            <ExternalLink className="ml-1 inline size-3.5 align-text-bottom" aria-hidden />
          </>
        )}
        <span className="sr-only"> (abre em nova aba)</span>
      </a>
    );
  }

  if (classificado.tipo === "texto-com-links") {
    const aparado = valor.trim();
    return (
      <span
        title={truncar ? aparado : undefined}
        className={truncar ? "line-clamp-2 min-w-0 wrap-anywhere" : "min-w-0 wrap-anywhere"}
      >
        {renderizarSegmentos(classificado.segmentos)}
      </span>
    );
  }

  if (classificado.tipo === "endereco") {
    return (
      <a
        href={classificado.hrefMaps}
        target="_blank"
        rel="noopener noreferrer"
        title={classificado.texto}
        aria-label={`Abrir ${classificado.texto} no Google Maps (nova aba)`}
        className={cn(
          CLASSES_LINK,
          truncar
            ? "inline-flex min-w-0 max-w-full items-center gap-1 max-md:-my-2 max-md:min-h-11"
            : "inline-block max-w-full wrap-break-word max-md:-my-3 max-md:min-h-11 max-md:py-3",
        )}
      >
        {truncar ? (
          <>
            <span className="truncate">{classificado.texto}</span>
            <ExternalLink className="size-3.5 shrink-0" aria-hidden />
          </>
        ) : (
          <>
            {classificado.texto}
            <ExternalLink className="ml-1 inline size-3.5 align-text-bottom" aria-hidden />
          </>
        )}
      </a>
    );
  }

  return (
    <span
      className={truncar ? "truncate" : undefined}
      title={truncar ? classificado.texto : undefined}
    >
      {classificado.texto}
    </span>
  );
}
