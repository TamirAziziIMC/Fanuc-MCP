import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { payload } from "./mcp-client.js";
import { startMockRobot, type MockRobot } from "./mock-server.js";

describe("stdio transport contract", () => {
  let robot: MockRobot;
  let client: Client | undefined;
  beforeEach(async () => { robot = await startMockRobot(); });
  afterEach(async () => { await client?.close(); await robot.close(); });

  it("connects through stdio and can list robots without polling", async () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    const environment = Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined));
    environment.FANUC_ROBOT_BASE_URL = robot.baseUrl;
    environment.FANUC_ROBOT_ID = "warehouse";
    environment.FANUC_MIN_REQUEST_INTERVAL_MS = "0";
    delete environment.FANUC_ROBOTS_CONFIG;
    let stderr = "";
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ["--import", "tsx", path.join(root, "src", "index.ts")],
      cwd: root,
      env: environment,
      stderr: "pipe",
    });
    transport.stderr?.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
    client = new Client({ name: "stdio-test-client", version: "1.0.0" });
    try {
      await client.connect(transport);
      expect((await client.listTools()).tools).toHaveLength(11);
      const result = payload(await client.callTool({ name: "fanuc_list_robots", arguments: {} }));
      expect(result.robots).toEqual([{ id: "warehouse", baseUrl: robot.baseUrl, access: "read-only", expectedHostname: null, units: { linear: null, angular: null } }]);
      expect(robot.requests).toHaveLength(0);
      expect(stderr).toContain("no startup robot poll or controls");
    } catch (error) {
      throw new Error(`${String(error)}\nServer stderr: ${stderr}`, { cause: error });
    }
  });
});
