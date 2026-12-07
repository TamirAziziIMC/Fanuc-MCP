import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { parseProgramSource } from "../src/fanuc/parsers/programs.js";
import { connectMcp, errorText, payload } from "./mcp-client.js";
import { startMockRobot, type MockRobot } from "./mock-server.js";
import { moveHomeSourceHtml } from "./program-sources.js";
import { fixturePage } from "./fixtures.js";

interface ProgramResult { name: string; content: string; nextLine: number | null; sourceComplete: boolean; truncated: boolean; totalLines: number; returnedLines: number }

describe("bounded TP source reads", () => {
  let robot: MockRobot;
  let client: Client;
  let disconnect: () => Promise<void>;
  const read = async (args: Record<string, unknown>) => client.callTool({ name: "fanuc_read_tp_program", arguments: args });

  beforeAll(async () => {
    robot = await startMockRobot({}, false, { hostname: "WAREHOUSE" });
    const mcp = await connectMcp(loadConfig({ FANUC_ROBOT_BASE_URL: robot.baseUrl, FANUC_EXPECTED_HOSTNAME: "WAREHOUSE", FANUC_MIN_REQUEST_INTERVAL_MS: "0" }));
    client = mcp.client;
    await client.listTools();
    disconnect = mcp.close;
  });
  afterAll(async () => { await disconnect(); await robot.close(); });

  it("returns the matching .LS listing with independent line ranges", async () => {
    const first = payload(await read({ robotId: "warehouse", programName: "move_home", maxLines: 4 }));
    const a = first.program as ProgramResult;
    expect(Object.keys(first).sort()).toEqual(["program", "robotId", "snapshot", "warnings"]);
    expect(a.name).toBe("MOVE_HOME");
    expect(a.content).toMatch(/^\/PROG[ \t]+MOVE_HOME\b/);
    expect(a.returnedLines).toBe(4);
    expect(a.nextLine).toBe(5);
    expect(a.truncated).toBe(true);
    expect(a.sourceComplete).toBe(true);
    const last = payload(await read({ robotId: "warehouse", programName: "MOVE_HOME", startLine: 5, maxLines: 400 }));
    const b = last.program as ProgramResult;
    expect(b.content).toContain("J P[1]");
    expect(b.content.trimEnd().endsWith("/END")).toBe(true);
    expect(b.nextLine).toBeNull();
    expect(b.truncated).toBe(false);
    expect(robot.requests.some((request) => request.url === "/MD/MOVE_HOME.LS")).toBe(true);
    expect(robot.requests.every((request) => request.method === "GET" && !request.url?.endsWith(".TP"))).toBe(true);
  });

  it("refuses unavailable listings and non-index names without downloading binaries", async () => {
    const protectedResult = await read({ robotId: "warehouse", programName: "PROTECTED" });
    expect(protectedResult.isError).toBe(true);
    expect(errorText(protectedResult)).toContain("not available");
    const unknown = await read({ robotId: "warehouse", programName: "SYSPASS" });
    expect(unknown.isError).toBe(true);
    expect(errorText(unknown)).toContain("not found");
    expect(robot.requests.some((request) => request.url?.includes("PROTECTED"))).toBe(false);
    expect(robot.requests.some((request) => request.url?.includes("SYSPASS"))).toBe(false);
  });

  it("rejects arbitrary filenames before contacting the robot", async () => {
    const before = robot.requests.length;
    const invalid = await read({ robotId: "warehouse", programName: "../SYSVARS" });
    expect(invalid.isError).toBe(true);
    expect(errorText(invalid)).toContain("Input validation error");
    expect(robot.requests).toHaveLength(before);
  });

  it("enforces the source-specific size limit", async () => {
    const large = await startMockRobot({}, false, { programSources: { MOVE_HOME: `/PROG MOVE_HOME\n${"X".repeat(1400)}\n/END` } });
    const mcp = await connectMcp(loadConfig({ FANUC_ROBOT_BASE_URL: large.baseUrl, FANUC_MAX_PROGRAM_BYTES: "1024" }));
    try {
      const result = await mcp.client.callTool({ name: "fanuc_read_tp_program", arguments: { robotId: "warehouse", programName: "MOVE_HOME" } });
      expect(result.isError).toBe(true);
      expect(errorText(result)).toContain("size limit");
    } finally { await mcp.close(); await large.close(); }
  });
});

describe("TP source parser contracts", () => {
  it("checks the program declaration and preserves its source", () => {
    const page = parseProgramSource(fixturePage("programs", moveHomeSourceHtml), "MOVE_HOME");
    expect(page.data.sourceComplete).toBe(true);
    expect(page.data.content).toContain(": 1: J P[1]");
    expect(page.data.content.trimEnd().endsWith("/END")).toBe(true);
    expect(() => parseProgramSource(fixturePage("programs", moveHomeSourceHtml.replace("MOVE_HOME", "OTHER")), "MOVE_HOME")).toThrow("did not match");
  });

  it("marks a missing /END as potentially incomplete", () => {
    const page = parseProgramSource(fixturePage("programs", moveHomeSourceHtml.replace("/END", "")), "MOVE_HOME");
    expect(page.data.sourceComplete).toBe(false);
    expect(page.warnings[0]).toContain("may be incomplete");
  });
});
