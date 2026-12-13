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
 * Candidatos a URL (`http://`, `https://` ou `www.`). Não usa flag `g` compartilhada: sempre
 * iterado via `matchAll`.
 */
const RE_URL = /(?:https?:\/\/|www\.)[^\s<>"'`\p{Cc}]+/giu;

/** Esquemas URI que nunca devem virar link nem atalho do Maps. */
const RE_ESQUEMA_NAO_HTTP = /^(?:javascript|vbscript|data|file|blob|mailto|tel|ftp):/i;

/** Esquemas perigosos imediatamente antes de uma URL candidata (ex.: `javascript:https://...`). */
const RE_PREFIXO_PERIGOSO = /(?:javascript|vbscript|data):$/i;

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

/**
 * Logradouros e tipos comuns de locais físicos de prova (texto normalizado), usados quando o
 * endereço não contém dígito nem vírgula (ex.: "Av. Paulista", "Universidade de São Paulo").
 */
const RE_INDICADOR_ENDERECO = new RegExp(
  [
    "\\b(?:rua|av|avenida|travessa|alameda|praca|largo|rodovia|estrada|ladeira|viaduto|quadra|setor|sqn|sqs|shn|shs|cln|cls|qnm|qnn|cep)\\b",
    "\\b(?:escola|colegio|universidade|faculdade|instituto|campus|forum|tribunal|auditorio|ginasio|pavilhao|teatro|parque|estadio|shopping|edificio|predio|palacio|centro de convencoes)\\b",
  ].join("|"),
);

/** Sufixo de UF após hífen/traço/barra (ex.: "Brasília - DF", "São Paulo/SP"). */
const RE_SUFIXO_UF =
  /(?:-|—|–|\/)\s*(?:ac|al|ap|am|ba|ce|df|es|go|ma|mt|ms|mg|pa|pb|pr|pe|pi|rj|rn|rs|ro|rr|sc|sp|se|to)$/;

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
  if (limpo === "" || /[\s\p{Cc}]/u.test(limpo)) return null;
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
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco.trim())}`;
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
 * Google Maps. Rejeita esquemas URI não-HTTP e termos virtuais/indefinidos ("Online", "A definir",
 * "Site da banca"…), e exige ao menos um sinal de endereço: dígito, vírgula, sufixo de UF ou
 * palavra-chave de logradouro/local físico.
 */
export function pareceEndereco(texto: string): boolean {
  const aparado = texto.trim();
  if (aparado.length < 3) return false;
  if (RE_ESQUEMA_NAO_HTTP.test(aparado)) return false;

  const norm = normalizarTexto(aparado);
  if (norm.length < 3) return false;
  if (RE_TERMOS_IGNORADOS.test(norm)) return false;

  return /\d|,/.test(norm) || RE_INDICADOR_ENDERECO.test(norm) || RE_SUFIXO_UF.test(norm);
}

/**
 * Classifica o campo `local` de um evento para exibição:
 * 1. URL inteira (`http://`, `https://` ou `www.`) → link direto.
 * 2. Texto com uma ou mais URLs no meio → texto segmentado com links.
 * 3. Endereço físico (heurística {@link pareceEndereco}) → atalho para o Google Maps.
 * 4. Qualquer outro valor ("Online", "A definir", `javascript:…`, etc.) → texto puro.
 */
export function classificarLocal(local: string): ClassificacaoLocal {
  const aparado = local.trim();
  if (aparado === "") return { tipo: "texto", texto: "" };
  if (RE_ESQUEMA_NAO_HTTP.test(aparado)) return { tipo: "texto", texto: aparado };

  const hrefDireto = normalizarUrlHttp(aparado);
  if (hrefDireto) {
    return { tipo: "url", texto: aparado, href: hrefDireto };
  }

  const segmentos = segmentarTextoComLinks(aparado);
  if (segmentos.some((s) => s.tipo === "link")) {
    return { tipo: "texto-com-links", segmentos };
  }

  if (pareceEndereco(aparado)) {
    return { tipo: "endereco", texto: aparado, hrefMaps: urlGoogleMaps(aparado) };
  }

  return { tipo: "texto", texto: aparado };
}
