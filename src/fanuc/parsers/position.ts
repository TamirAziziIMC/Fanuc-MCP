import type { CartesianPosition, JointPosition, ParsedPage, RobotPosition } from "../types.js";
import { capture, finiteNumber, NUMBER, requireSection, requiredNumber, result, type FanucPage } from "./common.js";

export function parseJoints(text: string): JointPosition[] {
  const expression = new RegExp(`\\bJ(?:oint)?\\s*(?:\\[\\s*)?(\\d+)(?:\\s*\\])?\\s*[:=]\\s*(${NUMBER})`, "gi");
  return [...text.matchAll(expression)].flatMap((match) => {
    const position = finiteNumber(match[2]);
    return position === null ? [] : [{ index: Number(match[1]), position }];
  }).sort((a, b) => a.index - b.index);
}

export function parseCartesianBlock(text: string): CartesianPosition | null {
  const config = new RegExp(`(?:CFG|Config):\\s*([\\s\\S]*?)(?=\\bX\\s*:\\s*${NUMBER}|\\bJ(?:oint)?\\s*(?:\\d+|\\[)\\s*[:=]|[\\r\\n]|$)`, "i").exec(text)?.[1]?.trim();
  const coordinates = new Map<string, number>();
  const expression = new RegExp(`\\b([XYZWPR])\\s*:\\s*(${NUMBER})`, "gi");
  for (const match of text.matchAll(expression)) {
    const value = finiteNumber(match[2]);
    if (value !== null) coordinates.set(match[1]!.toUpperCase(), value);
  }
  const values = ["X", "Y", "Z", "W", "P", "R"].map((key) => coordinates.get(key));
  if (!config || values.some((value) => value === undefined)) return null;
  const [x, y, z, w, p, r] = values as [number, number, number, number, number, number];
  return { configuration: config, x, y, z, w, p, r };
}

export function parsePosition(page: FanucPage): ParsedPage<{ position: RobotPosition }> {
  requireSection(page, "CURRENT ROBOT POSITION::");
  const text = page.text.slice(page.text.indexOf("CURRENT ROBOT POSITION::"));
  const warnings: string[] = [];
  const userFrameText = text.split("CURRENT USER FRAME POSITION:")[1]?.split("CURRENT WORLD POSITION:")[0] ?? "";
  const worldText = text.split("CURRENT WORLD POSITION:")[1] ?? "";
  const userFrame = parseCartesianBlock(userFrameText);
  const world = parseCartesianBlock(worldText);
  const frame = finiteNumber(capture(text, /Frame #:\s*(\d+)/) ?? undefined);
  const tool = finiteNumber(capture(text, /Tool #:\s*(\d+)/) ?? undefined);
  const position: RobotPosition = {
    group: requiredNumber(capture(text, /Group #:\s*(\d+)/) ?? undefined, "Group #"),
    joints: parseJoints(text), frame, tool, userFrame, world,
  };
  if (position.joints.length === 0) warnings.push("No joint positions were recognized.");
  if (!userFrame) warnings.push("The user-frame position was not recognized.");
  if (!world) warnings.push("The world position was not recognized.");
  if (frame === null) warnings.push("The active frame was not recognized.");
  if (tool === null) warnings.push("The active tool was not recognized.");
  return result(page, { position }, warnings);
}

const SIGNAL_LABELS = {
  externalEstop: "External ESTOP", sopEstop: "SOP Estop", tpEstop: "TP ESTOP",
  handBroken: "Hand Broken", overtravel: "OverTravel", lowAirAlarm: "Low Air Alarm",
  fenceOpen: "Fence Open", beltBroken: "Belt Broken", tpEnable: "TP Enable",
  tpDeadman: "TP Deadman", svoffDetect: "SVOFF Detect", nonTeacherEnable: "Non Teacher Enb",
} as const;

export function parseStopSignals(page: FanucPage): ParsedPage<{ signals: Record<string, boolean | null>; safetyNotice: string }> {
  requireSection(page, "STOP SIGNALS::");
  const text = page.text.slice(page.text.indexOf("STOP SIGNALS::"));
  const signals: Record<string, boolean | null> = {};
  const warnings: string[] = [];
  for (const [key, label] of Object.entries(SIGNAL_LABELS)) {
    const match = new RegExp(`${label}\\s+(TRUE|FALSE)\\b`, "i").exec(text);
    signals[key] = match ? match[1]!.toUpperCase() === "TRUE" : null;
    if (!match) warnings.push(`Stop-signal field '${label}' was not recognized.`);
  }
  return result(page, {
    signals,
    safetyNotice: "Point-in-time diagnostic telemetry only. Not a functional-safety interface and not evidence that the cell is safe.",
  }, warnings);
}
