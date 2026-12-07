import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import type { RobotConfig } from "../src/config.js";
import { FanucRobotRegistry } from "../src/fanuc/registry.js";
import { createFanucServer } from "../src/server.js";

export async function connectMcp(config: RobotConfig | RobotConfig[]) {
  const registry = new FanucRobotRegistry(Array.isArray(config) ? config : [config]);
  const server = createFanucServer(config, registry);
  const client = new Client({ name: "fanuc-test-client", version: "1.0.0" });
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return { server, client, registry, close: async () => { await client.close(); await server.close(); } };
}

export function errorText(result: unknown): string {
  const parsed = CallToolResultSchema.safeParse(result);
  if (!parsed.success) throw new Error("Malformed MCP tool response.");
  return parsed.data.content.flatMap((item) => item.type === "text" ? [item.text] : []).join("\n");
}

export function payload(result: unknown): Record<string, unknown> {
  const parsed = CallToolResultSchema.safeParse(result);
  if (!parsed.success) throw new Error("Malformed MCP tool response.");
  if (parsed.data.isError) throw new Error(errorText(result));
  if (!parsed.data.structuredContent) throw new Error("MCP tool returned no structured payload.");
  return parsed.data.structuredContent;
}
