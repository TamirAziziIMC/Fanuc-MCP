import type { ReadonlyEndpoint } from "../src/fanuc/client.js";
import { READ_ONLY_ROUTES } from "../src/fanuc/client.js";
import { parseFanucPage } from "../src/fanuc/parsers/common.js";

export function fixturePage(endpoint: ReadonlyEndpoint, content: string): ReturnType<typeof parseFanucPage> {
  return parseFanucPage(`<html><head><title>FIXTURE (robot) Homepage</title><script>var ignored = 'DIN[99] ON';</script></head><body>
Hostname: FIXTURE Robot No: F0001
File Name: ${READ_ONLY_ROUTES[endpoint]} Date: 26/12/07 Time: 13:14:38
${content}</body></html>`, READ_ONLY_ROUTES[endpoint], "2026-12-07T13:14:39.000Z");
}

export const positionHtml = `<pre>
CURRENT ROBOT POSITION::
Group #: 1
CURRENT JOINT POSITION:
Joint 1: 89.60 Joint 2: 7.51 Joint 3: -64.27 Joint 4: -2.30 Joint 5: -25.75 Joint 6: -50.03
Frame #: 7 Tool #: 3
CURRENT USER FRAME POSITION:
CFG: N U T, 0, 0, 0 X: 3.16 Y: 638.22 Z: 13.58 W: -179.39 P: .79 R: 37.50
Tool #: 3
CURRENT WORLD POSITION:
CFG: N U T, 0, 0, 0 X: 1.00 Y: 2.00 Z: 3.00 W: 4.00 P: 5.00 R: 6.00
</pre>`;

export const stopSignalsHtml = `<pre>STOP SIGNALS::
External ESTOP FALSE SOP Estop FALSE TP ESTOP FALSE
Hand Broken TRUE OverTravel FALSE Low Air Alarm FALSE
Fence Open FALSE Belt Broken FALSE TP Enable FALSE TP Deadman FALSE
SVOFF Detect FALSE Non Teacher Enb FALSE</pre>`;

export const summaryHtml = `<pre>VERSION INFORMATION::
VERSION : HandlingTool
$VERSION: V9.40412 10/4/2024
Software Edition No.: V9.40P/65
DCS : V4.5.10
Default Personality (from FD) ARC Mate 100iD V9.40P/65 Servo Code : V14.00
CONFIG:: FEATURE:
Web Server HTTP Web Svr Enhancements R626 KAREL Cmd. Language J637 KAREL Run-Time Env J539
Socket Messaging R636 PC Interface R641 Host Communications HOCO Password Protection J541
SYSPASS: SECRET_PASSWORD</pre>`;

export const ioHtml = `<pre>IO STATUS::
DIN[   1] OFF  GRP A IsPlate
DIN[   3]  ON  GRP A OPENED
DOUT[ 2] OFF LOCK A
UI[ 1] ON *IMSTP
AI[1] 12.5 Pressure
FLG[380] OFF
FLG[892] ON Test flag</pre>`;

export const tasksHtml = `<pre>TASK STATES:
1 COMGET status = ABORTED
****** History Data ******
Routine depth: 0
Routine: COMGET
Line: 1233
Program: COMGET Type: PC
2 PNS0002 RUNNING @ 85 in MOVE_HOME of PNS0002
****** History Data ******
Routine: MOVE_HOME
Line: 85
Program: PNS0002
Type: TP
3 HELPER PAUSED @ 9 in SUB of HELPER
Type: TP
PROGRAM STATES:
EXTRA Program name: not a task</pre>`;

export const alarmsHtml = `<pre>ERRALL.LS
9001" 07-DEC-26 08:41:34 " SRVO-003 Deadman switch released " " SERVO 00110110" act"
9002" 07-DEC-26 08:41:10 " R E S E T " " 00000000" "
9003" 07-DEC-26 08:14:18 " MOTN-001 Example stop " " STOP.G 00100110" "
9004" 07-DEC-26 08:14:00 " SYST-011 Failed to run task " SYST-003 TP is enabled " WARN 00000000" "</pre>`;

export const numericRegistersHtml = `<pre>[*NUMREG*]$NUMREG Storage: SHADOW Access: RW : ARRAY[4] OF Numeric Reg
[1] = 42 'ANSWER'
[2] = -0.5 ''
[3] = 1.0e3 'SCIENTIFIC'
[4] = 1.#QNAN 'INVALID'
[*NUMREG*]$MAXREGNUM Storage: CMOS Access: RW : INTEGER = 4</pre>`;

export const positionRegistersHtml = `<pre>[*POSREG*]$POSREG Storage: SHADOW Access: RW : ARRAY[1,100] OF Position Reg
[1,1] = 'HOME'
Group: 1 Config: N U T, 0, 0, 0 X: 1.0 Y: 2.0 Z: 3.0 W: 4.0 P: 5.0 R: 6.0
[1,2] = 'JOINT REF'
Group: 1
J1 = 0.0 J2 = -1.5 J3 = 2.0 J4 = 0.0 J5 = 0.0 J6 = 0.0
[1,3] = 'PARTIAL'
Group: 1 Config: N U T, 0, 0, 0 X: 12.0 Y: 3.0
[*POSREG*]$MAXPREGNUM Storage: CMOS Access: RW : INTEGER = 100</pre>`;

export const programsHtml = `<h1>TP Program files</h1><table>
<tr><td><A HREF="MOVE_HOME.TP">MOVE_HOME.TP</A></td><td><A HREF="../MD/MOVE_HOME.LS">MOVE_HOME.LS</A></td><td>Return home</td></tr>
<tr><td><A HREF="PICK.TP">PICK.TP</A></td><td><A HREF="../MD/PICK.LS">PICK.LS</A></td><td>Pick part</td></tr>
<tr><td><A HREF="PROTECTED.TP">PROTECTED.TP</A></td><td>N/A</td><td>Listing unavailable</td></tr>
<tr><td>DATA.DF</td><td>N/A</td><td>Default data</td></tr>
</table>`;

export const framesHtml = `<pre>[*SYSTEM*]$MNUFRAME Storage: SHADOW Access: RW : ARRAY[1,9] OF POSITION
[1,1] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[1,2] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[1,3] = Group: 1 Config: N D B, 0, 0, 0 X: 100.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[1,4] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[1,5] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[1,6] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[1,7] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[1,8] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[1,9] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[*SYSTEM*]$MNUFRAMENUM Storage: SHADOW Access: RW : ARRAY[1] OF BYTE
[1] = 0
[*SYSTEM*]$MNUTOOL Storage: SHADOW Access: RW : ARRAY[1,10] OF POSITION
[1,1] = Group: 1 Config: N D B, 0, 0, 0 X: -99.800 Y: 130.100 Z: 186.500 W: -180.000 P: -1.000 R: -142.500
[1,2] = Group: 1 Config: N D B, 0, 0, 0 X: 99.800 Y: -130.100 Z: 186.500 W: 180.000 P: 0.000 R: 37.500
[1,3] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[1,4] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[1,5] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[1,6] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[1,7] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[1,8] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[1,9] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[1,10] = Group: 1 Config: N D B, 0, 0, 0 X: 0.000 Y: 0.000 Z: 0.000 W: 0.000 P: 0.000 R: 0.000
[*SYSTEM*]$MNUTOOLNUM Storage: SHADOW Access: RW : ARRAY[1] OF BYTE
[1] = 3</pre>`;

export function fixtureMap(): Record<ReadonlyEndpoint, string> {
  return {
    summary: summaryHtml, position: positionHtml, tasks: tasksHtml, io: ioHtml,
    stopSignals: stopSignalsHtml, alarms: alarmsHtml, numericRegisters: numericRegistersHtml,
    positionRegisters: positionRegistersHtml, frames: framesHtml, programs: programsHtml,
  };
}
