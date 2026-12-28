import * as THREE from 'three';

const MODES = ['cab', 'chase', 'top', 'rear'];
const LOOK_SENSITIVITY = 0.0022;
const ORBIT_SENSITIVITY = 0.004;
const MAX_YAW = 2.094;
const MAX_YAW_AISLE = 2.618;
const MIN_PITCH = -1.309;
const MAX_PITCH = 0.611;
const LOOK_SMOOTH = 14;
const CAB_NEAR = 0.06;
const CAB_FOV = 68;
const CAB_PITCH = -0.2;
const CAB_SHIFT_X = 0;
const CAB_SHIFT_Z = 0;
const NECK_RADIUS = 0.095;
const LEAN = 0.1;
const LEAN_AISLE = 0.3;
const RISE_AISLE = 0.06;
const REAR_FOV = 80;
const REAR_MOUNT = { y: 3.02, z: 6.3, pitch: -0.82 };
const GUIDE_START = 6.55;
const GUIDE_MARKS = [[1, 0xe8382c], [2, 0xf2c230], [4, 0x3cc85a]];
const GUIDE_HALF = 1.3;
const GUIDE_WIDTH = 0.045;
const GUIDE_Y = 0.04;
const REAR_GRACE = 0.6;
const TOP_FOV = 50;
const CHASE_DISTANCE = 17;
const CHASE_HEIGHT = 5.2;
const CHASE_STIFFNESS = 28;
const CLEARANCE = 1.4;
const MIN_ABOVE_BUS = 2.4;
const TERRAIN_LIFT = 0.8;
const TERRAIN_SPAN = 4;
const WALL_GAP = 0.6;
const PIVOT_Y = 2.6;
const ORBIT_RETURN_DELAY = 3;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function buildGuides() {
  const pos = [];
  const col = [];
  const color = new THREE.Color();
  const quad = (x0, z0, x1, z1, hex) => {
    color.setHex(hex);
    pos.push(x0, GUIDE_Y, z0, x1, GUIDE_Y, z0, x1, GUIDE_Y, z1, x0, GUIDE_Y, z0, x1, GUIDE_Y, z1, x0, GUIDE_Y, z1);
    for (let k = 0; k < 6; k++) {
      col.push(color.r, color.g, color.b);
    }
  };
  let from = GUIDE_START;
  for (const [metres, hex] of GUIDE_MARKS) {
    const to = GUIDE_START + metres;
    for (const side of [-1, 1]) {
      const x = side * GUIDE_HALF;
      quad(x - GUIDE_WIDTH, from, x + GUIDE_WIDTH, to, hex);
      quad(side < 0 ? x - GUIDE_WIDTH : x - 0.32, to - GUIDE_WIDTH, side < 0 ? x + 0.32 : x + GUIDE_WIDTH, to + GUIDE_WIDTH, hex);
    }
    from = to;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'rear_guides';
  mesh.renderOrder = 50;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}

export function createCameras(world, bus, options = {}) {
  const camera = world.camera;
  const dom = world.renderer && world.renderer.domElement ? world.renderer.domElement : null;
  const doc = typeof document !== 'undefined' ? document : null;
  const original = { near: camera.near, fov: camera.fov };
  const spec = bus.spec || {};
  const articulated = !!spec.articulated && !!(bus.model && bus.model.trailer);
  const hitchZ = articulated ? spec.hitchZ : 0;
  const rearZ = Number.isFinite(spec.bodyRearZ) ? spec.bodyRearZ : 6.35;
  const rearExtent = rearZ - hitchZ;
  const vehicleLength = spec.length > 0 ? spec.length : 12;
  const chaseBase = clamp(rearExtent + CHASE_DISTANCE - 6.35 + (vehicleLength - 12) * 0.3, 11, 26);
  const rearMount = { y: Number.isFinite(spec.bodyTopY) ? spec.bodyTopY + 0.1 : REAR_MOUNT.y, z: rearExtent - 0.05, pitch: REAR_MOUNT.pitch };
  const look = { yaw: 0, pitch: CAB_PITCH, yawTarget: 0, pitchTarget: CAB_PITCH, orbitYaw: 0, orbitPitch: 0, distance: chaseBase, topHeight: articulated ? 85 : 70, idle: 0 };
  const cabLook = { yaw: 0, pitch: CAB_PITCH, active: false };
  world.cabLook = cabLook;
  let rearTimer = 0;
  let view = 'chase';
  const head = { x: 0, z: 0, vx: 0, vz: 0 };
  const chasePos = new THREE.Vector3();
  const chaseVel = new THREE.Vector3();
  const target = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const lookQ = new THREE.Quaternion();
  const eyeQ = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const lookMatrix = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  let index = Math.max(0, MODES.indexOf(options.mode || 'chase'));
  let lockRefusedAt = -Infinity;
  let dragging = false;
  let pendingX = 0;
  let pendingY = 0;
  let snapChase = true;
  let disposed = false;
  let inspect = null;
  const guides = buildGuides();
  guides.position.z = rearExtent - 6.35;
  guides.scale.x = clamp((spec.width || 2.55) / 2.55, 0.7, 1.1);
  const guideParent = articulated ? bus.model.trailer.root : bus.object3d;
  if (guideParent) {
    guideParent.add(guides);
  }
  const inspectEye = new THREE.Vector3();
  const inspectAt = new THREE.Vector3();

  const api = {
    mode: MODES[index],
    get view() {
      return inspect ? 'inspect' : view;
    },
    look: cabLook,
    setLook(yaw, pitch, instant) {
      look.yawTarget = clamp(Number(yaw) || 0, -MAX_YAW_AISLE, MAX_YAW);
      look.pitchTarget = clamp(Number(pitch) || 0, MIN_PITCH, MAX_PITCH);
      if (instant) {
        look.yaw = look.yawTarget;
        look.pitch = look.pitchTarget;
      }
    },
    next,
    setMode,
    update,
    resetLook,
    dispose,
    setInspect(eyeLocal, targetLocal, worldSpace) {
      inspect = Array.isArray(eyeLocal) && Array.isArray(targetLocal) ? { eye: eyeLocal.slice(0, 3), at: targetLocal.slice(0, 3), world: worldSpace === true } : null;
      return !!inspect;
    },
    get pointerLocked() {
      return !!(doc && dom && doc.pointerLockElement === dom);
    }
  };

  function groundAt(x, z, hint) {
    if (world.surface && typeof world.surface.heightAt === 'function') {
      const y = world.surface.heightAt(x, z, hint);
      if (y === y) {
        return y;
      }
    }
    if (typeof world.heightAt === 'function') {
      const y = world.heightAt(x, z);
      if (y === y) {
        return y;
      }
    }
    return hint === hint && typeof hint === 'number' ? hint : 0;
  }

  function reversing() {
    const s = bus.state;
    return !!s && (s.gear === 'R' || (Number.isFinite(s.gearIndex) && s.gearIndex < 0));
  }

  function currentView(dt) {
    const mode = MODES[index];
    if (mode === 'rear' || mode === 'top') {
      return mode;
    }
    if (reversing()) {
      rearTimer = REAR_GRACE;
    } else {
      rearTimer = Math.max(0, rearTimer - (dt || 0));
    }
    return rearTimer > 0 ? 'rear' : mode;
  }

  function applyLens() {
    const mode = view;
    const near = mode === 'cab' || inspect ? CAB_NEAR : original.near;
    const fov = mode === 'cab' ? CAB_FOV : mode === 'top' ? TOP_FOV : mode === 'rear' ? REAR_FOV : original.fov;
    if (camera.near !== near || camera.fov !== fov) {
      camera.near = near;
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  function setMode(mode) {
    const i = MODES.indexOf(mode);
    if (i < 0) {
      return api.mode;
    }
    index = i;
    api.mode = MODES[index];
    view = currentView(0);
    snapChase = true;
    if (api.mode !== 'cab' && api.pointerLocked && doc.exitPointerLock) {
      doc.exitPointerLock();
    }
    applyLens();
    return api.mode;
  }

  function next() {
    return setMode(MODES[(index + 1) % MODES.length]);
  }

  function resetLook() {
    look.yawTarget = 0;
    look.pitchTarget = CAB_PITCH;
    look.orbitYaw = 0;
    look.orbitPitch = 0;
  }

  function addLook(dx, dy) {
    if (!dx && !dy) {
      return;
    }
    if (api.mode === 'cab') {
      look.yawTarget = clamp(look.yawTarget - dx * LOOK_SENSITIVITY, -MAX_YAW_AISLE, MAX_YAW);
      look.pitchTarget = clamp(look.pitchTarget - dy * LOOK_SENSITIVITY, MIN_PITCH, MAX_PITCH);
    } else {
      look.orbitYaw -= dx * ORBIT_SENSITIVITY;
      look.orbitPitch = clamp(look.orbitPitch - dy * ORBIT_SENSITIVITY, -0.25, 0.9);
      look.idle = 0;
    }
  }

  function requestLock() {
    if (!dom || !doc || performance.now() - lockRefusedAt < 1000 || typeof dom.requestPointerLock !== 'function' || api.pointerLocked) {
      return;
    }
    try {
      const result = dom.requestPointerLock();
      if (result && typeof result.catch === 'function') {
        result.catch(() => {
          lockRefusedAt = performance.now();
        });
      }
    } catch (error) {
      lockRefusedAt = performance.now();
    }
  }

  function onClick() {
    if (api.mode === 'cab') {
      requestLock();
    }
  }

  function onLockError() {
    lockRefusedAt = performance.now();
  }

  function onPointerDown(event) {
    if (event.button === 0 || event.button === 2) {
      dragging = true;
    }
  }

  function onPointerUp() {
    dragging = false;
  }

  function onPointerMove(event) {
    if (api.pointerLocked || dragging) {
      pendingX += event.movementX || 0;
      pendingY += event.movementY || 0;
    }
  }

  function onWheel(event) {
    if (api.mode === 'chase') {
      look.distance = clamp(look.distance * (event.deltaY > 0 ? 1.1 : 0.9), 7, 60);
    } else if (api.mode === 'top') {
      look.topHeight = clamp(look.topHeight * (event.deltaY > 0 ? 1.12 : 0.89), 20, 400);
    }
  }

  function onDoubleClick() {
    resetLook();
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  if (dom) {
    dom.addEventListener('click', onClick);
    dom.addEventListener('dblclick', onDoubleClick);
    dom.addEventListener('contextmenu', onContextMenu);
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('wheel', onWheel, { passive: true });
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('pointermove', onPointerMove);
  }
  if (doc) {
    doc.addEventListener('pointerlockerror', onLockError);
  }

  const pose = { h: 0, sin: 0, cos: 1, x: 0, y: 0, z: 0, fx: 0, fz: 0, fh: 0, rsin: 0, rcos: 1 };

  function busPose() {
    const o = bus.object3d;
    const h = -o.rotation.y;
    pose.fh = h;
    pose.fx = o.position.x;
    pose.fz = o.position.z;
    pose.h = h;
    pose.x = o.position.x;
    pose.y = o.position.y;
    pose.z = o.position.z;
    pose.rsin = Math.sin(h);
    pose.rcos = Math.cos(h);
    if (articulated) {
      const a = Number.isFinite(bus.state.articulation) ? bus.state.articulation : 0;
      pose.x = o.position.x - Math.sin(h) * hitchZ;
      pose.z = o.position.z + Math.cos(h) * hitchZ;
      pose.h = h + a * 0.6;
      pose.rsin = Math.sin(h + a);
      pose.rcos = Math.cos(h + a);
    }
    pose.sin = Math.sin(pose.h);
    pose.cos = Math.cos(pose.h);
    return pose;
  }

  function updateCab(dt) {
    const s = bus.state;
    const k = 60;
    const c = 2 * Math.sqrt(k) * 0.8;
    const tx = clamp(-s.latAccel * 0.012, -0.08, 0.08);
    const tz = clamp(s.accel * 0.014, -0.1, 0.1);
    head.vx += (k * (tx - head.x) - c * head.vx) * dt;
    head.vz += (k * (tz - head.z) - c * head.vz) * dt;
    head.x += head.vx * dt;
    head.z += head.vz * dt;
    const node = bus.driverEye;
    node.updateWorldMatrix(true, false);
    node.getWorldPosition(eye);
    node.getWorldQuaternion(eyeQ);
    const ks = 1 - Math.exp(-dt * LOOK_SMOOTH);
    look.yaw += (look.yawTarget - look.yaw) * ks;
    look.pitch += (look.pitchTarget - look.pitch) * ks;
    const sy = Math.sin(look.yaw);
    const cy = Math.cos(look.yaw);
    const turn = clamp((Math.abs(look.yaw) - 0.6) / 1.3, 0, 1);
    const ease = turn * turn * (3 - 2 * turn);
    const lean = ease * (look.yaw < 0 ? LEAN_AISLE : LEAN);
    const down = clamp(-look.pitch, 0, 1.4);
    const ox = -NECK_RADIUS * sy - Math.sign(sy) * lean;
    const oz = NECK_RADIUS - NECK_RADIUS * cy - Math.sin(down) * 0.05 + lean * 0.25;
    const oy = -Math.sin(down) * 0.03 + (look.yaw < 0 ? ease * RISE_AISLE : 0);
    offset.set(head.x + CAB_SHIFT_X + ox, oy, head.z + CAB_SHIFT_Z + oz).applyQuaternion(eyeQ);
    camera.position.copy(eye).add(offset);
    euler.set(look.pitch, look.yaw, 0, 'YXZ');
    lookQ.setFromEuler(euler);
    camera.quaternion.copy(eyeQ).multiply(lookQ);
  }

  function updateChase(dt, pose) {
    look.idle += dt;
    if (look.idle > ORBIT_RETURN_DELAY && !dragging) {
      const k = 1 - Math.exp(-dt * 1.5);
      look.orbitYaw += (Math.atan2(Math.sin(-look.orbitYaw), Math.cos(-look.orbitYaw))) * k;
      look.orbitPitch -= look.orbitPitch * k;
    }
    const angle = pose.h + look.orbitYaw;
    const sx = Math.sin(angle);
    const cz = Math.cos(angle);
    const dist = look.distance;
    const height = Math.max(MIN_ABOVE_BUS + 0.6, CHASE_HEIGHT * (dist / CHASE_DISTANCE) * (rearMount.y / REAR_MOUNT.y) + look.orbitPitch * dist);
    target.set(pose.x - sx * dist, pose.y + height, pose.z + cz * dist);
    if (snapChase) {
      chasePos.copy(target);
      chaseVel.set(0, 0, 0);
      snapChase = false;
    } else {
      const k = CHASE_STIFFNESS;
      const c = 2 * Math.sqrt(k);
      chaseVel.x += (k * (target.x - chasePos.x) - c * chaseVel.x) * dt;
      chaseVel.y += (k * (target.y - chasePos.y) - c * chaseVel.y) * dt;
      chaseVel.z += (k * (target.z - chasePos.z) - c * chaseVel.z) * dt;
      chasePos.addScaledVector(chaseVel, dt);
    }
    let floor = Math.max(groundAt(chasePos.x, chasePos.z, chasePos.y - 2) + CLEARANCE, pose.y + MIN_ABOVE_BUS);
    if (typeof world.heightAt === 'function') {
      const ty = world.heightAt(chasePos.x, chasePos.z);
      if (ty === ty && ty - pose.y < TERRAIN_SPAN && ty + TERRAIN_LIFT > floor) {
        floor = ty + TERRAIN_LIFT;
      }
    }
    if (chasePos.y < floor) {
      chasePos.y = floor;
      if (chaseVel.y < 0) {
        chaseVel.y = 0;
      }
    }
    camera.position.copy(chasePos);
    const collider = bus.collider;
    if (collider && typeof collider.rayBuildings === 'function') {
      const px = pose.x;
      const pz = pose.z;
      const dx = camera.position.x - px;
      const dz = camera.position.z - pz;
      const len = Math.sqrt(dx * dx + dz * dz);
      if (len > 1) {
        const ext = (len + WALL_GAP) / len;
        const t1 = collider.rayBuildings(px, pz, px + dx * ext, pz + dz * ext, pose.y + PIVOT_Y);
        const t2 = collider.rayBuildings(px, pz, px + dx * ext, pz + dz * ext, camera.position.y);
        const t = Math.min(t1, t2) * ext - WALL_GAP / len;
        if (t < 1) {
          const k = Math.max(0.12, t);
          camera.position.x = px + dx * k;
          camera.position.z = pz + dz * k;
          camera.position.y = Math.max(camera.position.y, pose.y + MIN_ABOVE_BUS + (1 - k) * 1.5);
        }
      }
    }
    const ahead = articulated ? hitchZ + 3 : 3;
    focus.set(pose.fx + Math.sin(pose.fh) * ahead, pose.y + 2.2 * (rearMount.y / REAR_MOUNT.y), pose.fz - Math.cos(pose.fh) * ahead);
    lookMatrix.lookAt(camera.position, focus, up);
    camera.quaternion.setFromRotationMatrix(lookMatrix);
  }

  function updateRear(pose) {
    const ux = pose.rsin;
    const uz = -pose.rcos;
    camera.position.set(pose.x - ux * rearMount.z, pose.y + rearMount.y, pose.z - uz * rearMount.z);
    const reach = 9;
    focus.set(camera.position.x - ux * reach, camera.position.y + Math.tan(rearMount.pitch) * reach, camera.position.z - uz * reach);
    lookMatrix.lookAt(camera.position, focus, up);
    camera.quaternion.setFromRotationMatrix(lookMatrix);
  }

  function updateTop(pose) {
    const hgt = look.topHeight;
    camera.position.set(pose.x - pose.sin * hgt * 0.18, pose.y + hgt, pose.z + pose.cos * hgt * 0.18);
    focus.set(pose.x + pose.sin * hgt * 0.08, pose.y, pose.z - pose.cos * hgt * 0.08);
    lookMatrix.lookAt(camera.position, focus, up);
    camera.quaternion.setFromRotationMatrix(lookMatrix);
  }

  function update(dt, pointer) {
    if (disposed) {
      return;
    }
    const step = clamp(dt || 0, 0, 0.1);
    if (pointer && (pointer.dx || pointer.dy)) {
      pendingX += pointer.dx || 0;
      pendingY += pointer.dy || 0;
    }
    addLook(pendingX, pendingY);
    pendingX = 0;
    pendingY = 0;
    const was = view;
    view = currentView(step);
    if (was !== view) {
      snapChase = true;
    }
    applyLens();
    busPose();
    if (view === 'cab') {
      updateCab(step);
    } else if (view === 'chase') {
      updateChase(step, pose);
    } else if (view === 'rear') {
      updateRear(pose);
    } else {
      updateTop(pose);
    }
    guides.visible = view === 'rear' && !inspect;
    if (inspect) {
      bus.object3d.updateWorldMatrix(true, false);
      inspectEye.fromArray(inspect.eye);
      inspectAt.fromArray(inspect.at);
      if (!inspect.world) {
        inspectEye.applyMatrix4(bus.object3d.matrixWorld);
        inspectAt.applyMatrix4(bus.object3d.matrixWorld);
      }
      camera.position.copy(inspectEye);
      lookMatrix.lookAt(inspectEye, inspectAt, up);
      camera.quaternion.setFromRotationMatrix(lookMatrix);
    }
    cabLook.yaw = look.yaw;
    cabLook.pitch = look.pitch;
    cabLook.active = view === 'cab';
    camera.updateMatrixWorld();
  }

  function dispose() {
    if (disposed) {
      return;
    }
    disposed = true;
    if (guides.parent) {
      guides.parent.remove(guides);
    }
    guides.geometry.dispose();
    guides.material.dispose();
    if (world.cabLook === cabLook) {
      world.cabLook = null;
    }
    if (dom) {
      dom.removeEventListener('click', onClick);
      dom.removeEventListener('dblclick', onDoubleClick);
      dom.removeEventListener('contextmenu', onContextMenu);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('wheel', onWheel);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('pointermove', onPointerMove);
    }
    if (doc) {
      doc.removeEventListener('pointerlockerror', onLockError);
      if (api.pointerLocked && doc.exitPointerLock) {
        doc.exitPointerLock();
      }
    }
    camera.near = original.near;
    camera.fov = original.fov;
    camera.updateProjectionMatrix();
  }

  view = currentView(0);
  applyLens();
  return api;
}
