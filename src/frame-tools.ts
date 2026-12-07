import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FanucRobotRegistry } from "./fanuc/registry.js";
import { parseFrames } from "./fanuc/parsers/frames.js";
import * as output from "./tool-schemas.js";
import { execute, pagePayload, READ_ONLY_ANNOTATIONS } from "./tooling.js";

export function registerFrameTools(server: McpServer, robots: FanucRobotRegistry): void {
  server.registerTool("fanuc_get_tool_frames", {
    description: "Read tool-frame and user-frame definitions ($MNUTOOL, $MNUFRAME) with declared and active counts. Reports how many frames are defined and which are populated. Read-only; does not modify frames.",
    inputSchema: { robotId: output.robotId },
    outputSchema: { ...output.pageOutput, toolFrames: output.frameSet, userFrames: output.frameSet },
    annotations: READ_ONLY_ANNOTATIONS,
  }, async ({ robotId }) => execute(async () => {
    const page = parseFrames(await robots.read(robotId, "frames"));
    const { toolFrames, userFrames } = page.data;
    return {
      payload: pagePayload(page, robotId),
      text: `Robot '${robotId}': ${toolFrames.declaredCount ?? "?"} tool frames declared, ${toolFrames.activeCount ?? "?"} active, ${toolFrames.populatedCount} populated; ${userFrames.declaredCount ?? "?"} user frames declared, ${userFrames.activeCount ?? "?"} active, ${userFrames.populatedCount} populated. ${page.warnings.join(" ")}`,
    };
  }));
}
