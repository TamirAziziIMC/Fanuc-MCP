import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { FanucRobotRegistry } from "./fanuc/registry.js";
import { parseAlarms } from "./fanuc/parsers/alarms.js";
import { paginate } from "./fanuc/parsers/common.js";
import { parsePrograms, parseTasks } from "./fanuc/parsers/programs.js";
import * as output from "./tool-schemas.js";
import { execute, pagePayload, READ_ONLY_ANNOTATIONS } from "./tooling.js";

export function registerOperationsTools(server: McpServer, robots: FanucRobotRegistry): void {
  server.registerTool("fanuc_list_tasks", {
    description: "Read task names, execution state, routine/program and line. Does not start, pause, abort or select programs.",
    inputSchema: { robotId: output.robotId, nameContains: z.string().max(128).optional(), state: z.string().max(32).transform((value) => value.toUpperCase()).optional() },
    outputSchema: { ...output.pageOutput, tasks: z.array(output.task), total: z.number().int() },
    annotations: READ_ONLY_ANNOTATIONS,
  }, async ({ robotId, nameContains, state }) => execute(async () => {
    const page = parseTasks(await robots.read(robotId, "tasks"));
    const name = nameContains?.toLocaleLowerCase();
    const tasks = page.data.tasks.filter((task) => (!state || task.state === state) && (!name || `${task.name} ${task.program ?? ""}`.toLocaleLowerCase().includes(name)));
    return { payload: { ...pagePayload(page, robotId), tasks, total: tasks.length }, text: `Returned ${tasks.length} tasks. States: ${[...new Set(tasks.map((task) => task.state))].join(", ") || "none"}.` };
  }));

  server.registerTool("fanuc_list_alarms", {
    description: "Read recent alarm history. activeMarker reflects FANUC's 'act' marker only; it never infers status from later RESET records and never clears alarms.",
    inputSchema: { robotId: output.robotId, activeOnly: z.boolean().default(false), category: z.string().max(32).transform((value) => value.toUpperCase()).optional(),
      code: z.string().max(32).transform((value) => value.toUpperCase()).optional(), offset: output.offset, limit: output.limit(200, 50) },
    outputSchema: { ...output.pageOutput, alarms: z.array(output.alarm), total: z.number().int(), offset: z.number().int(), limit: z.number().int() },
    annotations: READ_ONLY_ANNOTATIONS,
  }, async ({ robotId, activeOnly, category, code, offset, limit }) => execute(async () => {
    const page = parseAlarms(await robots.read(robotId, "alarms"));
    const alarms = page.data.alarms.filter((alarm) => (!activeOnly || alarm.activeMarker) && (!category || alarm.category.toUpperCase() === category) && (!code || alarm.code === code));
    const items = paginate(alarms, offset, limit);
    return { payload: { ...pagePayload(page, robotId), total: items.total, offset: items.offset, limit: items.limit, alarms: items.items },
      text: `Returned ${items.items.length} of ${items.total} matching alarm records. Active markers are reported without interpreting RESET history.` };
  }));

  server.registerTool("fanuc_list_programs", {
    description: "List TP program names/comments and matching task state. It reads only INDEX_TP.HTM and PRGSTATE.DG, not source listings or executable files.",
    inputSchema: { robotId: output.robotId, nameContains: z.string().max(128).optional(), offset: output.offset, limit: output.limit(200, 50) },
    outputSchema: { ...output.pageOutput, programs: z.array(output.program), total: z.number().int(), offset: z.number().int(), limit: z.number().int(), relatedTaskSnapshot: output.snapshot },
    annotations: READ_ONLY_ANNOTATIONS,
  }, async ({ robotId, nameContains, offset, limit }) => execute(async () => {
    const [rawPrograms, rawTasks] = await Promise.all([robots.read(robotId, "programs"), robots.read(robotId, "tasks")]);
    const page = parsePrograms(rawPrograms);
    const tasks = parseTasks(rawTasks);
    page.warnings.push(...tasks.warnings);
    const name = nameContains?.toLocaleLowerCase();
    const programs = page.data.programs.filter((program) => !name || `${program.name} ${program.comment}`.toLocaleLowerCase().includes(name)).map((program) => ({
      ...program, tasks: tasks.data.tasks.filter((task) => task.program?.toUpperCase() === program.name.toUpperCase()),
    }));
    const items = paginate(programs, offset, limit);
    return { payload: { ...pagePayload(page, robotId), total: items.total, offset: items.offset, limit: items.limit, programs: items.items, relatedTaskSnapshot: tasks.snapshot },
      text: `Returned ${items.items.length} of ${items.total} matching TP programs; no source was executed or modified.` };
  }));
}
