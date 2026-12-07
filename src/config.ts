import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

const optionalInteger = (minimum: number, maximum: number) =>
  z.coerce.number().int().min(minimum).max(maximum).optional();

const integerSetting = (fallback: number, minimum: number, maximum: number) =>
  z.coerce.number().int().min(minimum).max(maximum).default(fallback);

const configSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/).default("warehouse"),
  baseUrl: z.url(),
  expectedHostname: z.string().trim().min(1).max(64).nullable().default(null),
  requestTimeoutMs: integerSetting(4_000, 100, 60_000),
  minRequestIntervalMs: integerSetting(250, 0, 60_000),
  cacheTtlMs: integerSetting(750, 0, 10_000),
  maxResponseBytes: integerSetting(262_144, 1_024, 1_048_576),
  maxProgramBytes: integerSetting(524_288, 1_024, 2_097_152),
  linearUnit: z.string().trim().min(1).max(32).nullable().default(null),
  angularUnit: z.string().trim().min(1).max(32).nullable().default(null),
});

export type RobotConfig = z.infer<typeof configSchema>;

function baseUrl(value: string): string {
  const parsed = new URL(value);
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Robot baseUrl must use HTTP or HTTPS.");
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("Robot baseUrl cannot contain credentials, a query, or a fragment.");
  }
  return parsed.toString().replace(/\/$/, "");
}

function validateConfig(input: unknown, description: string): RobotConfig {
  const result = configSchema.safeParse(input);
  if (!result.success) throw new Error(`${description}: ${z.prettifyError(result.error)}`);
  return result.data;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): RobotConfig {
  return validateConfig({
    id: env.FANUC_ROBOT_ID,
    baseUrl: baseUrl(env.FANUC_ROBOT_BASE_URL ?? "http://192.168.1.11"),
    expectedHostname: env.FANUC_EXPECTED_HOSTNAME || null,
    requestTimeoutMs: env.FANUC_REQUEST_TIMEOUT_MS,
    minRequestIntervalMs: env.FANUC_MIN_REQUEST_INTERVAL_MS,
    cacheTtlMs: env.FANUC_CACHE_TTL_MS,
    maxResponseBytes: env.FANUC_MAX_RESPONSE_BYTES,
    maxProgramBytes: env.FANUC_MAX_PROGRAM_BYTES,
    linearUnit: env.FANUC_LINEAR_UNIT || null,
    angularUnit: env.FANUC_ANGULAR_UNIT || null,
  }, "Invalid FANUC configuration");
}

const registryEntrySchema = z.object({
  id: configSchema.shape.id,
  baseUrl: z.string(),
  expectedHostname: z.string().trim().min(1).max(64).nullable().optional(),
  requestTimeoutMs: optionalInteger(100, 60_000),
  minRequestIntervalMs: optionalInteger(0, 60_000),
  cacheTtlMs: optionalInteger(0, 10_000),
  maxResponseBytes: optionalInteger(1_024, 1_048_576),
  maxProgramBytes: optionalInteger(1_024, 2_097_152),
  linearUnit: z.string().trim().min(1).max(32).nullable().optional(),
  angularUnit: z.string().trim().min(1).max(32).nullable().optional(),
}).strict();
const registrySchema = z.object({ robots: z.array(registryEntrySchema).min(1).max(64) }).strict();

export function loadRobots(env: NodeJS.ProcessEnv = process.env, cwd = process.cwd()): RobotConfig[] {
  const defaults = loadConfig(env);
  if (!env.FANUC_ROBOTS_CONFIG?.trim()) return [defaults];
  const file = path.resolve(cwd, env.FANUC_ROBOTS_CONFIG);
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(`Cannot read robot registry '${file}': ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  const result = registrySchema.safeParse(parsed);
  if (!result.success) throw new Error(`Invalid robot registry '${file}': ${z.prettifyError(result.error)}`);
  if (defaults.expectedHostname && result.data.robots.length > 1) {
    throw new Error("Use per-robot expectedHostname values in robots.json, not FANUC_EXPECTED_HOSTNAME for multiple robots.");
  }
  return result.data.robots.map(({ id, baseUrl: url, ...overrides }) => validateConfig({
    ...defaults, ...overrides, id, baseUrl: baseUrl(url),
  }, `Invalid configuration for robot '${id}'`));
}
