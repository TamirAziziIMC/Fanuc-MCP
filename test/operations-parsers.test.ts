import { describe, expect, it } from "vitest";
import { parseAlarms } from "../src/fanuc/parsers/alarms.js";
import { parseFrames } from "../src/fanuc/parsers/frames.js";
import { parsePrograms, parseTasks } from "../src/fanuc/parsers/programs.js";
import { parsePositionRegisters } from "../src/fanuc/parsers/registers.js";
import { alarmsHtml, fixturePage, framesHtml, positionRegistersHtml, programsHtml, tasksHtml } from "./fixtures.js";

describe("task and alarm parsers", () => {
  it("parses running, paused, and historical task states", () => {
    const page = parseTasks(fixturePage("tasks", tasksHtml));
    expect(page.data.tasks).toHaveLength(3);
    expect(page.data.tasks[0]).toMatchObject({ state: "ABORTED", program: "COMGET", programType: "PC" });
    expect(page.data.tasks[1]).toMatchObject({ state: "RUNNING", line: 85, routine: "MOVE_HOME", program: "PNS0002" });
    expect(page.data.tasks[2]).toMatchObject({ state: "PAUSED", line: 9, routine: "SUB" });
  });

  it("preserves act markers and controller alarm times without interpreting RESET", () => {
    const page = parseAlarms(fixturePage("alarms", alarmsHtml));
    expect(page.data.alarms).toHaveLength(4);
    expect(page.data.alarms[0]).toMatchObject({ sequence: 9001, code: "SRVO-003", category: "SERVO", activeMarker: true });
    expect(page.data.alarms[1]?.code).toBeNull();
    expect(page.data.alarms[0]?.controllerLocalTime).toBe("2026-12-07T08:41:34");
    expect(page.data.alarms[0]?.detail).toBeNull();
    expect(page.data.alarms[3]).toMatchObject({ detail: "SYST-003 TP is enabled", category: "WARN", flags: "00000000" });
  });
});

describe("position registers and TP listings", () => {
  it("parses Cartesian and joint representations across multiple lines", () => {
    const page = parsePositionRegisters(fixturePage("positionRegisters", positionRegistersHtml));
    expect(page.data.registers).toHaveLength(3);
    expect(page.data.registers[0]?.cartesian?.configuration).toBe("N U T, 0, 0, 0");
    expect(page.data.registers[0]?.cartesian?.x).toBe(1);
    expect(page.data.registers[1]?.joints).toHaveLength(6);
    expect(page.data.registers[2]?.cartesian).toBeNull();
    expect(page.warnings).toContain("1 position registers had an unrecognized representation; null coordinates are returned.");
  });

  it("reads only safe program-index links, not executable download links", () => {
    const page = parsePrograms(fixturePage("programs", programsHtml));
    expect(page.data.programs).toEqual([
      { name: "MOVE_HOME", comment: "Return home", asciiListingAvailable: true },
      { name: "PICK", comment: "Pick part", asciiListingAvailable: true },
      { name: "PROTECTED", comment: "Listing unavailable", asciiListingAvailable: false },
    ]);
  });
});

describe("tool and user frame parser", () => {
  it("reports declared, active and populated frame counts", () => {
    const page = parseFrames(fixturePage("frames", framesHtml));
    expect(page.warnings).toEqual([]);
    expect(page.data.toolFrames).toMatchObject({ variable: "MNUTOOL", declaredCount: 10, activeCount: 3, populatedCount: 2 });
    expect(page.data.toolFrames.frames).toHaveLength(10);
    expect(page.data.toolFrames.frames[0]).toMatchObject({ group: 1, index: 1, populated: true });
    expect(page.data.toolFrames.frames[2]).toMatchObject({ index: 3, populated: false });
    expect(page.data.userFrames).toMatchObject({ variable: "MNUFRAME", declaredCount: 9, activeCount: 0, populatedCount: 1 });
    expect(page.data.userFrames.frames).toHaveLength(9);
  });

  it("warns when a declared frame section is missing", () => {
    const page = parseFrames(fixturePage("frames", framesHtml.replace("$MNUFRAME Storage", "$MNUFRAMEX Storage")));
    expect(page.warnings.some((warning) => warning.includes("MNUFRAME"))).toBe(true);
  });
});
