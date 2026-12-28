import * as THREE from 'three';
import { createHumanInstances, liveBoneSource } from './vat.js';
import { CLIP, SEAT_DROP, createPose, sampleClip, copyFrame, forwardKinematics, writeSkin, collapseBone, solveTwoBone, aimHand, copyBones, setWorldRotation, rotateBoneWorld, bonePosition, restFingers, curlFingers } from './humans.js';

const DEFAULT_SEAT = { x: -0.72, top: 1.15, z: -4.36, floor: 0.62 };
const CUSHION_SINK = 0.035;
const NEUTRAL = 1.38;
const REGRIP_LIMIT = 0.75;
const REGRIP_BACK = 0.45;
const SLIDE_LIMIT = 1.05;
const SETTLE_OFF = 0.3;
const SETTLE_TIME = 0.45;
const REGRIP_TIME = 0.22;
const EYE_UP = 0.075;
const EYE_FORWARD = 0.1;
const RIM_TUBE = 0.018;
const PALM_DEPTH = 0.016;
const GRIP_SPAN = 0.078;
const LEAN_MIN = 0.06;
const LEAN_MAX = 0.24;
const SHIFT_MAX = 0.09;
const REACH_FRACTION = 0.95;
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);

function wrap(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

export function createDriver(world, bus, humans) {
  const model = bus && bus.model ? bus.model : null;
  const inner = model ? model.inner || model.bodyPivot || model.object3d : bus.object3d;
  const SEAT = model && model.driverSeat ? model.driverSeat : DEFAULT_SEAT;
  const FLOOR = Number.isFinite(SEAT.floor) ? SEAT.floor : DEFAULT_SEAT.floor;
  const entry = humans.byId.get('m08') || humans.avatars.find((a) => a.tags.includes('driver')) || humans.avatars[0];
  const gd = humans.genders[entry.gender];
  const n = gd.n;
  const live = liveBoneSource(n);
  const instances = createHumanInstances(humans, { capacity: 1, lods: ['near', 'far'], castShadow: false, bones: live, avatars: [entry.index], atmosphere: world.atmosphere, name: 'driver' });
  const object3d = instances.group;
  if (world.scene) {
    world.scene.add(object3d);
  }
  const origin = new THREE.Vector3(SEAT.x, SEAT.top - SEAT_DROP - CUSHION_SINK, SEAT.z);
  const pose = createPose(n);
  const fist = createPose(n);
  copyFrame(gd, CLIP.sit, 0, fist);
  forwardKinematics(gd, fist);
  restFingers(gd, fist, 'R');
  restFingers(gd, fist, 'L');
  curlFingers(gd, fist, 'R', 1.0, 0.75);
  curlFingers(gd, fist, 'L', 1.0, 0.75);
  const rightFingers = gd.hands.R.fingers;
  const leftFingers = gd.hands.L.fingers;
  const headBone = gd.names.indexOf('Head');
  const neckBone = gd.names.indexOf('Neck');
  const spine0 = gd.names.indexOf('Spine');
  const spine1 = gd.names.indexOf('Spine1');
  const spine2 = gd.names.indexOf('Spine2');
  const footRest = { L: new THREE.Quaternion(), R: new THREE.Quaternion() };

  const steer = model && model.steering ? model.steering.node : null;
  const wheel = { ok: false, radius: 0.24, centre: new THREE.Vector3(), up: new THREE.Vector3(), right: new THREE.Vector3(), toDriver: new THREE.Vector3(), localU: new THREE.Vector3(), localR: new THREE.Vector3(), centreLocal: new THREE.Vector3() };
  const nodeToInner = new THREE.Matrix4();
  const innerInv = new THREE.Matrix4();
  const innerWorld = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const tq = new THREE.Quaternion();
  const tv = new THREE.Vector3();
  const tv2 = new THREE.Vector3();
  const radial = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const long = new THREE.Vector3();
  const thumb = new THREE.Vector3();
  const target = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const rimPoint = new THREE.Vector3();
  const hands = {
    L: { side: 'L', sign: -1, grip: 0, moving: 0, fromPsi: 0, point: new THREE.Vector3(), psi: -NEUTRAL },
    R: { side: 'R', sign: 1, grip: 0, moving: 0, fromPsi: 0, point: new THREE.Vector3(), psi: NEUTRAL }
  };
  const sway = { pitch: 0, roll: 0, vPitch: 0, vRoll: 0 };
  let lean = LEAN_MIN;
  let firstPerson = false;
  let clock = 0;
  let glance = 0;
  let glanceUntil = 0;
  let nextGlance = 4;
  let headYaw = 0;
  let headPitch = 0;
  let lastWheel = NaN;
  let steady = 0;
  let disposed = false;

  function measureWheel() {
    if (!steer) {
      return;
    }
    inner.updateWorldMatrix(true, false);
    steer.updateWorldMatrix(true, true);
    innerInv.copy(inner.matrixWorld).invert();
    const nodeInv = steer.matrixWorld.clone().invert();
    const box = new THREE.Box3();
    const part = new THREE.Box3();
    steer.traverse((o) => {
      if (o.isMesh && o.geometry) {
        if (!o.geometry.boundingBox) {
          o.geometry.computeBoundingBox();
        }
        part.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(nodeInv, o.matrixWorld));
        box.union(part);
      }
    });
    if (box.isEmpty()) {
      return;
    }
    nodeToInner.multiplyMatrices(innerInv, steer.matrixWorld);
    const sx = box.max.x - box.min.x;
    const sz = box.max.z - box.min.z;
    const outer = Math.max(sx, sz) * 0.5;
    const cl = new THREE.Vector3((box.min.x + box.max.x) / 2, 0, (box.min.z + box.max.z) / 2);
    let rimY = 0;
    let rimR = 0;
    let rimN = 0;
    const p = new THREE.Vector3();
    steer.traverse((o) => {
      const position = o.isMesh && o.geometry ? o.geometry.attributes.position : null;
      if (!position) {
        return;
      }
      const m = new THREE.Matrix4().multiplyMatrices(nodeInv, o.matrixWorld);
      for (let k = 0; k < position.count; k++) {
        p.fromBufferAttribute(position, k).applyMatrix4(m);
        const r = Math.hypot(p.x - cl.x, p.z - cl.z);
        if (r > outer * 0.8) {
          rimY += p.y;
          rimR += r;
          rimN++;
        }
      }
    });
    cl.y = rimN ? rimY / rimN : (box.min.y + box.max.y) / 2;
    wheel.radius = Math.max(0.15, Math.min(0.32, rimN ? rimR / rimN : outer - RIM_TUBE));
    wheel.centreLocal.copy(cl);
    wheel.centre.copy(cl).applyMatrix4(nodeToInner);
    const axis = new THREE.Vector3(0, 1, 0).transformDirection(nodeToInner);
    const eye = new THREE.Vector3(SEAT.x, 1.95, SEAT.z);
    if (axis.dot(tv.subVectors(eye, wheel.centre)) < 0) {
      axis.negate();
    }
    wheel.toDriver.copy(axis);
    wheel.up.set(0, 1, 0).addScaledVector(axis, -axis.y).normalize();
    wheel.right.crossVectors(wheel.up, axis).normalize();
    if (wheel.right.x < 0) {
      wheel.right.negate();
    }
    const toNode = nodeToInner.clone().invert();
    wheel.localU.copy(wheel.up).transformDirection(toNode);
    wheel.localR.copy(wheel.right).transformDirection(toNode);
    wheel.ok = true;
    hands.L.grip = -NEUTRAL;
    hands.R.grip = NEUTRAL;
  }

  function gripPoint(grip, out) {
    out.copy(wheel.centreLocal).addScaledVector(wheel.localU, Math.cos(grip) * wheel.radius).addScaledVector(wheel.localR, Math.sin(grip) * wheel.radius);
    return out.applyMatrix4(nodeToInner);
  }

  function visualAngle(point) {
    tv.subVectors(point, wheel.centre);
    return Math.atan2(tv.dot(wheel.right), tv.dot(wheel.up));
  }

  function wristFor(psi, sign, lift, out) {
    radial.copy(wheel.up).multiplyScalar(Math.cos(psi)).addScaledVector(wheel.right, Math.sin(psi));
    tangent.copy(wheel.up).multiplyScalar(-Math.sin(psi)).addScaledVector(wheel.right, Math.cos(psi));
    if (tangent.dot(wheel.up) < 0 || (Math.abs(tangent.dot(wheel.up)) < 0.05 && sign > 0)) {
      tangent.negate();
    }
    rimPoint.copy(wheel.centre).addScaledVector(radial, wheel.radius);
    long.copy(wheel.toDriver).multiplyScalar(-0.8).addScaledVector(radial, -0.42).normalize();
    thumb.copy(tangent);
    out.copy(rimPoint).addScaledVector(radial, RIM_TUBE + PALM_DEPTH).addScaledVector(long, -GRIP_SPAN);
    if (lift > 0) {
      out.addScaledVector(wheel.toDriver, lift * 0.07).addScaledVector(radial, lift * 0.035);
    }
    return out;
  }

  function updateHands(dt, wheelAngle) {
    if (Number.isFinite(wheelAngle)) {
      const rate = Number.isFinite(lastWheel) && dt > 0 ? Math.abs(wheelAngle - lastWheel) / dt : 0;
      lastWheel = wheelAngle;
      steady = rate < 0.35 ? steady + dt : 0;
    }
    inner.updateWorldMatrix(true, false);
    steer.updateWorldMatrix(true, false);
    innerInv.copy(inner.matrixWorld).invert();
    nodeToInner.multiplyMatrices(innerInv, steer.matrixWorld);
    const L = hands.L;
    const R = hands.R;
    for (let k = 0; k < 2; k++) {
      const h = k === 0 ? L : R;
      const other = k === 0 ? R : L;
      gripPoint(h.grip, h.point);
      h.psi = visualAngle(h.point);
      const neutral = h.sign * NEUTRAL;
      let off = wrap(h.psi - neutral);
      if (Math.abs(off) > SLIDE_LIMIT) {
        h.grip -= Math.sign(off) * (Math.abs(off) - SLIDE_LIMIT);
        gripPoint(h.grip, h.point);
        h.psi = visualAngle(h.point);
        off = wrap(h.psi - neutral);
      }
      if (h.moving > 0) {
        h.moving = Math.max(0, h.moving - dt / REGRIP_TIME);
      } else if (other.moving === 0 && (Math.abs(off) > REGRIP_LIMIT || (steady > SETTLE_TIME && Math.abs(off) > SETTLE_OFF))) {
        h.fromPsi = h.psi;
        const want = Math.abs(off) > REGRIP_LIMIT ? neutral - Math.sign(off) * REGRIP_BACK : neutral;
        h.grip += wrap(want - h.psi);
        h.moving = 1;
        gripPoint(h.grip, h.point);
        h.psi = visualAngle(h.point);
      }
    }
  }

  function placeHand(h) {
    let psi = h.psi;
    let lift = 0;
    if (h.moving > 0) {
      const s = 1 - h.moving;
      const e = s * s * (3 - 2 * s);
      psi = h.fromPsi + wrap(h.psi - h.fromPsi) * e;
      lift = Math.sin(Math.PI * s);
    }
    wristFor(psi, h.sign, lift, target);
    target.sub(origin);
    const hand = gd.hands[h.side];
    bonePosition(pose, hand.upper, pole);
    pole.x += h.sign * 0.5;
    pole.y -= 0.6;
    pole.z += 0.05;
    solveTwoBone(gd, pose, hand.upper, hand.fore, hand.hand, target, pole);
    aimHand(gd, pose, h.side, long, thumb);
  }

  function placeFoot(side, x, y, z) {
    const hand = gd.hands[side];
    const rest = footRest[side];
    pose.world[hand.foot].decompose(tv, rest, tv2);
    target.set(x, y, z);
    pole.set(x, 0.7, z - 0.4);
    solveTwoBone(gd, pose, hand.thigh, hand.calf, hand.foot, target, pole);
    setWorldRotation(gd, pose, hand.foot, rest);
  }

  function bendSpine(pitch, roll) {
    tq.setFromAxisAngle(AXIS_X, -pitch * 0.55);
    rotateBoneWorld(gd, pose, spine0, tq);
    forwardKinematics(gd, pose);
    tq.setFromAxisAngle(AXIS_X, -pitch * 0.45);
    rotateBoneWorld(gd, pose, spine1, tq);
    forwardKinematics(gd, pose);
    if (Math.abs(roll) > 1e-4) {
      tq.setFromAxisAngle(AXIS_Z, roll);
      rotateBoneWorld(gd, pose, spine1, tq);
      forwardKinematics(gd, pose);
    }
    tq.setFromAxisAngle(AXIS_X, pitch * 0.75);
    rotateBoneWorld(gd, pose, neckBone, tq);
    forwardKinematics(gd, pose);
  }

  function turnHead(yaw, pitch) {
    if (Math.abs(yaw) > 1e-4) {
      tq.setFromAxisAngle(AXIS_Y, yaw * 0.12);
      rotateBoneWorld(gd, pose, spine1, tq);
      forwardKinematics(gd, pose);
      tq.setFromAxisAngle(AXIS_Y, yaw * 0.18);
      rotateBoneWorld(gd, pose, spine2, tq);
      forwardKinematics(gd, pose);
      tq.setFromAxisAngle(AXIS_Y, yaw * 0.3);
      rotateBoneWorld(gd, pose, neckBone, tq);
      forwardKinematics(gd, pose);
      tq.setFromAxisAngle(AXIS_Y, yaw * 0.4);
      rotateBoneWorld(gd, pose, headBone, tq);
    }
    if (Math.abs(pitch) > 1e-4) {
      forwardKinematics(gd, pose);
      tq.setFromAxisAngle(AXIS_X, pitch * 0.6);
      rotateBoneWorld(gd, pose, headBone, tq);
    }
  }

  function restPose(leanAngle) {
    sampleClip(gd, CLIP.sit, 0, pose);
    forwardKinematics(gd, pose);
    bendSpine(leanAngle, 0);
  }

  function reachDeficit(leanAngle) {
    restPose(leanAngle);
    let need = -Infinity;
    for (const key of ['L', 'R']) {
      const hand = gd.hands[key];
      const shoulder = bonePosition(pose, hand.upper, new THREE.Vector3()).add(origin);
      const elbow = bonePosition(pose, hand.fore, new THREE.Vector3());
      const wrist = bonePosition(pose, hand.hand, new THREE.Vector3());
      const upperLen = elbow.distanceTo(bonePosition(pose, hand.upper, new THREE.Vector3()));
      const reach = (upperLen + wrist.distanceTo(elbow)) * REACH_FRACTION;
      const w = wristFor(hands[key].sign * NEUTRAL, hands[key].sign, 0, new THREE.Vector3());
      need = Math.max(need, w.distanceTo(shoulder) - reach);
    }
    return need;
  }

  function fitReach() {
    if (!wheel.ok) {
      lean = LEAN_MIN;
      return 0;
    }
    for (let a = LEAN_MIN; a <= LEAN_MAX + 1e-6; a += 0.02) {
      if (reachDeficit(a) <= 0) {
        lean = a;
        return 0;
      }
    }
    lean = LEAN_MAX;
    const shift = Math.max(0, Math.min(SHIFT_MAX, reachDeficit(LEAN_MAX) * 1.1));
    origin.z -= shift;
    return shift;
  }

  function eyePoint() {
    restPose(lean);
    const e = pose.world[headBone].elements;
    return new THREE.Vector3(origin.x + e[12], origin.y + e[13] + EYE_UP, origin.z + e[14] - EYE_FORWARD);
  }

  measureWheel();
  const reachShift = fitReach();
  const eye = eyePoint();
  if (model && model.driverEye) {
    model.driverEye.position.copy(eye);
    model.driverEye.updateMatrixWorld();
  }

  function updateSway(dt, bs) {
    const accel = Number.isFinite(bs.accel) ? Math.max(-5, Math.min(5, bs.accel)) : 0;
    const lat = Number.isFinite(bs.latAccel) ? Math.max(-5, Math.min(5, bs.latAccel)) : 0;
    const k = 30;
    const c = 7;
    sway.vPitch += dt * (k * (-accel * 0.012 - sway.pitch) - c * sway.vPitch);
    sway.pitch += dt * sway.vPitch;
    sway.vRoll += dt * (k * (lat * 0.01 - sway.roll) - c * sway.vRoll);
    sway.roll += dt * sway.vRoll;
  }

  function update(dt, steerAngle, busState) {
    if (disposed) {
      return;
    }
    const step = dt > 0 ? Math.min(dt, 0.1) : 0;
    clock += step;
    const bs = busState || bus.state || {};
    updateSway(step, bs);
    sampleClip(gd, CLIP.sit, clock * 0.8, pose);
    copyBones(fist, pose, rightFingers);
    copyBones(fist, pose, leftFingers);
    forwardKinematics(gd, pose);
    bendSpine(lean + sway.pitch, sway.roll);
    const throttle = Number.isFinite(bs.throttle) ? bs.throttle : 0;
    const brake = Number.isFinite(bs.brake) ? bs.brake : 0;
    const floorY = FLOOR - origin.y + 0.1;
    placeFoot('L', -0.17, floorY, -0.6);
    forwardKinematics(gd, pose);
    const onBrake = brake > 0.05 || (throttle < 0.05 && Math.abs(bs.speed || 0) < 0.3);
    placeFoot('R', onBrake ? -0.02 : 0.1, floorY + 0.05 + (onBrake ? 0.02 : 0), -0.66 - (onBrake ? brake : throttle) * 0.05);
    forwardKinematics(gd, pose);
    const look = world.cabLook;
    let wantYaw = 0;
    let wantPitch = 0;
    if (firstPerson && look && look.active) {
      wantYaw = Math.max(-1.5, Math.min(1.5, look.yaw));
      wantPitch = Math.max(-0.6, Math.min(0.4, look.pitch));
    } else {
      if (clock > nextGlance) {
        glance = (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.5);
        glanceUntil = clock + 0.7 + Math.random() * 0.8;
        nextGlance = clock + 4 + Math.random() * 7;
      }
      wantYaw = clock < glanceUntil ? glance : (Number.isFinite(steerAngle) ? Math.max(-0.35, Math.min(0.35, steerAngle * 0.05)) : 0);
    }
    const k = Math.min(1, step * 6);
    headYaw += (wantYaw - headYaw) * k;
    headPitch += (wantPitch - headPitch) * k;
    turnHead(headYaw, headPitch);
    forwardKinematics(gd, pose);
    if (wheel.ok && steer) {
      updateHands(step, steerAngle);
      placeHand(hands.L);
      placeHand(hands.R);
      forwardKinematics(gd, pose);
    }
    writeSkin(gd, pose, live.data, 0);
    if (firstPerson) {
      collapseBone(gd, pose, live.data, 0, headBone, neckBone);
    }
    live.texture.needsUpdate = true;
    inner.updateWorldMatrix(true, false);
    innerWorld.copy(inner.matrixWorld);
    local.makeTranslation(origin.x, origin.y, origin.z);
    local.premultiply(innerWorld);
    instances.begin();
    instances.matrix.set(local.elements);
    const a = instances.anim;
    a[0] = 0;
    a[1] = 0;
    a[2] = 0;
    a[3] = -100;
    a[4] = -1;
    a[5] = 0;
    a[6] = 0;
    a[7] = 0;
    const camera = world.camera;
    tv.setFromMatrixPosition(local);
    const d2 = camera ? camera.position.distanceToSquared(tv) : 0;
    if (d2 < 220 * 220) {
      instances.push(entry.index, d2 > 40 * 40 ? 1 : 0, false);
    }
    instances.end();
    instances.setTime(clock);
  }

  return {
    object3d,
    avatar: entry.id,
    eye,
    reachShift,
    get lean() {
      return lean;
    },
    wheelRadius: wheel.radius,
    update,
    setFirstPerson(on) {
      firstPerson = !!on;
    },
    get firstPerson() {
      return firstPerson;
    },
    handPositions(outL, outR) {
      inner.updateWorldMatrix(true, false);
      if (outL) {
        bonePosition(pose, gd.hands.L.hand, outL).add(origin).applyMatrix4(inner.matrixWorld);
      }
      if (outR) {
        bonePosition(pose, gd.hands.R.hand, outR).add(origin).applyMatrix4(inner.matrixWorld);
      }
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      instances.dispose();
      live.texture.dispose();
      if (object3d.parent) {
        object3d.parent.remove(object3d);
      }
    }
  };
}
