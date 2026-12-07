import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { FanucRobotRegistry } from "./fanuc/registry.js";
import * as output from "./tool-schemas.js";
import { execute, READ_ONLY_ANNOTATIONS } from "./tooling.js";

const programSource = z.object({
  name: z.string(), format: z.literal("fanuc-tp-ls"), content: z.string(),
  startLine: z.number().int(), totalLines: z.number().int(), returnedLines: z.number().int(),
  nextLine: z.number().int().nullable(), sourceComplete: z.boolean(), truncated: z.boolean(),
});

export function registerProgramTools(server: McpServer, robots: FanucRobotRegistry): void {
  server.registerTool("fanuc_read_tp_program", {
    description: "Read a bounded line range from an ASCII TP .LS listing on the selected robot. Never executes or changes a program. Use fanuc_list_programs to discover valid names; no arbitrary paths or TP binaries.",
    inputSchema: {
      robotId: output.robotId,
      programName: z.string().regex(/^[A-Za-z0-9_~$#-]{1,64}$/).describe("TP program name without .TP or .LS, as returned by fanuc_list_programs."),
      startLine: z.number().int().min(1).default(1),
      maxLines: output.limit(400, 200),
    },
    outputSchema: { ...output.pageOutput, program: programSource },
    annotations: READ_ONLY_ANNOTATIONS,
  }, async ({ robotId, programName, startLine, maxLines }) => execute(async () => {
    const page = await robots.readProgram(robotId, programName);
    const lines = page.data.content.split("\n");
    const selected = lines.slice(startLine - 1, startLine - 1 + maxLines);
    const lastReturnedLine = startLine + selected.length - 1;
    const nextLine = lastReturnedLine < lines.length ? lastReturnedLine + 1 : null;
    return {
      payload: {
        robotId, snapshot: page.snapshot, warnings: page.warnings,
        program: {
          name: page.data.name, format: "fanuc-tp-ls", content: selected.join("\n"),
          startLine, totalLines: lines.length, returnedLines: selected.length,
          nextLine, sourceComplete: page.data.sourceComplete, truncated: nextLine !== null,
        },
      },
      text: `Read ${page.data.name} from '${robotId}': ${selected.length} lines starting at ${startLine} of ${lines.length}. ${nextLine ? `Continue at line ${nextLine}.` : "No further lines in this listing."} ${page.warnings.join(" ")}`,
    };
  }));
}
