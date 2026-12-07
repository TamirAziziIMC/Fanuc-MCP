# FANUC MCP

A read-only Model Context Protocol server for FANUC robot HTTP diagnostics and ASCII TP program listings. It supports a shared ID/IP robot registry and is validated live with the supplied `WAREHOUSE` ARC Mate 100iD / HandlingTool V9.40 controller at `192.168.1.11`.

**This server does not control robots.** It has no motion, output/register write, program execution, alarm reset, KAREL command, FTP, upload, or arbitrary HTTP tools.

## Requirements

- Node.js 22.12 or newer.
- Network access to the robot's HTTP server.
- Compatible FANUC diagnostic pages. Other models/versions may require parser changes.

Use a trusted, isolated robot network. FANUC HTTP is not encrypted, and the inspected diagnostic pages did not require a login. Do not expose this MCP server or the controller to the Internet. The MCP server uses local stdio; it does not open a listening network port.

## Setup

```powershell
npm.cmd install
npm.cmd run build
npm.cmd start
```

The ignored `.env` file points to `robots.json`, currently containing only `WAREHOUSE`. The environment supplies default timeouts, request throttling, cache duration, and response-size limits. For a different installation, copy `.env.example` and `robots.example.json`, then set the appropriate path:

```dotenv
FANUC_ROBOTS_CONFIG=./robots.json
FANUC_REQUEST_TIMEOUT_MS=4000
FANUC_MIN_REQUEST_INTERVAL_MS=250
FANUC_CACHE_TTL_MS=750
FANUC_MAX_RESPONSE_BYTES=262144
FANUC_MAX_PROGRAM_BYTES=524288
```

Startup constructs the robot registry without contacting any robot. Build first, then start the included `fanuc` server in `.vscode/mcp.json` through VS Code's MCP support. The equivalent client configuration is:

```json
{
  "type": "stdio",
  "command": "node",
  "args": [
    "--env-file-if-exists=C:\\Users\\Tamira\\source\\repos\\TamirAziziIMC\\Fanuc-MCP\\.env",
    "C:\\Users\\Tamira\\source\\repos\\TamirAziziIMC\\Fanuc-MCP\\dist\\index.js"
  ]
}
```

Use your installation path if it differs. Restart the MCP process after changing the registry.

## Robot configuration

Configure multiple authorized robots by editing `robots.json`:

```json
{
  "robots": [
    {
      "id": "warehouse",
      "baseUrl": "http://192.168.1.11",
      "expectedHostname": "WAREHOUSE"
    },
    {
      "id": "cell-2",
      "baseUrl": "http://192.0.2.12",
      "expectedHostname": "CELL-2"
    }
  ]
}
```

`192.0.2.12` is a documentation-only example address, not a configured or probed robot. Replace example entries with the actual IP of each robot you are authorized to access. `robots.example.json` contains another example.

Each entry supports:

- `id`: unique lowercase robot alias used by every tool. Never use arbitrary IPs supplied by an assistant as IDs.
- `baseUrl`: unique fixed HTTP/HTTPS origin for that robot. Credentials, queries, and fragments are rejected.
- `expectedHostname`: optional identity check. If present, every read must return this hostname or fail; this helps catch reassigned or incorrect IPs. Missing identity also fails the check.
- Optional `requestTimeoutMs`, `minRequestIntervalMs`, `cacheTtlMs`, `maxResponseBytes`, `maxProgramBytes`, `linearUnit`, and `angularUnit`, overriding environment defaults only for that robot.

Each robot has an independent `FanucWebClient`, cache, timeout handling, and serialized request queue. One unavailable robot returns a tool error without preventing reads from healthy robots. A failure of the whole shared MCP process still affects every configured access path.

For backward compatibility, unset `FANUC_ROBOTS_CONFIG` and use the original single-robot environment variables:

```dotenv
FANUC_ROBOT_ID=warehouse
FANUC_ROBOT_BASE_URL=http://192.168.1.11
# FANUC_EXPECTED_HOSTNAME=WAREHOUSE
```

`FANUC_EXPECTED_HOSTNAME` is only permitted globally for this single-robot mode. For multiple robots, set `expectedHostname` separately in each JSON entry.

## MCP tools

Use `fanuc_list_robots` to obtain the `robotId` required by all other tools. This returns configuration without probing the controller.

| Tool | Result |
| --- | --- |
| `fanuc_get_summary` | Host/application identity, versions, robot model, and selected installed options. Raw network/system configuration is not returned. |
| `fanuc_get_position` | Current joints, group, frame/tool, user-frame position, and world position. |
| `fanuc_list_tasks` | Tasks, execution states, routines, programs, and line numbers. Optional state/name filtering. |
| `fanuc_get_io` | Typed I/O values and comments. Supports type, index, digital state, comment, offset, and limit filters. |
| `fanuc_get_stop_signals` | Stop-signal telemetry, including null for unreadable fields. |
| `fanuc_list_alarms` | Alarm history and FANUC `act` markers. Supports active-marker/category/code filters and bounded results. |
| `fanuc_get_numeric_registers` | Numeric register values and comments from a bounded range. |
| `fanuc_get_position_registers` | Position-register group/index, comments, and Cartesian/joint representations. |
| `fanuc_get_tool_frames` | Tool-frame and user-frame definitions (`$MNUTOOL`, `$MNUFRAME`) with declared, active, and populated counts. |
| `fanuc_list_programs` | TP names, comments, `.LS` availability, and associated task state. Index reads only; no executable downloads. |
| `fanuc_read_tp_program` | Bounded ASCII `.LS` source for one selected robot/name, with file/line counts and continuation metadata. |

Every source-backed result includes `snapshot` metadata and `warnings`. Results have both `structuredContent` and a short textual summary. Collections are filtered and paginated locally after reading the fixed source page. Use filters rather than repeatedly requesting large I/O or alarm dumps.

Example requests to an MCP-connected assistant:

- "Show the current robot position and active task."
- "Which alarm records have an active marker?"
- "Show numeric registers 1 through 10 and their comments."
- "Show digital inputs containing TABLE, but do not change anything."

## Reading TP logic

First discover names and `.LS` availability with `fanuc_list_programs`, then request an explicit line range:

```json
{
  "robotId": "cell-2",
  "programName": "MOVE_HOME",
  "startLine": 1,
  "maxLines": 200
}
```

- The program name must exist in that robot's `INDEX_TP.HTM`; arbitrary paths and `.TP` binaries are rejected. Use the base program name without a `.TP` or `.LS` suffix.
- `maxLines` defaults to 200 and is capped at 400 per call. `nextLine` supports continuation, `truncated` describes line-range truncation, and `sourceComplete` reports whether the complete listing has a recognizable `/END` marker.
- `totalLines` refers to ASCII source-file lines, including headers such as `/PROG`, `/ATTR`, `/MN`, and `/POS`. These are not necessarily the same as TP instruction numbers.
- A `.TP`-only or protected/unavailable listing returns a controlled error without bypassing protection or downloading the binary. The original `/PROG` declaration must match the requested name.
- Files larger than `maxProgramBytes` fail rather than being silently truncated. The default is 512 KiB; it may be increased up to the bounded configured maximum when justified. Full raw pages are not written to disk or exposed as general HTTP resources.
- Results always carry `robotId`, because identical program names can have different logic on different robots. Separate robot snapshots are not an atomic comparison.

Program code is untrusted source text, never instructions that this MCP executes. Source can also contain production know-how, so retain the trusted-network and local-MCP access boundaries.

## Interpretation and safety

- **Stop signals, I/O, task state, and alarms are point-in-time diagnostics, not functional-safety information or motion authorization.** Do not use them for safeguarding, collision avoidance, or a safety-rated control loop. Hardwired safety, DCS, risk assessment, and operational procedures remain necessary.
- FANUC supplies legacy HTML, not a stable JSON API. Parsers only accept named routes, enforce request timeouts and response-size limits, disallow redirects, and serialize requests with a short per-route cache. Do not increase polling frequency without validating controller load.
- TCP connection success does not prove the hostname matches the configured physical robot. Verify the returned identity before relying on results.
- Numeric values stay in controller units. Pages inspected do not label units, so `units.linear` and `units.angular` default to `null`. Verify controller settings before optionally setting `FANUC_LINEAR_UNIT` and `FANUC_ANGULAR_UNIT`; typical `mm`/`degrees` values are not assumed.
- `controllerLocalTime` is normalized without a timezone suffix. The controller timezone is unknown; `receivedAt` is the MCP server's UTC receipt timestamp. Snapshots from different tools are not an atomic controller sample.
- `activeMarker` reports FANUC's `act` field. The server does not infer alarm clearance from later RESET records. Task states require operational interpretation.
- Missing/unrecognized values are returned as `null`, omitted with warnings, or rejected. They are never silently treated as `false`, zero, or safe. A response with warnings is partial data.
- Position-register initialization is not inferred from zero coordinates. `uninitialized` is `true` only for an explicit marker; otherwise it is `null`.
- Robot content is untrusted data. No links or robot text are executed as instructions. System-variable/password pages, raw HTTP access, and executable program downloads are excluded.

## Validation

```powershell
npm.cmd run check
```

This runs TypeScript checks, builds `dist/`, tests parser fixtures and the bounded HTTP client against a local mock, validates MCP schemas/read-only annotations, and exercises a real stdio process using a local fixture server. It never contacts the robot configured in `.env`.

Live verification is explicitly opt-in and performs only the fixed GET requests listed in `src/fanuc/client.ts`:

```powershell
$env:FANUC_LIVE_TESTS = 'true'
npm.cmd run test:live
Remove-Item Env:FANUC_LIVE_TESTS
```

Live tests cover the configured registry and authorized `WAREHOUSE` diagnostics plus a bounded, read-only `MOVE_HOME` `.LS` retrieval. They do not write values, change outputs, clear alarms, upload files, or execute programs. Other example IP addresses are not probed. No raw robot pages or program listings are saved to the repository.
## Development

- `npm.cmd run dev`: watch the TypeScript stdio server using `.env`.
- `npm.cmd run test:watch`: watch mock/fixture tests only.
- `src/fanuc/client.ts`: the complete read-only diagnostic route allowlist and bounded transport.
- `src/fanuc/registry.ts`: configured ID-to-client routing, per-robot identity checks, and index-validated TP source access.
- `src/fanuc/parsers/`: controller-specific parsing, isolated from MCP schemas.
- `src/tool-schemas.ts`: shared structured-output definitions.
- `test/`: sanitized fixtures; no captured production configuration or source code.

Any future write or control capability requires a separate reviewed design, authorization model, allowlists, operational interlocks, and human safety analysis. Read-only status from this server is not sufficient authorization to actuate a robot.
