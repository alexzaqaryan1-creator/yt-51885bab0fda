import { Vector3 } from 'three';

const RADIUS = 45;
const MAX = 64;
const DIESEL = { truck: 1, bus: 1, minibus: 0.7, van: 0.45 };
const TICK = 0.08;

export function createVehicleFx(world, fx, options = {}) {
  const getTraffic = options.traffic || (() => null);
  const getBus = options.bus || (() => null);
  const heightAt = (x, z) => (world.surface && world.surface.heightAt ? world.surface.heightAt(x, z) : world.heightAt ? world.heightAt(x, z) : 0);
  const buf = [];
  const lastSpeed = new Float32Array(4096);
  const pos = new Vector3();
  const vel = new Vector3();
  let clock = 0;
  let busCarry = 0;
  let busLast = 0;
  let enabled = true;

  function emitRear(o, kind, lift, back) {
    const fx0 = Math.sin(o.heading);
    const fz0 = -Math.cos(o.heading);
    const half = o.length * 0.5 + back;
    const y = Number.isFinite(o.y) ? o.y : heightAt(o.x, o.z);
    pos.set(o.x - fx0 * half, y + lift, o.z - fz0 * half);
    vel.set(-fx0 * 0.8 + fx0 * o.speed * 0.6, 0, -fz0 * 0.8 + fz0 * o.speed * 0.6);
    fx.puff(kind, pos, vel);
  }

  function emitWheels(x, y, z, heading, length, width, speed, kind) {
    const fx0 = Math.sin(heading);
    const fz0 = -Math.cos(heading);
    const rx = fz0 * -1;
    const rz = fx0;
    const back = length * 0.32;
    for (let s = -1; s <= 1; s += 2) {
      pos.set(x - fx0 * back + rx * s * width * 0.45, y + 0.15, z - fz0 * back + rz * s * width * 0.45);
      vel.set(fx0 * speed * 0.35 + rx * s * 0.6, 0, fz0 * speed * 0.35 + rz * s * 0.6);
      fx.puff(kind, pos, vel);
    }
  }

  function update(dt, env = {}) {
    if (!enabled || !(dt > 0)) {
      return;
    }
    const wet = env.wet || 0;
    const snow = env.snow || 0;
    const camera = world.camera;
    clock += dt;
    if (clock >= TICK) {
      const step = clock;
      clock = 0;
      const traffic = getTraffic();
      if (traffic && typeof traffic.obstacles === 'function') {
        const n = Math.min(MAX, traffic.obstacles(camera.position.x, camera.position.z, RADIUS, buf) | 0);
        for (let i = 0; i < n; i++) {
          const o = buf[i];
          const id = o.id >= 0 && o.id < lastSpeed.length ? o.id : -1;
          const prev = id >= 0 ? lastSpeed[id] : o.speed;
          const accel = (o.speed - prev) / step;
          if (id >= 0) {
            lastSpeed[id] = o.speed;
          }
          const diesel = DIESEL[o.kind] || 0;
          if (diesel > 0) {
            const rate = o.speed < 0.5 ? 0.9 : accel > 0.4 ? 6 : 1.2;
            if (Math.random() < rate * diesel * step) {
              emitRear(o, 'exhaust', 0.45, 0.1);
            }
          }
          if (o.speed > 4 && (wet > 0.35 || snow > 0.3)) {
            const rate = Math.min(1, (o.speed - 4) / 10) * 8 * Math.max(wet, snow);
            if (Math.random() < rate * step) {
              const y = Number.isFinite(o.y) ? o.y : heightAt(o.x, o.z);
              emitWheels(o.x, y, o.z, o.heading, o.length, o.width, o.speed, snow > 0.3 ? 'slush' : 'spray');
            }
          }
        }
      }
    }
    const bus = getBus();
    const s = bus && bus.state;
    if (!s) {
      return;
    }
    const accel = (s.speed - busLast) / dt;
    busLast = s.speed;
    const throttle = typeof s.throttle === 'number' ? s.throttle : 0;
    const electric = options.electric ? options.electric() : false;
    if (!electric) {
      const rate = s.speed < 0.5 ? 1.2 : throttle > 0.6 && accel > 0.3 ? 9 * throttle : 0.8;
      busCarry += rate * dt;
      if (busCarry >= 1) {
        busCarry -= 1;
        const length = options.length ? options.length() : 12;
        emitRear({ x: s.x, z: s.z, y: s.y, heading: s.heading, length, speed: s.speed }, 'exhaust', 0.35, 0.05);
      }
    }
    if (s.speed > 4 && (wet > 0.35 || snow > 0.3) && Math.random() < Math.min(1, (s.speed - 4) / 10) * 10 * Math.max(wet, snow) * dt) {
      const length = options.length ? options.length() : 12;
      emitWheels(s.x, s.y, s.z, s.heading, length, 2.55, s.speed, snow > 0.3 ? 'slush' : 'spray');
    }
  }

  function setEnabled(on) {
    enabled = on !== false;
  }

  return { update, setEnabled };
}
