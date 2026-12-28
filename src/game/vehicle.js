import { createBusModel, modelConfig } from './busmodel.js';
import { createCollider, makeBox, setBox } from './collide.js';
import { getSpec, pickLivery, pickInterior, pickDecorations } from './fleetspec.js';

export const PHYSICS_STEP = 1 / 120;
const MAX_STEPS = 24;
const G = 9.81;
const RPM = 60 / (2 * Math.PI);
const KMH = 3.6;
const BRAKE_DELAY_SLOTS = 24;
const ON_ROAD_PERIOD = 0.2;
const OBSTACLE_RADIUS = 16;
const POLE_LENGTH = 6;
const POLE_REST = Math.PI / 180;
const POLE_YAW_LIMIT = 0.62;
const POLE_RAISE_TIME = 3;
const DEWIRE_TIME = 0.35;
const COLLISION_HOLD = 0.35;
const COLLISION_GAP = 1.0;
const DOOR_MAX_SPEED = 0.3;
const KNEEL_TIME = 1.4;
const BLINK_HZ = 1.5;
const REVERSE_BEEP_PERIOD = 0.9;
const ENV_D = 0.2;
const TEX_AMP = 0.0045;
const RING_HZ = 9;
const RING_ZETA = 0.14;
const HIT_GAP = 0.12;
const CLIMATE_SET = 22.5;
const CLIMATE_LEAK = 1 / 700;
const CLIMATE_AC = 1 / 45;
const TEMP_TABLE = [[0, 22.5], [3, 21], [5, 20.5], [7, 22.5], [9, 26.5], [11, 30.5], [13, 33.5], [15, 35], [17, 34], [19, 31], [21, 26.5], [22, 24.5], [24, 22.5]];

export const VEHICLE_SPECS = {
  bus: {
    kind: 'bus',
    asset: 'bus',
    file: 'bus.glb',
    length: 12,
    width: 2.55,
    height: 3.21,
    groundClearance: 0.3,
    wheelbase: 5.9,
    trackFront: 2.14,
    trackRear: 1.86,
    wheelRadius: 0.478,
    bodyCentreZ: 0.35,
    capacity: 105,
    seats: 39,
    massEmpty: 12000,
    passengerMass: 70,
    wheelInertia: 22,
    wheelCount: 6,
    idleRpm: 600,
    limiterRpm: 2300,
    torqueRpm: [0, 500, 600, 800, 1000, 1100, 1500, 1750, 2000, 2200, 2300, 2450],
    torqueNm: [0, 520, 700, 920, 1120, 1200, 1200, 1170, 1050, 930, 850, 0],
    engineInertia: 3.2,
    frictionBase: 35,
    frictionPerRpm: 0.045,
    stallRpm: 1650,
    stallTorque: 1200,
    stallRatio: 1.9,
    couplingRatio: 0.86,
    gears: [3.36, 1.91, 1.42, 1.0, 0.72, 0.62],
    reverseRatio: 4.24,
    finalDrive: 5.74,
    efficiency: 0.94,
    gearTorqueLimit: [0.62, 0.85, 1, 1, 1, 1],
    accelLimit: 1.25,
    upLight: [12, 21, 31, 43, 55],
    upFull: [17, 29, 41, 55, 67],
    downLight: [7, 14, 22, 32, 43],
    downFull: [12, 22, 32, 44, 56],
    shiftTime: 0.5,
    shiftGap: 0.8,
    lockupMinRpm: 1000,
    unlockRpm: 880,
    governorKmh: 80,
    reverseKmh: 8,
    reverseAccel: 0.6,
    crr: 0.008,
    crrOffRoad: 0.022,
    cda: 6.0,
    airDensity: 1.1,
    brakeDecel: 6.5,
    brakeDelay: 0.2,
    brakeRise: 0.15,
    brakeFall: 0.25,
    retarderForce: 16000,
    retarderTime: 0.35,
    parkingDecel: 3.0,
    doorBrake: 0.35,
    doorTime: 2.4,
    steerLock: 40 * Math.PI / 180,
    steerRate: 38 * Math.PI / 180,
    steerTurns: 1.6,
    steerFadeSpeed: 9,
    understeer: 0.04,
    latLimit: 0.6 * G,
    yawLag: 0.12,
    pitchGain: 0.004,
    rollGain: 0.010,
    pitchHz: 1.2,
    rollHz: 0.85,
    suspensionDamping: 0.45,
    kneelRoll: 0.022,
    kneelDrop: 0.06,
    groundLag: 0.05,
    stepReject: 0.6,
    stepHold: 0.35,
    heaveHz: 1.15,
    heaveZeta: 0.3,
    unsprungFront: 360,
    unsprungRear: 540,
    tyreFront: 950000,
    tyreRear: 1700000,
    tyreDamping: 1800,
    springHalfFront: 0.82,
    springHalfRear: 0.74,
    antiRoll: 260000,
    rollDamping: 32000,
    pitchInertia: 0.62,
    driverLocal: [-0.72, -4.42]
  }
};

const KIND_OF = { minibus: 'minibus', midibus: 'midibus', bus12: 'bus', bus: 'bus', trolleybus: 'trolleybus', artic18: 'artic18' };

function derive(base, extra) {
  return { ...base, ...extra };
}

VEHICLE_SPECS.minibus = derive(VEHICLE_SPECS.bus, {
  kind: 'minibus',
  asset: 'fleet/minibus',
  file: 'fleet/minibus.glb',
  length: 6.72,
  width: 2.0,
  height: 2.98,
  wheelbase: 4.47,
  trackFront: 1.71,
  trackRear: 1.71,
  wheelRadius: 0.364,
  bodyCentreZ: 0.2,
  massEmpty: 3500,
  wheelInertia: 4,
  wheelCount: 4,
  idleRpm: 750,
  limiterRpm: 3800,
  torqueRpm: [0, 700, 800, 1000, 1400, 2000, 2600, 3200, 3600, 3800, 3900],
  torqueNm: [0, 180, 230, 320, 400, 400, 380, 320, 260, 200, 0],
  engineInertia: 0.6,
  frictionBase: 12,
  frictionPerRpm: 0.012,
  stallRpm: 2000,
  stallTorque: 400,
  stallRatio: 2.0,
  gears: [4.71, 2.53, 1.67, 1.23, 1.0, 0.79],
  reverseRatio: 4.2,
  finalDrive: 4.1,
  gearTorqueLimit: [0.8, 1, 1, 1, 1, 1],
  accelLimit: 1.7,
  upLight: [13, 24, 37, 50, 62],
  upFull: [19, 34, 52, 70, 86],
  downLight: [8, 16, 26, 37, 48],
  downFull: [14, 26, 40, 54, 68],
  shiftTime: 0.35,
  shiftGap: 0.6,
  lockupMinRpm: 1100,
  unlockRpm: 950,
  governorKmh: 95,
  reverseAccel: 0.8,
  cda: 3.6,
  brakeDecel: 7.2,
  retarderForce: 1800,
  doorTime: 1.6,
  steerRate: 48 * Math.PI / 180,
  steerTurns: 1.75,
  steerFadeSpeed: 10,
  understeer: 0.03,
  latLimit: 0.7 * G,
  yawLag: 0.09,
  pitchGain: 0.006,
  rollGain: 0.014,
  pitchHz: 1.4,
  rollHz: 1.1,
  kneelRoll: 0,
  kneelDrop: 0,
  heaveHz: 1.35,
  unsprungFront: 110,
  unsprungRear: 150,
  tyreFront: 280000,
  tyreRear: 350000,
  tyreDamping: 600,
  springHalfFront: 0.62,
  springHalfRear: 0.6,
  antiRoll: 50000,
  rollDamping: 6000,
  driverLocal: [-0.5, -1.3]
});

VEHICLE_SPECS.midibus = derive(VEHICLE_SPECS.bus, {
  kind: 'midibus',
  asset: 'fleet/midibus',
  file: 'fleet/midibus.glb',
  length: 9.35,
  wheelbase: 4.55,
  bodyCentreZ: -0.3,
  massEmpty: 8200,
  wheelInertia: 18,
  torqueRpm: [0, 500, 600, 800, 1000, 1200, 1600, 1900, 2200, 2400, 2500, 2650],
  torqueNm: [0, 380, 500, 680, 830, 890, 890, 860, 780, 690, 630, 0],
  limiterRpm: 2500,
  engineInertia: 2.2,
  stallRpm: 1750,
  stallTorque: 900,
  finalDrive: 5.4,
  accelLimit: 1.4,
  upLight: [13, 22, 33, 46, 58],
  upFull: [18, 31, 43, 58, 71],
  downLight: [7, 15, 23, 34, 46],
  downFull: [13, 23, 34, 47, 59],
  governorKmh: 85,
  cda: 5.6,
  brakeDecel: 6.8,
  retarderForce: 10000,
  steerRate: 42 * Math.PI / 180,
  unsprungFront: 300,
  unsprungRear: 420,
  tyreFront: 800000,
  tyreRear: 1300000,
  antiRoll: 180000,
  rollDamping: 24000,
  driverLocal: [-0.72, -3.75]
});

VEHICLE_SPECS.trolleybus = derive(VEHICLE_SPECS.bus, {
  kind: 'trolleybus',
  asset: 'trolleybus',
  file: 'trolleybus.glb',
  electric: true,
  massEmpty: 12800,
  idleRpm: 0,
  limiterRpm: 4200,
  motorTorque: 900,
  motorPower: 175000,
  motorInertia: 1.2,
  gears: [1],
  reverseRatio: 1,
  finalDrive: 10.4,
  gearTorqueLimit: [1],
  efficiency: 0.92,
  accelLimit: 1.45,
  reverseAccel: 0.7,
  shiftTime: 0.15,
  shiftGap: 0.2,
  governorKmh: 65,
  brakeDecel: 6.8,
  retarderForce: 26000,
  retarderTime: 0.15,
  regenCoast: 0.32,
  offWireShare: 0.18,
  offWireKmh: 15
});

VEHICLE_SPECS.artic18 = derive(VEHICLE_SPECS.bus, {
  kind: 'artic18',
  asset: 'fleet/artic18',
  file: 'fleet/artic18.glb',
  length: 18.32,
  bodyCentreZ: 3.51,
  massEmpty: 17500,
  wheelCount: 10,
  torqueNm: [0, 650, 875, 1150, 1400, 1500, 1500, 1460, 1310, 1160, 1060, 0],
  engineInertia: 4.0,
  stallTorque: 1500,
  finalDrive: 5.9,
  accelLimit: 1.0,
  upLight: [12, 20, 30, 42, 53],
  upFull: [16, 28, 40, 53, 65],
  downLight: [7, 14, 21, 31, 42],
  downFull: [12, 21, 31, 43, 54],
  governorKmh: 75,
  cda: 6.6,
  brakeDecel: 6.2,
  retarderForce: 20000,
  steerRate: 34 * Math.PI / 180,
  articulated: true,
  hitchZ: 4.17,
  trailerAxleZ: 9.27,
  trailerRearZ: 12.67,
  articulationLimit: 46 * Math.PI / 180,
  antiJackknife: 38 * Math.PI / 180
});

function lerpTable(xs, ys, x) {
  if (x <= xs[0]) {
    return ys[0];
  }
  const n = xs.length - 1;
  if (x >= xs[n]) {
    return ys[n];
  }
  let i = 1;
  while (xs[i] < x) {
    i++;
  }
  const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
  return ys[i - 1] + (ys[i] - ys[i - 1]) * t;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function finite(v, fallback) {
  return typeof v === 'number' && v === v && v !== Infinity && v !== -Infinity ? v : fallback;
}

function expBlend(h, tau) {
  return tau > 0 ? 1 - Math.exp(-h / tau) : 1;
}

function hash1(n) {
  let x = Math.imul(n ^ 0x27d4eb2d, 0x165667b1);
  x ^= x >>> 15;
  x = Math.imul(x, 0x85ebca6b);
  x ^= x >>> 13;
  return ((x >>> 0) / 4294967296) * 2 - 1;
}

function noise1(x, seed) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const a = hash1(i * 7919 + seed);
  const b = hash1((i + 1) * 7919 + seed);
  return a + (b - a) * u;
}

export function outsideTemperature(hours) {
  const h = ((hours % 24) + 24) % 24;
  for (let i = 1; i < TEMP_TABLE.length; i++) {
    if (h <= TEMP_TABLE[i][0]) {
      const a = TEMP_TABLE[i - 1];
      const b = TEMP_TABLE[i];
      return a[1] + (b[1] - a[1]) * ((h - a[0]) / (b[0] - a[0]));
    }
  }
  return TEMP_TABLE[TEMP_TABLE.length - 1][1];
}

export function solarLoad(hours) {
  const h = ((hours % 24) + 24) % 24;
  if (h <= 6 || h >= 20) {
    return 0;
  }
  return Math.sin(((h - 6) / 14) * Math.PI);
}

export function vehicleKindOf(id) {
  return KIND_OF[id] || 'bus';
}

function lockForRadius(radius, wheelbase, track) {
  const r2 = radius * radius - wheelbase * wheelbase;
  if (!(radius > 0) || !(r2 > 0)) {
    return 0;
  }
  const inner = Math.sqrt(r2) - track / 2;
  return inner > 0.5 ? Math.atan(wheelbase / inner) : 0;
}

export function specFromManifest(kind, manifest) {
  const vehicleKind = VEHICLE_SPECS[kind] ? kind : vehicleKindOf(kind);
  const base = VEHICLE_SPECS[vehicleKind] || VEHICLE_SPECS.bus;
  const spec = { ...base };
  const list = manifest && Array.isArray(manifest.assets) ? manifest.assets : [];
  const entry = list.find((a) => a.file === base.file && !a.lodOf) || list.find((a) => a.kind === vehicleKind && !a.lodOf) || null;
  if (entry) {
    if (entry.wheelbase > 0) spec.wheelbase = entry.wheelbase;
    if (entry.wheelRadius > 0) spec.wheelRadius = entry.wheelRadius;
    if (entry.track && entry.track.front > 0) spec.trackFront = entry.track.front;
    if (entry.track && entry.track.rear > 0) spec.trackRear = entry.track.rear;
    if (Array.isArray(entry.bodyDims)) {
      spec.width = entry.bodyDims[0];
      spec.length = entry.bodyDims[2];
    }
    if (entry.bodyBounds) {
      spec.bodyCentreZ = (entry.bodyBounds.min[2] + entry.bodyBounds.max[2]) / 2;
      spec.groundClearance = entry.bodyBounds.min[1];
      spec.bodyFrontZ = entry.bodyBounds.min[2];
      spec.bodyRearZ = entry.bodyBounds.max[2];
      spec.bodyTopY = entry.bodyBounds.max[1];
    }
    if (Array.isArray(entry.dims)) {
      spec.height = entry.dims[1];
    }
    if (Array.isArray(entry.doors)) {
      spec.doorDefs = entry.doors;
    }
    if (entry.articulated && Array.isArray(entry.articulated.hitch)) {
      spec.hitchZ = entry.articulated.hitch[2];
      if (entry.articulated.trailerAxleZ > 0) spec.trailerAxleZ = entry.articulated.trailerAxleZ;
    }
  }
  if (!Number.isFinite(spec.bodyFrontZ)) {
    spec.bodyFrontZ = spec.bodyCentreZ - spec.length / 2;
    spec.bodyRearZ = spec.bodyCentreZ + spec.length / 2;
  }
  const fleet = getSpec(vehicleKind === 'bus' ? 'bus12' : vehicleKind);
  if (fleet) {
    spec.vehicleId = fleet.id;
    spec.seats = fleet.seats;
    spec.standing = fleet.standing;
    spec.capacity = fleet.seats + fleet.standing;
    spec.turnRadius = fleet.turnRadiusM;
    spec.engine = fleet.engine;
    spec.needsWires = !!fleet.needsWires;
    const lock = lockForRadius(fleet.turnRadiusM, spec.wheelbase, spec.trackFront);
    if (lock > 0.3 && lock < 0.85) {
      spec.steerLock = lock;
    }
  }
  if (spec.articulated) {
    spec.trailerArm = spec.trailerAxleZ - spec.hitchZ;
    spec.frontLength = spec.hitchZ - spec.bodyFrontZ;
    spec.frontCentreZ = (spec.hitchZ + spec.bodyFrontZ) / 2;
    spec.trailerLength = spec.bodyRearZ - spec.hitchZ;
    spec.trailerCentre = spec.trailerLength / 2;
    spec.pitchLength = spec.frontLength;
  } else {
    spec.frontLength = spec.length;
    spec.frontCentreZ = spec.bodyCentreZ;
    spec.pitchLength = spec.length;
  }
  spec.doorLocal = doorLocalFrom(spec.doorDefs, spec.width);
  return spec;
}

function doorLocalFrom(doors, width) {
  const groups = new Map();
  for (const d of doors || []) {
    const m = /^door_(\d+)/.exec(d.name || '');
    if (!m || !Array.isArray(d.pivot)) {
      continue;
    }
    const key = Number(m[1]);
    const g = groups.get(key) || { x: -Infinity, z: 0, n: 0 };
    const at = Array.isArray(d.centre) ? d.centre : d.pivot;
    g.x = Math.max(g.x, at[0]);
    g.z += at[2];
    g.n++;
    groups.set(key, g);
  }
  if (groups.size === 0) {
    const hx = width / 2 + 0.17;
    return [{ x: hx, z: -4.35 }, { x: hx, z: -0.5 }, { x: hx, z: 4.35 }];
  }
  return [...groups.keys()].sort((a, b) => a - b).map((k) => {
    const g = groups.get(k);
    return { x: Math.max(g.x, width / 2) + 0.17, z: g.z / g.n };
  });
}

export function createBusPhysics(spec, env = {}) {
  const S = spec;
  const gears = S.gears;
  const topGear = gears.length;
  const stallOmega = S.stallRpm / RPM;
  const capacity = S.stallTorque / (stallOmega * stallOmega);
  const idleOmega = S.idleRpm / RPM;
  const limiterOmega = S.limiterRpm / RPM;
  const halfL = S.wheelbase / 2;
  const wheelLocal = new Float64Array([
    -S.trackFront / 2, -halfL,
    S.trackFront / 2, -halfL,
    -S.trackRear / 2, halfL,
    S.trackRear / 2, halfL
  ]);
  const meanTrack = (S.trackFront + S.trackRear) / 2;
  const wheelInertiaMass = S.wheelCount * S.wheelInertia / (S.wheelRadius * S.wheelRadius);
  const brakeLine = new Float32Array(BRAKE_DELAY_SLOTS);
  const delaySlots = clamp(Math.round(S.brakeDelay / PHYSICS_STEP), 0, BRAKE_DELAY_SLOTS - 1);
  const wheelY = new Float64Array(4);
  const wheelHold = new Float64Array(4);
  const box = makeBox();
  let brakeHead = 0;
  let heightAt = env.heightAt || null;
  let collider = env.collider || null;
  let traffic = env.traffic || null;
  let roadSurface = env.surface || null;
  const unsprung = new Float64Array([S.unsprungFront, S.unsprungFront, S.unsprungRear, S.unsprungRear]);
  const tyreK = new Float64Array([S.tyreFront, S.tyreFront, S.tyreRear, S.tyreRear]);
  const springLx = new Float64Array([-S.springHalfFront, S.springHalfFront, -S.springHalfRear, S.springHalfRear]);
  const springLz = new Float64Array([-halfL, -halfL, halfL, halfL]);
  const unsprungTotal = 2 * (S.unsprungFront + S.unsprungRear);
  const wheelU = new Float64Array(4);
  const wheelUV = new Float64Array(4);
  const roadR = new Float64Array(4);
  const roadPrev = new Float64Array(4);
  const tyreF = new Float64Array(4);
  const hitCool = new Float64Array(4);
  const wheelDrop = new Float32Array(4);
  const susp = { z: 0, zv: 0, th: 0, thv: 0, ph: 0, phv: 0, aPrev: 0, jerkF: 0, jerkPeak: 0, accelPeak: 0, ring: 0, ringV: 0, ringRoll: 0, ringRollV: 0, rough: 0, fresh: true };

  const state = {
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    velocity: 0,
    accel: 0,
    latAccel: 0,
    jerk: 0,
    yawRate: 0,
    rpm: S.idleRpm,
    gear: 'N',
    gearIndex: 0,
    throttle: 0,
    brake: 0,
    steer: 0,
    steerAngle: 0,
    wheelAngle: 0,
    steeringWheelAngle: 0,
    doorsOpen: false,
    doorProgress: 0,
    doorTarget: false,
    doorBlocked: 0,
    gearDenied: 0,
    reverseBeep: false,
    collided: false,
    collisionCount: 0,
    lastImpactSpeed: 0,
    lastImpactKind: '',
    onRoad: true,
    laneId: -1,
    laneOffset: 0,
    roadCls: '',
    onBridge: false,
    inTunnel: false,
    mass: S.massEmpty,
    passengers: 0,
    groundPitch: 0,
    groundRoll: 0,
    bodyPitch: 0,
    bodyRoll: 0,
    kneel: 0,
    brakePressure: 0,
    retarder: 0,
    parkingBrake: false,
    doorBrake: false,
    held: false,
    shifting: false,
    lockup: false,
    torque: 0,
    load: 0,
    driveForce: 0,
    turbineRpm: 0,
    odometer: 0,
    horn: false,
    indicator: 0,
    hazard: false,
    indicatorLamp: false,
    headlights: false,
    brakeLamp: false,
    reversing: false,
    stopRequest: false,
    heave: 0,
    heaveVel: 0,
    bumpPitch: 0,
    bumpRoll: 0,
    bumpAccel: 0,
    bumpJerk: 0,
    bumpHits: 0,
    bumpHitLevel: 0,
    bumpHitWheel: -1,
    roadRough: 0,
    shakeY: 0,
    shakePitch: 0,
    shakeRoll: 0,
    wheelDrop,
    loadPitch: 0,
    loadRoll: 0,
    wirePower: 1,
    regen: 0,
    articulation: 0,
    trailerX: 0,
    trailerY: 0,
    trailerZ: 0,
    trailerHeading: 0,
    trailerPitch: 0,
    trailerRoll: 0,
    trailerBodyRoll: 0,
    trailerYawRate: 0,
    jackknifeGuard: false,
    time: 0
  };

  const sim = {
    v: 0,
    omegaE: idleOmega,
    shiftTimer: 0,
    shiftCooldown: 0,
    retarder: 0,
    parking: 0,
    accelRaw: 0,
    accelFilt: 0,
    jerkFilt: 0,
    pitchVel: 0,
    rollVel: 0,
    contactTimer: 0,
    sinceContact: 1e9,
    throttleSmooth: 0,
    onRoad: true,
    ratio: 0,
    fromRatio: 0
  };

  function bumpSample(fn, x, z) {
    const v = fn.call(roadSurface, x, z);
    return typeof v === 'number' && v === v && v > -0.5 && v < 0.5 ? v : 0;
  }

  function resetSuspension() {
    susp.z = 0;
    susp.zv = 0;
    susp.th = 0;
    susp.thv = 0;
    susp.ph = 0;
    susp.phv = 0;
    susp.aPrev = 0;
    susp.jerkF = 0;
    susp.jerkPeak = 0;
    susp.accelPeak = 0;
    susp.ring = 0;
    susp.ringV = 0;
    susp.ringRoll = 0;
    susp.ringRollV = 0;
    susp.fresh = true;
    wheelU.fill(0);
    wheelUV.fill(0);
    roadR.fill(0);
    roadPrev.fill(0);
    tyreF.fill(0);
    hitCool.fill(0);
    wheelDrop.fill(0);
  }

  function suspensionStep(h, speed) {
    const surf = roadSurface;
    const bump = surf && typeof surf.bumpAt === 'function' ? surf.bumpAt : null;
    const roughFn = surf && typeof surf.roughnessAt === 'function' ? surf.roughnessAt : null;
    const s = Math.sin(state.heading);
    const c = Math.cos(state.heading);
    const fx = s;
    const fz = -c;
    const drop = S.wheelRadius - Math.sqrt(S.wheelRadius * S.wheelRadius - ENV_D * ENV_D);
    let rough = 0;
    if (roughFn) {
      const fr = roughFn.call(surf, state.x + fx * halfL, state.z + fz * halfL);
      const rr = roughFn.call(surf, state.x - fx * halfL, state.z - fz * halfL);
      rough = clamp(finite(fr, 0) * 0.5 + finite(rr, 0) * 0.5, 0, 1);
    }
    susp.rough += (rough - susp.rough) * expBlend(h, 0.15);
    const odo = state.odometer;
    for (let i = 0; i < 4; i++) {
      const lx = wheelLocal[i * 2];
      const lz = wheelLocal[i * 2 + 1];
      const wx = state.x + c * lx - s * lz;
      const wz = state.z + s * lx + c * lz;
      let r = 0;
      if (bump) {
        const b0 = bumpSample(bump, wx, wz);
        const b1 = bumpSample(bump, wx + fx * ENV_D, wz + fz * ENV_D) - drop;
        const b2 = bumpSample(bump, wx - fx * ENV_D, wz - fz * ENV_D) - drop;
        r = b0 > b1 ? (b0 > b2 ? b0 : b2) : b1 > b2 ? b1 : b2;
      }
      if (susp.rough > 0.001) {
        const along = odo - lz;
        r += susp.rough * TEX_AMP * (noise1(along * 1.7, i * 131 + 17) * 0.65 + noise1(along * 0.45, i * 71 + 5) * 0.35);
      }
      roadPrev[i] = susp.fresh ? r : roadR[i];
      roadR[i] = r;
      if (susp.fresh) {
        wheelU[i] = r;
        wheelUV[i] = 0;
      }
    }
    susp.fresh = false;
    const ms = Math.max(4000, state.mass - unsprungTotal);
    const corner = ms * 0.25;
    const wh = 2 * Math.PI * S.heaveHz;
    const kS = corner * wh * wh;
    const cS = 2 * S.heaveZeta * Math.sqrt(kS * corner);
    const iPitch = ms * (S.pitchLength * S.pitchLength / 12) * S.pitchInertia;
    const iRoll = ms * (S.width * S.width + S.height * S.height) / 12;
    let fz0 = 0;
    let mPitch = 0;
    let mRoll = 0;
    for (let i = 0; i < 4; i++) {
      const lx = springLx[i];
      const lz = springLz[i];
      const zb = susp.z - lz * susp.th + lx * susp.ph;
      const zbv = susp.zv - lz * susp.thv + lx * susp.phv;
      const fsus = kS * (wheelU[i] - zb) + cS * (wheelUV[i] - zbv);
      const rv = (roadR[i] - roadPrev[i]) / h;
      const fStatic = (corner + unsprung[i]) * G;
      let ft = tyreK[i] * (roadR[i] - wheelU[i]) + S.tyreDamping * (rv - wheelUV[i]);
      if (ft < -fStatic) {
        ft = -fStatic;
      }
      tyreF[i] = ft;
      wheelUV[i] += h * (ft - fsus) / unsprung[i];
      wheelU[i] += h * wheelUV[i];
      if (!(Math.abs(wheelU[i]) < 0.4)) {
        wheelU[i] = clamp(finite(wheelU[i], 0), -0.4, 0.4);
        wheelUV[i] = 0;
      }
      fz0 += fsus;
      mPitch += fsus * -lz;
      mRoll += fsus * lx;
      hitCool[i] = Math.max(0, hitCool[i] - h);
      const level = Math.abs(ft) / fStatic - 0.35;
      if (level > 0.12 && hitCool[i] <= 0) {
        hitCool[i] = HIT_GAP;
        state.bumpHits++;
        state.bumpHitLevel = Math.max(state.bumpHitLevel, clamp(level, 0, 1.5));
        state.bumpHitWheel = i;
        const kick = clamp(level, 0, 1.2) * (0.5 + 0.5 * clamp(speed / 10, 0, 1));
        susp.ringV += (i < 2 ? -1 : -0.7) * kick * 0.55;
        susp.ringRollV += (i % 2 === 0 ? 1 : -1) * kick * 0.12;
      }
    }
    mRoll -= S.antiRoll * susp.ph + S.rollDamping * susp.phv;
    const az = fz0 / ms;
    const ath = mPitch / iPitch;
    const aph = mRoll / iRoll;
    susp.zv += h * az;
    susp.thv += h * ath;
    susp.phv += h * aph;
    susp.z += h * susp.zv;
    susp.th += h * susp.thv;
    susp.ph += h * susp.phv;
    if (!(Math.abs(susp.z) < 0.25) || !(Math.abs(susp.th) < 0.08) || !(Math.abs(susp.ph) < 0.08)) {
      susp.z = clamp(finite(susp.z, 0), -0.25, 0.25);
      susp.th = clamp(finite(susp.th, 0), -0.08, 0.08);
      susp.ph = clamp(finite(susp.ph, 0), -0.08, 0.08);
      susp.zv = 0;
      susp.thv = 0;
      susp.phv = 0;
    }
    const dl = S.driverLocal;
    const aDriver = az - dl[1] * ath + dl[0] * aph;
    const aRear = az - halfL * 1.4 * ath;
    const aV = Math.sqrt(aDriver * aDriver + az * az + aRear * aRear) * 0.577;
    const jerkRaw = Math.abs(aV - susp.aPrev) / h;
    susp.aPrev = aV;
    susp.jerkF += (jerkRaw - susp.jerkF) * expBlend(h, 0.04);
    susp.jerkPeak = Math.max(susp.jerkF, susp.jerkPeak * Math.exp(-h / 0.5));
    susp.accelPeak = Math.max(aV, susp.accelPeak * Math.exp(-h / 0.5));
    const wr = 2 * Math.PI * RING_HZ;
    const texture = susp.rough * clamp(speed / 12, 0, 1.4);
    const buzz = texture * 0.0016 * noise1(state.time * 23, 911);
    susp.ringV += h * (-wr * wr * (susp.ring - buzz) - 2 * RING_ZETA * wr * susp.ringV);
    susp.ring += h * susp.ringV;
    susp.ringRollV += h * (-wr * wr * susp.ringRoll - 2 * RING_ZETA * wr * susp.ringRollV);
    susp.ringRoll += h * susp.ringRollV;
    if (!(Math.abs(susp.ring) < 0.05)) {
      susp.ring = 0;
      susp.ringV = 0;
    }
    if (!(Math.abs(susp.ringRoll) < 0.05)) {
      susp.ringRoll = 0;
      susp.ringRollV = 0;
    }
    for (let i = 0; i < 4; i++) {
      wheelDrop[i] = wheelU[i];
    }
    state.heave = susp.z;
    state.heaveVel = susp.zv;
    state.bumpPitch = susp.th;
    state.bumpRoll = susp.ph;
    state.bumpAccel = susp.accelPeak;
    state.bumpJerk = susp.jerkPeak;
    state.roadRough = susp.rough;
    state.shakeY = susp.ring;
    state.shakePitch = susp.ring * 0.06;
    state.shakeRoll = susp.ringRoll * 0.12;
  }

  function sampleHeight(x, z, hint) {
    const fallback = typeof hint === 'number' && hint === hint ? hint : 0;
    if (!heightAt) {
      return fallback;
    }
    return finite(heightAt(x, z, hint), fallback);
  }

  function sampleGround(fresh, hint, h) {
    const s = Math.sin(state.heading);
    const c = Math.cos(state.heading);
    for (let i = 0; i < 4; i++) {
      const lx = wheelLocal[i * 2];
      const lz = wheelLocal[i * 2 + 1];
      const wx = state.x + c * lx - s * lz;
      const wz = state.z + s * lx + c * lz;
      if (fresh) {
        wheelY[i] = sampleHeight(wx, wz, hint);
        wheelHold[i] = 0;
        continue;
      }
      const planeHint = state.y - Math.sin(state.groundPitch) * lz + Math.sin(state.groundRoll) * lx;
      const y = sampleHeight(wx, wz, planeHint);
      if (Math.abs(y - wheelY[i]) > S.stepReject && wheelHold[i] < S.stepHold) {
        wheelHold[i] += h;
      } else {
        wheelY[i] = y;
        wheelHold[i] = 0;
      }
    }
  }

  function groundTargets(out) {
    const front = (wheelY[0] + wheelY[1]) * 0.5;
    const rear = (wheelY[2] + wheelY[3]) * 0.5;
    const left = (wheelY[0] + wheelY[2]) * 0.5;
    const right = (wheelY[1] + wheelY[3]) * 0.5;
    out.y = (front + rear) * 0.5;
    out.pitch = Math.atan2(front - rear, S.wheelbase);
    out.roll = Math.atan2(right - left, meanTrack);
  }

  const ground = { y: 0, pitch: 0, roll: 0 };
  const trail = { x: 0, z: 0, hx: 0, hz: 0, heading: 0, phi: 0, limited: false };
  const tbox = makeBox();

  function wrapAngle(a) {
    return Math.atan2(Math.sin(a), Math.cos(a));
  }

  function followTrailer(x, z, heading, out) {
    const s = Math.sin(heading);
    const c = Math.cos(heading);
    const hx = x - s * S.hitchZ;
    const hz = z + c * S.hitchZ;
    let dx = state.trailerX - hx;
    let dz = state.trailerZ - hz;
    if (!(dx * dx + dz * dz > 1e-8)) {
      dx = -s;
      dz = c;
    }
    let phi = wrapAngle(Math.atan2(-dx, dz) - heading);
    out.limited = false;
    if (phi > S.articulationLimit) {
      phi = S.articulationLimit;
      out.limited = true;
    } else if (phi < -S.articulationLimit) {
      phi = -S.articulationLimit;
      out.limited = true;
    }
    const th = wrapAngle(heading + phi);
    out.phi = phi;
    out.heading = th;
    out.hx = hx;
    out.hz = hz;
    out.x = hx - Math.sin(th) * S.trailerArm;
    out.z = hz + Math.cos(th) * S.trailerArm;
    return out;
  }

  function trailerGround(fresh, h) {
    const th = state.trailerHeading;
    const rx = Math.cos(th) * S.trackRear * 0.5;
    const rz = Math.sin(th) * S.trackRear * 0.5;
    const hint = fresh ? state.y : state.trailerY;
    const yl = sampleHeight(state.trailerX - rx, state.trailerZ - rz, hint);
    const yr = sampleHeight(state.trailerX + rx, state.trailerZ + rz, hint);
    const target = (yl + yr) * 0.5;
    const k = fresh ? 1 : expBlend(h, S.groundLag);
    state.trailerY += (target - state.trailerY) * k;
    if (Math.abs(target - state.trailerY) > 20) {
      state.trailerY = target;
    }
    const hitchY = state.y - Math.sin(state.groundPitch) * S.hitchZ;
    const pitchAbs = Math.atan2(hitchY - state.trailerY, S.trailerArm);
    const rollAbs = Math.atan2(yr - yl, S.trackRear);
    const pitchRel = clamp(pitchAbs - state.groundPitch, -0.2, 0.2);
    const rollRel = clamp(rollAbs - state.groundRoll, -0.15, 0.15);
    state.trailerPitch += (pitchRel - state.trailerPitch) * k;
    state.trailerRoll += (rollRel - state.trailerRoll) * k;
    const lat = Math.abs(sim.v) > 0.05 ? sim.v * state.trailerYawRate : 0;
    const rollTarget = S.rollGain * clamp(lat, -10, 10) + state.bumpRoll * 0.5;
    state.trailerBodyRoll += (rollTarget - state.trailerBodyRoll) * (fresh ? 1 : expBlend(h, 0.35));
  }

  function placeTrailer() {
    const s = Math.sin(state.heading);
    const c = Math.cos(state.heading);
    state.trailerX = state.x - s * S.trailerAxleZ;
    state.trailerZ = state.z + c * S.trailerAxleZ;
    state.trailerHeading = state.heading;
    state.articulation = 0;
    state.trailerYawRate = 0;
    state.trailerPitch = 0;
    state.trailerRoll = 0;
    state.trailerBodyRoll = 0;
    state.trailerY = state.y;
    trailerGround(true, 0);
  }

  function place(x, z, heading, hintY) {
    state.x = finite(x, 0);
    state.z = finite(z, 0);
    state.heading = finite(heading, 0);
    sim.v = 0;
    sim.omegaE = idleOmega;
    sim.retarder = 0;
    sim.accelRaw = 0;
    sim.accelFilt = 0;
    sim.jerkFilt = 0;
    sim.pitchVel = 0;
    sim.rollVel = 0;
    sim.shiftTimer = 0;
    sim.contactTimer = 0;
    sim.ratio = overallRatio();
    sim.fromRatio = sim.ratio;
    state.yawRate = 0;
    state.steerAngle = 0;
    state.bodyPitch = 0;
    state.bodyRoll = 0;
    state.loadPitch = 0;
    state.loadRoll = 0;
    state.lockup = false;
    state.collided = false;
    state.brakePressure = 0;
    state.parkingBrake = true;
    sim.parking = 1;
    brakeLine.fill(0);
    sampleGround(true, typeof hintY === 'number' && hintY === hintY ? hintY : undefined);
    groundTargets(ground);
    state.y = ground.y;
    state.groundPitch = ground.pitch;
    state.groundRoll = ground.roll;
    state.pitch = ground.pitch;
    state.roll = ground.roll;
    state.speed = 0;
    state.velocity = 0;
    state.accel = 0;
    state.latAccel = 0;
    state.jerk = 0;
    resetSuspension();
    if (S.articulated) {
      placeTrailer();
    }
  }

  function engineTorqueMax(omega) {
    return lerpTable(S.torqueRpm, S.torqueNm, omega * RPM);
  }

  function engineFriction(omega) {
    return S.frictionBase + S.frictionPerRpm * Math.max(0, omega * RPM);
  }

  function overallRatio() {
    const gi = state.gearIndex;
    if (gi > 0) {
      return gears[gi - 1] * S.finalDrive;
    }
    if (gi < 0) {
      return -S.reverseRatio * S.finalDrive;
    }
    return 0;
  }

  function threshold(light, full, i, t) {
    return (light[i] + (full[i] - light[i]) * t) / KMH;
  }

  function autoShift(h) {
    if (state.gear !== 'D') {
      return;
    }
    sim.shiftCooldown = Math.max(0, sim.shiftCooldown - h);
    if (sim.shiftCooldown > 0 || sim.shiftTimer > 0) {
      return;
    }
    const v = sim.v;
    const t = clamp(sim.throttleSmooth, 0, 1);
    const gi = state.gearIndex;
    if (gi < topGear && v > threshold(S.upLight, S.upFull, gi - 1, t)) {
      shiftTo(gi + 1);
    } else if (gi > 1 && v < threshold(S.downLight, S.downFull, gi - 2, t)) {
      shiftTo(gi - 1);
    }
  }

  function beginShift() {
    sim.fromRatio = sim.ratio;
    sim.shiftTimer = S.shiftTime;
  }

  function shiftTo(gi) {
    if (gi === state.gearIndex) {
      return;
    }
    beginShift();
    state.gearIndex = gi;
    state.lockup = false;
    sim.shiftCooldown = S.shiftGap;
  }

  function requestGear(request) {
    const v = sim.v;
    if (request === 'N') {
      state.gear = 'N';
      state.gearIndex = 0;
      state.lockup = false;
      sim.shiftTimer = 0;
      return true;
    }
    if (request === 'R') {
      if (Math.abs(v) > 0.5 || state.gear === 'R') {
        return state.gear === 'R';
      }
      beginShift();
      state.gear = 'R';
      state.gearIndex = -1;
      state.lockup = false;
      return true;
    }
    if (request === 'D') {
      if (state.gear === 'D') {
        return true;
      }
      if (v < -0.5) {
        return false;
      }
      beginShift();
      state.gear = 'D';
      let gi = 1;
      while (gi < topGear && v > threshold(S.downLight, S.downFull, gi - 1, 0.5)) {
        gi++;
      }
      state.gearIndex = gi;
      state.lockup = false;
      sim.shiftCooldown = S.shiftGap;
      return true;
    }
    return false;
  }

  function pushBrake(demand) {
    brakeLine[brakeHead] = demand;
    const read = (brakeHead - delaySlots + BRAKE_DELAY_SLOTS) % BRAKE_DELAY_SLOTS;
    brakeHead = (brakeHead + 1) % BRAKE_DELAY_SLOTS;
    return brakeLine[read];
  }

  function step(h, input) {
    const m = S.massEmpty + state.passengers * S.passengerMass;
    state.mass = m;
    const v0 = sim.v;
    const speed0 = Math.abs(v0);
    const doorStep = h / S.doorTime;
    if (state.doorTarget) {
      state.doorProgress = Math.min(1, state.doorProgress + doorStep);
    } else {
      state.doorProgress = Math.max(0, state.doorProgress - doorStep);
    }
    state.doorsOpen = state.doorTarget && state.doorProgress >= 1;
    const doorsActive = state.doorTarget || state.doorProgress > 0;
    state.doorBrake = doorsActive;
    let throttle = clamp(finite(input.throttle, 0), 0, 1);
    const pedal = clamp(finite(input.brake, 0), 0, 1);
    if (doorsActive) {
      throttle = 0;
    }
    sim.throttleSmooth += (throttle - sim.throttleSmooth) * expBlend(h, 0.4);

    const serviceDemand = clamp((pedal - 0.1) / 0.9, 0, 1);
    const retarderDemand = throttle > 0.02 ? 0 : clamp(pedal / 0.15, 0, 1);
    const delayed = pushBrake(Math.max(serviceDemand, doorsActive ? S.doorBrake : 0));
    const p = state.brakePressure;
    state.brakePressure = p + (delayed - p) * expBlend(h, delayed > p ? S.brakeRise : S.brakeFall);
    sim.retarder += (retarderDemand - sim.retarder) * expBlend(h, S.retarderTime);
    state.retarder = sim.retarder;
    const parkTarget = state.parkingBrake ? 1 : 0;
    sim.parking += (parkTarget - sim.parking) * expBlend(h, parkTarget > sim.parking ? 0.25 : 0.4);

    autoShift(h);
    if (sim.shiftTimer > 0) {
      sim.shiftTimer = Math.max(0, sim.shiftTimer - h);
    }
    state.shifting = sim.shiftTimer > 0;

    let ratio = overallRatio();
    if (state.shifting) {
      const progress = 1 - sim.shiftTimer / S.shiftTime;
      ratio = sim.fromRatio + (ratio - sim.fromRatio) * progress * progress * (3 - 2 * progress);
    }
    sim.ratio = ratio;
    const r = S.wheelRadius;
    let fuel = throttle;
    let drive = 0;
    let engineTorque = 0;
    let turbineTorque = 0;
    let mEq = m + wheelInertiaMass;
    let omegaNext = sim.omegaE;
    let regenForce = 0;
    const sinGrade = Math.sin(state.groundPitch);
    const cosGrade = Math.cos(state.groundPitch);
    const crr = sim.onRoad ? S.crr : S.crrOffRoad;
    const rollForce = crr * m * G * cosGrade;
    const aero = 0.5 * S.airDensity * S.cda * v0 * Math.abs(v0);
    const gradeForce = -m * G * sinGrade;
    if (S.electric) {
      const omegaM = Math.abs(v0 / r * ratio);
      const share = state.wirePower;
      const tAvail = ratio === 0 ? 0 : Math.min(S.motorTorque, S.motorPower / Math.max(omegaM, 1)) * share;
      const limitKmh = share < 0.99 ? Math.min(S.governorKmh, S.offWireKmh) : S.governorKmh;
      const governor = (state.gearIndex < 0 ? S.reverseKmh : limitKmh) / KMH;
      const band = state.gearIndex < 0 ? 0.7 : 1.5;
      if (state.gearIndex !== 0 && speed0 > governor - band) {
        fuel = Math.min(fuel, clamp((governor - speed0) / (band * 0.8), 0, 1));
      }
      if (ratio !== 0 && tAvail > 1) {
        const resist = Math.max(0, rollForce + aero * Math.sign(ratio) - gradeForce * Math.sign(ratio));
        const allowedForce = m * (state.gearIndex < 0 ? S.reverseAccel : S.accelLimit) + resist;
        fuel = Math.min(fuel, allowedForce * r / (Math.abs(ratio) * S.efficiency) / tAvail);
      }
      fuel = clamp(fuel, 0, 1);
      engineTorque = fuel * tAvail;
      drive = engineTorque * ratio * S.efficiency / r;
      mEq += S.motorInertia * ratio * ratio / (r * r);
      turbineTorque = engineTorque;
      if (state.gearIndex > 0 && v0 > 0.3 && throttle < 0.02) {
        regenForce = S.regenCoast * m * clamp(speed0 / 3, 0, 1) * (share > 0 ? 1 : 0.3);
      }
    } else {
      const omegaT = v0 / r * ratio;
      const omegaE = sim.omegaE;
      const idleNeed = clamp((idleOmega - omegaE) / 8, 0, 1);
      fuel = Math.max(fuel, idleNeed);
      if (omegaE > limiterOmega) {
        fuel *= clamp(1 - (omegaE - limiterOmega) / 8, 0, 1);
      }
      const governor = (state.gearIndex < 0 ? S.reverseKmh : S.governorKmh) / KMH;
      const band = state.gearIndex < 0 ? 0.7 : 1.5;
      if (state.gearIndex !== 0 && speed0 > governor - band) {
        fuel = Math.min(fuel, Math.max(idleNeed, clamp((governor - speed0) / (band * 0.8), 0, 1)));
      }
      if (state.shifting && state.gearIndex > 0) {
        fuel = Math.max(idleNeed, fuel * 0.5);
      }

      const tMax = engineTorqueMax(omegaE);
      const friction = engineFriction(omegaE);
      const absRatio = Math.abs(ratio);

      if (ratio !== 0) {
        const gearLimit = state.gearIndex > 0 ? S.gearTorqueLimit[state.gearIndex - 1] : 0.8;
        const resist = Math.max(0, rollForce + aero * Math.sign(ratio) - gradeForce * Math.sign(ratio));
        const allowedForce = m * (state.gearIndex < 0 ? S.reverseAccel : S.accelLimit) + resist;
        const allowedTurbine = allowedForce * r / (absRatio * S.efficiency);
        let tr = 1;
        if (!state.lockup) {
          const sr = omegaE > 1 ? omegaT / omegaE : 0;
          tr = sr <= 0 ? S.stallRatio : sr < S.couplingRatio ? S.stallRatio - (S.stallRatio - 1) * sr / S.couplingRatio : 1;
        }
        const capTorque = Math.min(tMax * gearLimit, allowedTurbine / tr + friction);
        if (tMax > 1) {
          fuel = Math.max(idleNeed, Math.min(fuel, capTorque / tMax));
        }
      }
      engineTorque = fuel * tMax - friction;

      if (ratio === 0) {
        const load = 0.00002 * omegaE * omegaE;
        omegaNext = omegaE + h * (engineTorque - load) / S.engineInertia;
      } else if (state.lockup) {
        drive = engineTorque * ratio * S.efficiency / r;
        mEq += S.engineInertia * ratio * ratio / (r * r);
        turbineTorque = engineTorque;
      } else {
        const sr = omegaE > 1 ? omegaT / omegaE : 0;
        let pump;
        if (sr < 1) {
          const srp = Math.max(0, sr);
          const p6 = srp * srp * srp * srp * srp * srp;
          pump = capacity * omegaE * omegaE * (1 - p6);
          const tr = sr <= 0 ? S.stallRatio : sr < S.couplingRatio ? S.stallRatio - (S.stallRatio - 1) * sr / S.couplingRatio : 1;
          turbineTorque = pump * tr;
        } else {
          const inv = omegaT > 1e-6 ? omegaE / omegaT : 1;
          const i6 = inv * inv * inv * inv * inv * inv;
          pump = -capacity * omegaT * omegaT * (1 - i6);
          turbineTorque = pump;
        }
        omegaNext = omegaE + h * (engineTorque - pump) / S.engineInertia;
        drive = turbineTorque * ratio * S.efficiency / r;
      }
    }
    const brakeDecel = state.brakePressure * S.brakeDecel + sim.parking * S.parkingDecel;
    const holdForce = brakeDecel * m;
    const retarderForce = sim.retarder * S.retarderForce * clamp(speed0 / 6, 0, 1) + regenForce;
    const free = drive + gradeForce - aero;
    let v1;
    if (speed0 < 0.05) {
      const stat = holdForce + rollForce;
      if (Math.abs(free) <= stat) {
        v1 = 0;
        state.held = holdForce > 0 && free !== 0;
      } else {
        v1 = v0 + h * (free - Math.sign(free) * stat) / mEq;
        state.held = false;
      }
    } else {
      const dir = Math.sign(v0);
      const resist = holdForce + rollForce + retarderForce;
      v1 = v0 + h * (free - dir * resist) / mEq;
      if (v1 * v0 < 0 && Math.abs(free) <= resist) {
        v1 = 0;
      }
      state.held = false;
    }
    if (!(Math.abs(v1) < 80)) {
      v1 = clamp(finite(v1, 0), -80, 80);
    }

    if (S.electric) {
      sim.omegaE = Math.min(limiterOmega * 1.08, Math.abs(v1 / r * ratio));
      state.lockup = ratio !== 0;
      state.regen = clamp((sim.retarder * S.retarderForce * clamp(speed0 / 6, 0, 1) + regenForce) / (m * 2), 0, 1);
    } else {
      if (ratio !== 0 && state.lockup) {
        omegaNext = Math.max(v1 / r * ratio, 0);
      }
      if (ratio !== 0 && !state.lockup && state.gearIndex >= 2 && !state.shifting && throttle < 0.95) {
        const tNext = v1 / r * ratio;
        if (omegaNext > 1 && tNext / omegaNext > 0.9 && tNext * RPM > S.lockupMinRpm) {
          state.lockup = true;
          omegaNext = tNext;
        }
      }
      if (state.lockup) {
        const tNext = v1 / r * ratio;
        if (tNext * RPM < S.unlockRpm || state.gearIndex < 2 || state.shifting) {
          state.lockup = false;
        }
      }
      sim.omegaE = clamp(finite(omegaNext, idleOmega), 0.5 * idleOmega, limiterOmega * 1.08);
    }

    const lockScale = S.steerLock * (0.25 + 0.75 / (1 + (speed0 / S.steerFadeSpeed) * (speed0 / S.steerFadeSpeed)));
    const steerTarget = clamp(finite(input.steer, 0), -1, 1) * lockScale;
    const maxStep = S.steerRate * h;
    state.steerAngle += clamp(steerTarget - state.steerAngle, -maxStep, maxStep);
    const delta = state.steerAngle;
    const vm = (v0 + v1) * 0.5;
    const tanD = Math.tan(delta);
    const rKin = vm * tanD / (S.wheelbase + S.understeer * vm * vm / G);
    let rTarget = rKin;
    const ayKin = vm * rKin;
    if (Math.abs(vm) > 0.5) {
      const ay = S.latLimit * Math.tanh(ayKin / S.latLimit);
      rTarget = ay / vm;
    }
    state.yawRate += (rTarget - state.yawRate) * expBlend(h, S.yawLag);
    const beta = Math.abs(vm) > 0.5 ? Math.atan(halfL * state.yawRate / vm) : Math.atan(halfL * tanD / S.wheelbase);
    const travel = vm * h;
    const dirAngle = state.heading + beta;
    let nx = state.x + Math.sin(dirAngle) * travel;
    let nz = state.z - Math.cos(dirAngle) * travel;
    let nh = state.heading + state.yawRate * h;

    let impact = 0;
    let kind = '';
    let pushX = 0;
    let pushZ = 0;
    if (collider) {
      const bs = Math.sin(nh);
      const bc = Math.cos(nh);
      const ox = -bs * S.frontCentreZ;
      const oz = bc * S.frontCentreZ;
      setBox(box, nx + ox, nz + oz, nh, S.width / 2, S.frontLength / 2);
      const hit = collider.resolveBuildings(box, state.y + S.groundClearance, state.y + S.height);
      if (hit.count > 0) {
        impact = Math.max(impact, Math.abs(vm));
        kind = 'building';
        pushX += hit.nx;
        pushZ += hit.nz;
      }
      const hitCar = collider.resolveObstacles(box);
      if (hitCar.count > 0) {
        impact = Math.max(impact, Math.abs(vm));
        kind = kind || 'vehicle';
        pushX += hitCar.nx;
        pushZ += hitCar.nz;
      }
      if (kind) {
        nx = box.cx - ox;
        nz = box.cz - oz;
      }
    }
    let trailerBlocked = false;
    if (S.articulated) {
      followTrailer(nx, nz, nh, trail);
      if (collider) {
        const ts = Math.sin(trail.heading);
        const tc = Math.cos(trail.heading);
        const tcx = trail.hx - ts * S.trailerCentre;
        const tcz = trail.hz + tc * S.trailerCentre;
        setBox(tbox, tcx, tcz, trail.heading, S.width / 2, S.trailerLength / 2);
        let px = 0;
        let pz = 0;
        let tk = '';
        const hb = collider.resolveBuildings(tbox, state.trailerY + S.groundClearance, state.trailerY + S.height);
        if (hb.count > 0) {
          px += hb.nx;
          pz += hb.nz;
          tk = 'building';
        }
        const ho = collider.resolveObstacles(tbox);
        if (ho.count > 0) {
          px += ho.nx;
          pz += ho.nz;
          tk = tk || 'vehicle';
        }
        if (tk) {
          const ps = Math.sin(state.trailerHeading);
          const pc = Math.cos(state.trailerHeading);
          const back = S.trailerArm - S.trailerCentre;
          const mx = tcx - (state.trailerX + ps * back);
          const mz = tcz - (state.trailerZ - pc * back);
          const ml = Math.sqrt(mx * mx + mz * mz);
          const pl = Math.sqrt(px * px + pz * pz);
          const into = ml > 1e-5 && pl > 1e-6 ? (mx * px + mz * pz) / (ml * pl) : 0;
          if (into < -0.2) {
            trailerBlocked = true;
            nx = state.x;
            nz = state.z;
            nh = state.heading;
            followTrailer(nx, nz, nh, trail);
            impact = Math.max(impact, Math.abs(vm));
            kind = kind || tk;
          }
        }
      }
    }
    state.x = nx;
    state.z = nz;
    if (nh > Math.PI) {
      nh -= Math.PI * 2;
    } else if (nh < -Math.PI) {
      nh += Math.PI * 2;
    }
    state.heading = nh;
    if (S.articulated) {
      const prevTh = state.trailerHeading;
      state.trailerX = trail.x;
      state.trailerZ = trail.z;
      state.trailerHeading = trail.heading;
      state.articulation = trail.phi;
      const dth = Math.atan2(Math.sin(trail.heading - prevTh), Math.cos(trail.heading - prevTh));
      state.trailerYawRate += (dth / h - state.trailerYawRate) * expBlend(h, 0.08);
      const guard = Math.abs(trail.phi) > S.antiJackknife && vm < 0;
      state.jackknifeGuard = guard || trail.limited;
      if (guard && v1 < 0) {
        v1 *= clamp((S.articulationLimit - Math.abs(trail.phi)) / (S.articulationLimit - S.antiJackknife), 0, 1);
      }
    }

    if (kind) {
      const pushLen = Math.sqrt(pushX * pushX + pushZ * pushZ);
      const motion = Math.sign(vm) || 1;
      const into = pushLen > 1e-6 ? (Math.sin(dirAngle) * pushX - Math.cos(dirAngle) * pushZ) * motion / pushLen : -1;
      v1 = into < -0.5 || trailerBlocked ? 0 : v1 * Math.min(0.85, Math.max(0, 0.85 + into * 0.7));
      state.yawRate = 0;
      if (state.lockup) {
        state.lockup = false;
      }
      if (sim.contactTimer <= 0 && sim.sinceContact > COLLISION_GAP) {
        state.collisionCount++;
        state.lastImpactSpeed = impact;
        state.lastImpactKind = kind;
      }
      sim.contactTimer = COLLISION_HOLD;
      sim.sinceContact = 0;
    } else {
      sim.contactTimer = Math.max(0, sim.contactTimer - h);
      sim.sinceContact += h;
    }
    state.collided = sim.contactTimer > 0;

    sim.v = v1;
    const travelled = Math.abs((v0 + v1) * 0.5 * h);
    state.odometer += travelled;
    state.wheelAngle += (v0 + v1) * 0.5 * h / r;
    if (state.wheelAngle > 1000 || state.wheelAngle < -1000) {
      state.wheelAngle %= Math.PI * 2;
    }

    sampleGround(false, 0, h);
    groundTargets(ground);
    const gk = expBlend(h, S.groundLag);
    state.y += (ground.y - state.y) * gk;
    if (Math.abs(ground.y - state.y) > 20) {
      state.y = ground.y;
    }
    state.groundPitch += (ground.pitch - state.groundPitch) * gk;
    state.groundRoll += (ground.roll - state.groundRoll) * gk;
    if (S.articulated) {
      trailerGround(false, h);
    }

    sim.accelRaw = (v1 - v0) / h;
    const prevAccel = sim.accelFilt;
    sim.accelFilt += (clamp(sim.accelRaw, -30, 30) - sim.accelFilt) * expBlend(h, 0.08);
    const jerkRaw = (sim.accelFilt - prevAccel) / h;
    sim.jerkFilt += (jerkRaw - sim.jerkFilt) * expBlend(h, 0.12);
    const lat = Math.abs(vm) > 0.05 ? vm * state.yawRate : 0;
    state.latAccel += (lat - state.latAccel) * expBlend(h, 0.08);

    const wp = 2 * Math.PI * S.pitchHz;
    const wr = 2 * Math.PI * S.rollHz;
    const z2 = 2 * S.suspensionDamping;
    const pitchTarget = S.pitchGain * clamp(sim.accelFilt, -10, 10);
    const rollTarget = S.rollGain * clamp(state.latAccel, -10, 10);
    sim.pitchVel += h * (wp * wp * (pitchTarget - state.loadPitch) - z2 * wp * sim.pitchVel);
    state.loadPitch += h * sim.pitchVel;
    sim.rollVel += h * (wr * wr * (rollTarget - state.loadRoll) - z2 * wr * sim.rollVel);
    state.loadRoll += h * sim.rollVel;
    suspensionStep(h, Math.abs(v1));
    state.bodyPitch = state.loadPitch + state.bumpPitch;
    state.bodyRoll = state.loadRoll + state.bumpRoll;
    const kneelTarget = doorsActive && speed0 < 0.5 ? 1 : 0;
    state.kneel = clamp(state.kneel + Math.sign(kneelTarget - state.kneel) * h / KNEEL_TIME, 0, 1);
    if (Math.abs(kneelTarget - state.kneel) < h / KNEEL_TIME) {
      state.kneel = kneelTarget;
    }

    state.pitch = state.groundPitch + state.bodyPitch;
    state.roll = state.groundRoll + state.bodyRoll;
    state.velocity = v1;
    state.speed = Math.abs(v1);
    state.accel = sim.accelFilt;
    state.jerk = sim.jerkFilt;
    state.rpm = sim.omegaE * RPM;
    state.turbineRpm = Math.abs(v1 / r * ratio) * RPM;
    state.throttle = throttle;
    state.brake = pedal;
    state.steer = clamp(finite(input.steer, 0), -1, 1);
    state.torque = engineTorque;
    state.load = clamp(fuel, 0, 1);
    state.driveForce = drive;
    state.steeringWheelAngle = delta * (S.steerTurns * 2 * Math.PI / S.steerLock);
    state.reversing = state.gearIndex < 0;
    state.time += h;
  }

  return {
    state,
    sim,
    spec: S,
    place,
    step,
    requestGear,
    setHeightSampler(fn) {
      heightAt = fn;
    },
    setSurface(surface) {
      roadSurface = surface || null;
    },
    setCollider(c) {
      collider = c;
    },
    setTraffic(t) {
      traffic = t;
    },
    get traffic() {
      return traffic;
    },
    setPassengers(n) {
      state.passengers = Math.max(0, Math.round(finite(n, 0)));
      state.mass = S.massEmpty + state.passengers * S.passengerMass;
    },
    setOnRoad(on) {
      sim.onRoad = on;
    },
    setWirePower(share) {
      state.wirePower = clamp(finite(share, 1), 0, 1);
    }
  };
}

function surfaceSampler(world) {
  if (world && world.surface && typeof world.surface.heightAt === 'function') {
    const surface = world.surface;
    return (x, z, hint) => surface.heightAt(x, z, hint);
  }
  if (world && typeof world.heightAt === 'function') {
    const h = world.heightAt;
    return (x, z) => h(x, z);
  }
  return null;
}

function blankControls() {
  return { throttle: 0, brake: 0, steer: 0, handbrake: false, gearRequest: null, doorToggle: false, horn: false, indicator: 0, hazard: false };
}

export function resolveLook(vehicleId, options = {}) {
  const fleet = getSpec(vehicleId);
  const livery = options.livery && typeof options.livery === 'object' ? options.livery : pickLivery(fleet, options.livery);
  const interior = options.interior && typeof options.interior === 'object' ? options.interior : pickInterior(fleet, options.interior);
  return {
    livery: livery && livery.colors ? livery.colors : livery,
    liveryId: livery && livery.id ? livery.id : null,
    interior: interior && interior.colors ? interior.colors : interior,
    interiorId: interior && interior.id ? interior.id : null,
    decorations: pickDecorations(fleet, options.decorations)
  };
}

export async function createPlayerVehicle(world, kind = 'bus', options = {}) {
  const vehicleKind = VEHICLE_SPECS[kind] ? kind : vehicleKindOf(kind);
  const spec = specFromManifest(vehicleKind, world && world.assetsManifest);
  const physics = createBusPhysics(spec, { heightAt: surfaceSampler(world), surface: world && world.surface ? world.surface : null });
  const state = physics.state;
  let collider = null;
  try {
    collider = createCollider(world);
  } catch (error) {
    console.warn('Bus collider unavailable', error);
  }
  physics.setCollider(collider);
  const look = resolveLook(spec.vehicleId, options);
  const model = await createBusModel(world, vehicleKind, spec, { livery: look.livery, interior: look.interior, decorations: look.decorations, standing: spec.standing });
  const object3d = model.object3d;
  const wheelNodes = [];
  const wheelBaseY = new Float64Array(4);
  ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'].forEach((name, i) => {
    const node = object3d.getObjectByName(name);
    wheelNodes.push(node || null);
    wheelBaseY[i] = node ? node.position.y : 0;
  });
  state.ac = false;
  state.windowsOpen = false;
  state.outsideTemp = 30;
  state.cabinTemp = 30;
  state.feelsTemp = 30;
  state.acLoad = 0;
  state.windowAir = 0;
  const idle = blankControls();
  const lightsManual = { head: null, brake: false, indL: false, indR: false, hazard: false };
  const doorOut = [];
  const lamps = { head: false, tail: false, brake: false, left: false, right: false, reverse: false, cabin: false };
  const prev = { x: 0, y: 0, z: 0, heading: 0 };
  const roadHit = { wayId: 0, cls: '', bridge: false, tunnel: false, y: 0 };
  let accumulator = 0;
  let roadTimer = 0;
  let blinkClock = 0;
  let lastIndicatorKey = 0;
  let beepClock = 0;
  let doorMask = 0;
  let net = world ? world.net || null : null;
  let traffic = world ? world.traffic || null : null;
  let disposed = false;

  const publicSpec = {
    kind: vehicleKind,
    vehicleId: spec.vehicleId,
    engine: spec.engine,
    electric: !!spec.electric,
    needsWires: !!spec.needsWires,
    articulated: !!spec.articulated,
    length: spec.length,
    width: spec.width,
    height: spec.height,
    wheelbase: spec.wheelbase,
    wheelRadius: spec.wheelRadius,
    turnRadius: spec.turnRadius,
    steerLock: spec.steerLock,
    capacity: spec.capacity,
    seats: spec.seats,
    standing: spec.standing,
    massEmpty: spec.massEmpty,
    doorLocal: spec.doorLocal.map((d) => ({ x: d.x, z: d.z })),
    bodyCentreZ: spec.bodyCentreZ,
    bodyFrontZ: spec.bodyFrontZ,
    bodyRearZ: spec.bodyRearZ,
    bodyTopY: Number.isFinite(spec.bodyTopY) ? spec.bodyTopY : 2.92,
    frontLength: spec.frontLength,
    frontCentreZ: spec.frontCentreZ,
    hitchZ: spec.articulated ? spec.hitchZ : 0,
    trailerArm: spec.articulated ? spec.trailerArm : 0,
    trailerLength: spec.articulated ? spec.trailerLength : 0,
    articulationLimit: spec.articulated ? spec.articulationLimit : 0,
    liveryId: look.liveryId,
    interiorId: look.interiorId,
    decorations: look.decorations.slice()
  };
  state.wipers = false;
  state.dewired = false;
  state.poleYawL = 0;
  state.poleYawR = 0;
  state.polePitchL = 0;
  state.polePitchR = 0;
  state.poleRaise = spec.electric ? 1 : 0;
  state.wireCover = spec.electric ? 1 : 0;
  const poles = spec.electric && model.hasPoles ? createPoleRig(object3d) : null;

  function snapshot() {
    prev.x = state.x;
    prev.y = state.y;
    prev.z = state.z;
    prev.heading = state.heading;
  }

  function place(x, z, heading, hintY) {
    physics.place(x, z, heading, hintY);
    accumulator = 0;
    snapshot();
    applyPose(1);
    updateRoad(true);
    settleClimate();
  }

  function clockHours() {
    return world && world.clock && typeof world.clock.hours === 'number' ? world.clock.hours : 13;
  }

  function outsideAt(hours) {
    const base = outsideTemperature(hours);
    const w = world && world.weather;
    const t = w && typeof w.temperature === 'function' ? w.temperature(base) : base;
    return Number.isFinite(t) ? t : base;
  }

  function heatExcess(hours) {
    return solarLoad(hours) * 3.6 + state.passengers * 0.035 + 0.8;
  }

  function settleClimate() {
    const hours = clockHours();
    const outside = outsideAt(hours);
    state.outsideTemp = outside;
    state.cabinTemp = outside + heatExcess(hours) + (state.ac ? -8 : 0);
    if (state.ac) {
      state.cabinTemp = Math.max(CLIMATE_SET + 1, state.cabinTemp);
    }
    if (outside < 18) {
      state.cabinTemp = Math.max(state.cabinTemp, CLIMATE_SET - 1);
    }
    state.feelsTemp = state.cabinTemp;
  }

  function updateClimate(dt) {
    if (!(dt > 0)) {
      return;
    }
    const hours = clockHours();
    const outside = outsideAt(hours);
    state.outsideTemp = outside;
    const gain = heatExcess(hours) * CLIMATE_LEAK;
    const v = state.speed;
    const windows = state.windowsOpen ? 1 : 0;
    const doors = clamp(state.doorProgress, 0, 1);
    const exchange = CLIMATE_LEAK + windows * (1 / 110 + clamp(Math.abs(v) / 12, 0, 1.5) / 45) + doors * (1 / 70);
    const acPower = state.ac ? CLIMATE_AC * (1 - 0.65 * windows) * (1 - 0.4 * doors) : 0;
    const t0 = state.cabinTemp;
    const dT = exchange * (outside - t0) + gain + acPower * (CLIMATE_SET - t0);
    state.cabinTemp = t0 + clamp(dT * dt, -2, 2);
    state.acLoad = state.ac ? clamp(0.35 + (state.cabinTemp - CLIMATE_SET) / 10, 0.35, 1) : 0;
    state.windowAir = windows * clamp(v / 14, 0, 1.2);
    const chill = windows * Math.min(4.2, Math.sqrt(Math.abs(v)) * 1.15);
    const draft = state.ac ? 0.6 : 0;
    state.feelsTemp = state.cabinTemp - chill - draft;
  }

  function setDoors(open, mask) {
    if (open) {
      if (state.speed > DOOR_MAX_SPEED) {
        state.doorBlocked = 1.5;
        return false;
      }
      doorMask = typeof mask === 'number' ? mask : Array.isArray(mask) ? mask.reduce((a, i) => a | (1 << i), 0) : 0;
      state.doorTarget = true;
    } else {
      state.doorTarget = false;
    }
    return true;
  }

  function updateTimers(dt) {
    if (state.doorBlocked > 0) {
      state.doorBlocked = Math.max(0, state.doorBlocked - dt);
    }
    if (state.gearDenied > 0) {
      state.gearDenied = Math.max(0, state.gearDenied - dt);
    }
    if (state.gearIndex < 0) {
      const was = state.reverseBeep;
      state.reverseBeep = beepClock % REVERSE_BEEP_PERIOD < REVERSE_BEEP_PERIOD * 0.5;
      beepClock += dt;
      if (state.reverseBeep && !was && typeof api.onReverseBeep === 'function') {
        api.onReverseBeep(state);
      }
    } else {
      beepClock = 0;
      state.reverseBeep = false;
    }
  }

  function headlightsAuto() {
    const hours = world && world.clock && typeof world.clock.hours === 'number' ? world.clock.hours : 12;
    const h = ((hours % 24) + 24) % 24;
    return h >= 20 || h < 6;
  }

  function updateLights(dt) {
    const indicator = state.hazard ? 0 : state.indicator;
    const key = state.hazard ? 2 : indicator;
    if (key !== lastIndicatorKey) {
      blinkClock = 0;
      lastIndicatorKey = key;
    }
    blinkClock += dt;
    const blinking = state.hazard || indicator !== 0 || lightsManual.hazard || lightsManual.indL || lightsManual.indR;
    const lampPhase = (blinkClock * BLINK_HZ) % 1 < 0.5;
    state.indicatorLamp = blinking && lampPhase;
    const hazard = state.hazard || lightsManual.hazard;
    const left = hazard || indicator < 0 || lightsManual.indL;
    const right = hazard || indicator > 0 || lightsManual.indR;
    state.headlights = lightsManual.head === null ? headlightsAuto() : !!lightsManual.head;
    state.brakeLamp = lightsManual.brake || state.brakePressure > 0.04 || state.retarder > 0.35 || (state.held && state.speed < 0.05 && state.brakePressure > 0.02);
    lamps.head = state.headlights;
    lamps.tail = state.headlights;
    lamps.brake = state.brakeLamp;
    lamps.left = left && state.indicatorLamp;
    lamps.right = right && state.indicatorLamp;
    lamps.reverse = state.gearIndex < 0;
    lamps.cabin = state.headlights || state.doorProgress > 0;
    model.setLamps(lamps);
  }

  function updateRoad(force) {
    if (world && world.surface && typeof world.surface.roadAt === 'function') {
      const hit = world.surface.roadAt(state.x, state.z, state.y, roadHit);
      state.roadCls = hit ? hit.cls : '';
      state.onBridge = !!(hit && hit.bridge);
      state.inTunnel = !!(hit && hit.tunnel);
    }
    const activeNet = net || (world && world.net) || null;
    let onLane = false;
    if (activeNet && typeof activeNet.nearestLane === 'function') {
      const found = activeNet.nearestLane(state.x, state.z, state.heading);
      if (found && found.lane) {
        state.laneId = found.lane.id;
        state.laneOffset = finite(found.offset, 0);
        const half = (finite(found.lane.width, 3.2)) * 0.5;
        onLane = Math.abs(state.laneOffset) <= half + spec.width * 0.5 + 0.6;
      } else {
        state.laneId = -1;
        state.laneOffset = 0;
      }
      state.onRoad = onLane || (state.roadCls !== '' && !FOOT.has(state.roadCls));
    } else if (world && world.surface) {
      state.onRoad = state.roadCls !== '' && !FOOT.has(state.roadCls);
    } else {
      state.onRoad = true;
    }
    physics.setOnRoad(state.onRoad || force === true);
  }

  function applyPose(alpha) {
    const a = clamp(alpha, 0, 1);
    const dh = Math.atan2(Math.sin(state.heading - prev.heading), Math.cos(state.heading - prev.heading));
    const x = prev.x + (state.x - prev.x) * a;
    const y = prev.y + (state.y - prev.y) * a;
    const z = prev.z + (state.z - prev.z) * a;
    const heading = prev.heading + dh * a;
    object3d.position.set(x, y, z);
    object3d.rotation.set(state.groundPitch, -heading, state.groundRoll, 'YXZ');
  }

  function handleEvents(controls) {
    if (controls.gearRequest === 'R' || controls.gearRequest === 'N' || controls.gearRequest === 'D') {
      if (!physics.requestGear(controls.gearRequest)) {
        state.gearDenied = 1.5;
      }
    }
    if (controls.doorToggle) {
      setDoors(!state.doorTarget);
    }
    state.indicator = controls.indicator === -1 || controls.indicator === 1 ? controls.indicator : 0;
    state.hazard = !!controls.hazard;
    state.horn = !!controls.horn;
    state.parkingBrake = !!controls.handbrake;
    if (controls.lights) {
      lightsManual.head = !state.headlights;
    }
    if (controls.acToggle) {
      state.ac = !state.ac;
    }
    if (controls.windowToggle) {
      state.windowsOpen = !state.windowsOpen;
    }
    if (controls.wiperToggle) {
      state.wipers = !state.wipers;
      model.setWipers(state.wipers);
    }
  }

  function applySuspension() {
    const pivot = model.bodyPivot;
    if (pivot) {
      pivot.position.y += state.heave + state.shakeY;
      pivot.rotation.x += state.shakePitch;
      pivot.rotation.z += state.shakeRoll;
    }
    if (model.trailer && model.trailer.pivot) {
      model.trailer.pivot.position.y += state.heave * 0.6 + state.shakeY;
      model.trailer.pivot.rotation.z += state.shakeRoll;
    }
    for (let i = 0; i < 4; i++) {
      const node = wheelNodes[i];
      if (node) {
        node.position.y = wheelBaseY[i] + state.wheelDrop[i];
      }
    }
  }

  function update(dt, controls) {
    if (disposed) {
      return;
    }
    const c = controls || idle;
    const frame = clamp(finite(dt, 0), 0, 0.25);
    handleEvents(c);
    if (!traffic && world && world.traffic) {
      traffic = world.traffic;
    }
    if (collider) {
      if (spec.articulated) {
        const s = Math.sin(state.heading);
        const c = Math.cos(state.heading);
        collider.gatherObstacles(traffic, state.x - s * spec.hitchZ, state.z + c * spec.hitchZ, OBSTACLE_RADIUS + spec.trailerLength);
      } else {
        collider.gatherObstacles(traffic, state.x, state.z, OBSTACLE_RADIUS);
      }
    }
    if (poles) {
      updatePoles(frame);
    }
    accumulator += frame;
    let steps = 0;
    state.bumpHitLevel = 0;
    while (accumulator >= PHYSICS_STEP - 1e-9 && steps < MAX_STEPS) {
      snapshot();
      physics.step(PHYSICS_STEP, c);
      accumulator -= PHYSICS_STEP;
      steps++;
    }
    if (steps === MAX_STEPS) {
      accumulator = Math.min(accumulator, PHYSICS_STEP);
    }
    if (accumulator < 0) {
      accumulator = 0;
    }
    updateTimers(frame);
    if (spec.articulated) {
      markTrailer();
    }
    roadTimer -= frame;
    if (roadTimer <= 0) {
      roadTimer = ON_ROAD_PERIOD;
      updateRoad(false);
    }
    applyPose(accumulator / PHYSICS_STEP);
    updateLights(frame);
    updateClimate(frame);
    model.update(frame, state, doorMask);
    applySuspension();
  }

  function markTrailer() {
    const t = traffic || (world && world.traffic) || null;
    if (!t || typeof t.addObstacle !== 'function') {
      return;
    }
    const s = Math.sin(state.trailerHeading);
    const c = Math.cos(state.trailerHeading);
    const hs = Math.sin(state.heading);
    const hc = Math.cos(state.heading);
    const hx = state.x - hs * spec.hitchZ;
    const hz = state.z + hc * spec.hitchZ;
    const r = spec.width * 0.5 + 0.35;
    const n = Math.max(2, Math.ceil(spec.trailerLength / (r * 1.6)));
    for (let i = 0; i < n; i++) {
      const d = (i + 0.5) * spec.trailerLength / n;
      t.addObstacle(hx - s * d, hz + c * d, r);
    }
  }

  function createPoleRig(root) {
    const nodes = [root.getObjectByName('pole_L'), root.getObjectByName('pole_R')];
    const pivots = nodes.map((n, i) => (n ? { x: n.position.x, y: n.position.y, z: n.position.z } : { x: i ? 0.3 : -0.3, y: 3.25, z: 0.35 }));
    return {
      pivots,
      yaw: new Float64Array(2),
      pitch: new Float64Array(2),
      targetYaw: new Float64Array(2),
      targetPitch: new Float64Array(2),
      lost: 0,
      raise: 1,
      pair: { found: false, x: 0, z: 0, y: 0, dx: 0, dz: -1, side: 0.3 }
    };
  }

  function poleTargets(wires) {
    const s = Math.sin(state.heading);
    const c = Math.cos(state.heading);
    const reachBack = POLE_LENGTH * 0.9;
    const qx = state.x - s * (poles.pivots[0].z + reachBack);
    const qz = state.z + c * (poles.pivots[0].z + reachBack);
    const pair = wires && typeof wires.pairAt === 'function' ? wires.pairAt(qx, qz, state.heading, poles.pair) : null;
    if (!pair || !pair.found) {
      return false;
    }
    let ok = true;
    for (let i = 0; i < 2; i++) {
      const pv = poles.pivots[i];
      const px = state.x + c * pv.x - s * pv.z;
      const pz = state.z + s * pv.x + c * pv.z;
      const py = state.y + pv.y;
      const side = (i === 0 ? -1 : 1) * pair.side;
      const wx = pair.x - pair.dz * side;
      const wz = pair.z + pair.dx * side;
      const dy = pair.y - py;
      const qxw = wx - px;
      const qzw = wz - pz;
      const qd = qxw * pair.dx + qzw * pair.dz;
      const disc = qd * qd - (qxw * qxw + qzw * qzw) - dy * dy + POLE_LENGTH * POLE_LENGTH;
      if (!(disc > 0) || Math.abs(dy) >= POLE_LENGTH) {
        ok = false;
        break;
      }
      const t = -qd - Math.sqrt(disc);
      const hx = qxw + pair.dx * t;
      const hz = qzw + pair.dz * t;
      const lx = c * hx + s * hz;
      const lz = -s * hx + c * hz;
      const yaw = Math.atan2(lx, lz);
      if (lz < 0.5 || Math.abs(yaw) > POLE_YAW_LIMIT) {
        ok = false;
        break;
      }
      poles.targetYaw[i] = yaw;
      poles.targetPitch[i] = Math.asin(dy / POLE_LENGTH) - POLE_REST;
    }
    return ok;
  }

  function updatePoles(dt) {
    const wires = world ? world.wires : null;
    const ok = poleTargets(wires);
    if (ok) {
      poles.lost = 0;
    } else {
      poles.lost += dt;
    }
    if (!state.dewired && poles.lost > DEWIRE_TIME) {
      state.dewired = true;
      poles.raise = 0;
      if (typeof api.onDewire === 'function') {
        api.onDewire(state);
      }
    }
    if (state.dewired && ok && state.speed < 0.6) {
      state.dewired = false;
      poles.raise = 0;
      if (typeof api.onRewire === 'function') {
        api.onRewire(state);
      }
    }
    if (!state.dewired && ok) {
      poles.raise = Math.min(1, poles.raise + dt / POLE_RAISE_TIME);
    }
    const k = expBlend(dt, 0.05);
    for (let i = 0; i < 2; i++) {
      const ty = state.dewired ? 0 : poles.targetYaw[i] * poles.raise;
      const tp = state.dewired ? 0 : poles.targetPitch[i] * poles.raise;
      poles.yaw[i] += (ty - poles.yaw[i]) * (state.dewired ? expBlend(dt, 0.6) : k);
      poles.pitch[i] += (tp - poles.pitch[i]) * (state.dewired ? expBlend(dt, 0.6) : k);
    }
    state.poleYawL = poles.yaw[0];
    state.poleYawR = poles.yaw[1];
    state.polePitchL = poles.pitch[0];
    state.polePitchR = poles.pitch[1];
    state.poleRaise = poles.raise;
    const power = state.dewired || poles.raise < 0.999 ? spec.offWireShare : 1;
    state.wireCover = state.dewired ? 0 : poles.raise;
    physics.setWirePower(power);
  }

  function doorWorldPositions(out) {
    const target = out || doorOut;
    const s = Math.sin(state.heading);
    const c = Math.cos(state.heading);
    const doors = spec.doorLocal;
    for (let i = 0; i < doors.length; i++) {
      if (!target[i]) {
        target[i] = { x: 0, z: 0 };
      }
      const lx = doors[i].x;
      const lz = doors[i].z;
      if (spec.articulated && lz > spec.hitchZ) {
        const ts = Math.sin(state.trailerHeading);
        const tc = Math.cos(state.trailerHeading);
        const hx = state.x - s * spec.hitchZ;
        const hz = state.z + c * spec.hitchZ;
        const tz = lz - spec.hitchZ;
        target[i].x = hx + tc * lx - ts * tz;
        target[i].z = hz + ts * lx + tc * tz;
        continue;
      }
      target[i].x = state.x + c * lx - s * lz;
      target[i].z = state.z + s * lx + c * lz;
    }
    target.length = doors.length;
    return target;
  }

  function setLights(lights) {
    if (!lights) {
      return;
    }
    if ('head' in lights) lightsManual.head = lights.head === null || lights.head === undefined ? null : !!lights.head;
    if ('brake' in lights) lightsManual.brake = !!lights.brake;
    if ('indL' in lights) lightsManual.indL = !!lights.indL;
    if ('indR' in lights) lightsManual.indR = !!lights.indR;
    if ('hazard' in lights) lightsManual.hazard = !!lights.hazard;
  }

  function dispose() {
    if (disposed) {
      return;
    }
    disposed = true;
    if (object3d.parent) {
      object3d.parent.remove(object3d);
    }
    model.dispose();
    if (collider) {
      collider.dispose();
    }
  }

  place(0, 0, 0);

  const api = {
    kind: vehicleKind,
    object3d,
    state,
    spec: publicSpec,
    physics,
    collider,
    model,
    driverEye: model.driverEye,
    dashboardCanvas: model.dashboardCanvas,
    destinationCanvases: model.destinationCanvases,
    headlight: model.headlight,
    materials: model.materials,
    update,
    setDoors,
    setDestination(ref, terminusHy, terminusEn) {
      model.setDestination(ref, terminusHy, terminusEn);
    },
    setLights,
    setPassengers(n) {
      physics.setPassengers(n);
      model.setPassengers(state.passengers);
    },
    setStopRequest(on) {
      state.stopRequest = !!on;
    },
    setWipers(on) {
      state.wipers = !!on;
      model.setWipers(state.wipers);
      return state.wipers;
    },
    setLook(look) {
      const want = look || {};
      const next = resolveLook(spec.vehicleId, {
        livery: want.livery !== undefined ? want.livery : publicSpec.liveryId,
        interior: want.interior !== undefined ? want.interior : publicSpec.interiorId,
        decorations: want.decorations !== undefined ? want.decorations : publicSpec.decorations
      });
      model.setLivery(next.livery);
      model.setInterior(next.interior);
      model.setDecorations(next.decorations);
      publicSpec.liveryId = next.liveryId;
      publicSpec.interiorId = next.interiorId;
      publicSpec.decorations = next.decorations.slice();
    },
    onDewire: null,
    onRewire: null,
    setGear(gear) {
      return physics.requestGear(gear);
    },
    setClimate(climate) {
      if (climate && typeof climate === 'object') {
        if ('ac' in climate) state.ac = !!climate.ac;
        if ('windowsOpen' in climate) state.windowsOpen = !!climate.windowsOpen;
        if (Number.isFinite(climate.cabinTemp)) state.cabinTemp = climate.cabinTemp;
      }
      return { ac: state.ac, windowsOpen: state.windowsOpen, cabinTemp: state.cabinTemp, outsideTemp: state.outsideTemp, feelsTemp: state.feelsTemp };
    },
    cabin: null,
    attach({ net: nextNet, traffic: nextTraffic } = {}) {
      if (nextNet !== undefined) net = nextNet;
      if (nextTraffic !== undefined) traffic = nextTraffic;
      physics.setTraffic(traffic);
    },
    place,
    doorWorldPositions,
    onReverseBeep: null,
    player(out) {
      const o = out || {};
      o.x = state.x;
      o.y = state.y;
      o.z = state.z;
      o.heading = state.heading;
      o.cx = state.x - Math.sin(state.heading) * (spec.frontCentreZ || 0);
      o.cz = state.z + Math.cos(state.heading) * (spec.frontCentreZ || 0);
      o.speed = state.speed;
      o.length = spec.frontLength;
      o.width = spec.width;
      if (spec.articulated) {
        const t = o.trailer || (o.trailer = { cx: 0, cz: 0, heading: 0, length: 0, width: 0, articulation: 0 });
        const hx = state.x - Math.sin(state.heading) * spec.hitchZ;
        const hz = state.z + Math.cos(state.heading) * spec.hitchZ;
        t.cx = hx - Math.sin(state.trailerHeading) * spec.trailerCentre;
        t.cz = hz + Math.cos(state.trailerHeading) * spec.trailerCentre;
        t.heading = state.trailerHeading;
        t.length = spec.trailerLength;
        t.width = spec.width;
        t.articulation = state.articulation;
      } else if (o.trailer) {
        o.trailer = null;
      }
      o.doorsOpen = state.doorsOpen;
      o.indicator = state.hazard ? 0 : state.indicator;
      return o;
    },
    dispose
  };
  return api;
}

const FOOT = new Set(['footway', 'steps', 'path', 'pedestrian', 'track', 'cycleway', 'bridleway', 'corridor']);
