import { createMcpHandler, type McpHttpHandler } from "@modelcontextprotocol/server";
import { afterEach, beforeEach, expect, it } from "vitest";
import type { Db } from "../db/client";
import { criarServidorMcp } from "./servidor";

const VERSAO = "2026-07-28";
let handler: McpHttpHandler;

beforeEach(() => {
  // Descoberta e assinatura não consultam o banco.
  handler = createMcpHandler(() => criarServidorMcp({ db: {} as Db, usuarioId: 1 }));
});

afterEach(() => handler.close());

function enviar(method: string, params: Record<string, unknown> = {}): Promise<Response> {
  return handler.fetch(
    new Request("http://localhost/api/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": VERSAO,
        "Mcp-Method": method,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method,
        params: {
          ...params,
          _meta: {
            "io.modelcontextprotocol/protocolVersion": VERSAO,
            "io.modelcontextprotocol/clientInfo": { name: "teste", version: "0.0.0" },
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      }),
    }),
  );
}

it("não anuncia notificações de mudança nas listas, que nunca envia", async () => {
  const resposta = await enviar("server/discover");
  expect(resposta.status).toBe(200);
  const { result } = await resposta.json();
  expect(result.capabilities).toEqual({
    tools: { listChanged: false },
    resources: { listChanged: false },
    prompts: { listChanged: false },
  });
});

it("encerra subscriptions/listen na hora em vez de segurar a função até o timeout", async () => {
  const resposta = await enviar("subscriptions/listen", {
    notifications: {
      toolsListChanged: true,
      resourcesListChanged: true,
      promptsListChanged: true,
      resourceSubscriptions: ["concurso://referencia"],
    },
  });
  expect(resposta.status).toBe(200);
  // `text()` só resolve quando o stream termina; se ficar aberto, o teste estoura o tempo.
  const corpo = await resposta.text();
  expect(corpo).toContain('"notifications":{}');
  expect(corpo).toContain('"resultType":"complete"');
});
