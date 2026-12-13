import { ExternalLink, MapPin } from "lucide-react";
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
    if (truncar) {
      const aparado = classificado.segmentos.map((s) => s.texto).join("");
      const linksUnicos: Extract<SegmentoTexto, { tipo: "link" }>[] = [];
      const vistos = new Set<string>();
      for (const seg of classificado.segmentos) {
        if (seg.tipo === "link" && !vistos.has(seg.href)) {
          vistos.add(seg.href);
          linksUnicos.push(seg);
        }
      }
      return (
        <span className="inline-flex min-w-0 max-w-full items-center gap-1">
          <span className="min-w-0 truncate" title={aparado}>
            {aparado}
          </span>
          {linksUnicos.map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              title={link.texto}
              aria-label={`Abrir ${link.texto} (nova aba)`}
              className="inline-flex shrink-0 items-center justify-center rounded-sm p-1 text-primary transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-ring max-md:-my-2 max-md:min-h-11 max-md:min-w-11"
            >
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          ))}
        </span>
      );
    }

    return (
      <span className="min-w-0 wrap-anywhere">{renderizarSegmentos(classificado.segmentos)}</span>
    );
  }

  if (classificado.tipo === "endereco") {
    if (truncar) {
      return (
        <span className="inline-flex min-w-0 max-w-full items-center gap-1">
          <span className="min-w-0 truncate" title={classificado.texto}>
            {classificado.texto}
          </span>
          <a
            href={classificado.hrefMaps}
            target="_blank"
            rel="noopener noreferrer"
            title="Abrir no Google Maps"
            aria-label={`Abrir ${classificado.texto} no Google Maps (nova aba)`}
            className="inline-flex shrink-0 items-center justify-center rounded-sm p-1 text-primary transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-ring max-md:-my-2 max-md:min-h-11 max-md:min-w-11"
          >
            <MapPin className="size-3.5" aria-hidden />
          </a>
        </span>
      );
    }

    return (
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 max-md:flex-col max-md:items-start">
        <span className="min-w-0 wrap-break-word">{classificado.texto}</span>
        <a
          href={classificado.hrefMaps}
          target="_blank"
          rel="noopener noreferrer"
          title="Abrir no Google Maps"
          aria-label={`Abrir ${classificado.texto} no Google Maps (nova aba)`}
          className={cn(
            CLASSES_LINK,
            "inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm max-md:min-h-11",
          )}
        >
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          Abrir no Google Maps
        </a>
      </span>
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
