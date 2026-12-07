import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { loadRobots, type RobotConfig } from "../src/config.js";
import { connectMcp, payload } from "./mcp-client.js";

const live = process.env.FANUC_LIVE_TESTS === "true";

describe.skipIf(!live)("WAREHOUSE live read-only MCP acceptance", () => {
  let config: RobotConfig[];
  let client: Client;
  let disconnect: () => Promise<void>;
  beforeAll(async () => {
    if (existsSync(".env")) process.loadEnvFile(".env");
    config = loadRobots();
    const mcp = await connectMcp(config);
    client = mcp.client;
    disconnect = mcp.close;
  });
  afterAll(async () => { await disconnect(); });
  const read = async (name: string, args: Record<string, unknown> = {}) =>
    payload(await client.callTool({ name, arguments: { robotId: config[0]!.id, ...args } }));

  it("reads identity, position, tasks and stop telemetry without invoking controls", async () => {
    const summary = await read("fanuc_get_summary");
    expect(summary.summary).toMatchObject({ application: "HandlingTool" });
    expect((summary.summary as { robotModel: string }).robotModel).toContain("ARC Mate");
    const position = await read("fanuc_get_position");
    expect((position.position as { joints: unknown[] }).joints.length).toBeGreaterThan(0);
    const tasks = await read("fanuc_list_tasks");
    expect(Array.isArray(tasks.tasks)).toBe(true);
    const signals = await read("fanuc_get_stop_signals");
    expect(Object.values(signals.signals as Record<string, boolean | null>)).not.toContain(null);
  });

  it("reads I/O, registers, alarms and program indexes with bounded results", async () => {
    const io = await read("fanuc_get_io", { type: "DIN", limit: 5 });
    expect((io.signals as unknown[]).length).toBeGreaterThan(0);
    expect(io.warnings).toEqual([]);
    const numeric = await read("fanuc_get_numeric_registers", { from: 1, limit: 5 });
    expect(numeric.registers).toHaveLength(5);
    const positions = await read("fanuc_get_position_registers", { group: 1, from: 1, limit: 5 });
    expect(positions.registers).toHaveLength(5);
    const alarms = await read("fanuc_list_alarms", { limit: 5 });
    expect((alarms.alarms as unknown[]).length).toBeGreaterThan(0);
    expect(alarms.warnings).toEqual([]);
    const programs = await read("fanuc_list_programs", { limit: 5 });
    expect(programs.programs).toHaveLength(5);
    const names = await client.listTools();
    expect(names.tools).toHaveLength(12);
    expect(names.tools.every((tool) => tool.annotations?.readOnlyHint === true)).toBe(true);
  });
  it("reads a selected indexed TP program listing without executing it", async () => {
    const robots = payload(await client.callTool({ name: "fanuc_list_robots", arguments: {} }));
    expect(robots.robots).toHaveLength(config.length);
    const programs = await read("fanuc_list_programs", { nameContains: "MOVE_HOME", limit: 20 });
    const listed = (programs.programs as Array<{ name: string; asciiListingAvailable: boolean }>).find((program) => program.name === "MOVE_HOME");
    expect(listed).toMatchObject({ name: "MOVE_HOME", asciiListingAvailable: true });
    const result = await read("fanuc_read_tp_program", { programName: "MOVE_HOME", maxLines: 200 });
    expect((result.program as { name: string }).name).toBe("MOVE_HOME");
    expect((result.program as { content: string }).content).toMatch(/^\/PROG[ \t]+MOVE_HOME\b/);
    expect((result.program as { content: string }).content).toContain("/MN");
    expect((result.program as { sourceComplete: boolean }).sourceComplete).toBe(true);
    expect((result.program as { totalLines: number }).totalLines).toBeGreaterThan(0);
  });
});
