import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { RobotConfig } from "./config.js";
import { FanucRobotRegistry } from "./fanuc/registry.js";
import { registerIoRegisterTools } from "./io-register-tools.js";
import { registerFrameTools } from "./frame-tools.js";
import { registerOperationsTools } from "./operations-tools.js";
import { registerProgramTools } from "./program-tools.js";
import { registerStatusTools } from "./status-tools.js";
import { execute, READ_ONLY_ANNOTATIONS } from "./tooling.js";

export function createFanucServer(input: RobotConfig | RobotConfig[], registry?: FanucRobotRegistry): McpServer {
  const robots = registry ?? new FanucRobotRegistry(Array.isArray(input) ? input : [input]);
  const server = new McpServer({ name: "fanuc-mcp", version: "0.2.0" }, {
    instructions: "Read-only FANUC diagnostics and ASCII TP program listings. Each robot ID maps to a configured IP; arbitrary addresses are forbidden. Stop signals and alarms are telemetry, not safety authorization. Units are unknown unless explicitly configured.",
  });
  server.registerTool("fanuc_list_robots", {
    description: "List configured robot ID/IP mappings without probing any robot. Use one of these IDs in every robot-specific tool.",
    inputSchema: {},
    outputSchema: { robots: z.array(z.object({ id: z.string(), baseUrl: z.url(), access: z.literal("read-only"),
      expectedHostname: z.string().nullable(), units: z.object({ linear: z.string().nullable(), angular: z.string().nullable() }) })) },
    annotations: READ_ONLY_ANNOTATIONS,
  }, async () => execute(async () => ({
    payload: { robots: robots.robots.map((robot) => ({ id: robot.id, baseUrl: robot.baseUrl, access: "read-only",
      expectedHostname: robot.expectedHostname, units: { linear: robot.linearUnit, angular: robot.angularUnit } })) },
    text: `Configured ${robots.robots.length} read-only robot(s): ${robots.robots.map((robot) => robot.id).join(", ")}. No robots were contacted by this listing.`,
  })));
  registerStatusTools(server, robots);
  registerIoRegisterTools(server, robots);
  registerOperationsTools(server, robots);
  registerProgramTools(server, robots);
  registerFrameTools(server, robots);
  return server;
}
