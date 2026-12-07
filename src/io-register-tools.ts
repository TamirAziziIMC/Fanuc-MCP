import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { FanucRobotRegistry } from "./fanuc/registry.js";
import { paginate } from "./fanuc/parsers/common.js";
import { parseIo } from "./fanuc/parsers/io.js";
import { parseNumericRegisters, parsePositionRegisters } from "./fanuc/parsers/registers.js";
import * as output from "./tool-schemas.js";
import { execute, pagePayload, READ_ONLY_ANNOTATIONS } from "./tooling.js";

export function registerIoRegisterTools(server: McpServer, robots: FanucRobotRegistry): void {
  server.registerTool("fanuc_get_io", {
    description: "Read I/O snapshots. Filter and paginate locally; this never changes outputs. Unknown values are null and reported in warnings.",
    inputSchema: { robotId: output.robotId,
      type: z.string().regex(/^[A-Za-z][A-Za-z0-9]{0,15}$/).transform((value) => value.toUpperCase()).optional(),
      index: z.number().int().min(0).max(1_000_000).optional(),
      nameContains: z.string().max(128).optional(), state: z.enum(["ON", "OFF"]).optional(),
      offset: output.offset, limit: output.limit(500, 100) },
    outputSchema: { ...output.pageOutput, signals: z.array(output.ioSignal), total: z.number().int(), offset: z.number().int(), limit: z.number().int() },
    annotations: READ_ONLY_ANNOTATIONS,
  }, async ({ robotId, type, index, nameContains, state, offset, limit }) => execute(async () => {
    const page = parseIo(await robots.read(robotId, "io"));
    const name = nameContains?.toLocaleLowerCase();
    const filtered = page.data.signals.filter((signal) =>
      (!type || signal.type === type) && (index === undefined || signal.index === index) &&
      (!name || signal.comment.toLocaleLowerCase().includes(name)) &&
      (!state || signal.value === (state === "ON")));
    const pageItems = paginate(filtered, offset, limit);
    const payload = { ...pagePayload(page, robotId), total: pageItems.total, offset: pageItems.offset, limit: pageItems.limit, signals: pageItems.items };
    return { payload, text: `Returned ${pageItems.items.length} of ${pageItems.total} matching I/O signals. ${page.warnings.join(" ")}` };
  }));

  server.registerTool("fanuc_get_numeric_registers", {
    description: "Read a bounded range of numeric registers and comments. Although FANUC labels these registers RW, this tool is strictly read-only.",
    inputSchema: { robotId: output.robotId, from: z.number().int().min(1).default(1), limit: output.limit(200, 50),
      nameContains: z.string().max(128).optional() },
    outputSchema: { ...output.pageOutput, registers: z.array(output.numericRegister), from: z.number().int(), limit: z.number().int(), total: z.number().int() },
    annotations: READ_ONLY_ANNOTATIONS,
  }, async ({ robotId, from, limit, nameContains }) => execute(async () => {
    const page = parseNumericRegisters(await robots.read(robotId, "numericRegisters"));
    const name = nameContains?.toLocaleLowerCase();
    const registers = page.data.registers.filter((register) => register.index >= from && register.index < from + limit && (!name || register.comment.toLocaleLowerCase().includes(name)));
    return { payload: { ...pagePayload(page, robotId), registers, from, limit, total: page.data.registers.length },
      text: `Returned ${registers.length} numeric registers from R[${from}]. ${page.warnings.join(" ")}` };
  }));

  server.registerTool("fanuc_get_position_registers", {
    description: "Read position-register groups, comments and recognized Cartesian/joint representations. Does not move to or modify positions.",
    inputSchema: { robotId: output.robotId, group: z.number().int().min(1).default(1), from: z.number().int().min(1).default(1), limit: output.limit(100, 25),
      nameContains: z.string().max(128).optional() },
    outputSchema: { ...output.pageOutput, registers: z.array(output.positionRegister), group: z.number().int(), from: z.number().int(), limit: z.number().int(), total: z.number().int(),
      units: z.object({ linear: z.string().nullable(), angular: z.string().nullable() }) },
    annotations: READ_ONLY_ANNOTATIONS,
  }, async ({ robotId, group, from, limit, nameContains }) => execute(async () => {
    const { config } = robots.select(robotId);
    const page = parsePositionRegisters(await robots.read(robotId, "positionRegisters"));
    const name = nameContains?.toLocaleLowerCase();
    const registers = page.data.registers.filter((register) => register.positionGroup === group && register.index >= from && register.index < from + limit && (!name || register.comment.toLocaleLowerCase().includes(name)));
    return { payload: { ...pagePayload(page, robotId), registers, group, from, limit, total: page.data.registers.length,
      units: { linear: config.linearUnit, angular: config.angularUnit } },
      text: `Returned ${registers.length} position registers from PR[${group},${from}]. ${page.warnings.join(" ")}` };
  }));
}
