import { z } from "zod";

export const robotId = z.string().min(1).max(64).describe("Configured robot identifier; use fanuc_list_robots to discover it.");
export const limit = (maximum: number, fallback: number) => z.number().int().min(1).max(maximum).default(fallback);
export const offset = z.number().int().min(0).default(0);
export const snapshot = z.object({
  source: z.string(), hostname: z.string().nullable(), robotNumber: z.string().nullable(),
  controllerDate: z.string().nullable(), controllerTime: z.string().nullable(),
  controllerLocalTime: z.string().nullable(), receivedAt: z.string(),
});
export const pageOutput = {
  robotId: z.string(), snapshot, warnings: z.array(z.string()),
};
export const joint = z.object({ index: z.number().int(), position: z.number() });
export const cartesian = z.object({
  configuration: z.string(), x: z.number(), y: z.number(), z: z.number(),
  w: z.number(), p: z.number(), r: z.number(),
});
export const position = z.object({
  group: z.number().int(), joints: z.array(joint), frame: z.number().int().nullable(),
  tool: z.number().int().nullable(), userFrame: cartesian.nullable(), world: cartesian.nullable(),
});
export const task = z.object({
  id: z.number().int(), name: z.string(), state: z.string(), routine: z.string().nullable(),
  program: z.string().nullable(), line: z.number().int().nullable(), programType: z.string().nullable(),
});
export const alarm = z.object({
  sequence: z.number().int(), controllerLocalTime: z.string(), code: z.string().nullable(),
  message: z.string(), detail: z.string().nullable(), category: z.string(), flags: z.string(), activeMarker: z.boolean(),
});
export const numericRegister = z.object({
  index: z.number().int(), value: z.number().nullable(), rawValue: z.string(), comment: z.string(),
});
export const positionRegister = z.object({
  positionGroup: z.number().int(), controllerGroup: z.number().int().nullable(),
  index: z.number().int(), comment: z.string(),
  representation: z.enum(["cartesian", "joint", "unknown"]),
  configuration: z.string().nullable(), cartesian: cartesian.nullable(), joints: z.array(joint),
  uninitialized: z.boolean().nullable(),
});
export const summary = z.object({
  application: z.string().nullable(), buildVersion: z.string().nullable(),
  softwareVersion: z.string().nullable(), robotModel: z.string().nullable(),
  dcsVersion: z.string().nullable(), options: z.array(z.object({ name: z.string(), code: z.string() })),
});
export const ioSignal = z.object({
  type: z.string(), index: z.number().int(), value: z.union([z.boolean(), z.number(), z.null()]),
  rawValue: z.string(), comment: z.string(),
});
export const program = z.object({
  name: z.string(), comment: z.string(), asciiListingAvailable: z.boolean(), tasks: z.array(task),
});
export const frameDefinition = z.object({
  group: z.number().int(), index: z.number().int(), cartesian, populated: z.boolean(),
});
export const frameSet = z.object({
  variable: z.string(), declaredCount: z.number().int().nullable(), activeCount: z.number().int().nullable(),
  frames: z.array(frameDefinition), populatedCount: z.number().int(),
});
