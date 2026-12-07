import type { NumericRegister, ParsedPage, PositionRegister } from "../types.js";
import { capture, finiteNumber, requireSection, result, type FanucPage } from "./common.js";
import { parseCartesianBlock, parseJoints } from "./position.js";

export function parseNumericRegisters(page: FanucPage): ParsedPage<{ registers: NumericRegister[] }> {
  requireSection(page, "[*NUMREG*]$NUMREG");
  const expression = /^\s*\[(\d+)\]\s*=\s*([^\s']+)(?:\s+'([^'\r\n]*)')?/gm;
  const warnings: string[] = [];
  const registers: NumericRegister[] = [];
  for (const match of page.text.matchAll(expression)) {
    const value = finiteNumber(match[2]);
    if (value === null) warnings.push(`Numeric register ${match[1]} has a non-finite or unrecognized value; null is returned.`);
    registers.push({ index: Number(match[1]), value, rawValue: match[2]!, comment: match[3] ?? "" });
  }
  return result(page, { registers }, warnings);
}

export function parsePositionRegisters(page: FanucPage): ParsedPage<{ registers: PositionRegister[] }> {
  requireSection(page, "[*POSREG*]$POSREG");
  const expression = /^\s*\[(\d+),\s*(\d+)\]\s*=\s*'([^'\r\n]*)'([\s\S]*?)(?=^\s*\[\d+,\s*\d+\]\s*=|^\s*\[\*POSREG\*|(?![\s\S]))/gim;
  const registers: PositionRegister[] = [];
  let unrecognized = 0;
  for (const match of page.text.matchAll(expression)) {
    const block = match[4] ?? "";
    const cartesian = parseCartesianBlock(block);
    const joints = parseJoints(block);
    if (!cartesian && joints.length === 0) unrecognized++;
    registers.push({
      positionGroup: Number(match[1]), index: Number(match[2]), comment: match[3] ?? "",
      controllerGroup: finiteNumber(capture(block, /\bGroup:\s*(\d+)/) ?? undefined),
      representation: cartesian ? "cartesian" : joints.length > 0 ? "joint" : "unknown",
      configuration: capture(block, /Config:\s*([^\r\n]*?)(?=\s+X\s*:|\s+J\d+\s*=|[\r\n]|$)/),
      cartesian, joints,
      uninitialized: /\bUNINIT\b|\*{3,}/i.test(block) ? true : null,
    });
  }
  const warnings = unrecognized > 0 ? [`${unrecognized} position registers had an unrecognized representation; null coordinates are returned.`] : [];
  return result(page, { registers }, warnings);
}
