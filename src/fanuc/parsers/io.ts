import type { IoSignal, ParsedPage } from "../types.js";
import { FanucParseError, finiteNumber, NUMBER, requireSection, result, type FanucPage } from "./common.js";

export function parseIo(page: FanucPage): ParsedPage<{ signals: IoSignal[] }> {
  requireSection(page, "IO STATUS::");
  const text = page.text.slice(page.text.indexOf("IO STATUS::"));
  const expression = new RegExp(`^[\\t ]*([A-Za-z][A-Za-z0-9]*)[\\t ]*\\[[\\t ]*(\\d+)[\\t ]*\\][\\t ]+(ON|OFF|${NUMBER})(?:[\\t ]+([^\\r\\n]*))?[\\t ]*$`, "gmi");
  const signals = new Map<string, IoSignal>();
  const warnings: string[] = [];
  for (const match of text.matchAll(expression)) {
    const rawValue = match[3]!;
    const type = match[1]!.toUpperCase();
    const index = Number(match[2]);
    const key = `${type}[${index}]`;
    if (signals.has(key)) warnings.push(`Duplicate I/O entry ${key}; the last value was used.`);
    signals.set(key, {
      type, index,
      value: /^(ON|OFF)$/i.test(rawValue) ? rawValue.toUpperCase() === "ON" : finiteNumber(rawValue),
      rawValue,
      comment: (match[4] ?? "").replace(/\s+/g, " ").trim(),
    });
  }
  const lines = text.split("\n");
  const candidates = lines.filter((line) => /^[\t ]*[A-Za-z][A-Za-z0-9]*[\t ]*\[/.test(line));
  const singleLine = new RegExp(expression.source, "i");
  const unrecognized = candidates.filter((line) => !singleLine.test(line)).length;
  if (unrecognized > 0) warnings.push(`${unrecognized} I/O entries had an unrecognized value or format and were omitted.`);
  if (signals.size === 0 && candidates.length > 0) {
    throw new FanucParseError("I/O entries were present but none had a recognized ON/OFF or numeric value.");
  }
  return result(page, {
    signals: [...signals.values()].sort((a, b) => a.type.localeCompare(b.type) || a.index - b.index),
  }, warnings);
}
