import type { ParsedPage, RobotSummary } from "../types.js";
import { capture, requireSection, result, type FanucPage } from "./common.js";

const RELEVANT_OPTIONS = [
  "Web Server", "Web Svr Enhancements", "KAREL Cmd. Language", "KAREL Run-Time Env",
  "Socket Messaging", "PC Interface", "Host Communications", "Password Protection",
] as const;
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function parseSummary(page: FanucPage): ParsedPage<{ summary: RobotSummary }> {
  requireSection(page, "VERSION INFORMATION::");
  const warnings: string[] = [];
  const summary: RobotSummary = {
    application: capture(page.text, /\bVERSION\s*:\s*([^\s]+)/),
    buildVersion: capture(page.text, /\$VERSION:\s*([^\s]+)/),
    softwareVersion: capture(page.text, /\bSoftware Edition No\.:\s*([^\s]+)/),
    robotModel: capture(page.text, /\bDefault Personality \(from FD\)\s+(.+?)\s+V[\w/.-]+\s+Servo Code\s*:/),
    dcsVersion: capture(page.text, /\bDCS\s*:\s*([^\s]+)/),
    options: RELEVANT_OPTIONS.flatMap((name) => {
      const match = new RegExp(`(?:^|\\s)${escape(name)}\\s+([A-Z0-9]{4})(?=\\s|$)`).exec(page.text);
      return match ? [{ name, code: match[1]! }] : [];
    }),
  };
  for (const [key, value] of Object.entries(summary)) {
    if (value === null || (Array.isArray(value) && value.length === 0)) warnings.push(`Summary field '${key}' was not recognized.`);
  }
  return result(page, { summary }, warnings);
}
