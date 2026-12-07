import { describe, expect, it } from "vitest";
import { FanucParseError } from "../src/fanuc/parsers/common.js";
import { parseIo } from "../src/fanuc/parsers/io.js";
import { parsePosition, parseStopSignals } from "../src/fanuc/parsers/position.js";
import { parseNumericRegisters } from "../src/fanuc/parsers/registers.js";
import { parseSummary } from "../src/fanuc/parsers/summary.js";
import { fixturePage, ioHtml, numericRegistersHtml, positionHtml, stopSignalsHtml, summaryHtml } from "./fixtures.js";

describe("status parsers", () => {
  it("parses position without contaminating configuration or inferring units", () => {
    const page = parsePosition(fixturePage("position", positionHtml));
    expect(page.warnings).toEqual([]);
    expect(page.data.position.joints).toHaveLength(6);
    expect(page.data.position.frame).toBe(7);
    expect(page.data.position.tool).toBe(3);
    expect(page.data.position.userFrame?.configuration).toBe("N U T, 0, 0, 0");
    expect(page.data.position.userFrame?.p).toBe(0.79);
    expect(page.data.position.world?.r).toBe(6);
    expect(page.snapshot.controllerLocalTime).toBe("2026-12-07T13:14:38");
  });

  it("returns null for missing safety telemetry rather than false", () => {
    const page = parseStopSignals(fixturePage("stopSignals", stopSignalsHtml.replace("Fence Open FALSE", "")));
    expect(page.data.signals.handBroken).toBe(true);
    expect(page.data.signals.externalEstop).toBe(false);
    expect(page.data.signals.fenceOpen).toBeNull();
    expect(page.warnings).toContain("Stop-signal field 'Fence Open' was not recognized.");
  });

  it("parses selected summary and options without returning raw configuration", () => {
    const page = parseSummary(fixturePage("summary", summaryHtml));
    expect(page.data.summary.robotModel).toBe("ARC Mate 100iD");
    expect(page.data.summary.softwareVersion).toBe("V9.40P/65");
    expect(page.data.summary.options).toContainEqual({ name: "PC Interface", code: "R641" });
    expect(JSON.stringify(page.data)).not.toContain("SECRET_PASSWORD");
  });
});

describe("I/O and numeric-register parsers", () => {
  it("parses typed I/O, decodes comments, and ignores scripts", () => {
    const page = parseIo(fixturePage("io", ioHtml.replace("GRP A IsPlate", "A &amp; B")));
    expect(page.data.signals).toHaveLength(7);
    expect(page.data.signals.find((signal) => signal.type === "DIN" && signal.index === 3)?.value).toBe(true);
    expect(page.data.signals.find((signal) => signal.type === "AI")?.value).toBe(12.5);
    expect(page.data.signals.find((signal) => signal.type === "FLG" && signal.index === 892)?.value).toBe(true);
    expect(page.data.signals.find((signal) => signal.type === "DIN" && signal.index === 1)?.comment).toBe("A & B");
    expect(page.data.signals.some((signal) => signal.index === 99)).toBe(false);
  });

  it("reports unrecognized values and rejects unrecognizable pages", () => {
    const partial = parseIo(fixturePage("io", ioHtml.replace("DIN[   3]  ON", "DIN[   3]  UNKNOWN")));
    expect(partial.warnings[0]).toContain("1 I/O entries");
    expect(() => parseIo(fixturePage("io", "Not diagnostic data"))).toThrow(FanucParseError);
  });

  it("supports integer, decimal, exponent, and non-finite numeric registers", () => {
    const page = parseNumericRegisters(fixturePage("numericRegisters", numericRegistersHtml));
    expect(page.data.registers.map((register) => register.value)).toEqual([42, -0.5, 1000, null]);
    expect(page.data.registers[3]?.rawValue).toBe("1.#QNAN");
    expect(page.warnings).toHaveLength(1);
  });
});
