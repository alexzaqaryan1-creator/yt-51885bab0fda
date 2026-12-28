import * as THREE from 'three';
import { createHumanInstances } from './vat.js';
import { CLIP, FADE_TIME } from './humans.js';
import { busFloorY } from './busmodel.js';

const NO_CLIP = 255;
const S_EMPTY = 0;
const S_WALK = 1;
const S_SIT_DOWN = 2;
const S_SEATED = 3;
const S_STANDING = 4;
const S_RISE = 5;
const S_EXIT = 6;
const WAYPOINTS = 5;
const WALK_SPEED = 0.85;
const NEAR_RANGE = 34;
const DRAW_RANGE = 170;
const BUS_RADIUS = 7.5;
const SIT_PIVOT = 0.6;
const HANDOFF_AGE = 25;
const INSTANT_DROP = 25;
const IS_WALK = new Uint8Array(256);
IS_WALK[CLIP.walk] = 1;
IS_WALK[CLIP.walk_slow] = 1;
IS_WALK[CLIP.walk_fast] = 1;
IS_WALK[CLIP.walk_phone] = 1;
const SEATED_IDLE = [[CLIP.sit, 0.5], [CLIP.sit_look, 0.2], [CLIP.sit_phone, 0.22], [CLIP.sit_talk, 0.08]];
const STANDING_FREE = [[CLIP.idle, 0.35], [CLIP.idle2, 0.2], [CLIP.phone_text, 0.3], [CLIP.look, 0.15]];
const GESTURES = {
  talk: [CLIP.sit_talk, CLIP.talk],
  complain: [CLIP.sit_angry, CLIP.angry],
  fan: [CLIP.sit_fan, CLIP.touch_face],
  phone: [CLIP.sit_phone, CLIP.phone_talk],
  hold: [CLIP.sit, CLIP.hold_rail]
};

function fallbackLayout() {
  const seats = [];
  for (let k = 0; k < 10; k++) {
    for (const x of [-0.97, -0.525, 0.525, 0.97]) {
      seats.push({ x, z: -3 + k * 0.8 + 0.09, y: 0.36, top: 0.83, side: x < 0 ? -1 : 1, aisle: Math.abs(x) < 0.6, approachZ: -3 + k * 0.8 - 0.37, floor: 0.34, cushionZ: -3 + k * 0.8 });
    }
  }
  const standing = [];
  for (let z = -3.3; z <= 4.5; z += 0.62) {
    standing.push({ x: 0.2, z, y: 0.34, heading: 0, hold: 'rail' });
  }
  return { seats, standing, doors: [{ index: 0, x: 0.95, z: -4.35 }, { index: 1, x: 0.95, z: -0.5 }, { index: 2, x: 0.95, z: 4.35 }], aisleX: 0, aisleMin: -3.75, aisleMax: 5.4, floorY: () => 0.34 };
}

function weighted(list, rand) {
  let r = rand();
  for (let k = 0; k < list.length; k++) {
    r -= list[k][1];
    if (r <= 0) {
      return list[k][0];
    }
  }
  return list[0][0];
}

export function createCabinPassengers(world, bus, humans) {
  const model = bus && bus.model ? bus.model : null;
  const layout = model && model.interior ? model.interior : fallbackLayout();
  const inner = model ? model.inner || model.bodyPivot || model.object3d : bus.object3d;
  const bodies = model && Array.isArray(model.bodies) && model.bodies.length ? model.bodies : [{ inner, z0: 0 }];
  const split = bodies.length > 1 && Number.isFinite(layout.split) ? layout.split : Infinity;
  const floorAt = typeof layout.floorY === 'function' ? layout.floorY : busFloorY;
  const aisleCentre = Number.isFinite(layout.aisleX) ? layout.aisleX : 0;
  const entryX = Number.isFinite(layout.entryX) ? layout.entryX : 0.3;
  const seats = layout.seats;
  const standing = layout.standing;
  const seatCount = seats.length;
  const places = seatCount + standing.length;
  const rng = typeof world.rng === 'function' ? world.rng(0xcab1) : Math.random;
  const busLength = bus.spec && bus.spec.length > 0 ? bus.spec.length : 12;
  const busCentreZ = bus.spec && Number.isFinite(bus.spec.bodyCentreZ) ? bus.spec.bodyCentreZ : 0;
  const radius = Math.max(BUS_RADIUS, busLength * 0.5 + 1.5);
  const instances = createHumanInstances(humans, { capacity: Math.max(16, places), castShadow: false, atmosphere: world.atmosphere, name: 'cabin' });
  const object3d = instances.group;
  object3d.name = 'cabin-passengers';
  if (world.scene) {
    world.scene.add(object3d);
  }

  const state = new Uint8Array(places);
  const avatar = new Uint8Array(places);
  const px = new Float32Array(places);
  const pz = new Float32Array(places);
  const py = new Float32Array(places);
  const head = new Float32Array(places);
  const goalHead = new Float32Array(places);
  const scale = new Float32Array(places);
  const sway = new Float32Array(places);
  const wpX = new Float32Array(places * WAYPOINTS);
  const wpZ = new Float32Array(places * WAYPOINTS);
  const wpN = new Uint8Array(places);
  const wpI = new Uint8Array(places);
  const clip = new Uint8Array(places).fill(NO_CLIP);
  const param = new Float32Array(places);
  const rate = new Float32Array(places);
  const prevClip = new Int16Array(places).fill(-1);
  const prevParam = new Float32Array(places);
  const prevRate = new Float32Array(places);
  const fadeAt = new Float32Array(places);
  const lockUntil = new Float32Array(places);
  const walkPhase = new Float32Array(places);
  const walkSpeed = new Float32Array(places).fill(1);
  const baseClip = new Uint8Array(places);
  const gestureClip = new Uint8Array(places).fill(NO_CLIP);
  const gestureUntil = new Float32Array(places);
  const nextIdle = new Float32Array(places);
  const order = new Int32Array(places);
  let logical = 0;
  let present = 0;
  let clock = 0;
  let disposed = false;
  let lastVisible = 0;

  const innerWorld = new THREE.Matrix4();
  const bodyWorld = bodies.map(() => new THREE.Matrix4());
  const local = new THREE.Matrix4();
  const tmp = new THREE.Matrix4();
  const swayRot = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const v3 = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const sphere = new THREE.Sphere(new THREE.Vector3(), radius);
  const frustum = new THREE.Frustum();
  const projScreen = new THREE.Matrix4();
  const springs = { pitch: 0, roll: 0, bob: 0, vPitch: 0, vRoll: 0, vBob: 0 };

  function crowdHandoff() {
    const crowd = world.crowd || null;
    return crowd && crowd.handoff ? crowd : null;
  }

  function isSeat(i) {
    return i < seatCount;
  }

  function placeOf(i) {
    return i < seatCount ? seats[i] : standing[i - seatCount];
  }

  function setAnim(i, c, fade) {
    if (clip[i] === c) {
      return;
    }
    if (fade && clip[i] !== NO_CLIP) {
      prevClip[i] = clip[i];
      prevParam[i] = param[i];
      prevRate[i] = rate[i];
      fadeAt[i] = clock;
    } else {
      prevClip[i] = -1;
    }
    clip[i] = c;
    if (IS_WALK[c]) {
      rate[i] = 0;
      param[i] = walkPhase[i];
    } else {
      rate[i] = 0.9 + rng() * 0.2;
      param[i] = rng() * 20;
    }
  }

  function playOnce(i, c, duration) {
    setAnim(i, c, false);
    const r = Math.max(1, duration / 2.6);
    rate[i] = r;
    param[i] = clock;
    lockUntil[i] = clock + duration / r;
    return duration / r;
  }

  function settledClip(i) {
    if (gestureClip[i] !== NO_CLIP && clock < gestureUntil[i]) {
      return gestureClip[i];
    }
    return baseClip[i];
  }

  function chooseBase(i) {
    if (isSeat(i)) {
      baseClip[i] = weighted(SEATED_IDLE, rng);
    } else {
      const spot = standing[i - seatCount];
      baseClip[i] = spot.hold === 'rail' ? (rng() < 0.8 ? CLIP.hold_rail : CLIP.phone_text) : weighted(STANDING_FREE, rng);
    }
    nextIdle[i] = clock + 18 + rng() * 30;
  }

  function addWaypoint(i, x, z) {
    const n = wpN[i];
    if (n >= WAYPOINTS) {
      return;
    }
    wpX[i * WAYPOINTS + n] = x;
    wpZ[i * WAYPOINTS + n] = z;
    wpN[i] = n + 1;
  }

  function aisleX(i) {
    const p = placeOf(i);
    return sideOfAisle(p.x);
  }

  function sideOfAisle(x) {
    return aisleCentre + (x < aisleCentre - 0.05 ? -0.08 : 0.08);
  }

  function bodyOf(z) {
    return z > split ? 1 : 0;
  }

  function doorIndexFor(lf) {
    let best = 1;
    let bestD = Infinity;
    for (let d = 0; d < layout.doors.length; d++) {
      const cost = Math.abs(-layout.doors[d].z - lf);
      if (cost < bestD) {
        bestD = cost;
        best = d;
      }
    }
    return best;
  }

  function nearestDoor(x, z) {
    let best = 0;
    let bestD = Infinity;
    const b = bodyOf(z);
    for (let d = 0; d < layout.doors.length; d++) {
      const dz = Math.abs(layout.doors[d].z - z) + Math.abs(layout.doors[d].x - x) * 0.3 + (bodyOf(layout.doors[d].z) === b ? 0 : 50);
      if (dz < bestD) {
        bestD = dz;
        best = d;
      }
    }
    return best;
  }

  function settle(i) {
    const p = placeOf(i);
    px[i] = p.x;
    pz[i] = p.z;
    head[i] = isSeat(i) ? 0 : p.heading;
    goalHead[i] = head[i];
    chooseBase(i);
    if (isSeat(i)) {
      state[i] = S_SEATED;
      py[i] = p.y;
    } else {
      state[i] = S_STANDING;
      py[i] = floorAt(p.x, p.z);
    }
    setAnim(i, settledClip(i), false);
  }

  function freePlaces(seatsOnly, out) {
    let n = 0;
    const end = seatsOnly ? seatCount : places;
    for (let i = seatsOnly ? 0 : seatCount; i < end; i++) {
      if (state[i] === S_EMPTY) {
        out[n++] = i;
      }
    }
    return n;
  }

  function sameBody(n, doorZ) {
    if (doorZ === null || split === Infinity) {
      return n;
    }
    const b = bodyOf(doorZ);
    let m = 0;
    for (let k = 0; k < n; k++) {
      if (bodyOf(placeOf(order[k]).z) === b) {
        order[m++] = order[k];
      }
    }
    return m;
  }

  function pickPlace(doorZ) {
    let n = sameBody(freePlaces(true, order), doorZ);
    if (n === 0) {
      n = sameBody(freePlaces(false, order), doorZ);
    }
    if (n === 0) {
      n = freePlaces(true, order) || freePlaces(false, order);
    }
    if (n === 0) {
      return -1;
    }
    if (doorZ === null || rng() < 0.35) {
      return order[Math.floor(rng() * n)];
    }
    let best = order[0];
    let bestCost = Infinity;
    for (let k = 0; k < n; k++) {
      const i = order[k];
      const p = placeOf(i);
      const cost = Math.abs(p.z - doorZ) + rng() * 3.5;
      if (cost < bestCost) {
        bestCost = cost;
        best = i;
      }
    }
    return best;
  }

  function addPassenger(walkIn, hint) {
    let door = -1;
    if (walkIn) {
      const doorCount = layout.doors.length;
      door = hint ? doorIndexFor(hint.lf) : doorCount < 2 ? 0 : rng() < 0.6 ? 0 : 1 + Math.floor(rng() * (doorCount - 1));
      door = Math.min(Math.max(0, door), doorCount - 1);
    }
    const doorPoint = door >= 0 ? layout.doors[door] : null;
    const i = pickPlace(doorPoint ? doorPoint.z : null);
    if (i < 0) {
      return false;
    }
    avatar[i] = hint && Number.isInteger(hint.avatar) ? hint.avatar : humans.pick(rng);
    scale[i] = 0.96 + rng() * 0.07;
    sway[i] = 0.7 + rng() * 0.6;
    walkPhase[i] = rng() * 2;
    walkSpeed[i] = humans.clipSpeed(avatar[i], CLIP.walk_slow);
    gestureClip[i] = NO_CLIP;
    clip[i] = NO_CLIP;
    lockUntil[i] = 0;
    present++;
    if (!doorPoint) {
      settle(i);
      return true;
    }
    const p = placeOf(i);
    px[i] = doorPoint.x;
    pz[i] = doorPoint.z;
    py[i] = floorAt(doorPoint.x, doorPoint.z);
    head[i] = -Math.PI / 2;
    wpN[i] = 0;
    wpI[i] = 0;
    const ax = aisleX(i);
    addWaypoint(i, entryX, doorPoint.z);
    if (isSeat(i)) {
      addWaypoint(i, ax, p.approachZ);
      addWaypoint(i, p.x, p.approachZ);
    } else {
      addWaypoint(i, ax, p.z);
      addWaypoint(i, p.x, p.z);
    }
    state[i] = S_WALK;
    setAnim(i, CLIP.walk_slow, false);
    return true;
  }

  function beginExit(i) {
    if (state[i] === S_SEATED || state[i] === S_SIT_DOWN) {
      state[i] = S_RISE;
      const p = placeOf(i);
      px[i] = p.x;
      pz[i] = p.z;
      head[i] = 0;
      playOnce(i, CLIP.stand_up, humans.clipDuration(avatar[i], CLIP.stand_up));
      return;
    }
    routeOut(i);
  }

  function routeOut(i) {
    const d = nearestDoor(px[i], pz[i]);
    const door = layout.doors[d];
    wpN[i] = 0;
    wpI[i] = 0;
    const ax = sideOfAisle(px[i]);
    addWaypoint(i, ax, pz[i]);
    addWaypoint(i, entryX, door.z);
    addWaypoint(i, door.x + 0.1, door.z);
    state[i] = S_EXIT;
    clip[i] = clip[i] === CLIP.stand_up ? NO_CLIP : clip[i];
    setAnim(i, CLIP.walk_slow, clip[i] !== NO_CLIP);
  }

  function removePassenger(i, instant) {
    if (instant) {
      state[i] = S_EMPTY;
      present--;
      return;
    }
    beginExit(i);
    present--;
  }

  function pickLeaver() {
    let best = -1;
    let bestCost = Infinity;
    for (let i = 0; i < places; i++) {
      const s = state[i];
      if (s === S_EMPTY || s === S_RISE || s === S_EXIT) {
        continue;
      }
      const p = placeOf(i);
      const d = layout.doors[nearestDoor(p.x, p.z)];
      const cost = Math.abs(d.z - p.z) * (isSeat(i) ? 1 : 0.6) + rng() * 6 + (s === S_WALK ? 20 : 0);
      if (cost < bestCost) {
        bestCost = cost;
        best = i;
      }
    }
    return best;
  }

  function setCount(n) {
    const target = Math.max(0, Math.floor(Number(n) || 0));
    logical = target;
    const want = Math.min(target, places);
    const doorsActive = bus.state && (bus.state.doorProgress > 0.05 || bus.state.doorsOpen);
    const crowd = crowdHandoff();
    while (present < want) {
      let hint = null;
      if (crowd && crowd.handoff.boarded.length) {
        const h = crowd.handoff.boarded.shift();
        if (crowd.sim && crowd.sim.clock - h.time < HANDOFF_AGE) {
          hint = h;
        }
      }
      if (!addPassenger(!!hint || doorsActive, hint)) {
        break;
      }
    }
    const instant = present - want > INSTANT_DROP || !doorsActive && !crowd;
    while (present > want) {
      const i = pickLeaver();
      if (i < 0) {
        break;
      }
      removePassenger(i, instant);
    }
  }

  function turnToward(i, target, dt, speed) {
    let diff = target - head[i];
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    head[i] += diff * Math.min(1, dt * speed);
    return Math.abs(diff);
  }

  function stepWalk(i, dt) {
    if (wpI[i] >= wpN[i]) {
      return true;
    }
    const k = i * WAYPOINTS + wpI[i];
    const dx = wpX[k] - px[i];
    const dz = wpZ[k] - pz[i];
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < 0.06) {
      wpI[i]++;
      return wpI[i] >= wpN[i];
    }
    const want = Math.atan2(dx, -dz);
    const off = turnToward(i, want, dt, 8);
    const speed = WALK_SPEED * (off > 1.2 ? 0.25 : 1);
    const step = Math.min(d, speed * dt);
    px[i] += (dx / d) * step;
    pz[i] += (dz / d) * step;
    const target = floorAt(px[i], pz[i]);
    py[i] += (target - py[i]) * Math.min(1, dt * 10);
    walkPhase[i] = (walkPhase[i] + dt * (speed / walkSpeed[i])) % 600;
    param[i] = walkPhase[i];
    return false;
  }

  function finishExit(i) {
    state[i] = S_EMPTY;
    const crowd = crowdHandoff();
    if (crowd) {
      const exits = crowd.handoff.exits;
      if (exits.length > 32) {
        exits.shift();
      }
      exits.push({ avatar: avatar[i], lf: -pz[i], time: crowd.sim ? crowd.sim.clock : 0 });
    }
  }

  function updatePassenger(i, dt) {
    const s = state[i];
    if (s === S_WALK) {
      if (stepWalk(i, dt)) {
        if (isSeat(i)) {
          const p = placeOf(i);
          if (turnToward(i, 0, dt, 6) < 0.08) {
            head[i] = 0;
            px[i] = p.x;
            pz[i] = p.z;
            py[i] = p.y;
            state[i] = S_SIT_DOWN;
            chooseBase(i);
            playOnce(i, CLIP.sit_down, humans.clipDuration(avatar[i], CLIP.sit_down));
          }
        } else {
          const p = placeOf(i);
          if (turnToward(i, p.heading, dt, 5) < 0.08) {
            state[i] = S_STANDING;
            chooseBase(i);
            setAnim(i, settledClip(i), true);
          }
        }
      }
      return;
    }
    if (s === S_SIT_DOWN) {
      if (clock >= lockUntil[i]) {
        state[i] = S_SEATED;
        setAnim(i, settledClip(i), true);
      }
      return;
    }
    if (s === S_RISE) {
      if (clock >= lockUntil[i]) {
        pz[i] -= 0.42;
        py[i] = floorAt(px[i], pz[i]);
        clip[i] = NO_CLIP;
        routeOut(i);
      }
      return;
    }
    if (s === S_EXIT) {
      if (stepWalk(i, dt)) {
        finishExit(i);
      }
      return;
    }
    if (s === S_SEATED || s === S_STANDING) {
      if (gestureClip[i] !== NO_CLIP && clock >= gestureUntil[i]) {
        gestureClip[i] = NO_CLIP;
      }
      if (clock >= nextIdle[i] && gestureClip[i] === NO_CLIP) {
        chooseBase(i);
      }
      if (s === S_STANDING) {
        turnToward(i, goalHead[i], dt, 3);
      }
      setAnim(i, settledClip(i), true);
    }
  }

  function updateSprings(dt, bs) {
    const accel = bs && Number.isFinite(bs.accel) ? Math.max(-6, Math.min(6, bs.accel)) : 0;
    const lat = bs && Number.isFinite(bs.latAccel) ? Math.max(-6, Math.min(6, bs.latAccel)) : 0;
    const jerk = bs && Number.isFinite(bs.bumpJerk) ? Math.max(-40, Math.min(40, bs.bumpJerk)) : 0;
    const h = Math.min(dt, 0.05);
    const k = 26;
    const c = 5.5;
    springs.vPitch += h * (k * (accel * 0.03 - springs.pitch) - c * springs.vPitch);
    springs.pitch += h * springs.vPitch;
    springs.vRoll += h * (k * (lat * 0.028 - springs.roll) - c * springs.vRoll);
    springs.roll += h * springs.vRoll;
    springs.vBob += h * (60 * (0 - springs.bob) - 7 * springs.vBob) + h * jerk * 0.004;
    springs.bob += h * springs.vBob;
  }

  function visible() {
    const camera = world.camera;
    if (!camera) {
      return true;
    }
    const root = bus.object3d || inner;
    root.updateWorldMatrix(true, false);
    centre.set(0, 1.5, busCentreZ).applyMatrix4(root.matrixWorld);
    sphere.center.copy(centre);
    const d = camera.position.distanceTo(centre);
    lastVisible = d;
    if (d > DRAW_RANGE) {
      return false;
    }
    if (d < radius + 1) {
      return true;
    }
    camera.updateMatrixWorld();
    projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreen);
    return frustum.intersectsSphere(sphere);
  }

  function writeInstance(i, near) {
    const seated = state[i] === S_SEATED || state[i] === S_SIT_DOWN || state[i] === S_RISE;
    const amount = seated ? 0.3 : state[i] === S_STANDING ? sway[i] : 0.6;
    euler.set(springs.pitch * amount, 0, springs.roll * amount, 'XYZ');
    swayRot.makeRotationFromEuler(euler);
    const pivot = seated ? SIT_PIVOT : 0;
    local.makeTranslation(px[i], py[i] + pivot + springs.bob * (seated ? 0.4 : 1), pz[i]);
    local.multiply(swayRot);
    const s = scale[i];
    const c = Math.cos(head[i]) * s;
    const sn = Math.sin(head[i]) * s;
    tmp.set(c, 0, -sn, 0, 0, s, 0, -pivot, sn, 0, c, 0, 0, 0, 0, 1);
    local.multiply(tmp);
    const b = bodyOf(pz[i]);
    if (b > 0) {
      local.elements[14] -= bodies[b].z0;
    }
    tmp.multiplyMatrices(b > 0 ? bodyWorld[b] : innerWorld, local);
    instances.matrix.set(tmp.elements);
    const a = instances.anim;
    a[0] = clip[i];
    a[1] = param[i];
    a[2] = rate[i];
    a[3] = fadeAt[i];
    a[4] = prevClip[i] >= 0 && clock - fadeAt[i] < FADE_TIME ? prevClip[i] : -1;
    a[5] = prevParam[i];
    a[6] = prevRate[i];
    a[7] = 0;
    instances.push(avatar[i], near ? 0 : 1, false);
  }

  function update(dt, busState) {
    if (disposed) {
      return;
    }
    const step = dt > 0 ? Math.min(dt, 0.1) : 0;
    clock += step;
    updateSprings(step, busState || bus.state);
    for (let i = 0; i < places; i++) {
      if (state[i] !== S_EMPTY) {
        updatePassenger(i, step);
      }
    }
    instances.begin();
    if (visible()) {
      inner.updateWorldMatrix(true, false);
      innerWorld.copy(inner.matrixWorld);
      for (let b = 1; b < bodies.length; b++) {
        bodies[b].inner.updateWorldMatrix(true, false);
        bodyWorld[b].copy(bodies[b].inner.matrixWorld);
      }
      const near = lastVisible < NEAR_RANGE;
      for (let i = 0; i < places; i++) {
        if (state[i] !== S_EMPTY) {
          writeInstance(i, near);
        }
      }
    }
    instances.end();
    instances.setTime(clock);
  }

  function occupiedSettled(i) {
    return i >= 0 && i < places && (state[i] === S_SEATED || state[i] === S_STANDING);
  }

  function localToWorld(x, y, z, out) {
    const b = bodyOf(z);
    const body = b > 0 ? bodies[b].inner : inner;
    body.updateWorldMatrix(true, false);
    v3.set(x, y, b > 0 ? z - bodies[b].z0 : z).applyMatrix4(body.matrixWorld);
    out.x = v3.x;
    out.y = v3.y;
    out.z = v3.z;
    return out;
  }

  return {
    object3d,
    instances,
    layout,
    get count() {
      return logical;
    },
    get present() {
      return present;
    },
    capacitySeated: seatCount,
    capacity: places,
    setCount,
    seatWorldPosition(i, out) {
      if (!out || i < 0 || i >= places || state[i] === S_EMPTY) {
        return null;
      }
      const p = placeOf(i);
      return localToWorld(p.x, isSeat(i) ? p.top : floorAt(p.x, p.z), isSeat(i) ? p.cushionZ : p.z, out);
    },
    headWorldPosition(i, out) {
      if (!out || i < 0 || i >= places || state[i] === S_EMPTY) {
        return null;
      }
      const seated = state[i] === S_SEATED || state[i] === S_SIT_DOWN;
      const s = scale[i];
      const h = humans.avatars[avatar[i]].height * s;
      if (seated) {
        const p = placeOf(i);
        return localToWorld(px[i], p.top + h * 0.43, pz[i] - 0.05, out);
      }
      return localToWorld(px[i], py[i] + h * 0.93, pz[i], out);
    },
    randomOccupied(rand) {
      const r = typeof rand === 'function' ? rand : rng;
      let n = 0;
      for (let i = 0; i < places; i++) {
        if (occupiedSettled(i)) {
          order[n++] = i;
        }
      }
      return n ? order[Math.floor(r() * n) % n] : -1;
    },
    gesture(i, kind) {
      if (!occupiedSettled(i)) {
        return false;
      }
      const pair = GESTURES[kind];
      if (!pair) {
        return false;
      }
      gestureClip[i] = isSeat(i) ? pair[0] : pair[1];
      gestureUntil[i] = clock + 4 + rng() * 2.5;
      setAnim(i, gestureClip[i], true);
      return true;
    },
    passengerAt(i) {
      if (i < 0 || i >= places || state[i] === S_EMPTY) {
        return null;
      }
      return { avatar: humans.avatars[avatar[i]].id, seated: isSeat(i), state: state[i], x: px[i], y: py[i], z: pz[i], clip: humans.clipNames[clip[i]] || null };
    },
    update,
    stats() {
      return { logical, present, places, ...instances.stats() };
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      instances.dispose();
      if (object3d.parent) {
        object3d.parent.remove(object3d);
      }
    }
  };
}

export function attachOnboard(world, bus, humans, createDriver) {
  if (!humans || !bus) {
    return null;
  }
  let cabin = null;
  let driver = null;
  try {
    cabin = createCabinPassengers(world, bus, humans);
  } catch (error) {
    console.warn('cabin passengers unavailable', error);
  }
  try {
    driver = typeof createDriver === 'function' ? createDriver(world, bus, humans) : null;
  } catch (error) {
    console.warn('driver unavailable', error);
  }
  world.cabin = cabin;
  world.driver = driver;
  bus.cabin = cabin;
  bus.driver = driver;
  const crowd = world.crowd;
  if (crowd && crowd.handoff && cabin) {
    crowd.handoff.cabin = true;
  }
  return {
    cabin,
    driver,
    update(dt, cams) {
      if (driver) {
        driver.setFirstPerson(!!cams && cams.view === 'cab');
        driver.update(dt, bus.state ? bus.state.steeringWheelAngle : 0, bus.state);
      }
      if (cabin) {
        cabin.update(dt, bus.state);
      }
    },
    dispose() {
      if (crowd && crowd.handoff) {
        crowd.handoff.cabin = false;
      }
      if (cabin) {
        cabin.dispose();
      }
      if (driver) {
        driver.dispose();
      }
      if (world.cabin === cabin) {
        world.cabin = null;
      }
      if (world.driver === driver) {
        world.driver = null;
      }
      bus.cabin = null;
      bus.driver = null;
    }
  };
}
