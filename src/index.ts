import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadRobots } from "./config.js";
import { createFanucServer } from "./server.js";

async function main(): Promise<void> {
  const robots = loadRobots();
  const server = createFanucServer(robots);
  await server.connect(new StdioServerTransport());
  console.error(`fanuc-mcp is ready over stdio for ${robots.length} configured robot(s): ${robots.map((robot) => robot.id).join(", ")}. Read-only; no startup robot poll or controls.`);
}

main().catch((error: unknown) => {
  console.error(`fanuc-mcp could not start: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
