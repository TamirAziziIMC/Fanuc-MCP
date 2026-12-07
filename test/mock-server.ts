import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { READ_ONLY_ROUTES, type ReadonlyEndpoint } from "../src/fanuc/client.js";
import { fixtureMap } from "./fixtures.js";
import { moveHomeSourceHtml } from "./program-sources.js";

export interface MockRobot {
  server: Server;
  baseUrl: string;
  requests: Array<{ method: string | undefined; url: string | undefined }>;
  close(): Promise<void>;
}
interface MockOptions { hostname?: string; programSources?: Record<string, string> }

export async function startMockRobot(
  overrides: Partial<Record<ReadonlyEndpoint, string>> = {},
  latin1 = false,
  options: MockOptions = {},
): Promise<MockRobot> {
  const content = { ...fixtureMap(), ...overrides };
  const hostname = options.hostname ?? "FIXTURE";
  const programSources = options.programSources ?? {
    MOVE_HOME: moveHomeSourceHtml,
    PICK: moveHomeSourceHtml.replaceAll("MOVE_HOME", "PICK"),
  };
  const pathToEndpoint = new Map(Object.entries(READ_ONLY_ROUTES).map(([key, path]) => [new URL(path, "http://robot.invalid").pathname, key as ReadonlyEndpoint]));
  const requests: MockRobot["requests"] = [];
  const server = createServer((request, response) => {
    requests.push({ method: request.method, url: request.url });
    if (request.method !== "GET") { response.writeHead(405).end(); return; }
    const path = new URL(request.url ?? "/", "http://robot.invalid").pathname;
    const endpoint = pathToEndpoint.get(path);
    let body: string | undefined;
    if (endpoint) {
      const page = content[endpoint]
        .replaceAll("FIXTURE (robot)", `${hostname} (robot)`)
        .replaceAll("Hostname: FIXTURE", `Hostname: ${hostname}`);
      body = /\bHostname\s*:/i.test(page) ? page : `Hostname: ${hostname}\n${page}`;
    } else {
      const match = /^\/MD\/([A-Za-z0-9_~$#-]{1,64})\.LS$/i.exec(path);
      const source = match ? programSources[decodeURIComponent(match[1]!).toUpperCase()] : undefined;
      if (source) body = `<html><body>Hostname: ${hostname} Robot No: MOCK-${hostname} Date: 26/12/07 Time: 13:14:38\n${source}</body></html>`;
    }
    if (body === undefined) { response.writeHead(404).end(); return; }
    response.writeHead(200, { "Content-Type": "text/html; charset=iso-8859-1" });
    response.end(Buffer.from(body, latin1 ? "latin1" : "utf8"));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;
  return {
    server, requests, baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())),
  };
}
