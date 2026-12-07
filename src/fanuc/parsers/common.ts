import { parse } from "node-html-parser";
import type { ParsedPage, SnapshotMeta } from "../types.js";

export const NUMBER = "[-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)";
export const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export class FanucParseError extends Error {
  readonly code = "FANUC_PARSE_ERROR";
  constructor(message: string) { super(message); this.name = "FanucParseError"; }
}

export interface FanucPage {
  meta: SnapshotMeta;
  text: string;
  html: string;
  receivedAt: string;
}

export function parseFanucPage(html: string, source: string, receivedAt: string): FanucPage {
  const root = parse(html, { lowerCaseTagName: true });
  root.querySelectorAll("script,style,noscript").forEach((element) => element.remove());
  const text = root.textContent.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ");
  const capture = (pattern: RegExp) => pattern.exec(text)?.[1]?.trim() || null;
  const date = capture(/\bDate:\s*([^\s]+)/i);
  const time = capture(/\bTime:\s*([^\s]+)/i);
  const dateAndTime = /\bDATE:\s*(\d{2}-[A-Z]{3}-\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)/i.exec(text);
  return {
    meta: {
      source,
      hostname: capture(/\bHostname:\s*([^\s]+)/i)
        ?? capture(/\b([^\s(]+)\s*\(robot\)\s*Homepage/i),
      robotNumber: capture(/\bRobot No:\s*([^\s]+)/i) ?? capture(/\bF Number:\s*([^\s]+)/i),
      controllerDate: date ?? dateAndTime?.[1] ?? null,
      controllerTime: capture(/\bTime:\s*([^\s]+)/i) ?? dateAndTime?.[2] ?? null,
      controllerLocalTime: parseControllerLocalTime(dateAndTime?.[0] ?? `${date ?? ""} ${time ?? ""}`),
      receivedAt,
    },
    text,
    html,
    receivedAt,
  };
}

export function parseControllerLocalTime(raw: string): string | null {
  const match = /(\d{2})-([A-Z]{3})-(\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)/i.exec(raw);
  if (match) {
    const month = MONTHS.indexOf(match[2]!.toUpperCase());
    if (month < 0) return null;
    const year = 2000 + Number(match[3]);
    return `${year}-${String(month + 1).padStart(2, "0")}-${match[1]}T${match[4]}`;
  }
  const short = /(\d{2})\/(\d{2})\/(\d{2})\s+(\d{2}:\d{2}:\d{2})/.exec(raw);
  return short ? `20${short[1]}-${short[2]}-${short[3]}T${short[4]}` : null;
}

export function requireSection(page: FanucPage, marker: string): void {
  if (!page.text.includes(marker)) {
    throw new FanucParseError(`The ${page.meta.source} response does not contain the expected '${marker}' section.`);
  }
}

export function result<T>(page: FanucPage, data: T, warnings: string[] = []): ParsedPage<T> {
  return { snapshot: page.meta, data, warnings };
}

export function finiteNumber(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === "") return null;
  const number = Number(raw);
  return Number.isFinite(number) ? number : null;
}

export function requiredNumber(raw: string | undefined, field: string): number {
  const value = finiteNumber(raw);
  if (value === null) throw new FanucParseError(`Missing or invalid numeric field '${field}'.`);
  return value;
}

export function capture(text: string, pattern: RegExp): string | null {
  return pattern.exec(text)?.[1]?.trim() || null;
}

export function paginate<T>(items: T[], offset: number, limit: number): { total: number; offset: number; limit: number; items: T[] } {
  return { total: items.length, offset, limit, items: items.slice(offset, offset + limit) };
}
