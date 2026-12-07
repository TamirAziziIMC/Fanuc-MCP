import type { AlarmRecord, ParsedPage } from "../types.js";
import { parseControllerLocalTime, requireSection, result, type FanucPage } from "./common.js";

export function parseAlarms(page: FanucPage): ParsedPage<{ alarms: AlarmRecord[] }> {
  requireSection(page, "ERRALL.LS");
  const expression = /(\d+)"\s+(\d{2}-[A-Z]{3}-\d{2})\s+(\d{2}:\d{2}:\d{2})\s+"([^"\r\n]*)"(?:[\t ]+([^"\r\n]*?))?[\t ]+"([^"\r\n]*)"(?:[\t ]*act[\t ]*)?[\t ]*"/gim;
  const warnings: string[] = [];
  const alarms: AlarmRecord[] = [];
  for (const match of page.text.matchAll(expression)) {
    const controllerLocalTime = parseControllerLocalTime(`${match[2]} ${match[3]}`);
    if (!controllerLocalTime) {
      warnings.push(`Alarm record ${match[1]} had an invalid timestamp and was omitted.`);
      continue;
    }
    const status = match[6]!.trim().split(/\s+/).filter(Boolean);
    const flags = status.pop() ?? "";
    const message = match[4]!.replace(/\s+/g, " ").trim();
    alarms.push({
      sequence: Number(match[1]),
      controllerLocalTime,
      code: /^([A-Z]+-\d+)\s+/i.exec(message)?.[1]?.toUpperCase() ?? null,
      message,
      detail: match[5]?.replace(/\s+/g, " ").trim() || null,
      category: status.join(" "),
      flags,
      activeMarker: /act\s*"\s*$/i.test(match[0]),
    });
  }
  const candidates = [...page.text.matchAll(/^\s*\d+"\s+\d{2}-[A-Z]{3}-\d{2}\s+\d{2}:\d{2}:\d{2}/gim)].length;
  if (candidates > alarms.length) warnings.push(`${candidates - alarms.length} alarm rows had an unrecognized format and were omitted.`);
  return result(page, { alarms }, warnings);
}
