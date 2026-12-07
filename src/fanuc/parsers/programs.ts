import { parse } from "node-html-parser";
import type { ParsedPage, ProgramListing, RobotTask } from "../types.js";
import { capture, FanucParseError, requireSection, result, type FanucPage } from "./common.js";

export function parseTasks(page: FanucPage): ParsedPage<{ tasks: RobotTask[] }> {
  requireSection(page, "TASK STATES:");
  const text = page.text.slice(page.text.indexOf("TASK STATES:")).split("PROGRAM STATES:")[0]!;
  const headers = [...text.matchAll(/^(\d+)\s+(\S+)\s+(.+)$/gm)];
  const tasks = headers.map((header, index) => {
    const block = text.slice(header.index!, headers[index + 1]?.index ?? text.length);
    const details = header[3]!.trim();
    const running = /\b(RUNNING|PAUSED)\s*@\s*(\d+)\s+in\s+(\S+)\s+of\s+(\S+)/i.exec(details);
    const state = running?.[1] ?? /status\s*=\s*(.+)$/i.exec(details)?.[1] ?? details;
    return {
      id: Number(header[1]), name: header[2]!, state: state.toUpperCase(),
      routine: running?.[3] ?? capture(block, /Routine:\s*([^\r\n]+)/),
      program: running?.[4] ?? capture(block, /Program:\s*([^\r\n]*?)(?=\s+Type:|[\r\n]|$)/),
      line: Number(running?.[2] ?? capture(block, /Line:\s*(\d+)/) ?? 0) || null,
      programType: capture(block, /Type:\s*([^\r\n]+)/),
    } satisfies RobotTask;
  });
  return result(page, { tasks });
}

export function parsePrograms(page: FanucPage): ParsedPage<{ programs: ProgramListing[] }> {
  requireSection(page, "TP Program files");
  const root = parse(page.html, { lowerCaseTagName: true });
  const programs = new Map<string, ProgramListing>();
  for (const link of root.querySelectorAll("a")) {
    // Legacy FANUC index pages emit uppercase HREF attributes.
    const attribute = Object.keys(link.attributes).find((name) => name.toLowerCase() === "href");
    const href = attribute ? link.getAttribute(attribute) ?? "" : "";
    const fileName = link.textContent.trim();
    if (!/\.(?:TP|LS)$/i.test(href) || !/^[A-Za-z0-9_~$#-]{1,64}\.(?:TP|LS)$/i.test(fileName)) continue;
    const name = fileName.replace(/\.(?:TP|LS)$/i, "");
    const asciiListingAvailable = /\.LS$/i.test(fileName);
    const row = link.closest("tr");
    const cells = row?.querySelectorAll("td") ?? [];
    const comment = cells.length > 0
      ? cells.at(-1)!.textContent.replace(/\s+/g, " ").trim()
      : (row?.textContent ?? fileName).replace(new RegExp(`${escapeRegExp(name)}\\.(?:TP|LS)`, "gi"), " ").replace(/\s+/g, " ").trim();
    const key = name.toUpperCase();
    const existing = programs.get(key);
    programs.set(key, {
      name: existing?.name ?? name,
      comment: comment || existing?.comment || "",
      asciiListingAvailable: existing?.asciiListingAvailable || asciiListingAvailable,
    });
  }
  if (programs.size === 0 && /\.(?:TP|LS)\b/i.test(page.text)) {
    throw new FanucParseError("TP program links were found but could not be parsed safely.");
  }
  return result(page, { programs: [...programs.values()].sort((a, b) => a.name.localeCompare(b.name)) });
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function parseProgramSource(page: FanucPage, expectedName: string): ParsedPage<{ name: string; content: string; sourceComplete: boolean }> {
  const start = /\/PROG\s+([A-Za-z0-9_~$#-]{1,64})\b/i.exec(page.text);
  if (!start) throw new FanucParseError("The downloaded listing has no recognizable /PROG declaration.");
  if (start[1]!.toUpperCase() !== expectedName.toUpperCase()) {
    throw new FanucParseError(`The requested program '${expectedName}' did not match the returned declaration '${start[1]}'.`);
  }
  let content = page.text.slice(start.index).trimEnd();
  const end = /^\s*\/END\s*$/im.exec(content);
  if (end) content = content.slice(0, end.index + end[0].length).trimEnd();
  const warnings = end ? [] : ["The TP listing has no recognizable /END marker and may be incomplete."];
  return result(page, { name: start[1]!, content, sourceComplete: end !== null }, warnings);
}
