import type { RobotConfig } from "../config.js";
import { FanucReadError, FanucWebClient } from "./client.js";
import { parsePrograms, parseProgramSource } from "./parsers/programs.js";
import type { FanucPage } from "./parsers/common.js";
import type { ParsedPage } from "./types.js";

export type FanucClientFactory = (config: RobotConfig) => FanucWebClient;

export class FanucRobotRegistry {
  #configurations = new Map<string, RobotConfig>();
  #clients = new Map<string, FanucWebClient>();

  constructor(robots: RobotConfig[], factory: FanucClientFactory = (config) => new FanucWebClient(config)) {
    if (robots.length === 0 || robots.length > 64) throw new Error("The robot registry must contain between 1 and 64 robots.");
    for (const config of robots) {
      if (this.#configurations.has(config.id)) throw new Error(`Duplicate robotId '${config.id}'.`);
      const normalizedUrl = new URL(config.baseUrl).toString();
      if ([...this.#configurations.values()].some((robot) => new URL(robot.baseUrl).toString() === normalizedUrl)) {
        throw new Error(`Duplicate robot baseUrl '${normalizedUrl}'. Use one unique ID per robot/IP.`);
      }
      this.#configurations.set(config.id, config);
      this.#clients.set(config.id, factory(config));
    }
  }

  get robots(): RobotConfig[] { return [...this.#configurations.values()]; }

  select(robotId: string): { config: RobotConfig; client: FanucWebClient } {
    const config = this.#configurations.get(robotId);
    if (!config) throw new Error(`Unknown robotId '${robotId}'. Configured robots: ${[...this.#configurations.keys()].join(", ")}.`);
    return { config, client: this.#clients.get(robotId)! };
  }

  async read(robotId: string, endpoint: Parameters<FanucWebClient["read"]>[0]): Promise<FanucPage> {
    const { config, client } = this.select(robotId);
    const page = await client.read(endpoint);
    this.#checkIdentity(config, page);
    return page;
  }

  async readProgram(robotId: string, name: string): Promise<ProgramSourcePage> {
    const { config, client } = this.select(robotId);
    const index = parsePrograms(await this.read(robotId, "programs"));
    const program = index.data.programs.find((candidate) => candidate.name.toUpperCase() === name.toUpperCase());
    if (!program) throw new FanucReadError("FANUC_PROGRAM_NOT_FOUND", `TP program '${name}' was not found in robot '${robotId}'. Use fanuc_list_programs first.`);
    if (!program.asciiListingAvailable) {
      throw new FanucReadError("FANUC_PROGRAM_UNAVAILABLE", `An ASCII .LS listing for '${program.name}' is not available on robot '${robotId}'. It may be protected; no protection will be bypassed.`);
    }
    const page = await client.readProgramListing(program.name);
    this.#checkIdentity(config, page);
    return parseProgramSource(page, program.name);
  }

  #checkIdentity(config: RobotConfig, page: FanucPage): void {
    if (!config.expectedHostname) return;
    if (page.meta.hostname?.toUpperCase() !== config.expectedHostname.toUpperCase()) {
      throw new FanucReadError("FANUC_IDENTITY_MISMATCH", `Robot '${config.id}' expected hostname '${config.expectedHostname}' but received '${page.meta.hostname ?? "unknown"}'. Check the configured IP before using the data.`);
    }
  }
}

export type ProgramSourcePage = ParsedPage<{ name: string; content: string; sourceComplete: boolean }>;
