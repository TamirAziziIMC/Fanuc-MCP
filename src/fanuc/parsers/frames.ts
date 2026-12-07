import type { FrameDefinition, FrameSet, ParsedPage } from "../types.js";
import { finiteNumber, requireSection, result, type FanucPage } from "./common.js";
import { parseCartesianBlock } from "./position.js";

interface FrameVariable {
  key: "toolFrames" | "userFrames";
  frame: string;
  counter: string;
  label: string;
}

const VARIABLES: FrameVariable[] = [
  { key: "toolFrames", frame: "MNUTOOL", counter: "MNUTOOLNUM", label: "tool frames" },
  { key: "userFrames", frame: "MNUFRAME", counter: "MNUFRAMENUM", label: "user frames" },
];

function sectionFor(text: string, variable: string): string {
  const marker = new RegExp(`\\[\\*\\w+\\*\\]\\$${variable}\\b`, "i");
  const match = marker.exec(text);
  if (!match) return "";
  const remainder = text.slice(match.index);
  const next = remainder.slice(match[0].length).search(/\[\*\w+\*\]\$/i);
  return next < 0 ? remainder : remainder.slice(0, match[0].length + next);
}

function declaredCount(section: string): number | null {
  const match = /ARRAY\[([\d,\s]+)\]/i.exec(section);
  const dimensions = match?.[1]?.split(",").map((value) => Number(value.trim())).filter((value) => Number.isFinite(value));
  return dimensions?.length ? Math.max(...dimensions) : null;
}

function activeCount(page: FanucPage, counter: string): number | null {
  const section = sectionFor(page.text, counter);
  const match = /=\s*([-+]?\d+)/.exec(section);
  return finiteNumber(match?.[1]);
}

function parseFrameSet(page: FanucPage, variable: FrameVariable, warnings: string[]): FrameSet {
  const section = sectionFor(page.text, variable.frame);
  if (!section) {
    warnings.push(`The '$${variable.frame}' section was not found in the frame variables page.`);
    return { variable: variable.frame, declaredCount: null, activeCount: null, frames: [], populatedCount: 0 };
  }
  const declared = declaredCount(section);
  const frames: FrameDefinition[] = [];
  const entries = section.matchAll(/\[(\d+),(\d+)\]\s*=\s*([\s\S]*?)(?=\[\d+,\d+\]\s*=|\s*$)/g);
  for (const entry of entries) {
    const cartesian = parseCartesianBlock(entry[3] ?? "");
    if (!cartesian) continue;
    const populated = [cartesian.x, cartesian.y, cartesian.z, cartesian.w, cartesian.p, cartesian.r].some((value) => value !== 0);
    frames.push({ group: Number(entry[1]), index: Number(entry[2]), cartesian, populated });
  }
  if (declared && frames.length !== declared) {
    warnings.push(`'$${variable.frame}' declared ${declared} ${variable.label} but ${frames.length} entries were recognized.`);
  }
  return {
    variable: variable.frame, declaredCount: declared, activeCount: activeCount(page, variable.counter),
    frames, populatedCount: frames.filter((frame) => frame.populated).length,
  };
}

export function parseFrames(page: FanucPage): ParsedPage<{ toolFrames: FrameSet; userFrames: FrameSet }> {
  requireSection(page, "$MNUTOOL");
  const warnings: string[] = [];
  const payload = {
    toolFrames: parseFrameSet(page, VARIABLES[0]!, warnings),
    userFrames: parseFrameSet(page, VARIABLES[1]!, warnings),
  };
  return result(page, payload, warnings);
}
