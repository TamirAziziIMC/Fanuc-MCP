import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { FanucRobotRegistry } from "./fanuc/registry.js";
import { parsePosition, parseStopSignals } from "./fanuc/parsers/position.js";
import { parseSummary } from "./fanuc/parsers/summary.js";
import * as output from "./tool-schemas.js";
import { execute, pagePayload, READ_ONLY_ANNOTATIONS } from "./tooling.js";

export function registerStatusTools(server: McpServer, robots: FanucRobotRegistry): void {
  server.registerTool("fanuc_get_summary", {
    description: "Read selected identity, software and option data. Does not expose the raw configuration dump.",
    inputSchema: { robotId: output.robotId },
    outputSchema: { ...output.pageOutput, summary: output.summary },
    annotations: READ_ONLY_ANNOTATIONS,
  }, async ({ robotId }) => execute(async () => {
    const page = parseSummary(await robots.read(robotId, "summary"));
    return {
      payload: pagePayload(page, robotId),
      text: `${page.snapshot.hostname ?? robotId}: ${page.data.summary.robotModel ?? "model unavailable"}; ${page.data.summary.application ?? "software"} ${page.data.summary.softwareVersion ?? "version unavailable"}. Selected options: ${page.data.summary.options.length}.`,
    };
  }));

  server.registerTool("fanuc_get_position", {
    description: "Read current joint, user-frame and world position. Units must be explicitly configured after controller verification; no motion is performed.",
    inputSchema: { robotId: output.robotId },
    outputSchema: { ...output.pageOutput, position: output.position,
      units: z.object({ linear: z.string().nullable(), angular: z.string().nullable() }) },
    annotations: READ_ONLY_ANNOTATIONS,
  }, async ({ robotId }) => execute(async () => {
    const { config } = robots.select(robotId);
    const page = parsePosition(await robots.read(robotId, "position"));
    const payload = {
      ...pagePayload(page, robotId),
      units: { linear: config.linearUnit, angular: config.angularUnit },
    };
    return { payload, text: `Read ${page.data.position.joints.length} joints, tool ${page.data.position.tool ?? "unknown"}, frame ${page.data.position.frame ?? "unknown"}. ${page.warnings.length ? `Partial data: ${page.warnings.join(" ")}` : ""}` };
  }));

  server.registerTool("fanuc_get_stop_signals", {
    description: "Read stop-signal diagnostic telemetry only. Never use this to establish safety or authorize motion; unavailable signals are null, not false.",
    inputSchema: { robotId: output.robotId },
    outputSchema: { ...output.pageOutput, signals: z.record(z.string(), z.boolean().nullable()), safetyNotice: z.string() },
    annotations: READ_ONLY_ANNOTATIONS,
  }, async ({ robotId }) => execute(async () => {
    const page = parseStopSignals(await robots.read(robotId, "stopSignals"));
    const unavailable = Object.values(page.data.signals).filter((value) => value === null).length;
    return {
      payload: pagePayload(page, robotId),
      text: `Read ${Object.keys(page.data.signals).length} stop-signal fields; ${unavailable} unavailable. ${page.data.safetyNotice}`,
    };
  }));
}
