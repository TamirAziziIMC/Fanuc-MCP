export interface SnapshotMeta {
  source: string;
  hostname: string | null;
  robotNumber: string | null;
  controllerDate: string | null;
  controllerTime: string | null;
  controllerLocalTime: string | null;
  receivedAt: string;
}

export interface ParsedPage<T> {
  snapshot: SnapshotMeta;
  data: T;
  warnings: string[];
}

export interface RobotSummary {
  application: string | null;
  buildVersion: string | null;
  softwareVersion: string | null;
  robotModel: string | null;
  dcsVersion: string | null;
  options: Array<{ name: string; code: string | null }>;
}

export interface JointPosition { index: number; position: number }
export interface CartesianPosition {
  configuration: string;
  x: number; y: number; z: number; w: number; p: number; r: number;
}
export interface RobotPosition {
  group: number;
  joints: JointPosition[];
  frame: number | null;
  tool: number | null;
  userFrame: CartesianPosition | null;
  world: CartesianPosition | null;
}

export interface IoSignal {
  type: string;
  index: number;
  value: boolean | number | null;
  rawValue: string;
  comment: string;
}

export interface RobotTask {
  id: number;
  name: string;
  state: string;
  routine: string | null;
  program: string | null;
  line: number | null;
  programType: string | null;
}

export interface AlarmRecord {
  sequence: number;
  controllerLocalTime: string;
  code: string | null;
  message: string;
  detail: string | null;
  category: string;
  flags: string;
  activeMarker: boolean;
}

export interface NumericRegister {
  index: number;
  value: number | null;
  rawValue: string;
  comment: string;
}

export interface PositionRegister {
  positionGroup: number;
  controllerGroup: number | null;
  index: number;
  comment: string;
  representation: "cartesian" | "joint" | "unknown";
  configuration: string | null;
  cartesian: CartesianPosition | null;
  joints: JointPosition[];
  uninitialized: boolean | null;
}

export interface ProgramListing {
  name: string;
  comment: string;
  asciiListingAvailable: boolean;
}
export interface ProgramInfo extends ProgramListing { tasks: RobotTask[] }

export interface FrameDefinition {
  group: number;
  index: number;
  cartesian: CartesianPosition;
  populated: boolean;
}
export interface FrameSet {
  variable: string;
  declaredCount: number | null;
  activeCount: number | null;
  frames: FrameDefinition[];
  populatedCount: number;
}
