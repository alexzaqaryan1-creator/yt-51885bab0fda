import * as THREE from 'three';
import { createRng } from '../rng.js';
import { CONFLICT_CROSS, CONFLICT_MERGE, CONFLICT_DIVERGE, CONFLICT_STRIDE } from './roadnet.js';
import { SIGNAL_RED, SIGNAL_YELLOW } from './net-signals.js';
import { buildCarKinds, disposeKinds } from './net-carmodels.js';
import { createSignalLights } from './net-lights.js';

const CAP = 340;
const PLAN = 8;
const QUALITY = {
  low: { cars: 120, render: 320, shadows: false, lod: 28, shadowLod: false },
  medium: { cars: 200, render: 480, shadows: true, lod: 42, shadowLod: false },
  high: { cars: 280, render: 680, shadows: true, lod: 64, shadowLod: true }
};
const CLS_NAMES = ['car', 'taxi', 'van', 'truck', 'bus', 'minibus', 'moto'];
const CLS_ID = { car: 0, taxi: 1, van: 2, truck: 3, bus: 4, minibus: 5, moto: 6 };
const CLS_PARAMS = [
  { a: 1.4, s0: 2.0, t0: 1.25, t1: 1.6, v0: 0.85, v1: 1.05, bold: 0.12 },
  { a: 1.6, s0: 1.8, t0: 1.1, t1: 1.4, v0: 0.9, v1: 1.08, bold: 0.25 },
  { a: 1.15, s0: 2.4, t0: 1.4, t1: 1.7, v0: 0.82, v1: 0.98, bold: 0.06 },
  { a: 0.85, s0: 3.2, t0: 1.7, t1: 2.0, v0: 0.72, v1: 0.86, bold: 0 },
  { a: 0.9, s0: 3.0, t0: 1.6, t1: 1.9, v0: 0.75, v1: 0.88, bold: 0 },
  { a: 1.3, s0: 2.2, t0: 1.1, t1: 1.4, v0: 0.88, v1: 1.02, bold: 0.3 },
  { a: 2.6, s0: 1.4, t0: 0.9, t1: 1.1, v0: 0.92, v1: 1.1, bold: 0.2 }
];
const STOP_LOOK = 70;
const STOP_MIN_GAP = 30;
const STOP_PLAYER_CLEAR = 45;
const PULL_OUT = 3.2;
const PLAYER_S0 = 3.2;
const PLAYER_STOP_S0 = 5.2;
const BUS_STOP_S0 = 4.6;
const PASS_WAIT = 6;
const LEAN_MAX = 0.6;
const GRID_CELL = 16;
const GRID_BUCKETS = 4096;
const GUARD_DH = 0.35;
const DENSITY_WORDS = { low: 0.55, normal: 1, heavy: 1.45 };
const MAX_CARS = 320;
const MIN_CARS = 30;
const SPAWN_MIN = 80;
const SPAWN_MAX = 700;
const DESPAWN = 760;
const TELEPORT = 250;
const SPAWN_CELL = 64;
const SPAWN_SAMPLE = 30;
const SPAWN_CLEAR = 14;
const SPAWN_BACK = 45;
const IDM_T = 1.4;
const IDM_A = 1.4;
const IDM_B = 2.5;
const IDM_S0 = 2.0;
const STOP_S0 = 0.4;
const COMFORT_B = 1.6;
const LOOK_MIN = 45;
const LOOK_MAX = 150;
const DECIDE_B = 2.4;
const YELLOW_B = 4.0;
const YELLOW_B_BOLD = 3.2;
const CLEAR_A = 1.4;
const CLEAR_A_BOLD = 2.0;
const CROSS_GAP = 0.4;
const BOX_PATIENCE = 20;
const SIBLING_GAP = 2.5;
const ETA_A = 1.3;
const FOREIGN_HALF = 2.0;
const MERGE_CLEAR = 2.2;
const CROSSING_GAP = 1.2;
const APPROACH_RANGE = 130;
const WAIT_AT_LINE = 3.5;
const TOKEN_TIMEOUT = 12;
const STUCK_LIMIT = 45;
const LC_RATE = 1.15;
const LC_DONE = 0.6;
const LC_PERIOD = 0.7;
const PLAYER_STEP = 2;
const BLINK = 1.5;
const NIGHT_START = 20.1;
const NIGHT_END = 6.2;
const MAX_OBSTACLES = 512;
const PED_RADIUS = 220;
const MAX_TRANSIENT = 64;
const PLAYER_QUERY = 9;
const BOX_MARGIN = 1.5;
const STUCK_FAR = 150;
const STILL_V = 0.3;
const FREE_GAP = 2.5;
const PASS_STILL = 4;
const PASS_STEP = 1;
const PASS_MAX = 26;
const PASS_PAD = 0.35;
const JAM_WAIT = 8;
const NARROW_GAP = 0.45;
const NARROW_SHIFT = 0.8;
const RIDER_SHIFT = 0.6;
const WIDE_LANE = 5;
const WIDE_SHIFT = 1.5;
const WIDE_EDGE = 0.8;
const GUARD_REACH = 34;
const GUARD_SIDE = 0.35;
const GUARD_SAMPLES = 10;
const BODY_PAD = 0.03;
const PLAYER_SIDE = 0.5;
const PLAYER_SIDE_SLOW = 0.6;
const CYCLE_PEN = 0.2;
const SWEEP_STEP = 1;
const SWEEP_MAX = 20;
const SWEEP_REACH = 18;
const SWEEP_HOLD = 0.3;
const PALETTES = {
  car: [
    [0xf2f2ef, 30], [0x151618, 14], [0x2a2c30, 11], [0xb9bcc0, 17], [0x8d9196, 13],
    [0x7a1d1d, 3], [0x1f3554, 3], [0x2c3d2b, 2], [0xc9b99a, 2], [0x6e2233, 2], [0x4a6b8a, 2], [0x9a4a22, 1]
  ],
  exec: [[0x101113, 34], [0x24272b, 14], [0xeeeeea, 18], [0xa9adb2, 16], [0x5d6166, 10], [0x1a2a40, 5], [0x3b1418, 3]],
  old: [[0xe8e3d6, 26], [0x7d1f1f, 15], [0x1f2f4a, 12], [0xc8bf9e, 13], [0x2f4a2e, 10], [0xd9d4c4, 8], [0x5a5c60, 8], [0x8a6a2a, 4], [0x3a5f7a, 4]],
  sport: [[0xb3121b, 18], [0xeeeeea, 18], [0x101113, 20], [0x1c4fa0, 12], [0xa9adb2, 14], [0xf0b81c, 6], [0x2c5e3a, 6], [0xd35a12, 6]],
  suv: [[0x101113, 30], [0xf2f2ef, 26], [0xa9adb2, 16], [0x4b4f54, 14], [0x24344a, 6], [0x5a4a38, 4], [0x6e1c1c, 4]],
  taxi: [[0xf2a12e, 46], [0xf2f2ef, 20], [0xe8c21e, 14], [0x151618, 10], [0xb9bcc0, 10]],
  van: [[0xf2f2ef, 62], [0xb9bcc0, 12], [0x1f3554, 8], [0x8a1d1d, 6], [0xd8d2c2, 8], [0x2c3d2b, 4]],
  truck: [[0xf2f2ef, 40], [0x1f3554, 14], [0x8a1d1d, 12], [0x2c5e3a, 10], [0xd8b21c, 8], [0x5d6166, 10], [0xd35a12, 6]],
  courier: [[0xf4c400, 40], [0xf07a14, 34], [0x2bb04a, 26]],
  fixed: [[0xffffff, 1]]
};

function pickWeighted(list, r) {
  let total = 0;
  for (const item of list) {
    total += item[1];
  }
  let t = r * total;
  for (const item of list) {
    t -= item[1];
    if (t <= 0) {
      return item[0];
    }
  }
  return list[list.length - 1][0];
}

function satAxis(ux, uz, dx, dz, afx, afz, ahl, ahw, bfx, bfz, bhl, bhw) {
  const ra = Math.abs(afx * ux + afz * uz) * ahl + Math.abs(-afz * ux + afx * uz) * ahw;
  const rb = Math.abs(bfx * ux + bfz * uz) * bhl + Math.abs(-bfz * ux + bfx * uz) * bhw;
  return ra + rb - Math.abs(dx * ux + dz * uz);
}

function satPen(ax, az, afx, afz, ahl, ahw, bx, bz, bfx, bfz, bhl, bhw) {
  const dx = bx - ax;
  const dz = bz - az;
  let best = satAxis(afx, afz, dx, dz, afx, afz, ahl, ahw, bfx, bfz, bhl, bhw);
  if (best <= 0) {
    return 0;
  }
  let p = satAxis(-afz, afx, dx, dz, afx, afz, ahl, ahw, bfx, bfz, bhl, bhw);
  if (p < best) {
    best = p;
  }
  if (best <= 0) {
    return 0;
  }
  p = satAxis(bfx, bfz, dx, dz, afx, afz, ahl, ahw, bfx, bfz, bhl, bhw);
  if (p < best) {
    best = p;
  }
  if (best <= 0) {
    return 0;
  }
  p = satAxis(-bfz, bfx, dx, dz, afx, afz, ahl, ahw, bfx, bfz, bhl, bhw);
  if (p < best) {
    best = p;
  }
  return best > 0 ? best : 0;
}

function wrap(a) {
  while (a > Math.PI) {
    a -= Math.PI * 2;
  }
  while (a < -Math.PI) {
    a += Math.PI * 2;
  }
  return a;
}

export function createTraffic(world, net, options = {}) {
  const lanes = net.lanes;
  const laneCount = lanes.length;
  const crossings = net.crossings;
  const junctions = net.junctions;
  const quality = QUALITY[world.quality] ? world.quality : 'medium';
  const Q = QUALITY[quality];
  const rng = typeof world.rng === 'function' ? world.rng(options.seed ?? 4242) : createRng(options.seed ?? 4242);

  const active = new Uint8Array(CAP);
  const laneA = new Int32Array(CAP).fill(-1);
  const sA = new Float64Array(CAP);
  const vA = new Float32Array(CAP);
  const accA = new Float32Array(CAP);
  const kindA = new Uint8Array(CAP);
  const lenA = new Float32Array(CAP);
  const widA = new Float32Array(CAP);
  const frontA = new Float32Array(CAP);
  const rearA = new Float32Array(CAP);
  const wbA = new Float32Array(CAP);
  const afA = new Float32Array(CAP);
  const arA = new Float32Array(CAP);
  const wrA = new Float32Array(CAP);
  const v0fA = new Float32Array(CAP);
  const TA = new Float32Array(CAP);
  const marginA = new Float32Array(CAP);
  const waitLimA = new Float32Array(CAP);
  const boldA = new Uint8Array(CAP);
  const plan = new Int32Array(CAP * PLAN);
  const planN = new Uint8Array(CAP);
  const prevLane = new Int32Array(CAP).fill(-1);
  const enterT = new Float64Array(CAP);
  const gateConn = new Int32Array(CAP).fill(-1);
  const yellowLane = new Int32Array(CAP).fill(-1);
  const stopDoneLane = new Int32Array(CAP).fill(-1);
  const stopTimer = new Float32Array(CAP);
  const gateRes = new Int8Array(CAP);
  const waitT = new Float32Array(CAP);
  const stuckT = new Float32Array(CAP);
  const lcFrom = new Int32Array(CAP).fill(-1);
  const lcOff = new Float32Array(CAP);
  const lcCool = new Float32Array(CAP);
  const lcDir = new Int8Array(CAP);
  const lcTimer = new Float32Array(CAP);
  const colR = new Float32Array(CAP);
  const colG = new Float32Array(CAP);
  const colB = new Float32Array(CAP);
  const posX = new Float32Array(CAP);
  const posY = new Float32Array(CAP);
  const posZ = new Float32Array(CAP);
  const headA = new Float32Array(CAP);
  const pitchA = new Float32Array(CAP);
  const steerA = new Float32Array(CAP);
  const spinA = new Float32Array(CAP);
  const lastS = new Float64Array(CAP);
  const brakeA = new Uint8Array(CAP);
  const indA = new Int8Array(CAP);
  const visA = new Uint8Array(CAP);
  const clsA = new Uint8Array(CAP);
  const aA = new Float32Array(CAP);
  const s0A = new Float32Array(CAP);
  const varA = new Uint8Array(CAP);
  const latA = new Float32Array(CAP);
  const leanA = new Float32Array(CAP);
  const stopLaneA = new Int32Array(CAP).fill(-1);
  const stopSA = new Float32Array(CAP);
  const doneLaneA = new Int32Array(CAP).fill(-1);
  const doneSA = new Float32Array(CAP);
  const dwellA = new Float32Array(CAP);
  const pullA = new Float32Array(CAP);
  const freeList = new Int32Array(CAP);
  let freeCount = CAP;
  for (let i = 0; i < CAP; i++) {
    freeList[i] = CAP - 1 - i;
  }
  let activeCount = 0;

  const occ = new Array(laneCount);
  const apprDist = new Float32Array(laneCount);
  const apprV = new Float32Array(laneCount);
  const apprWait = new Int32Array(laneCount).fill(-1);
  const apprCommit = new Uint8Array(laneCount);
  const apprMark = new Uint8Array(laneCount);
  const apprList = new Int32Array(laneCount);
  let apprCount = 0;
  const tokenOwner = new Int32Array(Math.max(1, junctions.length)).fill(-1);
  const tokenTime = new Float64Array(Math.max(1, junctions.length));

  const stats = {
    spawned: 0,
    despawned: 0,
    stuckRemoved: 0,
    redViolations: 0,
    stopViolations: 0,
    giveWayViolations: 0,
    gatedEntries: 0,
    deadlocks: 0,
    laneChanges: 0,
    busDwells: 0,
    busStops: 0,
    lastViolation: -1,
    kinds: null,
    notes: []
  };

  let time = 0;
  let step = 0;
  let density = 1;
  let absoluteTarget = -1;
  let lastNetUpdates = -1;
  let refX = 0;
  let refZ = 0;
  let lastRefX = NaN;
  let lastRefZ = NaN;
  let needFill = true;
  let lcClock = 0;
  let night = false;
  let headLevel = 0;
  let tailLevel = 0;
  let pedSource = null;
  let lineCrossPending = -1;

  let playerOn = false;
  let playerX = 0;
  let playerZ = 0;
  let playerCx = 0;
  let playerCz = 0;
  let playerH = 0;
  let playerSpeed = 0;
  let playerAcc = 0;
  let lcFol = -1;
  let lcFolS = -Infinity;
  let playerHalfLen = 6;
  let playerHalfWid = 1.3;
  let playerInd = 0;
  let playerLane = -1;
  let playerConn = -1;
  let playerS = 0;
  let playerY = NaN;
  let playerFx = 0;
  let playerFz = 0;
  let playerRx = 0;
  let playerRz = 0;

  const transX = new Float32Array(MAX_TRANSIENT);
  const transZ = new Float32Array(MAX_TRANSIENT);
  const transR = new Float32Array(MAX_TRANSIENT);
  let transCount = 0;
  const pedBuf = [];
  const gridHead = new Int32Array(GRID_BUCKETS).fill(-1);
  const gridNext = new Int32Array(CAP).fill(-1);
  const nearOut = { lane: null, laneId: -1, s: 0, offset: 0, dist: 0 };
  const fut1 = new Float64Array(4);
  const fut2 = new Float64Array(4);
  const fut3 = new Float64Array(4);
  const sweepBox = new Float64Array(SWEEP_MAX * 4);
  const sweepT = new Float32Array(CAP);
  const sweepRes = new Uint8Array(CAP);
  const sweepConn = new Int32Array(CAP).fill(-1);
  const gateWho = new Int16Array(CAP).fill(-1);
  const ptX = { v: 0 };
  const ptZ = { v: 0 };
  let ptH = 0;
  let ptY = 0;

  let curVel = 0;
  let curT = IDM_T;
  let curA = IDM_A;
  let curS0 = IDM_S0;
  let inter = 1;
  let curWhy = 0;
  let whyBest = 0;
  let curWho = -1;
  let whoBest = -1;
  const whyA = new Uint8Array(CAP);
  const whoA = new Int16Array(CAP);

  const spawnCells = buildSpawnIndex();

  const scene = world.scene || null;
  const root = new THREE.Group();
  root.name = 'traffic';
  if (scene) {
    scene.add(root);
  }
  const built = buildCarKinds(world, quality);
  const kinds = built.kinds;
  stats.notes.push(...built.notes);
  stats.kinds = kinds.map((k) => k.key);
  const render = kinds.map((kind) => createKindMeshes(kind));
  const lights = createSignalLights(world, net, root, quality);
  if (lights.procedural) {
    stats.notes.push('traffic_light: procedural fallback');
  }
  const kindWeights = new Float32Array(kinds.length);
  const kindPalette = kinds.map((k) => PALETTES[k.palette] || PALETTES.car);
  let weightHour = -1;
  const stopIndex = buildStopIndex();

  const frustum = new THREE.Frustum();
  const projScreen = new THREE.Matrix4();
  const sphere = new THREE.Sphere(new THREE.Vector3(), 3.5);
  let haveFrustum = false;
  const mCar = new THREE.Matrix4();
  const mWheel = new THREE.Matrix4();
  const mOut = new THREE.Matrix4();
  const vPos = new THREE.Vector3();
  const vScale = new THREE.Vector3(1, 1, 1);
  const qRot = new THREE.Quaternion();
  const eRot = new THREE.Euler(0, 0, 0, 'YXZ');
  const eWheel = new THREE.Euler(0, 0, 0, 'YXZ');
  const tmpColor = new THREE.Color();

  function instanced(geometry, material, capacity, shadow, group) {
    const paint = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
    const lamp = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    paint.setUsage(THREE.DynamicDrawUsage);
    lamp.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('iPaint', paint);
    geometry.setAttribute('iLamp', lamp);
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.visible = false;
    group.add(mesh);
    return { mesh, matrix: mesh.instanceMatrix.array, paint, lamp, n: 0 };
  }

  function createKindMeshes(kind) {
    const group = new THREE.Group();
    group.name = `traffic-${kind.key}`;
    root.add(group);
    const lod0 = instanced(kind.lod0.body, kind.material, CAP, Q.shadows, group);
    const split = kind.lod1.body && kind.lod1.body !== kind.lod0.body;
    const lod1 = split ? instanced(kind.lod1.body, kind.material, CAP, Q.shadows, group) : null;
    const wheels = kind.lod0.wheelSets.map((set) => {
      const per = set.wheels.length;
      const inst = instanced(set.geometry, kind.material, CAP * per, false, group);
      return { wheels: set.wheels, per, inst };
    });
    let glass = null;
    if (kind.lod0.glass && kind.glassMaterial) {
      glass = new THREE.InstancedMesh(kind.lod0.glass, kind.glassMaterial, CAP);
      glass.instanceMatrix = lod0.mesh.instanceMatrix;
      glass.frustumCulled = false;
      glass.castShadow = false;
      glass.receiveShadow = false;
      glass.renderOrder = 2;
      glass.count = 0;
      glass.visible = false;
      group.add(glass);
    }
    return { kind, group, lod0, lod1, wheels, glass, cls: CLS_ID[kind.cls] ?? 0 };
  }

  function buildStopIndex() {
    const routes = Array.isArray(world.routes) ? world.routes : world.routes && Array.isArray(world.routes.routes) ? world.routes.routes : [];
    const byLane = new Map();
    const hit = { lane: null, laneId: -1, s: 0, offset: 0, dist: 0 };
    for (const route of routes) {
      const path = route.path;
      if (!Array.isArray(path) || path.length < 2 || !Array.isArray(route.stops)) {
        continue;
      }
      for (const stop of route.stops) {
        if (!Number.isFinite(stop.x) || !Number.isFinite(stop.z)) {
          continue;
        }
        let best = 0;
        let bestD = Infinity;
        for (let i = 0; i < path.length - 1; i++) {
          const ax = path[i][0];
          const az = path[i][1];
          const bx = path[i + 1][0] - ax;
          const bz = path[i + 1][1] - az;
          const l2 = bx * bx + bz * bz || 1;
          const t = Math.max(0, Math.min(1, ((stop.x - ax) * bx + (stop.z - az) * bz) / l2));
          const d = (ax + bx * t - stop.x) ** 2 + (az + bz * t - stop.z) ** 2;
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
        const heading = Math.atan2(path[best + 1][0] - path[best][0], -(path[best + 1][1] - path[best][1]));
        const res = net.nearestLane(stop.x, stop.z, heading, hit, 14);
        if (!res || !res.lane || res.lane.isConnector || !res.lane.main) {
          continue;
        }
        let L = res.lane;
        let s = res.s;
        if (L.siblings && L.siblings.length > 1 && L.index !== 0) {
          const K = lanes[L.siblings[0]];
          s = (s * K.length) / (L.length || 1);
          L = K;
        }
        const controlled = L.control !== 'none' || L.rule === 'right';
        if (s < 16 || L.length - s < 12 || (controlled && L.stopS - s < 22)) {
          continue;
        }
        let list = byLane.get(L.id);
        if (!list) {
          list = [];
          byLane.set(L.id, list);
        }
        if (!list.some((v) => Math.abs(v - s) < STOP_MIN_GAP)) {
          list.push(s);
        }
      }
    }
    const out = new Map();
    let total = 0;
    for (const [id, list] of byLane) {
      list.sort((a, b) => a - b);
      out.set(id, Float32Array.from(list));
      total += list.length;
    }
    stats.busStops = total;
    return out;
  }

  function buildSpawnIndex() {
    const cells = new Map();
    for (let id = 0; id < laneCount; id++) {
      const lane = lanes[id];
      if (lane.isConnector || !lane.main || lane.length < 12 || lane.weight <= 0) {
        continue;
      }
      let lastKey = null;
      for (let s = 0; s <= lane.length; s += SPAWN_SAMPLE) {
        pointXZ(lane, s);
        const key = Math.floor(ptX.v / SPAWN_CELL) * 100000 + Math.floor(ptZ.v / SPAWN_CELL);
        if (key === lastKey) {
          continue;
        }
        lastKey = key;
        let cell = cells.get(key);
        if (!cell) {
          cell = { list: [], weights: [] };
          cells.set(key, cell);
        }
        if (cell.list[cell.list.length - 1] !== id) {
          cell.list.push(id);
          cell.weights.push(lane.weight * Math.min(lane.length, 60));
        }
      }
    }
    for (const [key, cell] of cells) {
      const ids = Int32Array.from(cell.list);
      const cum = new Float32Array(ids.length);
      let acc = 0;
      for (let i = 0; i < ids.length; i++) {
        acc += cell.weights[i];
        cum[i] = acc;
      }
      cells.set(key, { ids, cum, total: acc });
    }
    return cells;
  }

  function pointXZ(lane, s) {
    const arr = lane.s;
    const p = lane.pts;
    const n = arr.length;
    let k;
    if (s <= 0) {
      k = 0;
      s = 0;
    } else if (s >= lane.length) {
      k = n - 2;
      s = lane.length;
    } else {
      let lo = 0;
      let hi = n - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (arr[mid] <= s) {
          lo = mid;
        } else {
          hi = mid;
        }
      }
      k = lo;
    }
    if (k > n - 2) {
      k = n - 2;
    }
    const span = arr[k + 1] - arr[k];
    const t = span > 1e-9 ? Math.min(1, Math.max(0, (s - arr[k]) / span)) : 0;
    const dx = p[k * 2 + 2] - p[k * 2];
    const dz = p[k * 2 + 3] - p[k * 2 + 1];
    ptX.v = p[k * 2] + dx * t;
    ptZ.v = p[k * 2 + 1] + dz * t;
    ptH = Math.atan2(dx, -dz);
    const y = lane.y;
    ptY = y ? y[k] + (y[k + 1] - y[k]) * t : NaN;
    return k;
  }

  function occAdd(li, c) {
    let arr = occ[li];
    if (!arr) {
      arr = [];
      occ[li] = arr;
    }
    arr.push(c);
  }

  function occRemove(li, c) {
    const arr = occ[li];
    if (!arr) {
      return;
    }
    const n = arr.length;
    for (let i = 0; i < n; i++) {
      if (arr[i] === c) {
        for (let k = i; k < n - 1; k++) {
          arr[k] = arr[k + 1];
        }
        arr.length = n - 1;
        return;
      }
    }
  }

  function carSOn(o, li) {
    if (laneA[o] === li) {
      return sA[o];
    }
    const own = lanes[laneA[o]];
    return (sA[o] * lanes[li].length) / (own.length || 1);
  }

  function interact(gap, vLead, s0) {
    const dv = curVel - vLead;
    const sStar = s0 + Math.max(0, curVel * curT + (curVel * dv) / (2 * Math.sqrt(curA * IDM_B)));
    const g = gap > 0.05 ? gap : 0.05;
    const r = sStar / g;
    const term = 1 - r * r;
    if (term < inter) {
      inter = term;
      whyBest = curWhy;
      whoBest = curWho;
    }
  }

  let wxSpeed = 1;
  let wxGap = 1;

  function idmAccel(v, vLead, gap, v0In, TIn, a) {
    const v0 = v0In * wxSpeed;
    const T = TIn * wxGap;
    const dv = v - vLead;
    const sStar = IDM_S0 + Math.max(0, v * T + (v * dv) / (2 * Math.sqrt(a * IDM_B)));
    const g = gap > 0.05 ? gap : 0.05;
    const ratio = v / Math.max(v0, 0.1);
    return a * Math.min(1 - ratio * ratio * ratio * ratio, 1 - (sStar / g) * (sStar / g));
  }

  function clearTime(d, v, c) {
    if (d <= 0) {
      return 0;
    }
    const a = Math.min(boldA[c] ? CLEAR_A_BOLD : CLEAR_A, aA[c] || CLEAR_A);
    return (-v + Math.sqrt(v * v + 2 * a * d)) / a;
  }

  function arrival(d, v, vmax) {
    if (d <= 0) {
      return 0;
    }
    if (v >= vmax) {
      return d / v;
    }
    const t1 = (vmax - v) / ETA_A;
    const d1 = v * t1 + 0.5 * ETA_A * t1 * t1;
    if (d <= d1) {
      return (-v + Math.sqrt(v * v + 2 * ETA_A * d)) / ETA_A;
    }
    return t1 + (d - d1) / vmax;
  }

  function capSpeed(v0, cap, d) {
    const lim = Math.sqrt(cap * cap + 2 * COMFORT_B * (d > 0 ? d : 0));
    return lim < v0 ? lim : v0;
  }

  function leaderOn(c, li, base, mine) {
    const arr = occ[li];
    if (!arr || arr.length === 0) {
      return false;
    }
    let best = -1;
    let bestS = Infinity;
    for (let q = 0; q < arr.length; q++) {
      const o = arr[q];
      if (o === c) {
        continue;
      }
      const so = carSOn(o, li);
      if (mine === mine && so <= mine + 0.01) {
        continue;
      }
      if (so < bestS) {
        bestS = so;
        best = o;
      }
    }
    if (best < 0) {
      return false;
    }
    curWhy = 10;
    curWho = best;
    const lc = clsA[best];
    const s0 = (lc === 4 || lc === 5) && vA[best] < 0.6 ? Math.max(curS0, BUS_STOP_S0) : curS0;
    interact(base + bestS - rearA[best] - frontA[c], vA[best], s0);
    return true;
  }

  function tailInZone(b, eb, c, reach) {
    const B = lanes[b];
    const back = eb - B.length;
    if (back <= -6) {
      return false;
    }
    const arr = occ[B.outLane];
    if (!arr) {
      return false;
    }
    for (let k = 0; k < arr.length; k++) {
      const o = arr[k];
      if (o !== c && laneA[o] === B.outLane && sA[o] - rearA[o] < back && !(canPass(c, o, reach))) {
        return true;
      }
    }
    return false;
  }

  function headInZone(b, enter, c, reach) {
    const inL = lanes[b].inLane;
    const arr = occ[inL];
    if (!arr) {
      return false;
    }
    const len = lanes[inL].length;
    for (let k = 0; k < arr.length; k++) {
      const o = arr[k];
      if (o !== c && laneA[o] === inL && sA[o] + frontA[o] - len > enter - 0.3 && !(canPass(c, o, reach))) {
        return true;
      }
    }
    return false;
  }

  function connectorConflicts(c, L, base, cur) {
    const conf = net.conflictsOf(L.id);
    const fo = frontA[c];
    let blocked = false;
    for (let q = 0; q < conf.length; q += CONFLICT_STRIDE) {
      const b = conf[q];
      if (b === laneA[c] || inPlan(c, b)) {
        continue;
      }
      const type = conf[q + 1];
      const sa = conf[q + 2];
      const sb = conf[q + 3];
      const arr = occ[b];
      if (type === CONFLICT_DIVERGE) {
        if (!arr) {
          continue;
        }
        for (let k = 0; k < arr.length; k++) {
          const o = arr[k];
          if (laneA[o] !== b || o === c) {
            continue;
          }
          if (sA[o] - rearA[o] > sb + 0.5) {
            continue;
          }
          if (base + sA[o] <= 0.01) {
            continue;
          }
          curWhy = 21;
          interact(base + sA[o] - rearA[o] - fo, vA[o], curS0);
          blocked = true;
        }
        continue;
      }
      if (type === CONFLICT_MERGE) {
        const dMe = base + sa;
        if (arr) {
          for (let k = 0; k < arr.length; k++) {
            const o = arr[k];
            if (laneA[o] !== b) {
              continue;
            }
            const dO = sb - sA[o];
            if (dO < dMe - 0.01 || (dO === dMe && o < c)) {
              curWhy = 22;
              interact(dMe - dO - rearA[o] - fo, vA[o], curS0);
              blocked = true;
            }
          }
        }
        if (playerOn && playerConn === b) {
          const dO = sb - playerS;
          if (dO < dMe) {
            curWhy = 23;
            interact(dMe - dO - playerHalfLen - fo, playerSpeed, Math.max(curS0, PLAYER_S0));
            blocked = true;
          }
        }
        continue;
      }
      const eb = conf[q + 5];
      const Ia = lanes[L.inLane];
      const Ib = lanes[lanes[b].inLane];
      const dStop = base + sa - fo - CROSS_GAP - (Ia && Ib && Ia !== Ib && Ia.linkId === Ib.linkId && Ia.dir === Ib.dir ? SIBLING_GAP : 0);
      if (dStop < -0.5) {
        continue;
      }
      if (arr) {
        for (let k = 0; k < arr.length; k++) {
          const o = arr[k];
          if (laneA[o] !== b || sA[o] - rearA[o] > eb || heldShort(o, sb) || (canPass(c, o, dStop + lenA[c] + 4))) {
            continue;
          }
          const inside = sA[o] + frontA[o] > sb;
          const first = !cur || inside || enterT[o] < enterT[c] || (enterT[o] === enterT[c] && o < c);
          if (!first) {
            continue;
          }
          curWhy = 24;
          curWho = o;
          interact(dStop, 0, STOP_S0);
          blocked = true;
          break;
        }
      }
      if (playerOn && playerConn === b && playerS - playerHalfLen < eb) {
        curWhy = 25;
        interact(dStop, 0, STOP_S0);
        blocked = true;
      } else if (tailInZone(b, eb, c, dStop + lenA[c] + 4) || headInZone(b, sb, c, dStop + lenA[c] + 4)) {
        curWhy = 26;
        interact(dStop, 0, STOP_S0);
        blocked = true;
      }
    }
    return blocked;
  }

  function foreignStops(c, L, base, look) {
    const vc = net.foreignOf(L.id);
    if (vc.length === 0) {
      return false;
    }
    const fo = frontA[c];
    const vel = vA[c] > 0.1 ? vA[c] : 0.1;
    for (let q = 0; q < vc.length; q += 3) {
      const b = vc[q];
      const sm = vc[q + 1];
      const so = vc[q + 2];
      const dFront = base + sm - fo - FOREIGN_HALF;
      if (dFront > look || dFront < 0.3) {
        continue;
      }
      const arr = occ[b];
      if (!arr) {
        continue;
      }
      const tMe = dFront / vel;
      for (let k = 0; k < arr.length; k++) {
        const o = arr[k];
        if (laneA[o] !== b || o === c) {
          continue;
        }
        const head = sA[o] + frontA[o];
        if (sA[o] - rearA[o] > so + FOREIGN_HALF) {
          continue;
        }
        let yieldTo = head > so - FOREIGN_HALF;
        if (!yieldTo) {
          const tO = (so - FOREIGN_HALF - head) / (vA[o] > 0.1 ? vA[o] : 0.1);
          yieldTo = tO < 8 && (tO < tMe || (tO === tMe && o < c));
        }
        if (yieldTo) {
          curWhy = 41;
          interact(dFront - 0.5, 0, STOP_S0);
          return true;
        }
      }
    }
    return false;
  }

  function crossingStops(c, L, base, look) {
    const arr = L.crossings;
    const fo = frontA[c];
    for (let q = 0; q < arr.length; q += 3) {
      const ci = arr[q];
      const cs = arr[q + 1];
      const u = arr[q + 2];
      const cr = crossings[ci];
      const dStop = base + cs - cr.width * 0.5 - CROSSING_GAP - fo;
      if (dStop < -0.3) {
        continue;
      }
      if (dStop > look) {
        return false;
      }
      const band = cr.priority === 'vehicle' ? 2.4 : 4.4;
      const wide = cr.priority === 'vehicle' ? band : 8;
      if (net.crossingOccupied(ci, u - band, u + band) || (dStop < 12 && net.crossingOccupied(ci, u - wide, u + wide))) {
        curWhy = 40;
        interact(dStop, 0, STOP_S0);
        return true;
      }
    }
    return false;
  }

  function slowRear(li, limit) {
    const arr = occ[li];
    let best = Infinity;
    if (arr) {
      for (let k = 0; k < arr.length; k++) {
        const o = arr[k];
        if (vA[o] >= 2.5) {
          continue;
        }
        const r = carSOn(o, li) - rearA[o];
        if (r < best) {
          best = r;
        }
      }
    }
    if (playerOn && playerSpeed < 2.5 && (playerLane === li || playerConn === li)) {
      const r = playerS - playerHalfLen;
      if (r < best) {
        best = r;
      }
    }
    return best < limit ? best : Infinity;
  }

  function playerBlockS(li, limit, hw) {
    const L = lanes[li];
    pointXZ(L, 0);
    const reach = limit + playerHalfLen + 8;
    if ((ptX.v - playerCx) * (ptX.v - playerCx) + (ptZ.v - playerCz) * (ptZ.v - playerCz) > reach * reach) {
      return Infinity;
    }
    const end = limit < L.length ? limit : L.length;
    for (let s = 0; s <= end; s += PLAYER_STEP) {
      pointXZ(L, s);
      const qx = ptX.v - playerCx;
      const qz = ptZ.v - playerCz;
      const lf = qx * playerFx + qz * playerFz;
      const lr = qx * playerRx + qz * playerRz;
      if (lf < playerHalfLen + 0.3 && lf > -playerHalfLen - 0.3 && lr < playerHalfWid + hw && lr > -playerHalfWid - hw) {
        return s;
      }
    }
    return Infinity;
  }

  function hardLine(O) {
    if (O.isConnector) {
      return Infinity;
    }
    if (O.control === 'signal') {
      const st = net.signalCode(O.id);
      if (st === SIGNAL_RED || st === SIGNAL_YELLOW) {
        return Math.max(0, O.stopS - O.stopBack);
      }
      return Infinity;
    }
    if (O.control === 'stop') {
      return Math.max(0, O.stopS - O.stopBack);
    }
    return Infinity;
  }

  function exitSpace(c, C, conn, depth) {
    const need = lenA[c] + BOX_MARGIN;
    let idx = -1;
    for (let q = 0; q < planN[c]; q++) {
      if (plan[c * PLAN + q] === conn) {
        idx = q;
        break;
      }
    }
    idx++;
    let li = idx > 0 && idx < planN[c] ? plan[c * PLAN + idx] : C.next[0];
    let room = 0;
    for (let step = 0; step < depth && li >= 0; step++) {
      const O = lanes[li];
      let block = slowRear(li, O.length + 0.01);
      if (playerOn && (playerSpeed < 2.5 || (playerAcc < -0.4 && playerSpeed * playerSpeed < -50 * playerAcc))) {
        const pb = playerBlockS(li, O.length, widA[c] * 0.5 + 0.3);
        if (pb < block) {
          block = pb;
        }
      }
      const line = hardLine(O);
      if (line < block) {
        block = line;
      }
      if (block < Infinity) {
        return room + block >= need;
      }
      const gated = !O.isConnector && (O.control !== 'none' || O.rule === 'right');
      const usable = gated && O.control !== 'signal' ? Math.max(0, O.stopS - O.stopBack) : O.length;
      if (room + usable >= need) {
        return true;
      }
      room += O.length;
      idx++;
      const nx = idx > 0 && idx < planN[c] ? plan[c * PLAN + idx] : O.next.length === 1 ? O.next[0] : -1;
      if (nx >= 0 && gated && lanes[nx].isConnector) {
        if (approachBlocked(c, nx)) {
          return false;
        }
        room = -lanes[nx].length;
      }
      li = nx;
    }
    return true;
  }

  function approachBlocked(c, conn) {
    const conf = net.conflictsOf(conn);
    for (let q = 0; q < conf.length; q += CONFLICT_STRIDE) {
      const type = conf[q + 1];
      if (type === CONFLICT_DIVERGE) {
        continue;
      }
      const b = conf[q];
      if (b === laneA[c] || inPlan(c, b)) {
        continue;
      }
      const clearS = type === CONFLICT_CROSS ? conf[q + 5] : conf[q + 3] + MERGE_CLEAR;
      const arr = occ[b];
      if (arr) {
        for (let m = 0; m < arr.length; m++) {
          const o = arr[m];
          if (o !== c && laneA[o] === b && sA[o] - rearA[o] < clearS) {
            return true;
          }
        }
      }
      if (conf[q + 4] === 1 && apprV[b] > 0.5 && apprDist[b] / apprV[b] < 4) {
        return true;
      }
    }
    return false;
  }

  function canPass(c, o, reach) {
    return stuckT[c] > JAM_WAIT && vA[o] < STILL_V && stuckT[o] > PASS_STILL && pathClear(c, o, reach);
  }

  function pathClear(c, o, dist) {
    const gxo = Math.sin(headA[o]);
    const gzo = -Math.cos(headA[o]);
    const so = (frontA[o] - rearA[o]) * 0.5;
    const bx = posX[o] + gxo * so;
    const bz = posZ[o] + gzo * so;
    const bhl = (frontA[o] + rearA[o]) * 0.5 + PASS_PAD;
    const bhw = widA[o] * 0.5 + PASS_PAD;
    const ahl = (frontA[c] + rearA[c]) * 0.5;
    const ahw = widA[c] * 0.5;
    const end = Math.min(dist, PASS_MAX);
    for (let d = 0; d <= end; d += PASS_STEP) {
      futureBox(c, d, fut1);
      if (satPen(fut1[0], fut1[1], fut1[2], fut1[3], ahl, ahw, bx, bz, gxo, gzo, bhl, bhw) > 0) {
        return false;
      }
    }
    return true;
  }

  function heldShort(o, sb) {
    return vA[o] < STILL_V && sA[o] + frontA[o] < sb - FREE_GAP;
  }

  function boxJunction(C) {
    if (C.junction < 0) {
      return false;
    }
    const J = junctions[C.junction];
    return J.degree >= 3 || J.signalId >= 0;
  }

  function sweepBlocked(c, d0, d1) {
    let n = 0;
    for (let d = d0; d <= d1 && n < SWEEP_MAX; d += SWEEP_STEP) {
      futureBox(c, d, fut1);
      sweepBox[n * 4] = fut1[0];
      sweepBox[n * 4 + 1] = fut1[1];
      sweepBox[n * 4 + 2] = fut1[2];
      sweepBox[n * 4 + 3] = fut1[3];
      n++;
    }
    const ahl = (frontA[c] + rearA[c]) * 0.5 + BODY_PAD;
    const ahw = widA[c] * 0.5 + BODY_PAD;
    const hx = Math.sin(headA[c]);
    const hz = -Math.cos(headA[c]);
    const sh = (frontA[c] - rearA[c]) * 0.5;
    const ax = posX[c] + hx * sh;
    const az = posZ[c] + hz * sh;
    const reach = d1 + lenA[c] + 8;
    const ix = Math.floor(posX[c] / GRID_CELL);
    const iz = Math.floor(posZ[c] / GRID_CELL);
    for (let gx = ix - 1; gx <= ix + 1; gx++) {
      for (let gz = iz - 1; gz <= iz + 1; gz++) {
        let o = gridHead[bucketOf(gx, gz)];
        while (o >= 0) {
          if (o !== c && vA[o] < STILL_V && laneA[o] !== laneA[c] && !inPlan(c, laneA[o]) && Math.abs(posY[o] - posY[c]) < 2.2) {
            const dx = posX[o] - posX[c];
            const dz = posZ[o] - posZ[c];
            if (dx * dx + dz * dz < reach * reach) {
              const gxo = Math.sin(headA[o]);
              const gzo = -Math.cos(headA[o]);
              const so = (frontA[o] - rearA[o]) * 0.5;
              const bx = posX[o] + gxo * so;
              const bz = posZ[o] + gzo * so;
              const bhl = (frontA[o] + rearA[o]) * 0.5 + BODY_PAD;
              const bhw = widA[o] * 0.5 + BODY_PAD;
              if (satPen(ax, az, hx, hz, ahl, ahw, bx, bz, gxo, gzo, bhl, bhw) <= 0) {
                for (let k = 0; k < n; k++) {
                  if (satPen(sweepBox[k * 4], sweepBox[k * 4 + 1], sweepBox[k * 4 + 2], sweepBox[k * 4 + 3], ahl, ahw, bx, bz, gxo, gzo, bhl, bhw) > 0) {
                    return true;
                  }
                }
              }
            }
          }
          o = gridNext[o];
        }
      }
    }
    return false;
  }

  function gateCheck(c, conn, dConn, recheck) {
    const C = lanes[conn];
    gateWho[c] = -1;
    if (boxJunction(C) && !exitSpace(c, C, conn, waitT[c] > BOX_PATIENCE ? 2 : PLAN)) {
      return 4;
    }
    if (time >= sweepT[c] || sweepConn[c] !== conn) {
      sweepT[c] = time + SWEEP_HOLD;
      sweepConn[c] = conn;
      sweepRes[c] = sweepBlocked(c, Math.max(0, dConn - 1), dConn + Math.min(frontA[c] + C.length + rearA[c], SWEEP_REACH)) ? 1 : 0;
    }
    if (sweepRes[c]) {
      return 4;
    }
    const conf = net.conflictsOf(conn);
    const vel = vA[c];
    let waiting = false;
    for (let q = 0; q < conf.length; q += CONFLICT_STRIDE) {
      const b = conf[q];
      const type = conf[q + 1];
      if (type === CONFLICT_DIVERGE || b === laneA[c] || inPlan(c, b)) {
        continue;
      }
      const sa = conf[q + 2];
      const sb = conf[q + 3];
      const iy = conf[q + 4] === 1;
      if (type === CONFLICT_CROSS || iy) {
        const arr = occ[b];
        const clearS = type === CONFLICT_CROSS ? conf[q + 5] : sb + MERGE_CLEAR;
        if (arr) {
          for (let k = 0; k < arr.length; k++) {
            const o = arr[k];
            if (laneA[o] === b && sA[o] - rearA[o] < clearS && !(type === CONFLICT_CROSS && (heldShort(o, sb) || (canPass(c, o, dConn + sa + lenA[c] + 4))))) {
              gateWho[c] = o;
              return 3;
            }
          }
        }
        if (playerOn && playerConn === b && playerS - playerHalfLen < clearS) {
          return 3;
        }
        if (type === CONFLICT_CROSS && (tailInZone(b, clearS, c, dConn + sa + lenA[c] + 4) || headInZone(b, sb, c, dConn + sa + lenA[c] + 4))) {
          return 3;
        }
      }
      if (!iy) {
        continue;
      }
      const inB = lanes[b].inLane;
      if (lanes[inB].control === 'signal' && net.signalCode(inB) === SIGNAL_RED && !apprCommit[b]) {
        continue;
      }
      if (apprV[b] > 0.5) {
        const eta = arrival(apprDist[b] + sb, apprV[b], Math.max(apprV[b], lanes[inB].limit));
        const reach = type === CONFLICT_CROSS ? conf[q + 6] : sa;
        let need = clearTime(dConn + reach + lenA[c] + 0.5, vel, c);
        if (type === CONFLICT_MERGE && apprV[b] > 5) {
          need += (apprV[b] - 5) * 0.2;
        }
        if (eta < need + (recheck ? 0.4 : marginA[c])) {
          return 1;
        }
      }
      if (!recheck && apprWait[b] !== -1 && apprWait[b] !== c) {
        waiting = true;
      }
    }
    if (waiting) {
      return C.junction >= 0 && tokenOwner[C.junction] === c ? 0 : 2;
    }
    return 0;
  }

  function holdGate(c, dLine, dt) {
    if (vA[c] < 0.3 && dLine < WAIT_AT_LINE) {
      waitT[c] += dt;
    }
    return true;
  }

  function mustStop(c, L, conn, dLine, dt) {
    const vel = vA[c];
    if (conn < 0) {
      return true;
    }
    const ctl = L.control;
    if (ctl === 'signal') {
      const st = net.signalCode(L.id);
      if (st === SIGNAL_RED) {
        if (yellowLane[c] !== L.id) {
          gateConn[c] = -1;
          return true;
        }
      } else if (st === SIGNAL_YELLOW && yellowLane[c] !== L.id) {
        const need = (vel * vel) / (2 * Math.max(dLine, 0.05));
        const tLine = dLine / Math.max(vel, 0.1);
        const limit = boldA[c] ? YELLOW_B_BOLD : YELLOW_B;
        if (dLine <= 0.15 || (need > limit && tLine < net.signalRemaining(L.id) - 0.1)) {
          yellowLane[c] = L.id;
        } else {
          gateConn[c] = -1;
          return true;
        }
      }
    } else if (ctl === 'stop' && stopDoneLane[c] !== L.id) {
      if (vel < 0.3 && dLine < 2.5) {
        stopTimer[c] += dt;
        if (stopTimer[c] > 0.8) {
          stopDoneLane[c] = L.id;
        }
      }
      if (stopDoneLane[c] !== L.id) {
        return true;
      }
    }
    if (yellowLane[c] === L.id) {
      return false;
    }
    const decide = Math.max(8, (vel * vel) / (2 * DECIDE_B) + 6);
    if (dLine > decide) {
      return false;
    }
    const recheck = gateConn[c] === conn && vel > 2;
    const res = gateCheck(c, conn, dLine + L.length - L.stopS, recheck);
    gateRes[c] = res;
    if (res === 0) {
      gateConn[c] = conn;
      waitT[c] = 0;
      return false;
    }
    const need = (vel * vel) / (2 * Math.max(dLine, 0.05));
    if (need > (res === 3 ? 8.5 : recheck ? 5 : 8.5)) {
      gateConn[c] = conn;
      return false;
    }
    if (res === 2 && waitT[c] > waitLimA[c]) {
      const j = lanes[conn].junction;
      if (j >= 0) {
        const owner = tokenOwner[j];
        if (owner < 0 || !active[owner] || time - tokenTime[j] > TOKEN_TIMEOUT || owner === c) {
          if (owner !== c) {
            stats.deadlocks++;
          }
          tokenOwner[j] = c;
          tokenTime[j] = time;
          gateConn[c] = conn;
          waitT[c] = 0;
          return false;
        }
      }
    }
    gateConn[c] = -1;
    return holdGate(c, dLine, dt);
  }

  function playerGuard(c) {
    const dx = playerCx - posX[c];
    const dz = playerCz - posZ[c];
    if (dx * dx + dz * dz > GUARD_REACH * GUARD_REACH) {
      return;
    }
    if (playerY === playerY && posY[c] === posY[c] && Math.abs(playerY - posY[c]) > 3) {
      return;
    }
    const h = headA[c];
    const fx = Math.sin(h);
    const fz = -Math.cos(h);
    const rx = Math.cos(h);
    const rz = Math.sin(h);
    const px = posX[c] + fx * frontA[c];
    const pz = posZ[c] + fz * frontA[c];
    const look = Math.min(18, 4 + vA[c] * 1.8);
    const lim = widA[c] * 0.5 + GUARD_SIDE;
    const back = -(frontA[c] + rearA[c]) * 0.5;
    let best = Infinity;
    for (let i = 0; i <= GUARD_SAMPLES + 4; i++) {
      let u;
      let w;
      if (i <= GUARD_SAMPLES) {
        u = -playerHalfLen + (2 * playerHalfLen * i) / GUARD_SAMPLES;
        w = playerHalfWid;
      } else {
        u = i - GUARD_SAMPLES <= 2 ? playerHalfLen : -playerHalfLen;
        w = (i - GUARD_SAMPLES) % 2 === 0 ? 0 : playerHalfWid * 0.5;
      }
      for (let side = -1; side <= 1; side += 2) {
        const qx = playerCx + playerFx * u + playerRx * w * side - px;
        const qz = playerCz + playerFz * u + playerRz * w * side - pz;
        const along = qx * fx + qz * fz;
        if (along < back || along > look) {
          continue;
        }
        const lat = qx * rx + qz * rz;
        if (lat > lim || lat < -lim) {
          continue;
        }
        if (along < best) {
          best = along;
        }
      }
    }
    if (best < Infinity) {
      const cosA = Math.cos(wrap(playerH - h));
      const along = playerSpeed * cosA;
      interact(best > 0.4 ? best - 0.4 : 0, along > 0 ? along : 0, 0.8);
    }
  }

  function playerObstacle(c, look) {
    const dx = playerCx - posX[c];
    const dz = playerCz - posZ[c];
    const reach = look + playerHalfLen + 6;
    if (dx * dx + dz * dz > reach * reach) {
      return;
    }
    const slow = playerSpeed < 3;
    const hw = widA[c] * 0.5 + (slow ? PLAYER_SIDE_SLOW : PLAYER_SIDE);
    let li = laneA[c];
    let sOn = sA[c] + frontA[c];
    let k = -1;
    const limit = Math.min(look, Math.sqrt(dx * dx + dz * dz) + playerHalfLen + 4);
    const lat = latA[c];
    for (let d = 0; d <= limit; d += PLAYER_STEP) {
      let L = lanes[li];
      while (sOn > L.length) {
        sOn -= L.length;
        k++;
        if (k >= planN[c]) {
          return;
        }
        li = plan[c * PLAN + k];
        L = lanes[li];
      }
      pointXZ(L, sOn);
      const off = (lcFrom[c] >= 0 && k < 0 ? lcOff[c] : 0) + lat;
      if (off !== 0) {
        ptX.v += Math.cos(ptH) * off;
        ptZ.v += Math.sin(ptH) * off;
      }
      const qx = ptX.v - playerCx;
      const qz = ptZ.v - playerCz;
      const lf = qx * playerFx + qz * playerFz;
      const lr = qx * playerRx + qz * playerRz;
      if (lf < playerHalfLen + 0.3 && lf > -playerHalfLen - 0.3 && lr < playerHalfWid + hw && lr > -playerHalfWid - hw) {
        const cosA = Math.sin(ptH) * playerFx - Math.cos(ptH) * playerFz;
        const along = playerSpeed * cosA;
        let gap = d - 0.5;
        if (cosA > 0.5) {
          gap = d - (lf + playerHalfLen + 0.3) / cosA;
        }
        interact(Math.max(0, gap), along > 0 ? along : 0, playerSpeed < 0.8 ? PLAYER_STOP_S0 : slow ? PLAYER_S0 : Math.max(curS0, PLAYER_S0 * 0.75));
        return;
      }
      if (playerInd < 0 && playerSpeed < 6 && lr > -playerHalfWid - hw - 3.4 && lr < 0 && lf < -1 && lf > -playerHalfLen - 18 && !boldA[c]) {
        if (d > 3 && lf > -playerHalfLen - 4) {
          interact(Math.max(0, d - 2), 0, IDM_S0);
          return;
        }
      }
      sOn += PLAYER_STEP;
    }
  }

  function transientObstacles(c, look) {
    if (transCount === 0) {
      return;
    }
    const hw = widA[c] * 0.5 + 0.3;
    let li = laneA[c];
    let sOn = sA[c] + frontA[c];
    let k = -1;
    const limit = Math.min(look, 60);
    for (let d = 0; d <= limit; d += PLAYER_STEP) {
      let L = lanes[li];
      while (sOn > L.length) {
        sOn -= L.length;
        k++;
        if (k >= planN[c]) {
          return;
        }
        li = plan[c * PLAN + k];
        L = lanes[li];
      }
      pointXZ(L, sOn);
      for (let t = 0; t < transCount; t++) {
        const ox = ptX.v - transX[t];
        const oz = ptZ.v - transZ[t];
        const r = transR[t] + hw;
        if (ox * ox + oz * oz < r * r) {
          interact(Math.max(0, d - 1), 0, STOP_S0 + 0.6);
          return;
        }
      }
      sOn += PLAYER_STEP;
    }
  }

  function bucketOf(ix, iz) {
    return ((ix * 73856093) ^ (iz * 19349663)) & (GRID_BUCKETS - 1);
  }

  function buildGrid() {
    gridHead.fill(-1);
    for (let c = 0; c < CAP; c++) {
      if (!active[c]) {
        continue;
      }
      const b = bucketOf(Math.floor(posX[c] / GRID_CELL), Math.floor(posZ[c] / GRID_CELL));
      gridNext[c] = gridHead[b];
      gridHead[b] = c;
    }
  }

  function corridorGap(c, o, look) {
    const h = headA[c];
    const fx = Math.sin(h);
    const fz = -Math.cos(h);
    const px = posX[c] + fx * frontA[c];
    const pz = posZ[c] + fz * frontA[c];
    const ho = headA[o];
    const ox = Math.sin(ho);
    const oz = -Math.cos(ho);
    const ro = widA[o] * 0.5;
    const dh = Math.abs(wrap(ho - h));
    const lim = widA[c] * 0.5 + ro + (dh > 2.6 ? 0.05 : 0.3);
    let best = Infinity;
    const ahead = vA[o] * 1.2;
    for (let k = 0; k < 6; k++) {
      const j = k % 3;
      const off = (j === 0 ? frontA[o] - ro : j === 1 ? (frontA[o] - rearA[o]) * 0.5 : ro - rearA[o]) + (k > 2 ? ahead : 0);
      if (k > 2 && ahead < 0.5) {
        break;
      }
      const qx = posX[o] + ox * off - px;
      const qz = posZ[o] + oz * off - pz;
      const along = qx * fx + qz * fz;
      if (along < -1.2 || along > look) {
        continue;
      }
      const lat = qx * Math.cos(h) + qz * Math.sin(h);
      if (lat > lim || lat < -lim) {
        continue;
      }
      const g = along - ro;
      if (g < best) {
        best = g;
      }
    }
    return best;
  }

  function futureBox(c, d, out) {
    posePoint(c, afA[c] + d);
    const fx = ptX.v;
    const fz = ptZ.v;
    posePoint(c, -arA[c] + d);
    const rx = ptX.v;
    const rz = ptZ.v;
    let h = Math.atan2(fx - rx, -(fz - rz));
    if (!Number.isFinite(h) || (fx - rx) * (fx - rx) + (fz - rz) * (fz - rz) < 0.01) {
      h = headA[c];
    }
    const t = arA[c] / (afA[c] + arA[c]);
    const off = lcOff[c] + latA[c];
    const hx = Math.sin(h);
    const hz = -Math.cos(h);
    const shift = (frontA[c] - rearA[c]) * 0.5;
    out[0] = rx + (fx - rx) * t + Math.cos(h) * off + hx * shift;
    out[1] = rz + (fz - rz) * t + Math.sin(h) * off + hz * shift;
    out[2] = hx;
    out[3] = hz;
  }

  function bodyGuard(c) {
    const v = vA[c];
    const d1 = 0.4 + v * 0.35;
    const d2 = 1.2 + v * 0.9;
    const reach = lenA[c] + d2 + 6;
    const ix = Math.floor(posX[c] / GRID_CELL);
    const iz = Math.floor(posZ[c] / GRID_CELL);
    const ahl = (frontA[c] + rearA[c]) * 0.5 + BODY_PAD;
    const ahw = widA[c] * 0.5 + BODY_PAD;
    const hx = Math.sin(headA[c]);
    const hz = -Math.cos(headA[c]);
    const shift = (frontA[c] - rearA[c]) * 0.5;
    const ax = posX[c] + hx * shift;
    const az = posZ[c] + hz * shift;
    let ready = false;
    for (let gx = ix - 1; gx <= ix + 1; gx++) {
      for (let gz = iz - 1; gz <= iz + 1; gz++) {
        let o = gridHead[bucketOf(gx, gz)];
        while (o >= 0) {
          if (o !== c && Math.abs(posY[o] - posY[c]) < 2.2) {
            const dx = posX[o] - posX[c];
            const dz = posZ[o] - posZ[c];
            const along = vA[o] * Math.cos(wrap(headA[o] - headA[c]));
            if (dx * dx + dz * dz < reach * reach) {
              if (!ready) {
                futureBox(c, d1, fut1);
                futureBox(c, d2, fut2);
                ready = true;
              }
              const gxo = Math.sin(headA[o]);
              const gzo = -Math.cos(headA[o]);
              const so = (frontA[o] - rearA[o]) * 0.5;
              const bx = posX[o] + gxo * so;
              const bz = posZ[o] + gzo * so;
              const bhl = (frontA[o] + rearA[o]) * 0.5 + BODY_PAD;
              const bhw = widA[o] * 0.5 + BODY_PAD;
              const p0 = satPen(ax, az, hx, hz, ahl, ahw, bx, bz, gxo, gzo, bhl, bhw);
              const tau = 1 / (v > 0.5 ? v : 0.5);
              const vo = vA[o];
              if (vo > 0.05) {
                futureBox(o, vo * d1 * tau, fut3);
              } else {
                fut3[0] = bx;
                fut3[1] = bz;
                fut3[2] = gxo;
                fut3[3] = gzo;
              }
              const p1 = satPen(fut1[0], fut1[1], fut1[2], fut1[3], ahl, ahw, fut3[0], fut3[1], fut3[2], fut3[3], bhl, bhw);
              curWho = o;
              if (vo < STILL_V && ((whoA[o] === c && (whyA[o] === 24 || whyA[o] === 26)) || (whyA[o] === 32 && gateWho[o] === c)) && p1 < CYCLE_PEN) {
                o = gridNext[o];
                continue;
              }
              if (p1 > p0 + 0.005 && p1 > 0.01) {
                interact(0, along > 0 ? along : 0, 0.2);
              } else {
                if (vo > 0.05) {
                  futureBox(o, vo * d2 * tau, fut3);
                }
                const p2 = satPen(fut2[0], fut2[1], fut2[2], fut2[3], ahl, ahw, fut3[0], fut3[1], fut3[2], fut3[3], bhl, bhw);
                if (p2 > p0 + 0.005 && p2 > 0.01) {
                  interact(d1, along > 0 ? along : 0, 0.2);
                }
              }
            }
          }
          o = gridNext[o];
        }
      }
    }
  }

  function crossGuard(c) {
    const v = vA[c];
    const cConn = lanes[laneA[c]].isConnector;
    const look = Math.min(14, 4 + v * 1.6);
    const h = headA[c];
    const ix = Math.floor(posX[c] / GRID_CELL);
    const iz = Math.floor(posZ[c] / GRID_CELL);
    for (let gx = ix - 1; gx <= ix + 1; gx++) {
      for (let gz = iz - 1; gz <= iz + 1; gz++) {
        let o = gridHead[bucketOf(gx, gz)];
        while (o >= 0) {
          if (o !== c && Math.abs(wrap(headA[o] - h)) > GUARD_DH && Math.abs(posY[o] - posY[c]) < 3 && !(cConn && vA[o] < 0.3 && !lanes[laneA[o]].isConnector)) {
            const g = corridorGap(c, o, look);
            if (g < Infinity) {
              const back = corridorGap(o, c, Math.min(14, 4 + vA[o] * 1.6));
              if (!(back < Infinity) || g > back || (g === back && c > o)) {
                const along = vA[o] * Math.cos(wrap(headA[o] - h));
                curWho = o;
                interact(g > 0.3 ? g - 0.3 : 0, along > 0 ? along : 0, 0.6);
              }
            }
          }
          o = gridNext[o];
        }
      }
    }
  }

  function busStop(c, L, base, dt) {
    const list = stopIndex.get(L.id);
    if (!list || (L.siblings && L.siblings.length > 1 && L.index !== 0)) {
      return false;
    }
    const fo = frontA[c];
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const d = base + s - fo;
      if (d < -1.5) {
        continue;
      }
      if (d > STOP_LOOK) {
        return false;
      }
      if (doneLaneA[c] === L.id && Math.abs(doneSA[c] - s) < 1) {
        continue;
      }
      if (stopLaneA[c] !== L.id || Math.abs(stopSA[c] - s) > 1) {
        const vel = vA[c];
        const need = (vel * vel) / (2 * Math.max(d, 0.1));
        let skip = need > 2.6;
        if (!skip && playerOn) {
          pointXZ(L, s);
          const px = ptX.v - playerX;
          const pz = ptZ.v - playerZ;
          skip = px * px + pz * pz < STOP_PLAYER_CLEAR * STOP_PLAYER_CLEAR;
        }
        if (skip) {
          doneLaneA[c] = L.id;
          doneSA[c] = s;
          continue;
        }
        stopLaneA[c] = L.id;
        stopSA[c] = s;
        dwellA[c] = 0;
      }
      if (d < 1.6 && vA[c] < 0.3) {
        dwellA[c] += dt;
        if (dwellA[c] > 8 + ((c * 37) % 13)) {
          doneLaneA[c] = L.id;
          doneSA[c] = s;
          stopLaneA[c] = -1;
          dwellA[c] = 0;
          pullA[c] = PULL_OUT;
          stats.busDwells++;
          return false;
        }
      }
      interact(d > 0 ? d : 0, 0, STOP_S0);
      return true;
    }
    return false;
  }

  function computeAccel(c, dt) {
    const L0 = lanes[laneA[c]];
    const vel = vA[c];
    const fo = frontA[c];
    curVel = vel;
    curT = TA[c];
    curA = boldA[c] ? Math.max(1.8, aA[c]) : aA[c];
    curS0 = s0A[c];
    inter = 1;
    whyBest = 0;
    whoBest = -1;
    curWho = -1;
    let v0 = L0.limit * v0fA[c];
    const look = Math.min(LOOK_MAX, Math.max(LOOK_MIN, (vel * vel) / (2 * COMFORT_B) + 30));
    let base = -sA[c];
    let li = laneA[c];
    let k = -1;
    if (lcFrom[c] >= 0) {
      const old = lanes[lcFrom[c]];
      const mine = (sA[c] * old.length) / (L0.length || 1);
      leaderOn(c, lcFrom[c], -mine, mine);
      if (whyBest === 10) {
        whyBest = 11;
      }
    }
    for (;;) {
      const L = lanes[li];
      const cur = k < 0;
      if (!cur) {
        v0 = capSpeed(v0, L.limit * v0fA[c], base - fo);
      }
      const caps = L.vcap;
      if (caps) {
        const sArr = L.s;
        for (let i = 0; i < caps.length; i++) {
          const d = base + sArr[i] - fo;
          if (d < -wbA[c]) {
            continue;
          }
          if (d > look) {
            break;
          }
          const cap = caps[i] * v0fA[c];
          if (cap < v0) {
            v0 = capSpeed(v0, cap, d);
          }
        }
      }
      let blocked = leaderOn(c, li, base, cur ? sA[c] : NaN);
      if (L.isConnector && connectorConflicts(c, L, base, cur)) {
        blocked = true;
      }
      if (L.crossings && crossingStops(c, L, base, look)) {
        blocked = true;
      }
      if (foreignStops(c, L, base, look)) {
        blocked = true;
      }
      curWhy = 50;
      if ((clsA[c] === 4 || clsA[c] === 5) && k < 1 && busStop(c, L, base, dt)) {
        blocked = true;
      }
      if (!L.isConnector && (L.control !== 'none' || L.rule === 'right')) {
        const dLine = base + L.stopS - fo - L.stopBack;
        if (dLine > -0.6 && dLine < look) {
          const conn = k + 1 < planN[c] ? plan[c * PLAN + k + 1] : -1;
          if (mustStop(c, L, conn, dLine, dt)) {
            curWhy = L.control === 'signal' && net.signalCode(L.id) === SIGNAL_RED ? 31 : L.control === 'signal' && net.signalCode(L.id) === SIGNAL_YELLOW ? 33 : 32;
            interact(dLine, 0, STOP_S0);
            blocked = true;
          } else if (L.stopBack > 0 && dLine < 0.8) {
            yellowLane[c] = L.id;
            stopDoneLane[c] = L.id;
          }
        }
      }
      if (blocked && base + L.length - fo > 12) {
        break;
      }
      base += L.length;
      if (base - fo > look) {
        break;
      }
      k++;
      if (k >= planN[c] && planN[c] < PLAN) {
        refillPlan(c);
      }
      if (k >= planN[c]) {
        curWhy = 90;
        interact(base - fo - 0.5, 0, STOP_S0);
        break;
      }
      li = plan[c * PLAN + k];
    }
    if (playerOn) {
      curWhy = 60;
      playerObstacle(c, look);
      curWhy = 61;
      playerGuard(c);
    }
    curWhy = 70;
    crossGuard(c);
    curWhy = 71;
    bodyGuard(c);
    curWhy = 80;
    transientObstacles(c, look);
    whyA[c] = inter < 0.999 ? whyBest : 0;
    whoA[c] = inter < 0.999 ? whoBest : -1;
    const ratio = vel / Math.max(v0, 0.1);
    let free = 1 - ratio * ratio * ratio * ratio;
    if (free < -1.6) {
      free = -1.6;
    }
    let a = curA * Math.min(free, inter);
    if (a < -9) {
      a = -9;
    }
    accA[c] = a;
  }

  function refillPlan(c) {
    let last = planN[c] > 0 ? plan[c * PLAN + planN[c] - 1] : laneA[c];
    let dist = 0;
    for (let k = 0; k < planN[c]; k++) {
      dist += lanes[plan[c * PLAN + k]].length;
    }
    while (planN[c] < PLAN) {
      const next = lanes[last].next;
      let choice = -1;
      if (next.length === 1) {
        choice = lanes[next[0]].main || !lanes[last].main ? next[0] : -1;
      } else if (next.length > 1) {
        let total = 0;
        for (let i = 0; i < next.length; i++) {
          const n = lanes[next[i]];
          if (n.main) {
            total += n.weight > 0 ? n.weight : 0.01;
          }
        }
        if (total > 0) {
          let t = rng() * total;
          for (let i = 0; i < next.length; i++) {
            const n = lanes[next[i]];
            if (!n.main) {
              continue;
            }
            t -= n.weight > 0 ? n.weight : 0.01;
            if (t <= 0) {
              choice = next[i];
              break;
            }
          }
          if (choice < 0) {
            for (let i = next.length - 1; i >= 0; i--) {
              if (lanes[next[i]].main) {
                choice = next[i];
                break;
              }
            }
          }
        } else if (!lanes[last].main) {
          choice = next[Math.floor(rng() * next.length) % next.length];
        }
      }
      if (choice < 0) {
        break;
      }
      plan[c * PLAN + planN[c]] = choice;
      planN[c]++;
      last = choice;
      dist += lanes[choice].length;
      if (planN[c] >= 4 && dist > 160) {
        break;
      }
    }
  }

  function shiftPlan(c) {
    const base = c * PLAN;
    for (let k = 1; k < planN[c]; k++) {
      plan[base + k - 1] = plan[base + k];
    }
    planN[c]--;
  }

  function touchAppr(li) {
    if (!apprMark[li]) {
      apprMark[li] = 1;
      apprList[apprCount++] = li;
    }
  }

  function registerApproach(li, who, d, vel, dLine, committed) {
    if (committed) {
      touchAppr(li);
      apprCommit[li] = 1;
    }
    if (vel >= 0.5) {
      if (apprV[li] < 0.5 || d / vel < apprDist[li] / apprV[li]) {
        touchAppr(li);
        apprDist[li] = d;
        apprV[li] = vel;
      }
    } else if (dLine < WAIT_AT_LINE && apprWait[li] === -1) {
      touchAppr(li);
      apprWait[li] = who;
    }
  }

  function registerApproaches() {
    for (let i = 0; i < apprCount; i++) {
      const li = apprList[i];
      apprMark[li] = 0;
      apprV[li] = 0;
      apprDist[li] = Infinity;
      apprWait[li] = -1;
      apprCommit[li] = 0;
    }
    apprCount = 0;
    for (let c = 0; c < CAP; c++) {
      if (!active[c]) {
        continue;
      }
      const L = lanes[laneA[c]];
      let d = L.length - sA[c] - frontA[c];
      const vel = vA[c];
      for (let k = 0; k < planN[c]; k++) {
        const li = plan[c * PLAN + k];
        const Lk = lanes[li];
        if (Lk.isConnector) {
          const Lp = k === 1 && L.isConnector ? lanes[plan[c * PLAN]] : null;
          const dLine = k === 0 && !L.isConnector ? L.stopS - sA[c] - frontA[c] : Lp && Lp.internal ? L.length - sA[c] - frontA[c] + Lp.stopS - Lp.stopBack : Infinity;
          const committed = k === 0 && (yellowLane[c] === L.id || dLine < 0 || (dLine < 40 && (vel * vel) / (2 * Math.max(dLine, 0.1)) > 4.5));
          registerApproach(li, c, d, vel, dLine, committed);
        }
        d += Lk.length;
        if (d > APPROACH_RANGE) {
          break;
        }
      }
    }
    if (playerOn && playerLane >= 0 && playerConn < 0) {
      const P = lanes[playerLane];
      const d = P.length - playerS - playerHalfLen;
      if (d < APPROACH_RANGE) {
        const dLine = P.stopS - playerS - playerHalfLen;
        for (let i = 0; i < P.next.length; i++) {
          const cid = P.next[i];
          const turn = lanes[cid].turn;
          if (playerInd < 0 && turn === 'right') {
            continue;
          }
          if (playerInd > 0 && turn === 'left') {
            continue;
          }
          const committed = dLine < 0 || (dLine < 40 && (playerSpeed * playerSpeed) / (2 * Math.max(dLine, 0.1)) > 3);
          registerApproach(cid, -2, Math.max(0, d), playerSpeed, dLine, committed);
        }
      }
    }
  }

  function inPlan(c, li) {
    if (li < 0) {
      return false;
    }
    for (let k = 0; k < planN[c]; k++) {
      if (plan[c * PLAN + k] === li) {
        return true;
      }
    }
    return false;
  }

  function enterLane(c, next) {
    const old = laneA[c];
    const Lold = lanes[old];
    occRemove(old, c);
    if (lcFrom[c] >= 0) {
      occRemove(lcFrom[c], c);
      lcFrom[c] = -1;
    }
    if (Lold.isConnector && Lold.junction >= 0 && tokenOwner[Lold.junction] === c) {
      tokenOwner[Lold.junction] = -1;
    }
    prevLane[c] = old;
    laneA[c] = next;
    occAdd(next, c);
    enterT[c] = time;
    const Ln = lanes[next];
    if (!Ln.y) {
      net.laneY(Ln);
    }
    if (!Ln.isConnector) {
      if (yellowLane[c] !== next && !inPlan(c, yellowLane[c])) {
        yellowLane[c] = -1;
      }
      if (stopDoneLane[c] !== next && !inPlan(c, stopDoneLane[c])) {
        stopDoneLane[c] = -1;
        stopTimer[c] = 0;
      }
      if (gateConn[c] >= 0 && lanes[gateConn[c]].inLane !== next) {
        gateConn[c] = -1;
        waitT[c] = 0;
      }
      if ((Ln.control !== 'none' || Ln.rule === 'right') && sA[c] + frontA[c] >= Ln.stopS) {
        lineCrossPending = c;
      }
    }
  }

  function onLineCross(c, L) {
    const conn = planN[c] > 0 ? plan[c * PLAN] : -1;
    if (L.control === 'signal' && net.signalCode(L.id) === SIGNAL_RED && yellowLane[c] !== L.id) {
      stats.redViolations++;
      stats.lastViolation = L.id;
    }
    if (L.control === 'stop' && stopDoneLane[c] !== L.id) {
      stats.stopViolations++;
    }
    if (conn < 0 || !lanes[conn].isConnector) {
      return;
    }
    const conf = net.conflictsOf(conn);
    if (conf.length === 0) {
      return;
    }
    stats.gatedEntries++;
    const vel = Math.max(vA[c], 0.5);
    for (let q = 0; q < conf.length; q += CONFLICT_STRIDE) {
      if (conf[q + 1] === CONFLICT_DIVERGE || conf[q + 4] !== 1) {
        continue;
      }
      const b = conf[q];
      const inB = lanes[b].inLane;
      if (lanes[inB].control === 'signal' && net.signalCode(inB) === SIGNAL_RED && !apprCommit[b]) {
        continue;
      }
      if (apprV[b] > 2) {
        const eta = (apprDist[b] + conf[q + 3]) / apprV[b];
        const mine = ((conf[q + 1] === CONFLICT_CROSS ? conf[q + 6] : conf[q + 2]) + L.length - L.stopS + lenA[c]) / vel;
        if (eta < mine * 0.6 && tokenOwner[lanes[conn].junction] !== c) {
          stats.giveWayViolations++;
          return;
        }
      }
    }
  }

  function integrate(c, h) {
    const a = accA[c];
    let vel = vA[c];
    let ds;
    const nv = vel + a * h;
    if (nv < 0) {
      ds = a < 0 ? (-vel * vel) / (2 * a) : 0;
      vel = 0;
    } else {
      ds = (vel + nv) * 0.5 * h;
      vel = nv;
    }
    vA[c] = vel;
    let L = lanes[laneA[c]];
    const before = sA[c] + frontA[c];
    sA[c] += ds;
    if (!L.isConnector && (L.control !== 'none' || L.rule === 'right') && before < L.stopS && sA[c] + frontA[c] >= L.stopS) {
      onLineCross(c, L);
    }
    while (sA[c] > L.length) {
      if (planN[c] === 0) {
        refillPlan(c);
        if (planN[c] === 0) {
          sA[c] = L.length;
          vA[c] = 0;
          return;
        }
      }
      sA[c] -= L.length;
      const next = plan[c * PLAN];
      shiftPlan(c);
      lineCrossPending = -1;
      enterLane(c, next);
      L = lanes[next];
      if (lineCrossPending === c) {
        if (planN[c] < 3) {
          refillPlan(c);
        }
        onLineCross(c, L);
      }
      if (planN[c] < 3) {
        refillPlan(c);
      }
    }
    if (vel < 0.2) {
      stuckT[c] += h;
    } else {
      stuckT[c] = 0;
    }
    if (lcFrom[c] >= 0 || lcOff[c] !== 0) {
      const off = lcOff[c];
      const stepOff = LC_RATE * h;
      lcOff[c] = Math.abs(off) <= stepOff ? 0 : off - Math.sign(off) * stepOff;
      if (lcFrom[c] >= 0 && Math.abs(lcOff[c]) < LC_DONE) {
        occRemove(lcFrom[c], c);
        lcFrom[c] = -1;
      }
    }
    if (lcCool[c] > 0) {
      lcCool[c] -= h;
    }
  }

  function scanFollower(li, base) {
    const arr = occ[li];
    if (!arr) {
      return;
    }
    for (let q = 0; q < arr.length; q++) {
      const o = arr[q];
      if (laneA[o] === li && base + sA[o] > lcFolS) {
        lcFolS = base + sA[o];
        lcFol = o;
      }
    }
  }

  function considerLaneChange(c) {
    if (lcFrom[c] >= 0 || lcCool[c] > 0) {
      return;
    }
    const L = lanes[laneA[c]];
    if (L.isConnector || !L.siblings || L.siblings.length < 2) {
      return;
    }
    const s = sA[c];
    if (s < 6 || L.length - s < 32) {
      return;
    }
    const vel = vA[c];
    const aCur = accA[c];
    const v0 = L.limit * v0fA[c];
    const cls = clsA[c];
    const keepRight = cls >= 3 && cls <= 5 && L.index > 0 && pullA[c] <= 0;
    if (!keepRight && !(aCur < 0.3 && vel < v0 * 0.75)) {
      return;
    }
    const a = boldA[c] ? Math.max(1.8, aA[c]) : aA[c];
    for (let side = 0; side < 2; side++) {
      const dir = keepRight ? (side === 0 ? -1 : 1) : (side === 0) === ((c & 1) === 0) ? 1 : -1;
      if (keepRight && dir > 0 && !(aCur < 0.3 && vel < v0 * 0.45)) {
        continue;
      }
      const ti = L.index + dir;
      if (ti < 0 || ti >= L.siblings.length) {
        continue;
      }
      const T = lanes[L.siblings[ti]];
      if (!T.main || T.length < 10) {
        continue;
      }
      const sT = (s * T.length) / L.length;
      let lead = -1;
      let leadS = Infinity;
      let fol = -1;
      let folS = -Infinity;
      const arr = occ[T.id];
      if (arr) {
        for (let q = 0; q < arr.length; q++) {
          const o = arr[q];
          const so = carSOn(o, T.id);
          if (so >= sT && so < leadS) {
            lead = o;
            leadS = so;
          }
          if (so < sT && so > folS) {
            fol = o;
            folS = so;
          }
        }
      }
      if (fol < 0) {
        lcFol = -1;
        lcFolS = -Infinity;
        for (let i = 0; i < T.prev.length; i++) {
          const p1 = T.prev[i];
          const P1 = lanes[p1];
          scanFollower(p1, -P1.length);
          for (let j = 0; j < P1.prev.length; j++) {
            const p2 = P1.prev[j];
            scanFollower(p2, -P1.length - lanes[p2].length);
          }
        }
        fol = lcFol;
        folS = lcFolS;
      }
      const gapF = lead >= 0 ? leadS - rearA[lead] - sT - frontA[c] : Infinity;
      const gapB = fol >= 0 ? sT - rearA[c] - folS - frontA[fol] : Infinity;
      if (gapF < 5 + vel * 0.8 || gapB < 4 + (fol >= 0 ? vA[fol] * 1.0 : 0)) {
        continue;
      }
      if (fol >= 0 && idmAccel(vA[fol], vel, gapB, lanes[laneA[fol]].limit * v0fA[fol], TA[fol], aA[fol]) < -2.2) {
        continue;
      }
      if (playerOn && playerLane === T.id && playerS > sT - 20 && playerS < sT + 40) {
        continue;
      }
      if (playerOn && playerSpeed < 3 && (posX[c] - playerX) ** 2 + (posZ[c] - playerZ) ** 2 < (playerHalfLen + 28) ** 2 && (playerInd < 0 || stuckT[c] < PASS_WAIT || playerLane === T.id)) {
        continue;
      }
      const aNew = lead >= 0 ? idmAccel(vel, vA[lead], gapF, v0, TA[c], a) : a * (1 - Math.pow(vel / Math.max(v0 * wxSpeed, 0.1), 4));
      if (aNew - aCur < (keepRight && dir < 0 ? -0.3 : 0.6)) {
        continue;
      }
      lcFrom[c] = L.id;
      lcOff[c] = L.offset - T.offset;
      laneA[c] = T.id;
      sA[c] = sT;
      occAdd(T.id, c);
      if (!T.y) {
        net.laneY(T);
      }
      planN[c] = 0;
      refillPlan(c);
      gateConn[c] = -1;
      lcCool[c] = 5;
      lcDir[c] = dir > 0 ? -1 : 1;
      lcTimer[c] = 3;
      stats.laneChanges++;
      return;
    }
  }

  function refreshWeights() {
    const hours = world.clock && typeof world.clock.hours === 'number' ? world.clock.hours : 13;
    const hk = Math.floor(hours * 4);
    if (hk === weightHour) {
      return;
    }
    weightHour = hk;
    const late = hours >= 23 || hours < 6;
    const evening = hours >= 17.5 && hours < 23;
    const lunch = hours >= 11.5 && hours < 14.5;
    const work = hours >= 7 && hours < 18;
    for (let i = 0; i < kinds.length; i++) {
      const cls = CLS_ID[kinds[i].cls] ?? 0;
      let w = kinds[i].weight;
      if (cls === 6) {
        w *= evening ? 2.4 : lunch ? 1.6 : late ? 0.7 : 1;
      } else if (cls === 4 || cls === 5) {
        w *= late ? 0.12 : 1;
      } else if (cls === 3) {
        w *= work ? 1.2 : late ? 0.5 : 0.7;
      } else if (cls === 2) {
        w *= work ? 1.15 : 0.6;
      } else if (cls === 1) {
        w *= late || evening ? 1.6 : 1;
      }
      kindWeights[i] = w;
    }
  }

  function kindPick() {
    refreshWeights();
    let total = 0;
    for (const w of kindWeights) {
      total += w;
    }
    let t = rng() * total;
    for (let i = 0; i < kindWeights.length; i++) {
      t -= kindWeights[i];
      if (t <= 0) {
        return i;
      }
    }
    return kindWeights.length - 1;
  }

  function visibleAt(x, y, z, r) {
    if (!haveFrustum) {
      return false;
    }
    sphere.center.set(x, y, z);
    sphere.radius = r;
    return frustum.intersectsSphere(sphere);
  }

  function carsBehind(L, dist, limit, depth) {
    if (dist >= limit || depth <= 0) {
      return false;
    }
    for (let i = 0; i < L.prev.length; i++) {
      const P = lanes[L.prev[i]];
      const arr = occ[P.id];
      if (arr) {
        for (let q = 0; q < arr.length; q++) {
          if (dist + P.length - carSOn(arr[q], P.id) < limit) {
            return true;
          }
        }
      }
      if (carsBehind(P, dist + P.length, limit, depth - 1)) {
        return true;
      }
    }
    return false;
  }

  function carsAhead(L, dist, limit, depth) {
    if (dist >= limit || depth <= 0) {
      return false;
    }
    for (let i = 0; i < L.next.length; i++) {
      const N = lanes[L.next[i]];
      const arr = occ[N.id];
      if (arr) {
        for (let q = 0; q < arr.length; q++) {
          if (dist + carSOn(arr[q], N.id) < limit) {
            return true;
          }
        }
      }
      if (carsAhead(N, dist + N.length, limit, depth - 1)) {
        return true;
      }
    }
    return false;
  }

  function trySpawn(initial) {
    if (freeCount === 0) {
      return false;
    }
    const angle = rng() * Math.PI * 2;
    const r = SPAWN_MIN + (SPAWN_MAX - SPAWN_MIN) * Math.pow(rng(), 1.6);
    const x = refX + Math.cos(angle) * r;
    const z = refZ + Math.sin(angle) * r;
    const cell = spawnCells.get(Math.floor(x / SPAWN_CELL) * 100000 + Math.floor(z / SPAWN_CELL));
    if (!cell) {
      return false;
    }
    const pick = rng() * cell.total;
    let idx = 0;
    while (idx < cell.ids.length - 1 && cell.cum[idx] < pick) {
      idx++;
    }
    const li = cell.ids[idx];
    const L = lanes[li];
    const margin = Math.min(10, L.length * 0.3);
    const controlled = L.control !== 'none' || L.rule === 'right' || L.next.length > 1;
    const sMax = controlled ? Math.min(L.length - margin, L.stopS - 35) : L.length - margin;
    if (sMax <= margin) {
      return false;
    }
    const s = margin + rng() * (sMax - margin);
    pointXZ(L, s);
    const dx = ptX.v - refX;
    const dz = ptZ.v - refZ;
    const d2 = dx * dx + dz * dz;
    if (d2 < SPAWN_MIN * SPAWN_MIN || d2 > SPAWN_MAX * SPAWN_MAX) {
      return false;
    }
    if (!L.y) {
      net.laneY(L);
    }
    pointXZ(L, s);
    if (!initial && visibleAt(ptX.v, ptY, ptZ.v, 4)) {
      return false;
    }
    const arr = occ[li];
    let leadGap = Infinity;
    let leadV = 0;
    if (arr) {
      for (let q = 0; q < arr.length; q++) {
        const o = arr[q];
        const so = carSOn(o, li);
        if (Math.abs(so - s) < SPAWN_CLEAR) {
          return false;
        }
        if (so > s && so - s < leadGap) {
          leadGap = so - s;
          leadV = vA[o];
        }
      }
    }
    if (carsBehind(L, s, SPAWN_BACK, 3) || carsAhead(L, L.length - s, SPAWN_CLEAR, 2)) {
      return false;
    }
    const kind = kindPick();
    const cls = render[kind].cls;
    if ((cls === 3 || cls === 4) && L.siblings && L.siblings.length > 2 && L.index === L.siblings.length - 1) {
      return false;
    }
    const c = freeList[--freeCount];
    const P = CLS_PARAMS[cls];
    const dims = kinds[kind].dims;
    active[c] = 1;
    activeCount++;
    kindA[c] = kind;
    clsA[c] = cls;
    aA[c] = P.a * (0.92 + rng() * 0.16);
    s0A[c] = P.s0;
    varA[c] = Math.floor(rng() * 8);
    latA[c] = 0;
    leanA[c] = 0;
    stopLaneA[c] = -1;
    doneLaneA[c] = -1;
    dwellA[c] = 0;
    pullA[c] = 0;
    lenA[c] = dims.length;
    widA[c] = dims.width;
    frontA[c] = dims.front;
    rearA[c] = dims.rear;
    wbA[c] = dims.wheelbase;
    afA[c] = dims.axleF > 0.3 ? dims.axleF : dims.wheelbase * 0.5;
    arA[c] = dims.axleR > 0.3 ? dims.axleR : dims.wheelbase * 0.5;
    wrA[c] = dims.wheelR;
    boldA[c] = rng() < P.bold ? 1 : 0;
    v0fA[c] = P.v0 + rng() * (P.v1 - P.v0);
    TA[c] = boldA[c] ? Math.max(0.9, P.t0 - 0.25) + rng() * 0.2 : P.t0 + rng() * (P.t1 - P.t0);
    marginA[c] = boldA[c] ? 0.9 : 1.5 + rng() * 0.5;
    waitLimA[c] = 5 + rng() * 3;
    laneA[c] = li;
    sA[c] = s;
    lastS[c] = s;
    planN[c] = 0;
    prevLane[c] = L.prev.length ? L.prev[0] : -1;
    enterT[c] = time - 1;
    gateConn[c] = -1;
    yellowLane[c] = -1;
    stopDoneLane[c] = -1;
    stopTimer[c] = 0;
    waitT[c] = 0;
    stuckT[c] = 0;
    lcFrom[c] = -1;
    lcOff[c] = 0;
    lcCool[c] = 2;
    lcTimer[c] = 0;
    accA[c] = 0;
    spinA[c] = rng() * 6;
    steerA[c] = 0;
    tmpColor.setHex(pickWeighted(kindPalette[kind], rng()));
    colR[c] = tmpColor.r;
    colG[c] = tmpColor.g;
    colB[c] = tmpColor.b;
    refillPlan(c);
    if (planN[c] === 0) {
      active[c] = 0;
      activeCount--;
      freeList[freeCount++] = c;
      return false;
    }
    let v = L.limit * v0fA[c] * 0.8;
    if (leadGap < Infinity) {
      v = Math.min(v, leadV + Math.sqrt(2 * 2 * Math.max(0, leadGap - 8)));
    }
    if (L.control === 'signal' && net.signalCode(li) !== 0) {
      v = Math.min(v, Math.sqrt(2 * 2 * Math.max(0, L.stopS - s - 8)));
    }
    vA[c] = Math.max(0, v);
    occAdd(li, c);
    headA[c] = ptH;
    posX[c] = ptX.v;
    posZ[c] = ptZ.v;
    posY[c] = ptY;
    stats.spawned++;
    return true;
  }

  function despawn(c) {
    occRemove(laneA[c], c);
    if (lcFrom[c] >= 0) {
      occRemove(lcFrom[c], c);
      lcFrom[c] = -1;
    }
    const L = lanes[laneA[c]];
    if (L.junction >= 0 && tokenOwner[L.junction] === c) {
      tokenOwner[L.junction] = -1;
    }
    active[c] = 0;
    activeCount--;
    laneA[c] = -1;
    freeList[freeCount++] = c;
    stats.despawned++;
  }

  function clearAll() {
    for (let c = 0; c < CAP; c++) {
      if (active[c]) {
        despawn(c);
      }
    }
  }

  function targetCount() {
    if (absoluteTarget >= 0) {
      return Math.min(MAX_CARS, absoluteTarget);
    }
    const hours = world.clock && typeof world.clock.hours === 'number' ? world.clock.hours : 13;
    const profile = hours >= 23 || hours < 6 ? 0.25 : hours < 7.5 ? 0.6 : hours < 10.5 ? 0.85 : hours < 17 ? 0.75 : hours < 20 ? 1 : 0.55;
    const factor = Math.max(0.35, Math.min(1.15, profile / 0.8));
    if (density <= 0) {
      return 0;
    }
    return Math.max(MIN_CARS, Math.min(MAX_CARS, Math.round(Q.cars * density * factor)));
  }

  function blocksPlayer(c) {
    const dx = posX[c] - playerX;
    const dz = posZ[c] - playerZ;
    if (dx * dx + dz * dz > 20 * 20) {
      return false;
    }
    return dx * Math.sin(playerH) - dz * Math.cos(playerH) > 0;
  }

  function release(id) {
    if (!(id >= 0 && id < CAP) || !active[id]) {
      return false;
    }
    despawn(id);
    stats.stuckRemoved++;
    return true;
  }

  function clearArea(x, z, r) {
    let n = 0;
    for (let c = 0; c < CAP; c++) {
      if (!active[c]) {
        continue;
      }
      const reach = r + lenA[c] * 0.5;
      const dx = posX[c] - x;
      const dz = posZ[c] - z;
      if (dx * dx + dz * dz < reach * reach) {
        despawn(c);
        n++;
      }
    }
    return n;
  }

  function camFar(c) {
    const cam = world.camera;
    if (!cam) {
      return true;
    }
    const dx = posX[c] - cam.position.x;
    const dz = posZ[c] - cam.position.z;
    return dx * dx + dz * dz > STUCK_FAR * STUCK_FAR;
  }

  function managePopulation(dt) {
    const r2 = DESPAWN * DESPAWN;
    for (let c = 0; c < CAP; c++) {
      if (!active[c]) {
        continue;
      }
      const dx = posX[c] - refX;
      const dz = posZ[c] - refZ;
      if (dx * dx + dz * dz > r2) {
        despawn(c);
      } else if (stuckT[c] > STUCK_LIMIT && dx * dx + dz * dz > 60 * 60 && (!visA[c] || camFar(c))) {
        despawn(c);
        stats.stuckRemoved++;
      } else if (stuckT[c] > STUCK_LIMIT && playerOn && blocksPlayer(c) && !visA[c]) {
        despawn(c);
        stats.stuckRemoved++;
      }
    }
    const target = targetCount();
    if (activeCount >= target) {
      while (activeCount > target + 10) {
        let far = -1;
        let farD = -1;
        for (let c = 0; c < CAP; c++) {
          if (active[c] && !visA[c]) {
            const d = (posX[c] - refX) ** 2 + (posZ[c] - refZ) ** 2;
            if (d > farD) {
              farD = d;
              far = c;
            }
          }
        }
        if (far < 0) {
          break;
        }
        despawn(far);
      }
      return;
    }
    if (needFill) {
      let attempts = (target - activeCount) * 60;
      while (activeCount < target && attempts-- > 0) {
        trySpawn(true);
      }
      needFill = false;
      return;
    }
    let budget = Math.min(4, target - activeCount);
    let attempts = 24;
    while (budget > 0 && attempts-- > 0) {
      if (trySpawn(false)) {
        budget--;
      }
    }
  }

  function readPlayer(player, dt) {
    if (player && Number.isFinite(player.x) && Number.isFinite(player.z)) {
      playerOn = (player.length || 0) > 0;
      playerX = player.x;
      playerZ = player.z;
      playerH = Number.isFinite(player.heading) ? player.heading : 0;
      const sp = Math.abs(player.speed || 0);
      if (dt > 0 && Number.isFinite(sp)) {
        const acc = (sp - playerSpeed) / dt;
        playerAcc += ((acc > 6 ? 6 : acc < -9 ? -9 : acc) - playerAcc) * Math.min(1, dt * 3);
      }
      playerSpeed = sp;
      playerHalfLen = (player.length || 12) * 0.5;
      playerHalfWid = (player.width || 2.55) * 0.5;
      playerInd = player.indicator || 0;
      playerFx = Math.sin(playerH);
      playerFz = -Math.cos(playerH);
      playerRx = Math.cos(playerH);
      playerRz = Math.sin(playerH);
      playerCx = Number.isFinite(player.cx) ? player.cx : playerX;
      playerCz = Number.isFinite(player.cz) ? player.cz : playerZ;
      refX = playerX;
      refZ = playerZ;
    } else {
      playerOn = false;
      if (world.camera) {
        refX = world.camera.position.x;
        refZ = world.camera.position.z;
      }
    }
    playerLane = -1;
    playerConn = -1;
    playerY = player && Number.isFinite(player.y) ? player.y : NaN;
    if (playerOn) {
      const hit = net.nearestLane(playerX, playerZ, playerH, nearOut, 5);
      if (hit && Math.abs(hit.offset) < Math.max(2.2, hit.lane.width)) {
        playerLane = hit.laneId;
        playerS = hit.s;
        if (hit.lane.isConnector) {
          playerConn = hit.laneId;
        }
        if (!Number.isFinite(playerY)) {
          if (!hit.lane.y) {
            net.laneY(hit.lane);
          }
          pointXZ(hit.lane, hit.s);
          playerY = ptY;
        }
      }
    }
  }

  function readPedestrians(source) {
    const src = source || pedSource;
    if (!src || typeof src.obstacles !== 'function') {
      return;
    }
    const n = Math.min(src.obstacles(refX, refZ, PED_RADIUS, pedBuf) | 0, pedBuf.length);
    for (let i = 0; i < n; i++) {
      const o = pedBuf[i];
      if (!o) {
        continue;
      }
      if (o.crossing === undefined || o.crossing >= 0) {
        net.reportPedestrianAt(o.x, o.z, 0.45);
      }
    }
  }

  function updateFrustum() {
    const cam = world.camera;
    if (!cam || !cam.projectionMatrix) {
      haveFrustum = false;
      return;
    }
    cam.updateMatrixWorld();
    projScreen.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreen);
    haveFrustum = true;
  }

  function posePoint(c, ds) {
    let s = sA[c] + ds;
    let L = lanes[laneA[c]];
    if (s < 0) {
      const p = prevLane[c];
      if (p >= 0) {
        const P = lanes[p];
        if (!P.y) {
          net.laneY(P);
        }
        pointXZ(P, Math.max(0, P.length + s));
        return;
      }
      s = 0;
    }
    let k = 0;
    while (s > L.length && k < planN[c]) {
      s -= L.length;
      L = lanes[plan[c * PLAN + k]];
      k++;
      if (!L.y) {
        net.laneY(L);
      }
    }
    pointXZ(L, s);
  }

  function updatePoses(dt) {
    for (let c = 0; c < CAP; c++) {
      if (!active[c]) {
        continue;
      }
      posePoint(c, afA[c]);
      const fx = ptX.v;
      const fz = ptZ.v;
      const fy = ptY;
      posePoint(c, -arA[c]);
      const rx = ptX.v;
      const rz = ptZ.v;
      const ry = ptY;
      let heading = Math.atan2(fx - rx, -(fz - rz));
      if (!Number.isFinite(heading) || (fx - rx) * (fx - rx) + (fz - rz) * (fz - rz) < 0.01) {
        heading = headA[c];
      }
      const t = arA[c] / (afA[c] + arA[c]);
      let x = rx + (fx - rx) * t;
      let z = rz + (fz - rz) * t;
      const Lc = lanes[laneA[c]];
      if (clsA[c] === 6) {
        const want = Lc.isConnector ? 0.25 : Math.min(RIDER_SHIFT, Math.max(0, (Lc.width || 3.2) * 0.5 - 1));
        const stepLat = dt * 0.7;
        latA[c] = Math.abs(want - latA[c]) <= stepLat ? want : latA[c] + Math.sign(want - latA[c]) * stepLat;
      } else {
        const lw = Lc.width || 3.2;
        const want = Lc.isConnector ? 0 : lw >= widA[c] + NARROW_GAP * 2 ? (lw > WIDE_LANE ? Math.min(WIDE_SHIFT, (lw - widA[c]) * 0.5 - WIDE_EDGE) : 0) : Math.min(NARROW_SHIFT, (widA[c] - lw) * 0.5 + NARROW_GAP);
        const stepLat = dt * 0.5;
        latA[c] = Math.abs(want - latA[c]) <= stepLat ? want : latA[c] + Math.sign(want - latA[c]) * stepLat;
      }
      const off = lcOff[c] + latA[c];
      if (off !== 0) {
        x += Math.cos(heading) * off;
        z += Math.sin(heading) * off;
      }
      const moved = sA[c] - lastS[c];
      lastS[c] = sA[c];
      const turn = wrap(heading - headA[c]);
      const dist = Math.abs(moved) > 0.001 && Math.abs(moved) < 20 ? moved : 0;
      if (dist > 0.001) {
        const curvature = turn / dist;
        const target = -Math.atan(wbA[c] * curvature);
        const clamped = target > 0.6 ? 0.6 : target < -0.6 ? -0.6 : target;
        steerA[c] += (clamped - steerA[c]) * Math.min(1, dt * 6);
        spinA[c] = (spinA[c] + dist / wrA[c]) % (Math.PI * 2);
        if (clsA[c] === 6) {
          const v = vA[c];
          let lean = -Math.atan((v * v * curvature) / 9.81);
          lean = lean > LEAN_MAX ? LEAN_MAX : lean < -LEAN_MAX ? -LEAN_MAX : lean;
          leanA[c] += (lean - leanA[c]) * Math.min(1, dt * 4);
        }
      } else if (clsA[c] === 6) {
        leanA[c] *= Math.max(0, 1 - dt * 3);
      }
      headA[c] = heading;
      posX[c] = x;
      posZ[c] = z;
      const y = ry + (fy - ry) * t;
      posY[c] = Number.isFinite(y) ? y : posY[c];
      pitchA[c] = Number.isFinite(fy) && Number.isFinite(ry) ? Math.atan2(fy - ry, wbA[c] || 2.6) : 0;
      brakeA[c] = accA[c] < -0.45 || vA[c] < 0.15 ? 1 : 0;
      let ind = 0;
      if (pullA[c] > 0) {
        pullA[c] -= dt;
      }
      if (lcTimer[c] > 0) {
        lcTimer[c] -= dt;
        ind = lcDir[c];
      } else if (pullA[c] > 0) {
        ind = -1;
      } else if (stopLaneA[c] === laneA[c] && stopSA[c] - sA[c] < 55) {
        ind = 1;
      } else {
        const L = lanes[laneA[c]];
        const d = L.isConnector ? 0 : L.length - sA[c];
        let conn = L.isConnector ? L : null;
        if (!conn && planN[c] > 0 && d < 40) {
          const n = lanes[plan[c * PLAN]];
          if (n.isConnector) {
            conn = n;
          }
        }
        if (conn && conn.turn !== 'straight' && conn.turn) {
          ind = conn.turn === 'left' ? -1 : 1;
        }
      }
      indA[c] = ind;
    }
  }

  function updateNight() {
    const hours = world.clock && typeof world.clock.hours === 'number' ? world.clock.hours : 13;
    night = hours >= NIGHT_START || hours < NIGHT_END;
    const dusk = !night && (hours >= NIGHT_START - 1.4 || hours < NIGHT_END + 0.6);
    headLevel = night ? 1.8 : dusk ? 0.9 : 0;
    tailLevel = night ? 1.0 : dusk ? 0.55 : 0;
  }

  function writeSlot(inst, slot, c, ind) {
    mCar.toArray(inst.matrix, slot * 16);
    const p = inst.paint.array;
    p[slot * 3] = colR[c];
    p[slot * 3 + 1] = colG[c];
    p[slot * 3 + 2] = colB[c];
    const l = inst.lamp.array;
    const moving = clsA[c] === 6 || clsA[c] >= 3 ? 1 : 0;
    l[slot * 4] = headLevel > 0 ? headLevel : moving * 0.25;
    l[slot * 4 + 1] = tailLevel;
    l[slot * 4 + 2] = brakeA[c] ? 2.6 : 0;
    l[slot * 4 + 3] = ind + varA[c] * 4;
  }

  function finishInst(inst, count) {
    inst.mesh.count = count;
    inst.mesh.visible = count > 0;
    if (count > 0) {
      inst.mesh.instanceMatrix.needsUpdate = true;
      inst.paint.needsUpdate = true;
      inst.lamp.needsUpdate = true;
    }
  }

  function renderCars() {
    const cam = world.camera;
    const cx = cam ? cam.position.x : refX;
    const cy = cam ? cam.position.y : 0;
    const cz = cam ? cam.position.z : refZ;
    const maxD2 = Q.render * Q.render;
    const lodD2 = Q.lod * Q.lod;
    const blinkOn = (time * BLINK) % 1 < 0.5;
    for (let k = 0; k < render.length; k++) {
      const r = render[k];
      r.lod0.n = 0;
      if (r.lod1) {
        r.lod1.n = 0;
      }
    }
    for (let c = 0; c < CAP; c++) {
      visA[c] = 0;
      if (!active[c]) {
        continue;
      }
      const dx = posX[c] - cx;
      const dz = posZ[c] - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 > maxD2) {
        continue;
      }
      if (haveFrustum && !visibleAt(posX[c], posY[c] + 1, posZ[c], lenA[c] * 0.6 + 0.5)) {
        continue;
      }
      if (!Number.isFinite(posY[c])) {
        continue;
      }
      visA[c] = 1;
      const r = render[kindA[c]];
      const dy = posY[c] - cy;
      const near = !r.lod1 || d2 + dy * dy < lodD2;
      vPos.set(posX[c], posY[c], posZ[c]);
      eRot.set(pitchA[c], -headA[c], leanA[c], 'YXZ');
      qRot.setFromEuler(eRot);
      mCar.compose(vPos, qRot, vScale);
      const ind = blinkOn ? (indA[c] < 0 ? 1 : indA[c] > 0 ? 2 : 0) : 0;
      if (!near) {
        writeSlot(r.lod1, r.lod1.n++, c, ind);
        continue;
      }
      const slot = r.lod0.n++;
      writeSlot(r.lod0, slot, c, ind);
      for (let w = 0; w < r.wheels.length; w++) {
        const entry = r.wheels[w];
        const arr = entry.inst.matrix;
        for (let q = 0; q < entry.per; q++) {
          const wheel = entry.wheels[q];
          const steer = wheel.front ? steerA[c] : 0;
          eWheel.set(wheel.flip ? spinA[c] : -spinA[c], wheel.flip ? Math.PI + steer : steer, 0, 'YXZ');
          mWheel.makeRotationFromEuler(eWheel);
          mWheel.elements[12] = wheel.x;
          mWheel.elements[13] = wheel.y;
          mWheel.elements[14] = wheel.z;
          mOut.multiplyMatrices(mCar, mWheel);
          mOut.toArray(arr, (slot * entry.per + q) * 16);
        }
      }
    }
    for (const r of render) {
      const n0 = r.lod0.n;
      finishInst(r.lod0, n0);
      if (r.glass) {
        r.glass.count = n0;
        r.glass.visible = n0 > 0;
      }
      if (r.lod1) {
        finishInst(r.lod1, r.lod1.n);
      }
      for (const entry of r.wheels) {
        entry.inst.mesh.count = n0 * entry.per;
        entry.inst.mesh.visible = n0 > 0;
        if (n0 > 0) {
          entry.inst.mesh.instanceMatrix.needsUpdate = true;
        }
      }
    }
  }

  function update(dt, player, pedestrians) {
    if (!(dt > 0)) {
      dt = 0;
    }
    if (dt > 0.25) {
      dt = 0.25;
    }
    if (net.updates === lastNetUpdates) {
      net.update(dt);
    }
    lastNetUpdates = net.updates;
    readPlayer(player, dt);
    if (lastRefX === lastRefX && (refX - lastRefX) ** 2 + (refZ - lastRefZ) ** 2 > TELEPORT * TELEPORT) {
      clearAll();
      needFill = true;
    }
    lastRefX = refX;
    lastRefZ = refZ;
    updateFrustum();
    readPedestrians(pedestrians);
    updateNight();
    if (dt > 0 || needFill) {
      managePopulation(dt);
    }
    if (dt > 0) {
      const sub = Math.max(1, Math.ceil(dt / 0.1));
      const h = dt / sub;
      for (let i = 0; i < sub; i++) {
        time += h;
        step++;
        registerApproaches();
        buildGrid();
        for (let c = 0; c < CAP; c++) {
          if (active[c]) {
            computeAccel(c, h);
          }
        }
        for (let c = 0; c < CAP; c++) {
          if (active[c]) {
            integrate(c, h);
          }
        }
      }
      lcClock += dt;
      if (lcClock > LC_PERIOD / 4) {
        lcClock = 0;
        const phase = step & 3;
        for (let c = phase; c < CAP; c += 4) {
          if (active[c]) {
            considerLaneChange(c);
          }
        }
      }
    }
    updatePoses(dt);
    if (scene) {
      renderCars();
    }
    const cam = world.camera;
    lights.update(cam ? cam.position.x : refX, cam ? cam.position.z : refZ, false);
    transCount = 0;
  }

  function obstacles(x, z, r, out, y) {
    let n = 0;
    const r2 = r * r;
    let qy = Number.isFinite(y) ? y : NaN;
    if (qy !== qy && playerOn && (x - playerX) * (x - playerX) + (z - playerZ) * (z - playerZ) < PLAYER_QUERY * PLAYER_QUERY) {
      qy = playerY;
    }
    for (let c = 0; c < CAP; c++) {
      if (!active[c]) {
        continue;
      }
      if (qy === qy && posY[c] === posY[c] && Math.abs(posY[c] - qy) > 3.5) {
        continue;
      }
      const h = headA[c];
      const shift = (frontA[c] - rearA[c]) * 0.5;
      const ox = posX[c] + Math.sin(h) * shift;
      const oz = posZ[c] - Math.cos(h) * shift;
      const dx = ox - x;
      const dz = oz - z;
      if (dx * dx + dz * dz > r2) {
        continue;
      }
      let o = out[n];
      if (!o) {
        if (n >= MAX_OBSTACLES) {
          break;
        }
        o = { x: 0, z: 0, y: 0, heading: 0, length: 0, width: 0, speed: 0, radius: 0, kind: 'car', id: -1, cutIn: false };
        out[n] = o;
      }
      o.x = ox;
      o.z = oz;
      o.y = posY[c];
      o.heading = h;
      o.length = lenA[c];
      o.width = widA[c];
      o.speed = vA[c];
      o.radius = 0.5 * Math.sqrt(lenA[c] * lenA[c] + widA[c] * widA[c]);
      o.kind = CLS_NAMES[clsA[c]];
      o.id = c;
      o.cutIn = lcFrom[c] >= 0 || lcTimer[c] > 0;
      n++;
    }
    return n;
  }

  function snapshot(out) {
    let n = 0;
    for (let c = 0; c < CAP; c++) {
      if (!active[c] || (n + 1) * 4 > out.length) {
        continue;
      }
      out[n * 4] = posX[c];
      out[n * 4 + 1] = posZ[c];
      out[n * 4 + 2] = headA[c];
      out[n * 4 + 3] = vA[c];
      n++;
    }
    return n;
  }

  function setDensity(n) {
    if (typeof n === 'string') {
      density = DENSITY_WORDS[n] ?? 1;
      absoluteTarget = -1;
      return;
    }
    if (!Number.isFinite(n) || n < 0) {
      return;
    }
    if (n <= 3) {
      density = n;
      absoluteTarget = -1;
    } else {
      absoluteTarget = Math.round(n);
    }
  }

  function addObstacle(x, z, radius = 0.5) {
    if (transCount < MAX_TRANSIENT) {
      transX[transCount] = x;
      transZ[transCount] = z;
      transR[transCount] = radius;
      transCount++;
    }
  }

  function crossingETA(crossingId) {
    const i = net.crossingIndexOf(crossingId);
    if (i < 0) {
      return Infinity;
    }
    const cr = crossings[i];
    let best = Infinity;
    for (let q = 0; q < cr.laneIds.length; q++) {
      const arr = occ[cr.laneIds[q]];
      if (!arr) {
        continue;
      }
      const cs = cr.laneS[q];
      for (let k = 0; k < arr.length; k++) {
        const o = arr[k];
        const d = cs - carSOn(o, cr.laneIds[q]) - frontA[o];
        if (d > -lenA[o] && vA[o] > 0.5) {
          const t = Math.max(0, d) / vA[o];
          if (t < best) {
            best = t;
          }
        }
      }
    }
    return best;
  }

  function dispose() {
    clearAll();
    lights.dispose();
    for (const r of render) {
      r.lod0.mesh.dispose();
      if (r.glass) {
        r.glass.dispose();
      }
      if (r.lod1) {
        r.lod1.mesh.dispose();
      }
      for (const entry of r.wheels) {
        entry.inst.mesh.dispose();
      }
    }
    disposeKinds(kinds);
    if (root.parent) {
      root.parent.remove(root);
    }
  }

  const api = {
    update,
    setDensity,
    count() {
      return activeCount;
    },
    obstacles,
    yieldsToPlayer(id) {
      if (!(id >= 0 && id < CAP) || !active[id]) {
        return false;
      }
      const w = whyA[id];
      return w === 23 || w === 25 || w === 60 || w === 61;
    },
    dispose,
    snapshot,
    addObstacle,
    crossingETA,
    release,
    clearArea,
    setPedestrianSource(src) {
      pedSource = src || null;
    },
    setWeather(f) {
      if (f && Number.isFinite(f.speed) && Number.isFinite(f.gap)) {
        wxSpeed = Math.min(1, Math.max(0.5, f.speed));
        wxGap = Math.min(2, Math.max(1, f.gap));
      }
    },
    stats,
    lights,
    root,
    get target() {
      return targetCount();
    },
    kindNames: CLS_NAMES,
    debug: { net, kinds, whyA, whoA, prevLane, lcOff, lcTimer, gateResA: gateRes, tokenOwner, active, laneA, sA, vA, accA, posX, posZ, posY, headA, lenA, widA, frontA, rearA, kindA, clsA, latA, leanA, stopLaneA, dwellA, planN, plan, waitT, stuckT, lcFrom, visA, gateConn, gateRes, enterT, apprDist, apprV, apprWait }
  };
  root.userData.api = api;
  return api;
}
