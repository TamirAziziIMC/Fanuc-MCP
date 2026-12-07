import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { connectMcp, errorText, payload } from "./mcp-client.js";
import { startMockRobot, type MockRobot } from "./mock-server.js";

describe("MCP tools", () => {
  let robot: MockRobot;
  let client: Client;
  let disconnect: () => Promise<void>;
  beforeAll(async () => {
    robot = await startMockRobot();
    const mcp = await connectMcp(loadConfig({ FANUC_ROBOT_BASE_URL: robot.baseUrl, FANUC_MIN_REQUEST_INTERVAL_MS: "0" }));
    client = mcp.client;
    disconnect = mcp.close;
  });
  afterAll(async () => { await disconnect(); await robot.close(); });

  it("lists exactly the read-only tool surface without probing the robot", async () => {
    const result = await client.listTools();
    expect(result.tools.map((tool) => tool.name).sort()).toEqual([
      "fanuc_get_io", "fanuc_get_numeric_registers", "fanuc_get_position", "fanuc_get_position_registers",
      "fanuc_get_stop_signals", "fanuc_get_summary", "fanuc_get_tool_frames", "fanuc_list_alarms",
      "fanuc_list_programs", "fanuc_list_robots", "fanuc_list_tasks", "fanuc_read_tp_program",
    ]);
    for (const tool of result.tools) {
      expect(tool.annotations?.readOnlyHint).toBe(true);
      expect(tool.annotations?.destructiveHint).toBe(false);
    }
    const robots = payload(await client.callTool({ name: "fanuc_list_robots", arguments: {} }));
    expect(robots.robots).toEqual([{ id: "warehouse", baseUrl: robot.baseUrl, access: "read-only", expectedHostname: null, units: { linear: null, angular: null } }]);
    expect(robot.requests).toHaveLength(0);
  });

  it("returns validated summary, position, and stop-signal snapshots", async () => {
    const summary = payload(await client.callTool({ name: "fanuc_get_summary", arguments: { robotId: "warehouse" } }));
    expect(summary.summary).toMatchObject({ application: "HandlingTool", robotModel: "ARC Mate 100iD" });
    const position = payload(await client.callTool({ name: "fanuc_get_position", arguments: { robotId: "warehouse" } }));
    expect(position.position).toMatchObject({ frame: 7, tool: 3 });
    expect(position.units).toEqual({ linear: null, angular: null });
    const signals = payload(await client.callTool({ name: "fanuc_get_stop_signals", arguments: { robotId: "warehouse" } }));
    expect(signals.signals).toMatchObject({ handBroken: true, fenceOpen: false });
    expect(signals.safetyNotice).toContain("Not a functional-safety interface");
  });

  it("filters collections locally and applies limits", async () => {
    const io = payload(await client.callTool({ name: "fanuc_get_io", arguments: { robotId: "warehouse", type: "din", state: "ON", limit: 10 } }));
    expect(io.total).toBe(1);
    expect(io.signals).toEqual([{ type: "DIN", index: 3, value: true, rawValue: "ON", comment: "GRP A OPENED" }]);
    const registers = payload(await client.callTool({ name: "fanuc_get_numeric_registers", arguments: { robotId: "warehouse", from: 2, limit: 1 } }));
    expect(registers.registers).toEqual([{ index: 2, value: -0.5, rawValue: "-0.5", comment: "" }]);
    const positions = payload(await client.callTool({ name: "fanuc_get_position_registers", arguments: { robotId: "warehouse", from: 2, limit: 1 } }));
    expect(positions.registers).toHaveLength(1);
  });

  it("returns tasks, marker-preserving alarms, and program/task metadata", async () => {
    const tasks = payload(await client.callTool({ name: "fanuc_list_tasks", arguments: { robotId: "warehouse", state: "running" } }));
    expect(tasks.tasks).toHaveLength(1);
    const alarms = payload(await client.callTool({ name: "fanuc_list_alarms", arguments: { robotId: "warehouse", activeOnly: true } }));
    expect(alarms.alarms).toHaveLength(1);
    const programs = payload(await client.callTool({ name: "fanuc_list_programs", arguments: { robotId: "warehouse", limit: 10 } }));
    expect(programs.programs).toHaveLength(3);
    expect(programs.relatedTaskSnapshot).toBeDefined();
  });

  it("returns a controlled tool error for an unknown robot and performs no writes", async () => {
    const result = await client.callTool({ name: "fanuc_get_summary", arguments: { robotId: "other" } });
    expect(result.isError).toBe(true);
    expect(errorText(result)).toContain("Unknown robotId");
    expect(robot.requests.every((request) => request.method === "GET")).toBe(true);
    expect(robot.requests.every((request) => request.url?.startsWith("/MD/"))).toBe(true);
  });
});
