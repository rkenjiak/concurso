/**
 * Classificação de `evento.local` e linkificação segura de URLs em textos livres (#142).
 *
 * Funções puras (sem React/Next):
 * - Só aceita URLs com protocolo `http:` ou `https:` (neutraliza `javascript:`, `data:`, etc.).
 * - Suporta `http://`, `https://` e `www.` (normalizado para `https://`).
 * - Detecta endereços físicos por heurística (exclui termos virtuais/indefinidos e exige
 *   sinal de endereço ou local físico) para gerar atalho universal do Google Maps (`api=1`).
 */
import { normalizarTexto } from "./normalize";

export type SegmentoTexto =
  | { tipo: "texto"; texto: string }
  | { tipo: "link"; texto: string; href: string };

export type ClassificacaoLocal =
  | { tipo: "url"; texto: string; href: string }
  | { tipo: "texto-com-links"; segmentos: SegmentoTexto[] }
  | { tipo: "endereco"; texto: string; hrefMaps: string }
  | { tipo: "texto"; texto: string };

/**
 * Candidatos a URL (`http://`, `https://` ou `www.`). Encerra antes de `,`, `;` ou `|` seguido de
 * novo prefixo de URL para não fundir URLs coladas num candidato inválido. Não usa flag `g`
 * compartilhada: sempre iterado via `matchAll`.
 */
const RE_URL = /(?:https?:\/\/|www\.)(?:(?![,;|](?:https?:\/\/|www\.))[^\s<>"'`\p{Cc}\p{Cf}])+/giu;

/** Qualquer menção a prefixo de URL (mesmo malformada), para nunca virar busca no Maps. */
const RE_CANDIDATO_URL = /(?:https?:\/\/|www\.)/i;

/**
 * Separador tolerado entre letras de esquemas ofuscados (espaços, controles `Cc` e invisíveis `Cf`).
 * Evita que valores como `"java\tscript:alert(1)"` ou `"java\u200Bscript:alert(1)"` escapem do
 * bloqueio e virem link ou busca no Google Maps.
 */
const SEP_ESQUEMA = "[\\s\\p{Cc}\\p{Cf}]*";
const padraoEsquema = (nome: string) => nome.split("").join(SEP_ESQUEMA);

/** Remove espaços e caracteres invisíveis de formatação (`Cf`) das bordas antes da classificação. */
function apararBordas(texto: string): string {
  return texto.replace(/^[\s\p{Cf}]+|[\s\p{Cf}]+$/gu, "");
}

/**
 * Verifica se o texto começa por um esquema URI não-HTTP (mesmo ofuscado com espaços, controles
 * `Cc` ou invisíveis `Cf` antes ou dentro do nome do esquema) que nunca deve virar link nem atalho
 * do Maps.
 * - `javascript` e `vbscript`: bloqueados mesmo com espaço/controle no nome ou antes de `:`.
 * - `file`, `blob`, `mailto` e `ftp`: bloqueados.
 * - `http`/`https` ofuscados (com espaço/controle/Cf dentro do nome ou antes de `:`): bloqueados
 *   para não virarem busca no Maps.
 * - `data:`: bloqueado quando traz MIME (ou `;`/`,`) logo após `:`, preservando rótulos como
 *   `"Data: 12/11 — https://..."` e `"Data:12/11 — https://..."`.
 * - `tel:`: bloqueado quando traz `+`/dígito sem espaço, `+` com espaço ou apenas telefone,
 *   preservando rótulos como `"Tel: (11) 3333-4444 — Rua X, 10"` e `"Tel:(11) 3333-4444 — Rua X, 10"`.
 */
function comecaComEsquemaNaoHttp(texto: string): boolean {
  const doisPontos = texto.indexOf(":");
  if (doisPontos === -1) return false;

  const antes = texto.slice(0, doisPontos);
  if (!/^[\s\p{Cc}\p{Cf}a-z]+$/iu.test(antes)) return false;

  const esquema = antes.replace(/[\s\p{Cc}\p{Cf}]+/gu, "").toLowerCase();
  if (esquema === "") return false;

  if (
    esquema === "javascript" ||
    esquema === "vbscript" ||
    esquema === "file" ||
    esquema === "blob" ||
    esquema === "mailto" ||
    esquema === "ftp"
  ) {
    return true;
  }

  if (esquema === "http" || esquema === "https") {
    return /[\s\p{Cc}\p{Cf}]/u.test(antes);
  }

  const depois = texto.slice(doisPontos + 1);
  if (esquema === "data") {
    const depoisLimpo = depois.replace(/^[\s\p{Cc}\p{Cf}]+/u, "");
    return /^(?:[a-z]+\/[\w.+-]+)?[;,]/i.test(depoisLimpo);
  }

  if (esquema === "tel") {
    const depoisSemControle = depois.replace(/[\p{Cc}\p{Cf}]+/gu, "");
    return /^(?:\+?\d|\s*\+\d|\s*\+?[\d\s().-]+$)/.test(depoisSemControle);
  }

  return false;
}

/** Esquemas perigosos imediatamente antes de uma URL candidata (ex.: `javascript:https://...`). */
const RE_PREFIXO_PERIGOSO = new RegExp(
  `(?:^|[^\\p{L}\\p{N}_])(?:(?:${padraoEsquema("javascript")}|${padraoEsquema("vbscript")})${SEP_ESQUEMA}:${SEP_ESQUEMA}|${padraoEsquema("data")}[\\p{Cc}\\p{Cf}]*:[\\p{Cc}\\p{Cf}]*)$`,
  "iu",
);

/** Sufixo residual composto apenas de pontuação ou caracteres invisíveis de formatação (`Cf`). */
const RE_APENAS_PONTUACAO_OU_CF = /^[\p{P}\p{Cf}]+$/u;

/** Pontuação comum no fim de frases que não faz parte da URL. */
const PONTUACAO_FINAL = new Set([".", ",", ";", ":", "!", "?", "…", '"', "'", "»", "”", "’"]);

/** Delimitadores de fechamento: só são aparados se sobrarem sem abertura correspondente na URL. */
const PARES_FECHAMENTO: Record<string, string> = {
  ")": "(",
  "]": "[",
  "}": "{",
};

/**
 * Termos que indicam evento virtual, local ainda indefinido ou referência genérica a site/portal
 * sem URL — não devem receber atalho para o Google Maps. Aplicado sobre texto normalizado.
 */
const RE_TERMOS_IGNORADOS = new RegExp(
  [
    "\\bon-?line\\b",
    "\\bremot[oa]\\b",
    "\\bvirtual\\b",
    "\\binternet\\b",
    "\\bead\\b",
    "\\ba distancia\\b",
    "\\btelepresencial\\b",
    "\\bhome office\\b",
    "\\bem casa\\b",
    "^casa$",
    "\\bvideochamada\\b",
    "\\bvideoconferencia\\b",
    "\\bgoogle meet\\b",
    "\\bzoom\\b",
    "\\bteams\\b",
    "\\ba definir\\b",
    "\\ba confirmar\\b",
    "\\ba divulgar\\b",
    "\\bindefinid[oa]\\b",
    "\\bnao definid[oa]\\b",
    "\\bnao informad[oa]\\b",
    "\\bsem local\\b",
    "\\bem breve\\b",
    "\\bpendente\\b",
    "^tbd$",
    "^n\\/a$",
    "^site$",
    "\\bsite (?:da|do|oficial)\\b",
    "^portal$",
    "\\bportal (?:da banca|do candidato|do orgao|oficial)\\b",
    "\\bpagina (?:da banca|do candidato|do orgao|oficial)\\b",
    "\\barea do candidato\\b",
    "\\bsistema eletronico\\b",
    "\\be-?mail\\b",
    "\\bwhatsapp\\b",
    "\\bdiario oficial\\b",
    "^dou$",
  ].join("|"),
);

/** Logradouros comuns sem ambiguidade com siglas (texto normalizado). */
const RE_LOGRADOURO =
  /\b(?:rua|av|avenida|travessa|alameda|praca|pca|largo|rodovia|rod|estrada|estr|ladeira|viaduto|quadra|setor|sqn|sqs|shn|shs|cln|cls|qnm|qnn|cep)\b/;

/**
 * Abreviações curtas de logradouro (`pc`/`pç` = praça, `tv` = travessa) que colidem com "PC" e
 * "TV": só valem com ponto seguido de nome/número (ex.: `"Pc. da Sé"`, `"Tv. do Ouvidor"`) ou
 * seguidas de nome e número sem ruído (ex.: `"Pc da Sé 5"`, `"Tv São José, 10"`).
 */
const RE_LOGRADOURO_ABREV_COM_PONTO = /\b(?:pc|tv)\.\s+[a-z0-9]/;
const RE_LOGRADOURO_ABREV_COM_NUMERO =
  /\b(?:pc|tv)\s+[a-z][a-z\s'-]*,?\s*(?:n\.?\s*[ºo°]?\.?\s*)?\d+/;

/** Tipos comuns de locais físicos de prova (texto normalizado). */
const RE_LOCAL_FISICO =
  /\b(?:escola|colegio|universidade|faculdade|instituto|campus|forum|tribunal|auditorio|ginasio|pavilhao|teatro|parque|estadio|shopping|edificio|predio|palacio|centro de convencoes|centro de eventos)\b/;

/**
 * Elementos não geográficos (datas, horários, prazos, ordinais e termos de prova/edital) removidos
 * antes de usar dígitos ou vírgulas como sinal de endereço.
 */
const RE_RUIDO_NAO_ENDERECO = new RegExp(
  [
    "\\b\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?\\b",
    "\\b\\d{1,2}(?:h(?:\\d{2})?|:\\d{2})\\b",
    "\\b\\d+\\s*(?:dias?|semanas?|mes(?:es)?|anos?|horas?|minutos?)\\b",
    "\\b(?:fase|etapa|turno|edital|prova|sala)\\b(?:\\s*(?:n\\.?\\s*[ºo°]\\.?\\s*|n\\.\\s*)?\\d+(?:[ªº°]|\\/\\d+)?)?",
    "\\b\\d+\\s*[ªº°]",
  ].join("|"),
  "g",
);

/** Sufixo de UF após hífen, traço, barra ou vírgula (ex.: "Brasília - DF", "São Paulo/SP", "Curitiba, PR"). */
const RE_SUFIXO_UF =
  /[a-z0-9]\s*(?:-|—|–|\/|,)\s*(?:ac|al|ap|am|ba|ce|df|es|go|ma|mt|ms|mg|pa|pb|pr|pe|pi|rj|rn|rs|ro|rr|sc|sp|se|to)$/;

function contarCaractere(texto: string, alvo: string): number {
  let total = 0;
  for (const ch of texto) {
    if (ch === alvo) total++;
  }
  return total;
}

function apararPontuacaoFinal(bruto: string): string {
  let atual = bruto;
  while (atual.length > 0) {
    const ultimo = atual[atual.length - 1] as string;
    if (PONTUACAO_FINAL.has(ultimo)) {
      atual = atual.slice(0, -1);
      continue;
    }
    const abertura = PARES_FECHAMENTO[ultimo];
    if (abertura && contarCaractere(atual, ultimo) > contarCaractere(atual, abertura)) {
      atual = atual.slice(0, -1);
      continue;
    }
    break;
  }
  return atual;
}

function ehHostnameValido(hostname: string, exigeSubdominioWww: boolean): boolean {
  if (hostname === "") return false;
  if (exigeSubdominioWww) {
    return /^www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(hostname);
  }
  return (
    hostname === "localhost" ||
    /^\[[0-9a-f:]+\]$/i.test(hostname) ||
    /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(hostname)
  );
}

/**
 * Valida e normaliza uma URL candidata para `href` seguro (`http:` ou `https:`).
 * Candidatos começando por `www.` recebem prefixo `https://`. Retorna `null` se inválida ou
 * com esquema não permitido.
 */
export function normalizarUrlHttp(candidato: string): string | null {
  const limpo = candidato.trim();
  if (limpo === "" || /[\s\p{Cc}\p{Cf}]/u.test(limpo)) return null;
  const ehWww = /^www\./i.test(limpo);
  const comEsquema = ehWww
    ? `https://${limpo}`
    : limpo.replace(/^https?:/i, (esquema) => esquema.toLowerCase());
  if (!URL.canParse(comEsquema)) return null;
  const url = new URL(comEsquema);
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!ehHostnameValido(url.hostname, ehWww)) return null;
  return comEsquema;
}

/** Gera a URL universal (`api=1`) de busca no Google Maps para o endereço informado. */
export function urlGoogleMaps(endereco: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(apararBordas(endereco))}`;
}

/**
 * Divide um texto livre em trechos de texto puro e links `http`/`https` seguros, preservando
 * espaços, quebras de linha e pontuação fora da URL.
 */
export function segmentarTextoComLinks(texto: string): SegmentoTexto[] {
  if (texto === "") return [];
  const segmentos: SegmentoTexto[] = [];
  let cursor = 0;

  for (const match of texto.matchAll(RE_URL)) {
    const inicio = match.index;
    const bruto = match[0];
    if (inicio < cursor) continue;

    const antes = texto.slice(0, inicio);
    if (RE_PREFIXO_PERIGOSO.test(antes)) continue;

    const anterior = inicio > 0 ? (texto[inicio - 1] as string) : "";
    const ehWww = /^www\./i.test(bruto);
    if (ehWww && anterior !== "" && /[\p{L}\p{N}@./:_]/u.test(anterior)) continue;
    if (!ehWww && anterior !== "" && /[\p{L}\p{N}_]/u.test(anterior)) continue;

    const limpo = apararPontuacaoFinal(bruto);
    const href = normalizarUrlHttp(limpo);
    if (!href) continue;

    if (inicio > cursor) {
      segmentos.push({ tipo: "texto", texto: texto.slice(cursor, inicio) });
    }
    segmentos.push({ tipo: "link", texto: limpo, href });
    cursor = inicio + limpo.length;
  }

  if (cursor < texto.length) {
    segmentos.push({ tipo: "texto", texto: texto.slice(cursor) });
  }
  return segmentos;
}

/**
 * Heurística para decidir se um local sem URL parece um endereço físico digno de atalho no
 * Google Maps. Rejeita esquemas URI não-HTTP, candidatos a URL e termos virtuais/indefinidos
 * ("Online", "A definir", "Site da banca"…) quando não houver logradouro+número, e exige ao menos
 * um sinal de endereço (logradouro, local físico, sufixo de UF ou número fora de ruído como
 * datas/horários/ordinais/etapas).
 *
 * Regras de manutenção:
 * - Na dúvida, prefira não mostrar o atalho.
 * - Se a lista de regex continuar crescendo, a saída é migrar para um tipo explícito
 *   (alternativa do PR #144, fechado), não acrescentar mais termos.
 */
export function pareceEndereco(texto: string): boolean {
  const aparado = apararBordas(texto);
  if (aparado.length < 3) return false;
  if (comecaComEsquemaNaoHttp(aparado)) return false;
  if (RE_CANDIDATO_URL.test(aparado)) return false;

  const norm = normalizarTexto(aparado);
  if (norm.length < 3) return false;

  const semRuido = norm.replace(RE_RUIDO_NAO_ENDERECO, " ");
  const temLogradouro =
    RE_LOGRADOURO.test(norm) ||
    RE_LOGRADOURO_ABREV_COM_PONTO.test(norm) ||
    RE_LOGRADOURO_ABREV_COM_NUMERO.test(semRuido);
  const temNumeroUtil = /\d/.test(semRuido);
  const temLogradouroComNumero = temLogradouro && temNumeroUtil;

  if (!temLogradouroComNumero && RE_TERMOS_IGNORADOS.test(norm)) return false;

  return temLogradouro || RE_LOCAL_FISICO.test(norm) || RE_SUFIXO_UF.test(norm) || temNumeroUtil;
}

/**
 * Classifica o campo `local` de um evento para exibição:
 * 1. URL inteira (`http://`, `https://` ou `www.`) → link direto.
 * 2. Texto com uma ou mais URLs no meio → texto segmentado com links.
 * 3. Endereço físico (heurística {@link pareceEndereco}) → atalho para o Google Maps.
 * 4. Qualquer outro valor ("Online", "A definir", `javascript:…`, URL inválida, etc.) → texto puro.
 */
export function classificarLocal(local: string): ClassificacaoLocal {
  const aparado = apararBordas(local);
  if (aparado === "") return { tipo: "texto", texto: "" };
  if (comecaComEsquemaNaoHttp(aparado)) return { tipo: "texto", texto: aparado };

  const segmentos = segmentarTextoComLinks(aparado);
  const primeiro = segmentos[0];
  const segundo = segmentos[1];
  if (
    primeiro?.tipo === "link" &&
    (segmentos.length === 1 ||
      (segmentos.length === 2 &&
        segundo?.tipo === "texto" &&
        RE_APENAS_PONTUACAO_OU_CF.test(segundo.texto)))
  ) {
    return { tipo: "url", texto: primeiro.texto, href: primeiro.href };
  }
  if (segmentos.some((s) => s.tipo === "link")) {
    return { tipo: "texto-com-links", segmentos };
  }

  if (RE_CANDIDATO_URL.test(aparado)) {
    return { tipo: "texto", texto: aparado };
  }

  if (pareceEndereco(aparado)) {
    return { tipo: "endereco", texto: aparado, hrefMaps: urlGoogleMaps(aparado) };
  }

  return { tipo: "texto", texto: aparado };
}
