import * as THREE from 'three';

const WIRE_HEIGHT = 5.8;
const WIRE_HALF = 0.3;
const WIRE_THICK = 0.018;
const POLE_SPACING = 32;
const POLE_END_GAP = 14;
const POLE_HEIGHT = 8.4;
const ARM_RISE = 0.85;
const STAY_RISE = 1.1;
const KERB_MAX = 15;
const KERB_STEP = 0.75;
const POLE_MERGE = 7;
const TILE = 420;
const CELL = 32;
const WIRE_DRAW = 520;
const POLE_DRAW = 420;
const REFRESH = 0.3;
const PAIR_RANGE = 6.5;
const FOOT = new Set(['footway', 'steps', 'path', 'pedestrian', 'track', 'cycleway', 'bridleway', 'corridor']);
const TROLLEY = new Set(['trolleybus']);

function isTrolley(route) {
  return !!route && (TROLLEY.has(route.mode) || TROLLEY.has(route.vehicle));
}

function laneHeights(net, lane) {
  if (typeof net.laneY === 'function') {
    const y = net.laneY(lane);
    if (y && y.length === lane.pts.length / 2) {
      return y;
    }
  }
  return new Float32Array(lane.pts.length / 2);
}

function kerbDistance(surface, x, z, y, nx, nz) {
  if (!surface || typeof surface.roadAt !== 'function') {
    return -1;
  }
  const hit = {};
  for (let d = 2; d <= KERB_MAX; d += KERB_STEP) {
    const r = surface.roadAt(x + nx * d, z + nz * d, y, hit);
    if (!r || FOOT.has(r.cls)) {
      return d;
    }
  }
  return -1;
}

function groundY(world, x, z, hint) {
  const s = world.surface;
  if (s && typeof s.heightAt === 'function') {
    const v = s.heightAt(x, z, hint);
    if (Number.isFinite(v)) {
      return v;
    }
  }
  if (typeof world.heightAt === 'function') {
    const v = world.heightAt(x, z);
    if (Number.isFinite(v)) {
      return v;
    }
  }
  return hint;
}

function tileKey(x, z) {
  return `${Math.floor(x / TILE)}:${Math.floor(z / TILE)}`;
}

function pushRibbon(pos, ax, ay, az, bx, by, bz, nx, nz) {
  const h = WIRE_THICK * 0.5;
  const ox = nx * h;
  const oz = nz * h;
  pos.push(
    ax, ay - h, az, bx, by - h, bz, bx, by + h, bz,
    ax, ay - h, az, bx, by + h, bz, ax, ay + h, az,
    ax - ox, ay, az - oz, bx - ox, by, bz - oz, bx + ox, by, bz + oz,
    ax - ox, ay, az - oz, bx + ox, by, bz + oz, ax + ox, ay, az + oz
  );
}

export function wiredRoutes(routes) {
  const list = Array.isArray(routes) ? routes : routes && Array.isArray(routes.routes) ? routes.routes : [];
  return list.filter(isTrolley);
}

export function createWires(world, net, routes, options = {}) {
  const group = new THREE.Group();
  group.name = 'trolley-wires';
  const chosen = wiredRoutes(routes);
  const laneSet = new Set();
  for (const route of chosen) {
    let ids = [];
    try {
      ids = net.routeToLanes(route) || [];
    } catch (error) {
      ids = [];
    }
    for (const id of ids) {
      laneSet.add(id);
    }
  }
  const lanes = [...laneSet].map((id) => net.lanes[id]).filter((l) => l && l.pts && l.pts.length >= 4);
  let segCount = 0;
  for (const lane of lanes) {
    segCount += lane.pts.length / 2 - 1;
  }
  const segAx = new Float32Array(segCount);
  const segAz = new Float32Array(segCount);
  const segBx = new Float32Array(segCount);
  const segBz = new Float32Array(segCount);
  const segAy = new Float32Array(segCount);
  const segBy = new Float32Array(segCount);
  const cells = new Map();
  const tiles = new Map();
  const poles = [];
  const poleGrid = new Map();
  let si = 0;

  function cellOf(x, z) {
    return `${Math.floor(x / CELL)}:${Math.floor(z / CELL)}`;
  }

  function addToCells(i) {
    const minX = Math.min(segAx[i], segBx[i]) - PAIR_RANGE;
    const maxX = Math.max(segAx[i], segBx[i]) + PAIR_RANGE;
    const minZ = Math.min(segAz[i], segBz[i]) - PAIR_RANGE;
    const maxZ = Math.max(segAz[i], segBz[i]) + PAIR_RANGE;
    for (let cx = Math.floor(minX / CELL); cx <= Math.floor(maxX / CELL); cx++) {
      for (let cz = Math.floor(minZ / CELL); cz <= Math.floor(maxZ / CELL); cz++) {
        const key = `${cx}:${cz}`;
        let list = cells.get(key);
        if (!list) {
          list = [];
          cells.set(key, list);
        }
        list.push(i);
      }
    }
  }

  function tileOf(x, z) {
    const key = tileKey(x, z);
    let tile = tiles.get(key);
    if (!tile) {
      tile = { key, pos: [], cx: (Math.floor(x / TILE) + 0.5) * TILE, cz: (Math.floor(z / TILE) + 0.5) * TILE, mesh: null };
      tiles.set(key, tile);
    }
    return tile;
  }

  function nearPole(x, z) {
    const gx = Math.floor(x / POLE_MERGE);
    const gz = Math.floor(z / POLE_MERGE);
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        const list = poleGrid.get(`${gx + a}:${gz + b}`);
        if (!list) {
          continue;
        }
        for (const p of list) {
          const dx = p.x - x;
          const dz = p.z - z;
          if (dx * dx + dz * dz < POLE_MERGE * POLE_MERGE) {
            return true;
          }
        }
      }
    }
    return false;
  }

  function addPole(p) {
    const key = `${Math.floor(p.x / POLE_MERGE)}:${Math.floor(p.z / POLE_MERGE)}`;
    let list = poleGrid.get(key);
    if (!list) {
      list = [];
      poleGrid.set(key, list);
    }
    list.push(p);
    poles.push(p);
  }

  for (const lane of lanes) {
    const p = lane.pts;
    const n = p.length / 2;
    const ys = laneHeights(net, lane);
    for (let k = 0; k + 1 < n; k++) {
      const ax = p[k * 2];
      const az = p[k * 2 + 1];
      const bx = p[k * 2 + 2];
      const bz = p[k * 2 + 3];
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.sqrt(dx * dx + dz * dz);
      if (!(len > 1e-3)) {
        segAx[si] = ax;
        segAz[si] = az;
        segBx[si] = ax;
        segBz[si] = az;
        segAy[si] = ys[k] + WIRE_HEIGHT;
        segBy[si] = ys[k] + WIRE_HEIGHT;
        si++;
        continue;
      }
      segAx[si] = ax;
      segAz[si] = az;
      segBx[si] = bx;
      segBz[si] = bz;
      segAy[si] = ys[k] + WIRE_HEIGHT;
      segBy[si] = ys[k + 1] + WIRE_HEIGHT;
      addToCells(si);
      const nx = -dz / len;
      const nz = dx / len;
      const tile = tileOf((ax + bx) * 0.5, (az + bz) * 0.5);
      for (const side of [-WIRE_HALF, WIRE_HALF]) {
        pushRibbon(tile.pos, ax + nx * side, segAy[si], az + nz * side, bx + nx * side, segBy[si], bz + nz * side, nx, nz);
      }
      si++;
    }
    if (lane.isConnector || !(lane.length > POLE_END_GAP * 2 + 4)) {
      continue;
    }
    const count = Math.max(1, Math.floor((lane.length - POLE_END_GAP * 2) / POLE_SPACING));
    const step = (lane.length - POLE_END_GAP * 2) / count;
    for (let c = 0; c <= count; c++) {
      const s = POLE_END_GAP + c * step;
      let k = 0;
      while (k + 2 < n && lane.s[k + 1] < s) {
        k++;
      }
      const s0 = lane.s[k];
      const s1 = lane.s[k + 1];
      const t = s1 > s0 ? Math.min(1, Math.max(0, (s - s0) / (s1 - s0))) : 0;
      const ax = p[k * 2];
      const az = p[k * 2 + 1];
      const dx = p[k * 2 + 2] - ax;
      const dz = p[k * 2 + 3] - az;
      const len = Math.sqrt(dx * dx + dz * dz) || 1;
      const x = ax + dx * t;
      const z = az + dz * t;
      const y = ys[k] + (ys[k + 1] - ys[k]) * t;
      const rx = -dz / len;
      const rz = dx / len;
      const kerb = kerbDistance(world.surface, x, z, y, rx, rz);
      if (kerb < 0) {
        continue;
      }
      const reach = kerb + 0.55;
      const px = x + rx * reach;
      const pz = z + rz * reach;
      if (nearPole(px, pz)) {
        continue;
      }
      const base = groundY(world, px, pz, y);
      const wy = y + WIRE_HEIGHT;
      const armY = Math.max(wy + ARM_RISE, base + 4.5);
      addPole({ x: px, z: pz, y: base, yaw: Math.atan2(rz, -rx), reach, armY, height: Math.max(POLE_HEIGHT, armY - base + STAY_RISE + 0.4) });
      const tile = tileOf(x, z);
      for (const side of [-WIRE_HALF, WIRE_HALF]) {
        const hx = x + rx * side;
        const hz = z + rz * side;
        pushRibbon(tile.pos, hx, armY, hz, hx + 0.001, wy + 0.02, hz, rx, rz);
      }
    }
  }

  const wireMat = new THREE.MeshStandardMaterial({ color: 0x2f2b27, roughness: 0.55, metalness: 0.45, side: THREE.DoubleSide });
  wireMat.name = 'TrolleyWire';
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x737a74, roughness: 0.7, metalness: 0.25 });
  poleMat.name = 'TrolleyPole';
  if (world.atmosphere && typeof world.atmosphere.applyTo === 'function') {
    world.atmosphere.applyTo(wireMat);
    world.atmosphere.applyTo(poleMat);
  }

  const tileList = [];
  let triangles = 0;
  for (const tile of tiles.values()) {
    if (tile.pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(tile.pos, 3));
      g.computeVertexNormals();
      g.computeBoundingSphere();
      tile.mesh = new THREE.Mesh(g, wireMat);
      tile.mesh.name = `wires_${tile.key}`;
      tile.mesh.castShadow = false;
      tile.mesh.receiveShadow = false;
      tile.mesh.matrixAutoUpdate = false;
      group.add(tile.mesh);
      triangles += tile.pos.length / 9;
    }
    tile.pos = null;
    tileList.push(tile);
  }

  const poleGeo = new THREE.CylinderGeometry(0.085, 0.13, POLE_HEIGHT, 8, 1, false);
  poleGeo.translate(0, POLE_HEIGHT / 2, 0);
  const armGeo = new THREE.CylinderGeometry(0.045, 0.055, 1, 6, 1, true);
  armGeo.rotateZ(Math.PI / 2);
  armGeo.translate(0.5, 0, 0);
  const stayGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 5, 1, true);
  stayGeo.rotateZ(Math.PI / 2);
  stayGeo.translate(0.5, 0, 0);
  const cap = Math.max(1, Math.min(poles.length, options.maxPoles || 900));
  const poleMesh = new THREE.InstancedMesh(poleGeo, poleMat, cap);
  const armMesh = new THREE.InstancedMesh(armGeo, poleMat, cap);
  const stayMesh = new THREE.InstancedMesh(stayGeo, poleMat, cap);
  for (const m of [poleMesh, armMesh, stayMesh]) {
    m.count = 0;
    m.frustumCulled = false;
    m.castShadow = false;
    m.receiveShadow = false;
    group.add(m);
  }
  poleMesh.name = 'trolley_poles';
  armMesh.name = 'trolley_arms';
  stayMesh.name = 'trolley_stays';
  if (world.scene) {
    world.scene.add(group);
  }

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  let timer = 0;
  let lastX = Infinity;
  let lastZ = Infinity;
  let shown = 0;

  function repack(cx, cz) {
    let n = 0;
    for (let i = 0; i < poles.length && n < cap; i++) {
      const p = poles[i];
      const dx = p.x - cx;
      const dz = p.z - cz;
      if (dx * dx + dz * dz > POLE_DRAW * POLE_DRAW) {
        continue;
      }
      v.set(p.x, p.y, p.z);
      q.setFromEuler(e.set(0, p.yaw, 0, 'YXZ'));
      sc.set(1, p.height / POLE_HEIGHT, 1);
      m4.compose(v, q, sc);
      poleMesh.setMatrixAt(n, m4);
      const armLen = p.reach + WIRE_HALF + 0.15;
      v.set(p.x, p.armY, p.z);
      sc.set(armLen, 1, 1);
      m4.compose(v, q, sc);
      armMesh.setMatrixAt(n, m4);
      const stayLen = Math.sqrt(p.reach * p.reach + STAY_RISE * STAY_RISE);
      v.set(p.x, p.armY + STAY_RISE, p.z);
      q.setFromEuler(e.set(0, p.yaw, -Math.atan2(STAY_RISE, p.reach), 'YXZ'));
      sc.set(stayLen, 1, 1);
      m4.compose(v, q, sc);
      stayMesh.setMatrixAt(n, m4);
      n++;
    }
    shown = n;
    for (const m of [poleMesh, armMesh, stayMesh]) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
    }
  }

  function update(dt, camera) {
    const cam = camera || world.camera;
    if (!cam) {
      return;
    }
    timer -= dt > 0 ? dt : 0;
    if (timer > 0) {
      return;
    }
    timer = REFRESH;
    const cx = cam.position.x;
    const cz = cam.position.z;
    for (let i = 0; i < tileList.length; i++) {
      const t = tileList[i];
      const dx = t.cx - cx;
      const dz = t.cz - cz;
      const on = dx * dx + dz * dz < (WIRE_DRAW + TILE) * (WIRE_DRAW + TILE);
      if (t.mesh) {
        t.mesh.visible = on;
      }
    }
    const mx = cx - lastX;
    const mz = cz - lastZ;
    if (mx * mx + mz * mz > 30 * 30) {
      lastX = cx;
      lastZ = cz;
      repack(cx, cz);
    }
  }

  function pairAt(x, z, heading, out) {
    const o = out || { found: false, x: 0, z: 0, y: 0, dx: 0, dz: -1, side: WIRE_HALF, dist: 0 };
    o.found = false;
    o.side = WIRE_HALF;
    const list = cells.get(cellOf(x, z));
    if (!list) {
      return o;
    }
    const fx = Math.sin(heading);
    const fz = -Math.cos(heading);
    let best = PAIR_RANGE * PAIR_RANGE;
    for (let k = 0; k < list.length; k++) {
      const i = list[k];
      const ex = segBx[i] - segAx[i];
      const ez = segBz[i] - segAz[i];
      const l2 = ex * ex + ez * ez;
      if (!(l2 > 1e-6)) {
        continue;
      }
      const l = Math.sqrt(l2);
      if ((ex * fx + ez * fz) / l < 0.5) {
        continue;
      }
      let t = ((x - segAx[i]) * ex + (z - segAz[i]) * ez) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = segAx[i] + ex * t;
      const pz = segAz[i] + ez * t;
      const d2 = (px - x) * (px - x) + (pz - z) * (pz - z);
      if (d2 < best) {
        best = d2;
        o.found = true;
        o.x = px;
        o.z = pz;
        o.y = segAy[i] + (segBy[i] - segAy[i]) * t;
        o.dx = ex / l;
        o.dz = ez / l;
        o.dist = Math.sqrt(d2);
      }
    }
    return o;
  }

  function covers(x, z, heading) {
    return pairAt(x, z, heading, scratch).found;
  }

  const scratch = { found: false, x: 0, z: 0, y: 0, dx: 0, dz: -1, side: WIRE_HALF, dist: 0 };

  function dispose() {
    if (group.parent) {
      group.parent.remove(group);
    }
    for (const t of tileList) {
      if (t.mesh) {
        t.mesh.geometry.dispose();
      }
    }
    poleGeo.dispose();
    armGeo.dispose();
    stayGeo.dispose();
    wireMat.dispose();
    poleMat.dispose();
    poleMesh.dispose();
    armMesh.dispose();
    stayMesh.dispose();
  }

  return {
    group,
    routes: chosen.map((r) => r.id),
    height: WIRE_HEIGHT,
    spacing: WIRE_HALF * 2,
    update,
    pairAt,
    covers,
    stats() {
      return { routes: chosen.length, lanes: lanes.length, segments: segCount, tiles: tileList.length, triangles, poles: poles.length, polesShown: shown };
    },
    dispose
  };
}
