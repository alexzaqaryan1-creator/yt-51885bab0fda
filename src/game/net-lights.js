import * as THREE from 'three';
import { assetRoot, cleanGeometry, mergeList } from './net-carmodels.js';
import { roadIndex, ROAD_MASK } from '../roads.js';

const VEHICLE_LAMPS = ['lamp_red', 'lamp_yellow', 'lamp_green'];
const PED_LAMPS = ['ped_red', 'ped_green'];
const LAMP_BITS = { lamp_red: 1, lamp_yellow: 2, lamp_green: 4, ped_red: 8, ped_green: 16 };
const RADIUS = { low: 320, medium: 480, high: 680 };
const CAP = { vehicle: 640, ped: 640, pole: 640, mast: 160 };
const REBUILD_MOVE = 30;
const LIT_INTENSITY = 4.5;
const PED_INTENSITY = 2.6;
const MASK = ROAD_MASK.carriageway | ROAD_MASK.asphalt | ROAD_MASK.rail;
const KERB_STEP = 0.2;
const KERB_SEARCH = 16;
const SETBACK = 0.75;
const CLEARANCE = 0.5;
const BACK_TRIES = 20;
const STOP_BACK = 0.8;
const MAST_LANES = 3;
const MAST_RANK = 5;
const MAST_HEIGHT = 6.9;
const ARM_Y = 6.3;
const HEAD_LIFT = 2.85;
const MAX_OVERHEAD = 3;
const SHARE_RADIUS = 2.6;
const MEDIAN_MIN = 1.5;
const MEDIAN_SEARCH = 14;
const FAR_SEARCH = 70;
const FAR_STEP = 0.5;
const FAR_EXIT = 3;
const CROSS_DOT = 0.6;
const CROSS_SIDE = 1.1;
const POLE_RADIUS = 0.07;
const MAST_RADIUS = 0.17;
const POLE_CELL = 8;
const LANE_CELL = 8;
const LANE_REACH = 1.5;
const FALLBACK_STEP = 1;
const FALLBACK_REACH = 12;
const FALLBACK_RAYS = 24;
const FALLBACK_ARM = 14;

const position = new THREE.Vector3();
const unit = new THREE.Vector3(1, 1, 1);
const stretch = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();
const matrix = new THREE.Matrix4();
const local = new THREE.Matrix4();
const zero = new THREE.Matrix4().makeScale(0, 0, 0);

function sample(world, x, z, hint) {
  if (world.surface && typeof world.surface.heightAt === 'function') {
    const y = world.surface.heightAt(x, z, hint);
    if (y === y) {
      return y;
    }
  }
  if (typeof world.heightAt === 'function') {
    return world.heightAt(x, z);
  }
  return hint;
}

function kerbOffset(index, x, z, dx, dz, start) {
  for (let d = start; d < start + KERB_SEARCH; d += KERB_STEP) {
    if (!index.hit(x + dx * d, z + dz * d, MASK, 0)) {
      return d;
    }
  }
  return -1;
}

function buildLaneGrid(net) {
  const cells = new Map();
  const lanes = net.lanes;
  for (let id = 0; id < lanes.length; id++) {
    const L = lanes[id];
    const p = L.pts;
    if (!p || p.length < 4) {
      continue;
    }
    const half = (L.width > 0 ? L.width : 3.2) * 0.5;
    for (let k = 0; k + 3 < p.length; k += 2) {
      const x0 = Math.floor((Math.min(p[k], p[k + 2]) - half - LANE_REACH) / LANE_CELL);
      const x1 = Math.floor((Math.max(p[k], p[k + 2]) + half + LANE_REACH) / LANE_CELL);
      const z0 = Math.floor((Math.min(p[k + 1], p[k + 3]) - half - LANE_REACH) / LANE_CELL);
      const z1 = Math.floor((Math.max(p[k + 1], p[k + 3]) + half + LANE_REACH) / LANE_CELL);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const key = (gx + 32768) * 65536 + (gz + 32768);
          const list = cells.get(key);
          if (list) {
            list.push(id, k);
          } else {
            cells.set(key, [id, k]);
          }
        }
      }
    }
  }
  return { cells, lanes };
}

function laneDistance(grid, x, z, y) {
  const list = grid.cells.get((Math.floor(x / LANE_CELL) + 32768) * 65536 + (Math.floor(z / LANE_CELL) + 32768));
  let best = Infinity;
  if (!list) {
    return best;
  }
  for (let n = 0; n < list.length; n += 2) {
    const L = grid.lanes[list[n]];
    const k = list[n + 1];
    if (y === y && L.y && Math.abs(L.y[k >> 1] - y) > 3) {
      continue;
    }
    const p = L.pts;
    const ax = p[k];
    const az = p[k + 1];
    const dx = p[k + 2] - ax;
    const dz = p[k + 3] - az;
    const len2 = dx * dx + dz * dz;
    let t = len2 > 1e-9 ? ((x - ax) * dx + (z - az) * dz) / len2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = ax + dx * t - x;
    const ez = az + dz * t - z;
    const d = Math.sqrt(ex * ex + ez * ez) - (L.width > 0 ? L.width : 3.2) * 0.5;
    if (d < best) {
      best = d;
    }
  }
  return best;
}

function clearOfRoad(index, x, z, grid, y) {
  if (index.hit(x, z, MASK, CLEARANCE + POLE_RADIUS)) {
    return false;
  }
  return !grid || laneDistance(grid, x, z, y) >= CLEARANCE + MAST_RADIUS;
}

function crossesAt(index, x, z, fx, fz) {
  const list = index.cell(Math.floor(x / 24), Math.floor(z / 24));
  if (!list) {
    return false;
  }
  for (let n = 0; n < list.length; n++) {
    const id = list[n];
    if ((index.mask[id] & ROAD_MASK.carriageway) === 0) {
      continue;
    }
    if (Math.abs(index.ux[id] * fx + index.uz[id] * fz) < CROSS_DOT && index.axisDistance(id, x, z) < index.half[id]) {
      return true;
    }
  }
  return false;
}

export function placeSignalLights(world, net) {
  const index = roadIndex(world.city);
  const grid = buildLaneGrid(net);
  const poles = [];
  const vehicle = [];
  const ped = [];
  const stats = { approaches: 0, primary: 0, masts: 0, overhead: 0, median: 0, far: 0, shared: 0, peds: 0, skipped: 0, fallback: 0 };
  const p = { x: 0, z: 0, heading: 0, y: 0 };
  const q = { x: 0, z: 0, heading: 0, y: 0 };
  const cells = new Map();
  const cellKey = (gx, gz) => (gx + 32768) * 65536 + (gz + 32768);
  const nearPole = (x, z) => {
    let best = null;
    let bestD = SHARE_RADIUS;
    const gx = Math.floor(x / POLE_CELL);
    const gz = Math.floor(z / POLE_CELL);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const list = cells.get(cellKey(gx + ox, gz + oz));
        if (!list) {
          continue;
        }
        for (const pole of list) {
          const d = Math.hypot(pole.x - x, pole.z - z);
          if (d < bestD) {
            bestD = d;
            best = pole;
          }
        }
      }
    }
    return best;
  };
  const addPole = (x, z, hint, type, armRot = 0, arm = 0) => {
    const pole = { x, z, y: sample(world, x, z, hint), type, armRot, arm, radius: type === 1 ? MAST_RADIUS : POLE_RADIUS };
    poles.push(pole);
    const key = cellKey(Math.floor(x / POLE_CELL), Math.floor(z / POLE_CELL));
    const list = cells.get(key);
    if (list) {
      list.push(pole);
    } else {
      cells.set(key, [pole]);
    }
    return pole;
  };
  const addVehicleHead = (pole, x, z, lift, heading, ctrl, group) => {
    vehicle.push({ x, z, y: pole.y + lift, rot: Math.PI - heading, push: pole.radius - POLE_RADIUS, ctrl, group });
  };
  const addPedHead = (pole, dx, dz, ctrl, group) => {
    ped.push({ x: pole.x, z: pole.z, y: pole.y, rot: Math.atan2(-dz, dx), push: pole.radius - POLE_RADIUS, ctrl, group });
  };
  const fallbackMast = (ap, ctrl, ids) => {
    const right = net.lanes[ids[0]];
    const s = Math.max(0, right.stopS - STOP_BACK);
    net.pointAt(right, s, p);
    const fx = Math.sin(p.heading);
    const fz = -Math.cos(p.heading);
    const rx = Math.cos(p.heading);
    const rz = Math.sin(p.heading);
    let bx = 0;
    let bz = 0;
    let bestScore = Infinity;
    for (let r = FALLBACK_STEP; r <= FALLBACK_REACH && bestScore === Infinity; r += FALLBACK_STEP) {
      for (let a = 0; a < FALLBACK_RAYS; a++) {
        const ang = (a / FALLBACK_RAYS) * Math.PI * 2;
        const x = p.x + Math.cos(ang) * r;
        const z = p.z + Math.sin(ang) * r;
        if (!clearOfRoad(index, x, z, grid, NaN) || index.hit(x, z, MASK, CLEARANCE + MAST_RADIUS)) {
          continue;
        }
        const ahead = (x - p.x) * fx + (z - p.z) * fz;
        const side = (x - p.x) * rx + (z - p.z) * rz;
        const score = Math.abs(ahead) + (side < 0 ? 2 : 0);
        if (score < bestScore) {
          bestScore = score;
          bx = x;
          bz = z;
        }
      }
    }
    if (bestScore === Infinity) {
      return false;
    }
    const dist = Math.hypot(p.x - bx, p.z - bz);
    const dx = (p.x - bx) / dist;
    const dz = (p.z - bz) / dist;
    const reaches = [];
    for (let n = 0; n < ids.length && reaches.length <= MAX_OVERHEAD; n++) {
      net.pointAt(net.lanes[ids[n]], s, q);
      const t = (q.x - bx) * dx + (q.z - bz) * dz;
      if (t > 0.5) {
        reaches.push(t);
      }
    }
    if (reaches.length === 0 || Math.max(...reaches) + 0.5 > FALLBACK_ARM) {
      return false;
    }
    const pole = addPole(bx, bz, p.y + 0.15, 1, Math.atan2(-dz, dx), Math.max(...reaches) + 0.5);
    addVehicleHead(pole, pole.x, pole.z, 0, p.heading, ctrl.id, ap.group);
    for (const t of reaches) {
      addVehicleHead(pole, bx + dx * t, bz + dz * t, HEAD_LIFT, p.heading, ctrl.id, ap.group);
      stats.overhead++;
    }
    stats.masts++;
    return true;
  };
  for (const ctrl of net.signals) {
    for (const ap of ctrl.approaches) {
      const ids = ap.laneIds;
      if (!ids || ids.length === 0) {
        continue;
      }
      stats.approaches++;
      const right = net.lanes[ids[0]];
      const leftLane = net.lanes[ids[ids.length - 1]];
      let placed = null;
      for (let back = 0; back <= BACK_TRIES && !placed; back++) {
        net.pointAt(right, Math.max(0, right.stopS - STOP_BACK - back), p);
        const rx = Math.cos(p.heading);
        const rz = Math.sin(p.heading);
        const k = kerbOffset(index, p.x, p.z, rx, rz, 0);
        if (k < 0) {
          continue;
        }
        const x = p.x + rx * (k + SETBACK);
        const z = p.z + rz * (k + SETBACK);
        if (clearOfRoad(index, x, z, grid, NaN)) {
          placed = { x, z, k, heading: p.heading, rx, rz, cx: p.x, cz: p.z, y: p.y, s: Math.max(0, right.stopS - STOP_BACK - back) };
        }
      }
      if (!placed) {
        if (fallbackMast(ap, ctrl, ids)) {
          stats.fallback++;
        } else {
          stats.skipped++;
        }
        continue;
      }
      const { heading, rx, rz } = placed;
      const fx = Math.sin(heading);
      const fz = -Math.cos(heading);
      const mast = ids.length >= MAST_LANES || (ids.length >= 2 && ap.rank >= MAST_RANK);
      if (mast) {
        const offsets = [];
        for (let n = 1; n < ids.length && offsets.length < MAX_OVERHEAD; n++) {
          net.pointAt(net.lanes[ids[n]], placed.s, q);
          offsets.push((q.x - placed.cx) * rx + (q.z - placed.cz) * rz);
        }
        if (offsets.length === 0) {
          offsets.push(-3.3);
        }
        const reach = placed.k + SETBACK - Math.min(...offsets) + 0.5;
        const pole = addPole(placed.x, placed.z, placed.y + 0.15, 1, Math.atan2(rz, -rx), reach);
        addVehicleHead(pole, pole.x, pole.z, 0, heading, ctrl.id, ap.group);
        for (const off of offsets) {
          addVehicleHead(pole, placed.cx + rx * off, placed.cz + rz * off, HEAD_LIFT, heading, ctrl.id, ap.group);
          stats.overhead++;
        }
        stats.masts++;
      } else {
        const shared = nearPole(placed.x, placed.z);
        const pole = shared || addPole(placed.x, placed.z, placed.y + 0.15, 0);
        if (shared) {
          stats.shared++;
        }
        addVehicleHead(pole, pole.x, pole.z, 0, heading, ctrl.id, ap.group);
      }
      stats.primary++;
      net.pointAt(leftLane, placed.s, q);
      const lx = -rx;
      const lz = -rz;
      const kl = kerbOffset(index, q.x, q.z, lx, lz, 0);
      let repeated = false;
      if (kl >= 0) {
        const ex = q.x + lx * kl;
        const ez = q.z + lz * kl;
        let gap = 0;
        while (gap < MEDIAN_SEARCH && !index.hit(ex + lx * (gap + KERB_STEP), ez + lz * (gap + KERB_STEP), MASK, 0)) {
          gap += KERB_STEP;
        }
        if (gap >= MEDIAN_MIN && gap < MEDIAN_SEARCH) {
          const mx = ex + lx * gap * 0.5;
          const mz = ez + lz * gap * 0.5;
          if (clearOfRoad(index, mx, mz, grid, NaN)) {
            const shared = nearPole(mx, mz);
            const pole = shared || addPole(mx, mz, q.y + 0.15, 0);
            addVehicleHead(pole, pole.x, pole.z, 0, heading, ctrl.id, ap.group);
            stats.median++;
            repeated = true;
          }
        }
      }
      if (repeated || ctrl.kind === 'midblock') {
        continue;
      }
      let inside = false;
      let outside = 0;
      let exit = -1;
      for (let d = FAR_STEP; d < FAR_SEARCH; d += FAR_STEP) {
        const x = placed.cx + fx * d;
        const z = placed.cz + fz * d;
        const crossing = crossesAt(index, x, z, fx, fz);
        if (crossing) {
          inside = true;
          outside = 0;
        } else if (inside && ++outside >= FAR_EXIT) {
          exit = d;
          break;
        }
      }
      if (exit < 0) {
        continue;
      }
      const ex = placed.cx + fx * exit;
      const ez = placed.cz + fz * exit;
      const kf = kerbOffset(index, ex, ez, lx, lz, 0);
      if (kf < 0) {
        continue;
      }
      const tx = ex + lx * (kf + SETBACK);
      const tz = ez + lz * (kf + SETBACK);
      const shared = nearPole(tx, tz);
      if (shared && clearOfRoad(index, shared.x, shared.z, grid, NaN)) {
        addVehicleHead(shared, shared.x, shared.z, 0, heading, ctrl.id, ap.group);
        stats.far++;
        stats.shared++;
      } else if (clearOfRoad(index, tx, tz, grid, NaN)) {
        const pole = addPole(tx, tz, placed.y + 0.15, 0);
        addVehicleHead(pole, pole.x, pole.z, 0, heading, ctrl.id, ap.group);
        stats.far++;
      }
    }
  }
  for (const c of net.crossings || []) {
    if (!c.signalled || c.signalId < 0) {
      continue;
    }
    for (const side of [-1, 1]) {
      const dx = c.nx * side;
      const dz = c.nz * side;
      const k = kerbOffset(index, c.x, c.z, dx, dz, 0);
      if (k < 0) {
        continue;
      }
      const bx = c.x + dx * (k + SETBACK);
      const bz = c.z + dz * (k + SETBACK);
      const hint = sample(world, c.x, c.z, undefined) + 0.15;
      let pole = nearPole(bx, bz);
      if (pole && !clearOfRoad(index, pole.x, pole.z, grid, NaN)) {
        pole = null;
      }
      if (!pole) {
        for (const along of [CROSS_SIDE, -CROSS_SIDE, 0]) {
          const x = bx + c.hx * along;
          const z = bz + c.hz * along;
          if (clearOfRoad(index, x, z, grid, NaN)) {
            pole = addPole(x, z, hint, 0);
            break;
          }
        }
      }
      if (pole) {
        addPedHead(pole, -dx, -dz, c.signalId, c.group);
        stats.peds++;
      }
    }
  }
  return { poles, vehicle, ped, stats, laneDistance: (x, z) => laneDistance(grid, x, z, NaN), roadHit: (x, z, r) => index.hit(x, z, MASK, r) };
}

function pictogram(walk) {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  if (!g) {
    return null;
  }
  g.fillStyle = '#000';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  g.lineCap = 'round';
  g.lineWidth = 7;
  g.beginPath();
  g.arc(32, 12, 6, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  if (walk) {
    g.moveTo(32, 22);
    g.lineTo(30, 40);
    g.moveTo(30, 40);
    g.lineTo(20, 56);
    g.moveTo(30, 40);
    g.lineTo(42, 56);
    g.moveTo(31, 26);
    g.lineTo(20, 36);
    g.moveTo(31, 26);
    g.lineTo(44, 34);
  } else {
    g.moveTo(32, 22);
    g.lineTo(32, 42);
    g.moveTo(32, 42);
    g.lineTo(26, 58);
    g.moveTo(32, 42);
    g.lineTo(38, 58);
    g.moveTo(32, 26);
    g.lineTo(23, 40);
    g.moveTo(32, 26);
    g.lineTo(41, 40);
  }
  g.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function proceduralLight() {
  const root = new THREE.Group();
  const mat = (name, color, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.2, ...extra });
    m.name = name;
    return m;
  };
  const body = new THREE.Group();
  body.name = 'signal_body';
  root.add(body);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.45, 10), mat('Pole', 0x4a4d50, { metalness: 0.6 }));
  pole.position.set(0, 1.725, 0);
  body.add(pole);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.0, 0.24), mat('Housing', 0x16181a));
  housing.position.set(0, 2.82, -0.17);
  body.add(housing);
  const lens = new THREE.SphereGeometry(0.1, 12, 8);
  const lamps = [['lamp_red', 0xff2a1a, 3.12], ['lamp_yellow', 0xffb020, 2.82], ['lamp_green', 0x20ff70, 2.52]];
  for (const [name, color, y] of lamps) {
    const m = new THREE.Mesh(lens, mat(name, color, { emissive: color, emissiveIntensity: 1 }));
    m.name = name;
    m.position.set(0, y, -0.31);
    root.add(m);
  }
  const ped = new THREE.Group();
  ped.name = 'ped_body';
  root.add(ped);
  const pedBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.5, 0.24), mat('Housing', 0x16181a));
  pedBox.position.set(0.16, 2.02, 0);
  ped.add(pedBox);
  const quad = new THREE.PlaneGeometry(0.2, 0.2).rotateY(Math.PI / 2);
  for (const [name, color, y] of [['ped_red', 0xff3020, 2.145], ['ped_green', 0x30ff80, 1.895]]) {
    const m = new THREE.Mesh(quad, mat(name, color, { emissive: color, emissiveIntensity: 1 }));
    m.name = name;
    m.position.set(0.281, y, 0);
    root.add(m);
  }
  return root;
}

function mastGeometry() {
  const pole = new THREE.CylinderGeometry(0.12, MAST_RADIUS, MAST_HEIGHT, 14).translate(0, MAST_HEIGHT * 0.5, 0);
  const flange = new THREE.CylinderGeometry(0.3, 0.32, 0.08, 14).translate(0, 0.04, 0);
  const collar = new THREE.CylinderGeometry(0.16, 0.16, 0.3, 14).translate(0, ARM_Y, 0);
  const cap = new THREE.SphereGeometry(0.13, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, MAST_HEIGHT, 0);
  const brace = new THREE.CylinderGeometry(0.035, 0.035, 1.3, 8).rotateZ(-Math.atan2(0.9, 0.9)).translate(0.45, ARM_Y - 0.45, 0);
  const merged = mergeList([pole.toNonIndexed(), flange.toNonIndexed(), collar.toNonIndexed(), cap.toNonIndexed(), brace.toNonIndexed()]);
  merged.computeVertexNormals();
  return merged;
}

function armGeometry() {
  return new THREE.CylinderGeometry(0.07, 0.1, 1, 10, 1, false).rotateZ(Math.PI / 2).translate(0.5, ARM_Y, 0);
}

function extractParts(root, world) {
  root.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const rel = new THREE.Matrix4();
  const groups = { pole: new Map(), vehicle: new Map(), ped: new Map() };
  const lamps = new Map();
  root.traverse((object) => {
    if (!object.isMesh || !object.geometry) {
      return;
    }
    rel.multiplyMatrices(inverse, object.matrixWorld);
    let lampName = null;
    let pedBody = false;
    for (let o = object; o && o !== root; o = o.parent) {
      if (LAMP_BITS[o.name] && !lampName) {
        lampName = o.name;
      }
      if (o.name === 'ped_body') {
        pedBody = true;
      }
    }
    if (lampName) {
      const g = cleanGeometry(object.geometry, rel, lampName.startsWith('ped'));
      if (!g) {
        return;
      }
      let entry = lamps.get(lampName);
      if (!entry) {
        entry = { list: [], material: object.material };
        lamps.set(lampName, entry);
      }
      entry.list.push(g);
      return;
    }
    const g = cleanGeometry(object.geometry, rel, false);
    if (!g) {
      return;
    }
    const key = object.material.name || 'static';
    const target = pedBody ? groups.ped : key === 'Pole' ? groups.pole : groups.vehicle;
    let entry = target.get(key);
    if (!entry) {
      entry = { list: [], material: object.material };
      target.set(key, entry);
    }
    entry.list.push(g);
  });
  const apply = (m) => {
    if (world.atmosphere && typeof world.atmosphere.applyTo === 'function') {
      world.atmosphere.applyTo(m);
    }
    return m;
  };
  const statics = (map) => [...map.values()].map((entry) => ({ geometry: mergeList(entry.list), material: apply(entry.material.clone()) }));
  const lampParts = (names) =>
    names.map((name) => {
      const entry = lamps.get(name);
      if (!entry) {
        return null;
      }
      const geometry = mergeList(entry.list);
      const pedLamp = name.startsWith('ped');
      const lit = apply(entry.material.clone());
      const unlit = apply(entry.material.clone());
      lit.emissiveIntensity = pedLamp ? PED_INTENSITY : LIT_INTENSITY;
      unlit.emissiveIntensity = 0;
      if (unlit.color) {
        unlit.color.multiplyScalar(pedLamp ? 0.15 : 0.3);
      }
      if (pedLamp) {
        const tex = pictogram(name === 'ped_green');
        if (tex) {
          lit.map = tex;
          lit.emissiveMap = tex;
          unlit.map = tex;
          lit.needsUpdate = true;
          unlit.needsUpdate = true;
        }
      }
      return { geometry, lit, unlit, bit: LAMP_BITS[name] };
    });
  const pole = statics(groups.pole);
  const poleMaterial = pole.length ? pole[0].material : apply(new THREE.MeshStandardMaterial({ color: 0x4a4d50, roughness: 0.5, metalness: 0.6 }));
  return {
    pole: { statics: pole, lamps: [] },
    mast: { statics: [{ geometry: mastGeometry(), material: poleMaterial }], lamps: [] },
    arm: { statics: [{ geometry: armGeometry(), material: poleMaterial }], lamps: [] },
    vehicle: { statics: statics(groups.vehicle), lamps: lampParts(VEHICLE_LAMPS) },
    ped: { statics: statics(groups.ped), lamps: lampParts(PED_LAMPS) }
  };
}

function compose(out, offset, x, y, z, rot, pushX, pushZ, sx) {
  position.set(x, y, z);
  euler.set(0, rot, 0);
  quaternion.setFromEuler(euler);
  stretch.set(sx, 1, 1);
  matrix.compose(position, quaternion, sx === 1 ? unit : stretch);
  if (pushX !== 0 || pushZ !== 0) {
    local.makeTranslation(pushX, 0, -pushZ);
    matrix.multiply(local);
  }
  matrix.toArray(out, offset);
}

function createSet(group, parts, items, cap, codeOf, castShadow) {
  const count = items.length;
  const px = new Float32Array(count);
  const pz = new Float32Array(count);
  const matrices = new Float32Array(count * 16);
  items.forEach((it, i) => {
    px[i] = it.x;
    pz[i] = it.z;
    it.matrix(matrices, i * 16);
  });
  const size = Math.min(cap, Math.max(1, count));
  const shared = new THREE.InstancedBufferAttribute(new Float32Array(size * 16), 16);
  shared.setUsage(THREE.DynamicDrawUsage);
  const meshes = [];
  for (const part of parts.statics) {
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, size);
    mesh.instanceMatrix = shared;
    mesh.frustumCulled = false;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.count = 0;
    group.add(mesh);
    meshes.push(mesh);
  }
  const lampMeshes = [];
  for (const lamp of parts.lamps) {
    if (!lamp) {
      continue;
    }
    const lit = new THREE.InstancedMesh(lamp.geometry, lamp.lit, size);
    const unlit = new THREE.InstancedMesh(lamp.geometry, lamp.unlit, size);
    for (const m of [lit, unlit]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      group.add(m);
    }
    lampMeshes.push({ lit, unlit, bit: lamp.bit });
  }
  const visible = new Int32Array(size);
  const lastCode = new Int32Array(size).fill(-1);
  const order = [];
  let visibleCount = 0;

  function rebuild(x, z, radius) {
    order.length = 0;
    const r2 = radius * radius;
    for (let i = 0; i < count; i++) {
      const dx = px[i] - x;
      const dz = pz[i] - z;
      if (dx * dx + dz * dz <= r2) {
        order.push(i);
      }
    }
    if (order.length > size) {
      order.sort((a, b) => (px[a] - x) ** 2 + (pz[a] - z) ** 2 - ((px[b] - x) ** 2 + (pz[b] - z) ** 2));
    }
    visibleCount = Math.min(size, order.length);
    const arr = shared.array;
    for (let k = 0; k < visibleCount; k++) {
      const i = order[k];
      visible[k] = i;
      for (let q = 0; q < 16; q++) {
        arr[k * 16 + q] = matrices[i * 16 + q];
      }
      lastCode[k] = -1;
    }
    shared.needsUpdate = true;
    for (const m of meshes) {
      m.count = visibleCount;
    }
    for (const lm of lampMeshes) {
      lm.lit.count = visibleCount;
      lm.unlit.count = visibleCount;
    }
  }

  function refresh() {
    if (lampMeshes.length === 0) {
      return;
    }
    let changed = false;
    for (let k = 0; k < visibleCount; k++) {
      const i = visible[k];
      const code = codeOf(i);
      if (code === lastCode[k]) {
        continue;
      }
      lastCode[k] = code;
      changed = true;
      for (const lm of lampMeshes) {
        const on = (code & lm.bit) !== 0;
        const litArr = lm.lit.instanceMatrix.array;
        const unlitArr = lm.unlit.instanceMatrix.array;
        for (let q = 0; q < 16; q++) {
          const v = matrices[i * 16 + q];
          const z0 = zero.elements[q];
          litArr[k * 16 + q] = on ? v : z0;
          unlitArr[k * 16 + q] = on ? z0 : v;
        }
      }
    }
    if (changed) {
      for (const lm of lampMeshes) {
        lm.lit.instanceMatrix.needsUpdate = true;
        lm.unlit.instanceMatrix.needsUpdate = true;
      }
    }
  }

  function dispose() {
    for (const m of [...meshes, ...lampMeshes.flatMap((lm) => [lm.lit, lm.unlit])]) {
      m.dispose();
    }
  }

  return {
    rebuild,
    refresh,
    dispose,
    get visible() {
      return visibleCount;
    }
  };
}

export function createSignalLights(world, net, parent, quality) {
  const layout = placeSignalLights(world, net);
  let root = assetRoot(world.assets && world.assets.traffic_light);
  const procedural = !root;
  if (!root) {
    root = proceduralLight();
  }
  const parts = extractParts(root, world);
  const group = new THREE.Group();
  group.name = 'traffic-lights';
  parent.add(group);
  const castShadow = quality !== 'low';
  const plain = layout.poles.filter((pl) => pl.type === 0).map((pl) => ({ x: pl.x, z: pl.z, matrix: (out, o) => compose(out, o, pl.x, pl.y, pl.z, 0, 0, 0, 1) }));
  const masts = layout.poles.filter((pl) => pl.type === 1);
  const mastItems = masts.map((pl) => ({ x: pl.x, z: pl.z, matrix: (out, o) => compose(out, o, pl.x, pl.y, pl.z, pl.armRot, 0, 0, 1) }));
  const armItems = masts.map((pl) => ({ x: pl.x, z: pl.z, matrix: (out, o) => compose(out, o, pl.x, pl.y, pl.z, pl.armRot, 0, 0, pl.arm) }));
  const vehicleItems = layout.vehicle.map((h) => ({ x: h.x, z: h.z, matrix: (out, o) => compose(out, o, h.x, h.y, h.z, h.rot, 0, h.push, 1) }));
  const pedItems = layout.ped.map((h) => ({ x: h.x, z: h.z, matrix: (out, o) => compose(out, o, h.x, h.y, h.z, h.rot, h.push, 0, 1) }));
  const ctrlFrame = new Int32Array(Math.max(1, net.signals.length)).fill(-1);
  const ctrlCode = new Int32Array(Math.max(1, net.signals.length) * 2);
  const pedFrame = new Int32Array(Math.max(1, net.signals.length)).fill(-1);
  const pedCode = new Int32Array(Math.max(1, net.signals.length) * 2);
  let frame = 0;
  const vehicleCode = (i) => {
    const h = layout.vehicle[i];
    if (ctrlFrame[h.ctrl] !== frame) {
      ctrlFrame[h.ctrl] = frame;
      ctrlCode[h.ctrl * 2] = net.lampState(h.ctrl, 0);
      ctrlCode[h.ctrl * 2 + 1] = net.lampState(h.ctrl, 1);
    }
    return ctrlCode[h.ctrl * 2 + h.group];
  };
  const pedLampCode = (i) => {
    const h = layout.ped[i];
    if (pedFrame[h.ctrl] !== frame) {
      pedFrame[h.ctrl] = frame;
      pedCode[h.ctrl * 2] = net.pedLamp(h.ctrl, 0) ? 16 : 8;
      pedCode[h.ctrl * 2 + 1] = net.pedLamp(h.ctrl, 1) ? 16 : 8;
    }
    return pedCode[h.ctrl * 2 + (h.group > 0 ? 1 : 0)];
  };
  const none = () => 0;
  const sets = [
    createSet(group, parts.pole, plain, CAP.pole, none, castShadow),
    createSet(group, parts.mast, mastItems, CAP.mast, none, castShadow),
    createSet(group, parts.arm, armItems, CAP.mast, none, castShadow),
    createSet(group, parts.vehicle, vehicleItems, CAP.vehicle, vehicleCode, castShadow),
    createSet(group, parts.ped, pedItems, CAP.ped, pedLampCode, false)
  ];
  const radius = RADIUS[quality] || RADIUS.medium;
  let refX = Infinity;
  let refZ = Infinity;

  function update(x, z, force) {
    frame++;
    if (force || (x - refX) * (x - refX) + (z - refZ) * (z - refZ) > REBUILD_MOVE * REBUILD_MOVE) {
      refX = x;
      refZ = z;
      for (const set of sets) {
        set.rebuild(x, z, radius);
      }
    }
    for (const set of sets) {
      set.refresh();
    }
  }

  function dispose() {
    parent.remove(group);
    for (const set of sets) {
      set.dispose();
    }
    for (const key of Object.keys(parts)) {
      for (const part of parts[key].statics) {
        part.geometry.dispose();
        part.material.dispose();
      }
      for (const lamp of parts[key].lamps) {
        if (lamp) {
          lamp.geometry.dispose();
          if (lamp.lit.map) {
            lamp.lit.map.dispose();
          }
          lamp.lit.dispose();
          lamp.unlit.dispose();
        }
      }
    }
  }

  return {
    count: layout.poles.length,
    placements: layout.poles,
    heads: { vehicle: layout.vehicle.length, ped: layout.ped.length },
    stats: layout.stats,
    laneDistance: layout.laneDistance,
    roadHit: layout.roadHit,
    procedural,
    group,
    get visible() {
      return sets[3].visible;
    },
    update,
    dispose
  };
}
