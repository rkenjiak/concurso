import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

interface NoMdast {
  type: string;
  value?: string;
  children?: NoMdast[];
}

/**
 * Converte quebras de linha simples (`\n`) dentro de nós de texto em `<br>` (nó `break` do
 * mdast). Roda depois do `remarkGfm` (então autolinks já foram separados) e não toca em blocos de
 * código nem na formatação entre parágrafos/listas/tabelas.
 */
function remarkQuebrasSimples() {
  return (arvore: NoMdast) => {
    const visitar = (no: NoMdast) => {
      if (!no.children) return;
      const novos: NoMdast[] = [];
      for (const filho of no.children) {
        if (filho.type === "text" && filho.value?.includes("\n")) {
          const partes = filho.value.split(/\r?\n/);
          partes.forEach((parte, i) => {
            if (i > 0) novos.push({ type: "break" });
            if (parte !== "") novos.push({ type: "text", value: parte });
          });
        } else {
          visitar(filho);
          novos.push(filho);
        }
      }
      no.children = novos;
    };
    visitar(arvore);
  };
}

// Estilos usam apenas tokens do tema (border, muted, …) para acompanhar claro/escuro.
const componentes: Components = {
  a: ({ node: _node, ...props }) => (
    <a
      {...props}
      target="_blank"
      rel="noopener noreferrer"
      className="break-words text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
    />
  ),
  // Tabelas largas rolam na horizontal dentro do próprio wrapper, sem quebrar o layout.
  table: ({ node: _node, ...props }) => (
    <div className="overflow-x-auto rounded-md border border-border">
      <table {...props} className="w-full border-collapse text-left text-sm" />
    </div>
  ),
  thead: ({ node: _node, ...props }) => <thead {...props} className="bg-muted" />,
  th: ({ node: _node, ...props }) => (
    <th
      {...props}
      className="border-b border-border px-3 py-2 font-semibold whitespace-nowrap text-foreground"
    />
  ),
  td: ({ node: _node, ...props }) => (
    <td {...props} className="border-t border-border px-3 py-2 align-top" />
  ),
};

const PLUGINS_PADRAO = [remarkGfm];
const PLUGINS_QUEBRAS_SIMPLES = [remarkGfm, remarkQuebrasSimples];

/**
 * Renderiza markdown com segurança: HTML bruto é descartado (`skipHtml`) e URLs perigosas
 * (`javascript:` etc.) são neutralizadas pelo `urlTransform` padrão do react-markdown.
 * Suporta as extensões GFM (`remark-gfm`): tabelas, tachado, listas de tarefas e autolinks.
 * Com `quebrasSimples`, quebras de linha únicas (`\n`) viram `<br>` (útil em notas curtas).
 * Com `elementosPermitidos`, restringe as tags HTML geradas (`allowedElements` +
 * `unwrapDisallowed`), neutralizando blocos indesejados (como títulos e `<hr>`) sem perder texto.
 */
export function Markdown({
  children,
  quebrasSimples = false,
  elementosPermitidos,
  className,
}: {
  children: string;
  quebrasSimples?: boolean;
  elementosPermitidos?: readonly string[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "space-y-3 text-sm leading-relaxed [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_h1]:font-semibold [&_h1]:text-lg [&_h2]:font-semibold [&_h2]:text-base [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5",
        className,
      )}
    >
      <ReactMarkdown
        skipHtml
        remarkPlugins={quebrasSimples ? PLUGINS_QUEBRAS_SIMPLES : PLUGINS_PADRAO}
        allowedElements={elementosPermitidos}
        unwrapDisallowed={elementosPermitidos !== undefined}
        components={componentes}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
