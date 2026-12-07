import type { RobotConfig } from "../config.js";
import { parseFanucPage, type FanucPage } from "./parsers/common.js";

export const READ_ONLY_ROUTES = Object.freeze({
  summary: "/MD/SUMMARY.DG?_TEMPLATE=FRS:SUMMTMP",
  position: "/MD/CURPOS.DG",
  tasks: "/MD/PRGSTATE.DG",
  io: "/MD/IOSTATE.DG",
  stopSignals: "/MD/SFTYSIG.DG",
  alarms: "/MD/ERRALL.LS",
  numericRegisters: "/MD/NUMREG.VA",
  positionRegisters: "/MD/POSREG.VA",
  frames: "/MD/SYSFRAME.VA",
  programs: "/MD/INDEX_TP.HTM",
});
export type ReadonlyEndpoint = keyof typeof READ_ONLY_ROUTES;

export class FanucReadError extends Error {
  constructor(readonly code: "FANUC_UNAVAILABLE" | "FANUC_RESPONSE_TOO_LARGE" | "FANUC_UNSUPPORTED_ROUTE" | "FANUC_IDENTITY_MISMATCH" | "FANUC_PROGRAM_NOT_FOUND" | "FANUC_PROGRAM_UNAVAILABLE", message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "FanucReadError";
  }
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class FanucWebClient {
  #queue: Promise<void> = Promise.resolve();
  #lastRequest = 0;
  #cache = new Map<ReadonlyEndpoint, { expires: number; page: FanucPage }>();
  #inFlight = new Map<ReadonlyEndpoint, Promise<FanucPage>>();

  constructor(private readonly config: RobotConfig) {}

  async read(endpoint: ReadonlyEndpoint): Promise<FanucPage> {
    if (!Object.hasOwn(READ_ONLY_ROUTES, endpoint)) {
      throw new FanucReadError("FANUC_UNSUPPORTED_ROUTE", "Only named, read-only FANUC routes are permitted.");
    }
    const cached = this.#cache.get(endpoint);
    if (cached && cached.expires > Date.now()) return cached.page;
    const pending = this.#inFlight.get(endpoint);
    if (pending) return pending;

    const request = this.#schedule(() => this.#get(endpoint)).finally(() => this.#inFlight.delete(endpoint));
    this.#inFlight.set(endpoint, request);
    const page = await request;
    this.#cache.set(endpoint, { expires: Date.now() + this.config.cacheTtlMs, page });
    return page;
  }

  async #get(endpoint: ReadonlyEndpoint): Promise<FanucPage> {
    return this.#fetchPage(READ_ONLY_ROUTES[endpoint], this.config.maxResponseBytes, endpoint);
  }

  async readProgramListing(programName: string): Promise<FanucPage> {
    if (!/^[A-Za-z0-9_~$#-]{1,64}$/.test(programName)) {
      throw new FanucReadError("FANUC_UNSUPPORTED_ROUTE", "TP program names must be validated against the robot's program index.");
    }
    const path = `/MD/${encodeURIComponent(programName)}.LS`;
    return this.#schedule(() => this.#fetchPage(path, this.config.maxProgramBytes, `TP listing ${programName}`));
  }

  async #fetchPage(path: string, maxBytes: number, label: string): Promise<FanucPage> {
    const url = new URL(path, `${this.config.baseUrl}/`);
    let response: Response;
    try {
      response = await fetch(url, {
        method: "GET",
        redirect: "error",
        headers: { Accept: "text/html, text/plain;q=0.9", "User-Agent": "fanuc-mcp/0.2 read-only" },
        signal: AbortSignal.timeout(this.config.requestTimeoutMs),
      });
    } catch (error) {
      const reason = error instanceof Error && error.name === "TimeoutError" ? "request timed out" : "request failed";
      throw new FanucReadError("FANUC_UNAVAILABLE", `Read-only request to ${label} ${reason}.`, { cause: error });
    }
    if (!response.ok) throw new FanucReadError("FANUC_UNAVAILABLE", `Read-only ${label} request returned HTTP ${response.status}.`);
    if (!/^text\/(html|plain)\b/i.test(response.headers.get("content-type") ?? "")) {
      throw new FanucReadError("FANUC_UNAVAILABLE", `Read-only ${label} returned an unsupported content type.`);
    }
    const declaredLength = Number(response.headers.get("content-length") ?? 0);
    if (declaredLength > maxBytes) {
      throw new FanucReadError("FANUC_RESPONSE_TOO_LARGE", `Read-only ${label} response exceeds the configured size limit.`);
    }
    let bytes: Buffer;
    try {
      const reader = response.body!.getReader();
      const chunks: Buffer[] = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) {
          await reader.cancel();
          throw new FanucReadError("FANUC_RESPONSE_TOO_LARGE", `Read-only ${label} response exceeds the configured size limit.`);
        }
        chunks.push(Buffer.from(value));
      }
      bytes = Buffer.concat(chunks, size);
    } catch (error) {
      if (error instanceof FanucReadError) throw error;
      throw new FanucReadError("FANUC_UNAVAILABLE", `Read-only ${label} response could not be read.`, { cause: error });
    }
    return parseFanucPage(new TextDecoder("iso-8859-1").decode(bytes), path, new Date().toISOString());
  }

  async #schedule<T>(operation: () => Promise<T>): Promise<T> {
    const previous = this.#queue;
    let release!: () => void;
    this.#queue = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    const delay = this.config.minRequestIntervalMs - (Date.now() - this.#lastRequest);
    if (delay > 0) await wait(delay);
    this.#lastRequest = Date.now();
    try { return await operation(); } finally { release(); }
  }
}
