import { afterEach, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { FanucWebClient, type ReadonlyEndpoint } from "../src/fanuc/client.js";
import { startMockRobot, type MockRobot } from "./mock-server.js";
import { positionHtml } from "./fixtures.js";

describe("configuration", () => {
  it("defaults to bounded settings and unverified units", () => {
    const config = loadConfig({ FANUC_ROBOT_BASE_URL: "http://192.0.2.1" });
    expect(config.id).toBe("warehouse");
    expect(config.maxResponseBytes).toBe(262144);
    expect(config.linearUnit).toBeNull();
  });

  it("rejects unsafe URLs and invalid settings", () => {
    expect(() => loadConfig({ FANUC_ROBOT_BASE_URL: "file:///c:/robot" })).toThrow("HTTP or HTTPS");
    expect(() => loadConfig({ FANUC_ROBOT_BASE_URL: "http://user:password@192.0.2.1" })).toThrow("credentials");
    expect(() => loadConfig({ FANUC_REQUEST_TIMEOUT_MS: "abc" })).toThrow("Invalid FANUC configuration");
  });
});

describe("read-only HTTP client", () => {
  let robot: MockRobot | undefined;
  afterEach(async () => { await robot?.close(); robot = undefined; });

  it("performs GET only on named routes, decodes Latin-1, and caches snapshots", async () => {
    robot = await startMockRobot({ position: `<pre>Hostname: café Robot No: F1\nDate: 26/12/07 Time: 13:14:38\n${positionHtml}</pre>` }, true);
    const client = new FanucWebClient(loadConfig({ FANUC_ROBOT_BASE_URL: robot.baseUrl, FANUC_MIN_REQUEST_INTERVAL_MS: "0" }));
    const first = await client.read("position");
    const second = await client.read("position");
    expect(first).toBe(second);
    expect(first.meta.hostname).toBe("café");
    expect(robot.requests).toHaveLength(1);
    expect(robot.requests[0]).toEqual({ method: "GET", url: "/MD/CURPOS.DG" });
  });

  it("rejects arbitrary paths without a network request", async () => {
    robot = await startMockRobot();
    const client = new FanucWebClient(loadConfig({ FANUC_ROBOT_BASE_URL: robot.baseUrl }));
    await expect(client.read("/MD/SYSPASS.VA" as ReadonlyEndpoint)).rejects.toThrow("read-only FANUC routes");
    expect(robot.requests).toHaveLength(0);
  });

  it("enforces the streaming response-size limit", async () => {
    robot = await startMockRobot({ summary: `<pre>${"X".repeat(1_101)}</pre>` });
    const client = new FanucWebClient(loadConfig({ FANUC_ROBOT_BASE_URL: robot.baseUrl, FANUC_MAX_RESPONSE_BYTES: "1024" }));
    await expect(client.read("summary")).rejects.toMatchObject({ code: "FANUC_RESPONSE_TOO_LARGE" });
  });

  it("returns controlled timeout errors", async () => {
    robot = await startMockRobot();
    await robot.close();
    robot = undefined;
    const client = new FanucWebClient(loadConfig({ FANUC_ROBOT_BASE_URL: robotUrlWithoutServer(), FANUC_REQUEST_TIMEOUT_MS: "100" }));
    await expect(client.read("position")).rejects.toMatchObject({ code: "FANUC_UNAVAILABLE" });
  });
});

function robotUrlWithoutServer(): string {
  return "http://127.0.0.1:1";
}
