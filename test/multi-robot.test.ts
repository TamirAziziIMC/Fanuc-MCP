import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { FanucRobotRegistry } from "../src/fanuc/registry.js";
import { connectMcp, payload } from "./mcp-client.js";
import { startMockRobot, type MockRobot } from "./mock-server.js";
import { moveHomeSourceHtml } from "./program-sources.js";

describe("shared robot registry", () => {
  let warehouse: MockRobot;
  let cell2: MockRobot;
  let disconnect: () => Promise<void>;
  let registry: FanucRobotRegistry;
  let client: import("@modelcontextprotocol/sdk/client/index.js").Client;

  beforeAll(async () => {
    warehouse = await startMockRobot({}, false, { hostname: "WAREHOUSE" });
    cell2 = await startMockRobot({}, false, { hostname: "CELL-2", programSources: { MOVE_HOME: moveHomeSourceHtml.replace("J P[1]", "J P[99]") } });
    const targets = [
      loadConfig({ FANUC_ROBOT_ID: "warehouse", FANUC_ROBOT_BASE_URL: warehouse.baseUrl, FANUC_EXPECTED_HOSTNAME: "WAREHOUSE", FANUC_MIN_REQUEST_INTERVAL_MS: "0" }),
      loadConfig({ FANUC_ROBOT_ID: "cell-2", FANUC_ROBOT_BASE_URL: cell2.baseUrl, FANUC_EXPECTED_HOSTNAME: "CELL-2", FANUC_LINEAR_UNIT: "mm", FANUC_MIN_REQUEST_INTERVAL_MS: "0" }),
    ];
    const mcp = await connectMcp(targets);
    client = mcp.client;
    registry = mcp.registry;
    disconnect = mcp.close;
  });
  afterAll(async () => { await disconnect(); await warehouse.close(); await cell2.close(); });

  it("lists all robots without probing either one", async () => {
    const result = payload(await client.callTool({ name: "fanuc_list_robots", arguments: {} }));
    expect(result.robots).toEqual([
      { id: "warehouse", baseUrl: warehouse.baseUrl, access: "read-only", expectedHostname: "WAREHOUSE", units: { linear: null, angular: null } },
      { id: "cell-2", baseUrl: cell2.baseUrl, access: "read-only", expectedHostname: "CELL-2", units: { linear: "mm", angular: null } },
    ]);
    expect(warehouse.requests).toHaveLength(0);
    expect(cell2.requests).toHaveLength(0);
  });

  it("routes concurrently to independent clients with per-robot settings", async () => {
    expect(registry.select("warehouse").client).not.toBe(registry.select("cell-2").client);
    const [first, second] = await Promise.all([
      client.callTool({ name: "fanuc_get_position", arguments: { robotId: "warehouse" } }),
      client.callTool({ name: "fanuc_get_position", arguments: { robotId: "cell-2" } }),
    ]);
    expect(payload(first)).toMatchObject({ robotId: "warehouse", units: { linear: null } });
    expect(payload(second)).toMatchObject({ robotId: "cell-2", units: { linear: "mm" } });
    expect(warehouse.requests).toEqual([{ method: "GET", url: "/MD/CURPOS.DG" }]);
    expect(cell2.requests).toEqual([{ method: "GET", url: "/MD/CURPOS.DG" }]);
  });

  it("returns different TP logic for the same program name on each robot", async () => {
    const [a, b] = await Promise.all([
      client.callTool({ name: "fanuc_read_tp_program", arguments: { robotId: "warehouse", programName: "MOVE_HOME" } }),
      client.callTool({ name: "fanuc_read_tp_program", arguments: { robotId: "cell-2", programName: "MOVE_HOME" } }),
    ]);
    const first = payload(a);
    const second = payload(b);
    expect(first.robotId).toBe("warehouse");
    expect(second.robotId).toBe("cell-2");
    expect(first.snapshot).toMatchObject({ hostname: "WAREHOUSE" });
    expect(second.snapshot).toMatchObject({ hostname: "CELL-2" });
    expect((first.program as { content: string }).content).toContain("J P[1]");
    expect((second.program as { content: string }).content).toContain("J P[99]");
    expect((second.program as { content: string }).content).not.toContain("J P[1]");
  });

  it("does not accept an arbitrary IP as a robot ID or mix identities", async () => {
    const result = await client.callTool({ name: "fanuc_get_summary", arguments: { robotId: "192.0.2.250" } });
    expect(result.isError).toBe(true);
    const mismatch = new FanucRobotRegistry([
      loadConfig({ FANUC_ROBOT_BASE_URL: warehouse.baseUrl, FANUC_EXPECTED_HOSTNAME: "OTHER" }),
    ]);
    await expect(mismatch.read("warehouse", "position")).rejects.toThrow("expected hostname 'OTHER'");
  });

  it("keeps a working robot available when another configured robot is offline", async () => {
    const offline = await startMockRobot();
    const config = [
      loadConfig({ FANUC_ROBOT_BASE_URL: warehouse.baseUrl, FANUC_EXPECTED_HOSTNAME: "WAREHOUSE" }),
      loadConfig({ FANUC_ROBOT_ID: "offline", FANUC_ROBOT_BASE_URL: offline.baseUrl }),
    ];
    await offline.close();
    const mcp = await connectMcp(config);
    try {
      const failed = await mcp.client.callTool({ name: "fanuc_get_summary", arguments: { robotId: "offline" } });
      expect(failed.isError).toBe(true);
      const working = payload(await mcp.client.callTool({ name: "fanuc_get_summary", arguments: { robotId: "warehouse" } }));
      expect(working.robotId).toBe("warehouse");
    } finally { await mcp.close(); }
  });
});
