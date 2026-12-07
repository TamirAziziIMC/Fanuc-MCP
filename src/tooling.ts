import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { ParsedPage } from "./fanuc/types.js";

export const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;

export function pagePayload<T extends object>(page: ParsedPage<T>, robotId: string): Record<string, unknown> {
  return { robotId, snapshot: page.snapshot, warnings: page.warnings, ...page.data };
}

interface ToolSuccess { payload: Record<string, unknown>; text: string }

export async function execute(operation: () => Promise<ToolSuccess>): Promise<CallToolResult> {
  try {
    const { payload, text } = await operation();
    return { content: [{ type: "text", text }], structuredContent: payload };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown robot read failure.";
    return { isError: true, content: [{ type: "text", text: `FANUC read-only tool failed: ${message}` }] };
  }
}
