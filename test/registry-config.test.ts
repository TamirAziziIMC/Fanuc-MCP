import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, loadRobots } from "../src/config.js";
import { FanucRobotRegistry } from "../src/fanuc/registry.js";

const temporary: string[] = [];
afterEach(async () => {
  await Promise.all(temporary.splice(0).map((folder) => rm(folder, { recursive: true, force: true })));
});

describe("robot-registry configuration", () => {
  it("loads ID/IP mappings with inherited and per-robot settings", async () => {
    const folder = await mkdtemp(path.join(tmpdir(), "fanuc-robots-"));
    temporary.push(folder);
    await writeFile(path.join(folder, "robots.json"), JSON.stringify({ robots: [
      { id: "warehouse", baseUrl: "http://192.0.2.10", expectedHostname: "WAREHOUSE" },
      { id: "cell-2", baseUrl: "http://192.0.2.11", expectedHostname: "CELL-2", requestTimeoutMs: 5000, linearUnit: "mm" },
    ] }));
    const robots = loadRobots({ FANUC_ROBOTS_CONFIG: "./robots.json", FANUC_CACHE_TTL_MS: "1200" }, folder);
    expect(robots.map((robot) => robot.id)).toEqual(["warehouse", "cell-2"]);
    expect(robots.every((robot) => robot.cacheTtlMs === 1200)).toBe(true);
    expect(() => loadRobots({ FANUC_ROBOTS_CONFIG: "./robots.json", FANUC_EXPECTED_HOSTNAME: "SHARED" }, folder)).toThrow("per-robot expectedHostname");
    expect(robots[0]).toMatchObject({ baseUrl: "http://192.0.2.10", expectedHostname: "WAREHOUSE", linearUnit: null });
    expect(robots[1]).toMatchObject({ baseUrl: "http://192.0.2.11", requestTimeoutMs: 5000, linearUnit: "mm" });
  });

  it("retains single-robot environment compatibility", () => {
    const robots = loadRobots({ FANUC_ROBOT_ID: "single", FANUC_ROBOT_BASE_URL: "http://192.0.2.99", FANUC_EXPECTED_HOSTNAME: "SINGLE" });
    expect(robots).toHaveLength(1);
    expect(robots[0]).toMatchObject({ id: "single", baseUrl: "http://192.0.2.99", expectedHostname: "SINGLE" });
  });

  it("rejects duplicate robot IDs and duplicate robot IPs", () => {
    const first = loadConfig({ FANUC_ROBOT_BASE_URL: "http://192.0.2.1" });
    expect(() => new FanucRobotRegistry([first, first])).toThrow("Duplicate robotId");
    expect(() => new FanucRobotRegistry([first, loadConfig({ FANUC_ROBOT_ID: "other", FANUC_ROBOT_BASE_URL: "http://192.0.2.1/" })])).toThrow("Duplicate robot baseUrl");
  });

  it("rejects unknown per-robot keys and malformed JSON", async () => {
    const folder = await mkdtemp(path.join(tmpdir(), "fanuc-robots-"));
    temporary.push(folder);
    const file = path.join(folder, "robots.json");
    await writeFile(file, JSON.stringify({ robots: [{ id: "warehouse", baseUrl: "http://192.0.2.1", unexpected: true }] }));
    expect(() => loadRobots({ FANUC_ROBOTS_CONFIG: "./robots.json" }, folder)).toThrow("Invalid robot registry");
    await writeFile(file, "{invalid");
    expect(() => loadRobots({ FANUC_ROBOTS_CONFIG: "./robots.json" }, folder)).toThrow("Cannot read robot registry");
  });
});
