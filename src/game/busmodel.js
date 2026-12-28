import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const FONT = '"Noto Sans Armenian", "Arial Armenian", "Mshtakan", "Sylfaen", "Segoe UI", "Arial Unicode MS", Arial, sans-serif';
const LED_ON = '#ff9a2e';
const LED_OFF = '#2a1606';
const LED_PITCH = 6;
const LED_ROWS = 19;
const PAGE_TIME = 2.6;
const DASH_W = 512;
const DASH_H = 192;
const DASH_PERIOD = 1 / 15;
const ROLL_CENTRE = 0.75;
const HEADLIGHT_CANDELA = 40;
const LAMP_LEVEL = { head: 2.6, drl: 0.5, tail: 1.1, brake: 2.4, indicator: 3.2, reverse: 2.2, cabinOn: 1.0, cabinOff: 0.05 };
const WHEELS = ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'];
const GEAR_LABELS = ['D', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8'];

function clampIndex(i) {
  return i < 0 ? 0 : i > 8 ? 8 : i | 0;
}
const LAMP_NODES = {
  head: ['light_head_L', 'light_head_R'],
  tail: ['light_tail_L', 'light_tail_R'],
  brake: ['light_brake_L', 'light_brake_R'],
  left: ['light_ind_FL', 'light_ind_RL'],
  right: ['light_ind_FR', 'light_ind_RR'],
  reverse: ['light_rev_L', 'light_rev_R']
};
const DEFAULT_DOORS = [
  { name: 'door_1_L', pivot: [1.245, 0.34, -3.75], axis: [0, 1, 0], openAngleDeg: 90 },
  { name: 'door_1_R', pivot: [1.245, 0.34, -4.95], axis: [0, 1, 0], openAngleDeg: -90 },
  { name: 'door_2_L', pivot: [1.245, 0.34, 0.1], axis: [0, 1, 0], openAngleDeg: 90 },
  { name: 'door_2_R', pivot: [1.245, 0.34, -1.1], axis: [0, 1, 0], openAngleDeg: -90 },
  { name: 'door_3_L', pivot: [1.245, 0.34, 4.95], axis: [0, 1, 0], openAngleDeg: 90 },
  { name: 'door_3_R', pivot: [1.245, 0.34, 3.75], axis: [0, 1, 0], openAngleDeg: -90 }
];

function makeCanvas(w, h) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h);
  }
  return null;
}

function canvasTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

function fallbackBus(spec, owned) {
  const root = new THREE.Group();
  root.name = 'Scene';
  const mat = (name, color, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ name, color, roughness: 0.5, metalness: 0, ...extra });
    owned.materials.push(m);
    return m;
  };
  const geo = (g) => {
    owned.geometries.push(g);
    return g;
  };
  const add = (parent, name, geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const L = spec.length;
  const W = spec.width;
  const cz = spec.bodyCentreZ;
  const body = new THREE.Group();
  body.name = 'body';
  root.add(body);
  add(body, 'body_shell', geo(new THREE.BoxGeometry(W, 1.1, L)), mat('Paint', 0xf2f3f5), 0, 0.85, cz);
  add(body, 'body_band', geo(new THREE.BoxGeometry(W + 0.01, 1.2, L - 0.4)), mat('Trim', 0x1c2228, { roughness: 0.2 }), 0, 2.0, cz);
  add(body, 'body_roof', geo(new THREE.BoxGeometry(W, 0.35, L)), mat('Paint2', 0xf2f3f5), 0, 2.77, cz);
  add(body, 'body_skirt', geo(new THREE.BoxGeometry(W + 0.02, 0.18, L)), mat('Accent', 0x1fc0a0), 0, 0.4, cz);
  const eye = new THREE.Object3D();
  eye.name = 'driver_eye';
  eye.position.set(-0.72, 1.86, -4.42);
  root.add(eye);
  const quad = (name, w, h, x, y, z, ry, matName) => {
    const g = geo(new THREE.PlaneGeometry(w, h));
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setY(i, 1 - uv.getY(i));
    }
    const m = add(root, name, g, mat(matName, 0x191919, { emissive: 0xffc43f }), x, y, z);
    m.rotation.y = ry;
    return m;
  };
  quad('dest_front', 1.9, 0.22, 0, 2.75, -L / 2 + cz - 0.01, Math.PI, 'Dest_Front');
  quad('dest_side', 1.1, 0.22, W / 2 + 0.01, 2.39, -3.05, Math.PI / 2, 'Dest_Side');
  quad('dest_rear', 0.7, 0.22, 0, 2.41, L / 2 + cz + 0.01, 0, 'Dest_Rear');
  const dash = quad('dash_cluster', 0.4, 0.15, -0.72, 1.34, -5.235, 0, 'Dash_Cluster');
  dash.rotation.x = -0.57;
  const wheelGeo = geo(new THREE.CylinderGeometry(spec.wheelRadius, spec.wheelRadius, 0.3, 20));
  wheelGeo.rotateZ(Math.PI / 2);
  const rubber = mat('Rubber', 0x292929, { roughness: 0.9 });
  const positions = [
    ['wheel_FL', -spec.trackFront / 2, -spec.wheelbase / 2],
    ['wheel_FR', spec.trackFront / 2, -spec.wheelbase / 2],
    ['wheel_RL', -spec.trackRear / 2, spec.wheelbase / 2],
    ['wheel_RR', spec.trackRear / 2, spec.wheelbase / 2]
  ];
  for (const [name, x, z] of positions) {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x, spec.wheelRadius, z);
    add(g, `${name}_1`, wheelGeo, rubber, 0, 0, 0);
    root.add(g);
  }
  const wheelRim = geo(new THREE.TorusGeometry(0.22, 0.03, 8, 24));
  const sw = add(root, 'steering_wheel', wheelRim, mat('Plastic', 0x4d4f51), -0.72, 1.36, -4.98);
  sw.rotation.x = 0.611;
  wheelRim.rotateX(Math.PI / 2);
  const doorGeo = geo(new THREE.BoxGeometry(0.04, 2.2, 0.6));
  const doorMat = mat('DoorGlass', 0x273538, { roughness: 0.1, transparent: true, opacity: 0.7 });
  for (const d of DEFAULT_DOORS) {
    const g = new THREE.Group();
    g.name = d.name;
    g.position.set(d.pivot[0] + 0.04, d.pivot[1], d.pivot[2]);
    const leafDir = d.openAngleDeg > 0 ? -1 : 1;
    add(g, `${d.name}_1`, doorGeo, doorMat, 0, 1.1, 0.3 * leafDir);
    root.add(g);
  }
  const lampGeo = geo(new THREE.BoxGeometry(0.18, 0.12, 0.04));
  const lamp = (name, color, emissive, x, y, z) => add(root, name, lampGeo, mat(name, color, { emissive }), x, y, z);
  const front = -L / 2 + cz - 0.03;
  const rear = L / 2 + cz + 0.03;
  lamp('light_head_L', 0xf3f6f9, 0xfffcf3, -0.84, 0.75, front);
  lamp('light_head_R', 0xf3f6f9, 0xfffcf3, 0.84, 0.75, front);
  lamp('light_ind_FL', 0xf3c459, 0xffb327, -1.0, 0.75, front);
  lamp('light_ind_FR', 0xf3c459, 0xffb327, 1.0, 0.75, front);
  lamp('light_tail_L', 0xb32727, 0xf33027, -0.94, 1.42, rear);
  lamp('light_tail_R', 0xb32727, 0xf33027, 0.94, 1.42, rear);
  lamp('light_brake_L', 0xc42727, 0xff3830, -0.94, 1.22, rear);
  lamp('light_brake_R', 0xc42727, 0xff3830, 0.94, 1.22, rear);
  lamp('light_ind_RL', 0xf3bc59, 0xffb327, -0.94, 1.6, rear);
  lamp('light_ind_RR', 0xf3bc59, 0xffb327, 0.94, 1.6, rear);
  lamp('light_rev_L', 0xededed, 0xffffff, -0.94, 1.06, rear);
  lamp('light_rev_R', 0xededed, 0xffffff, 0.94, 1.06, rear);
  return root;
}

function createScratch() {
  const canvas = makeCanvas(1024, LED_ROWS + 6);
  if (!canvas) {
    return null;
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  return ctx ? { canvas, ctx } : null;
}

function rasterText(scratch, text, fontPx, maxWidth, minScale) {
  const ctx = scratch.ctx;
  const rows = LED_ROWS;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, scratch.canvas.width, scratch.canvas.height);
  ctx.font = `700 ${fontPx}px ${FONT}`;
  const natural = Math.max(1, ctx.measureText(text).width);
  const scale = Math.max(minScale, Math.min(1, maxWidth / natural));
  const width = Math.min(scratch.canvas.width, Math.ceil(natural * scale) + 1);
  ctx.setTransform(scale, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, rows / 2 + 1);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const data = ctx.getImageData(0, 0, width, rows).data;
  const bits = new Uint8Array(width * rows);
  for (let i = 0; i < width * rows; i++) {
    bits[i] = data[i * 4 + 3] > 110 ? 1 : 0;
  }
  return { bits, width, natural, scale };
}

function blit(target, cols, glyph, x0) {
  for (let y = 0; y < LED_ROWS; y++) {
    for (let x = 0; x < glyph.width; x++) {
      const tx = x0 + x;
      if (tx >= 0 && tx < cols && glyph.bits[y * glyph.width + x]) {
        target[y * cols + tx] = 1;
      }
    }
  }
}

function splitPages(scratch, text, fontPx, zone) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [''];
  }
  const ctx = scratch.ctx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = `700 ${fontPx}px ${FONT}`;
  const limit = zone / 0.62;
  const pages = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > limit) {
      pages.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) {
    pages.push(line);
  }
  return pages;
}

function createLed(cols, owned) {
  const canvas = makeCanvas(cols * LED_PITCH, LED_ROWS * LED_PITCH);
  if (!canvas) {
    return null;
  }
  const ctx = canvas.getContext('2d');
  const background = makeCanvas(canvas.width, canvas.height);
  const bctx = background.getContext('2d');
  bctx.fillStyle = '#060504';
  bctx.fillRect(0, 0, background.width, background.height);
  bctx.fillStyle = LED_OFF;
  const r = LED_PITCH * 0.36;
  for (let y = 0; y < LED_ROWS; y++) {
    for (let x = 0; x < cols; x++) {
      bctx.beginPath();
      bctx.arc((x + 0.5) * LED_PITCH, (y + 0.5) * LED_PITCH, r, 0, Math.PI * 2);
      bctx.fill();
    }
  }
  const dot = makeCanvas(LED_PITCH, LED_PITCH);
  const dctx = dot.getContext('2d');
  const grad = dctx.createRadialGradient(LED_PITCH / 2, LED_PITCH / 2, 0, LED_PITCH / 2, LED_PITCH / 2, LED_PITCH * 0.48);
  grad.addColorStop(0, '#ffe2b0');
  grad.addColorStop(0.45, LED_ON);
  grad.addColorStop(1, 'rgba(255,120,20,0)');
  dctx.fillStyle = grad;
  dctx.fillRect(0, 0, LED_PITCH, LED_PITCH);
  const texture = canvasTexture(canvas);
  owned.textures.push(texture);
  const led = {
    cols,
    canvas,
    texture,
    bits: new Uint8Array(cols * LED_ROWS),
    pages: [],
    page: 0,
    timer: 0,
    draw() {
      ctx.drawImage(background, 0, 0);
      const bits = led.bits;
      for (let y = 0; y < LED_ROWS; y++) {
        for (let x = 0; x < cols; x++) {
          if (bits[y * cols + x]) {
            ctx.drawImage(dot, x * LED_PITCH, y * LED_PITCH);
          }
        }
      }
      texture.needsUpdate = true;
    }
  };
  led.draw();
  return led;
}

function composeLed(led, scratch, number, pages, pageIndex, layout) {
  led.bits.fill(0);
  const cols = led.cols;
  if (layout === 'number') {
    const g = rasterText(scratch, number, 19, cols - 2, 0.6);
    blit(led.bits, cols, g, Math.max(0, Math.floor((cols - g.width) / 2)));
    return;
  }
  const num = rasterText(scratch, number, 19, 44, 0.6);
  const numZone = Math.max(26, num.width + 4);
  blit(led.bits, cols, num, Math.max(0, Math.floor((numZone - num.width) / 2)));
  const zone = cols - numZone - 2;
  const text = pages[pageIndex % Math.max(1, pages.length)] || '';
  if (!text) {
    return;
  }
  const g = rasterText(scratch, text, 15, zone, 0.6);
  blit(led.bits, cols, g, numZone + 2 + Math.max(0, Math.floor((zone - g.width) / 2)));
}

function drawDialBase(ctx, cx, cy, radius, max, step, label, redFrom) {
  const a0 = Math.PI * 0.75;
  const a1 = Math.PI * 2.25;
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#3a4652';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, a0, a1);
  ctx.stroke();
  if (redFrom < max) {
    ctx.strokeStyle = '#c8322a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 4, a0 + (a1 - a0) * redFrom / max, a1);
    ctx.stroke();
  }
  ctx.fillStyle = '#cfd8e0';
  ctx.strokeStyle = '#cfd8e0';
  ctx.font = '600 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let v = 0; v <= max + 1e-6; v += step / 2) {
    const a = a0 + (a1 - a0) * v / max;
    const major = Math.abs((v / step) - Math.round(v / step)) < 1e-6;
    const r0 = radius - (major ? 14 : 8);
    ctx.lineWidth = major ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    ctx.stroke();
    if (major) {
      const lr = radius - 28;
      ctx.fillText(String(Math.round(label(v))), cx + Math.cos(a) * lr, cy + Math.sin(a) * lr);
    }
  }
}

function createDash(owned) {
  const canvas = makeCanvas(DASH_W, DASH_H);
  if (!canvas) {
    return null;
  }
  const ctx = canvas.getContext('2d');
  const base = makeCanvas(DASH_W, DASH_H);
  const b = base.getContext('2d');
  const grad = b.createLinearGradient(0, 0, 0, DASH_H);
  grad.addColorStop(0, '#10161d');
  grad.addColorStop(1, '#06090c');
  b.fillStyle = grad;
  b.fillRect(0, 0, DASH_W, DASH_H);
  drawDialBase(b, 96, 100, 84, 100, 20, (v) => v, 1000);
  drawDialBase(b, 416, 100, 84, 3000, 500, (v) => v / 100, 2300);
  b.fillStyle = '#7d8a96';
  b.font = '600 11px Arial, sans-serif';
  b.textAlign = 'center';
  b.fillText('km/h', 96, 150);
  b.fillText('x100 /min', 416, 150);
  b.strokeStyle = '#26313b';
  b.lineWidth = 2;
  b.strokeRect(196, 24, 120, 86);
  const texture = canvasTexture(canvas);
  owned.textures.push(texture);
  const last = { speed: -1, rpm: -1, gear: '', lamps: -1, minute: -1, odo: -1 };
  function needle(cx, cy, radius, value, max, color) {
    const a = Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1.04, Math.max(0, value / max));
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(a) * 10, cy - Math.sin(a) * 10);
    ctx.lineTo(cx + Math.cos(a) * (radius - 10), cy + Math.sin(a) * (radius - 10));
    ctx.stroke();
    ctx.fillStyle = '#20262c';
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  function lamp(x, y, on, color, draw) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = on ? color : '#1d242b';
    ctx.strokeStyle = on ? color : '#1d242b';
    draw(ctx);
    ctx.restore();
  }
  const arrow = (dir) => (c) => {
    c.beginPath();
    c.moveTo(-10 * dir, 0);
    c.lineTo(2 * dir, -9);
    c.lineTo(2 * dir, -4);
    c.lineTo(10 * dir, -4);
    c.lineTo(10 * dir, 4);
    c.lineTo(2 * dir, 4);
    c.lineTo(2 * dir, 9);
    c.closePath();
    c.fill();
  };
  const textLamp = (text) => (c) => {
    c.font = '700 13px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 0, 0);
  };
  const triangle = (c) => {
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(0, -9);
    c.lineTo(9, 7);
    c.lineTo(-9, 7);
    c.closePath();
    c.stroke();
  };
  const door = (c) => {
    c.fillRect(-7, -9, 14, 18);
    c.fillStyle = '#06090c';
    c.fillRect(-1, -7, 2, 14);
  };
  const beam = (c) => {
    c.beginPath();
    c.arc(-3, 0, 7, Math.PI / 2, Math.PI * 1.5);
    c.closePath();
    c.fill();
    c.fillRect(5, -6, 6, 2);
    c.fillRect(5, -1, 6, 2);
    c.fillRect(5, 4, 6, 2);
  };
  const arrowLeft = arrow(1);
  const arrowRight = arrow(-1);
  const parkLamp = textLamp('(P)');
  const retarderLamp = textLamp('RET');
  const stopLamp = textLamp('STOP');
  const haltLamp = textLamp('HALT');
  const alertLamp = textLamp('!');
  return {
    canvas,
    texture,
    timer: 0,
    update(dt, s, hours) {
      this.timer -= dt;
      if (this.timer > 0) {
        return;
      }
      this.timer = DASH_PERIOD;
      const speed = Math.round(s.speed * 3.6);
      const rpm = Math.round(s.rpm / 20) * 20;
      const gear = s.gear === 'D' ? GEAR_LABELS[clampIndex(s.gearIndex)] : s.gear;
      const lamps = (s.indicatorLamp && (s.indicator < 0 || s.hazard) ? 1 : 0)
        | (s.indicatorLamp && (s.indicator > 0 || s.hazard) ? 2 : 0)
        | (s.hazard ? 4 : 0)
        | (s.doorProgress > 0 ? 8 : 0)
        | (s.parkingBrake ? 16 : 0)
        | (s.headlights ? 32 : 0)
        | (s.retarder > 0.3 ? 64 : 0)
        | (s.stopRequest ? 128 : 0)
        | (s.doorBrake ? 256 : 0)
        | (s.collided ? 512 : 0);
      const minute = Math.floor((((hours % 24) + 24) % 24) * 60);
      const odo = Math.floor(s.odometer / 100);
      if (speed === last.speed && rpm === last.rpm && gear === last.gear && lamps === last.lamps && minute === last.minute && odo === last.odo) {
        return;
      }
      last.speed = speed;
      last.rpm = rpm;
      last.gear = gear;
      last.lamps = lamps;
      last.minute = minute;
      last.odo = odo;
      ctx.drawImage(base, 0, 0);
      needle(96, 100, 84, Math.abs(s.speed * 3.6), 100, '#ff8a2a');
      needle(416, 100, 84, s.rpm, 3000, '#ff8a2a');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e8eef3';
      ctx.font = '700 40px Arial, sans-serif';
      ctx.fillText(gear, 256, 56);
      ctx.font = '600 20px Arial, sans-serif';
      ctx.fillStyle = '#9fd3ff';
      ctx.fillText(`${speed} km/h`, 256, 94);
      ctx.font = '600 14px Arial, sans-serif';
      ctx.fillStyle = '#7d8a96';
      const hh = Math.floor(minute / 60);
      const mm = minute % 60;
      ctx.fillText(`${hh < 10 ? '0' : ''}${hh}:${mm < 10 ? '0' : ''}${mm}`, 256, 128);
      ctx.fillText(`${(odo / 10).toFixed(1)} km`, 256, 146);
      lamp(206, 172, lamps & 1, '#3ddc5a', arrowLeft);
      lamp(306, 172, lamps & 2, '#3ddc5a', arrowRight);
      lamp(232, 172, lamps & 4, '#ff3b30', triangle);
      lamp(256, 172, lamps & 8, '#ffb020', door);
      lamp(280, 172, lamps & 16, '#ff3b30', parkLamp);
      lamp(36, 172, lamps & 32, '#3ddc5a', beam);
      lamp(156, 172, lamps & 64, '#ffd21f', retarderLamp);
      lamp(356, 172, lamps & 128, '#ffb020', stopLamp);
      lamp(476, 172, lamps & 256, '#ffb020', haltLamp);
      lamp(416, 172, lamps & 512, '#ff3b30', alertLamp);
      texture.needsUpdate = true;
    }
  };
}

const FLOOR_Y = 0.34;
const PODIUM_Y = 0.72;
const REAR_Y = 0.82;
const REAR_STEP_Z = 4.95;
const CEILING_Y = 2.95;
const RAIL_Y = 2.14;
const RAIL_X = 0.42;
const SEAT_DROP = 0.47;
const SEAT_BACK = 0.09;
const WHEEL_PULL = 0.13;
const WHEEL_RAISE = 0.08;
const MIRROR_REACH = 1.0;
const MIRROR_SWING = -0.36;
const PILLAR_X = 1.0;
const PILLAR_Y0 = 0.9;
const PILLAR_Y1 = 2.65;
const PILLAR_Z0 = -5.75;
const PILLAR_Z1 = -5.2;
const PILLAR_APEX_X = 1.27;
const PILLAR_APEX_Z = -5.6;
const PILLAR_SLIM = 0.5;
const PILLAR_MESHES = ['body002', 'body002_1', 'body002_2', 'glass', 'cabin_3'];
const DASH_GLOW = [0.006, 0.007, 0.009];
const PODIUMS = [[-1.22, -0.32, -3.85, -2.33], [0.32, 1.22, -3.5, -2.03], [-1.22, -0.32, 2.12, 3.64], [0.32, 1.22, 2.12, 3.64]];
const SEAT_ROWS = [
  [-1, -3.31, 1.19], [-1, -2.59, 1.19], [-1, -1.71, 0.83], [-1, 0.79, 0.83], [-1, 1.54, 0.83], [-1, 2.64, 1.19], [-1, 3.36, 1.19], [-1, 4.09, 0.83], [-1, 5.24, 1.31], [-1, 5.94, 1.31],
  [1, -3.01, 1.19], [1, -2.29, 1.19], [1, -1.56, 0.83], [1, 0.74, 0.83], [1, 1.49, 0.83], [1, 2.64, 1.19], [1, 3.36, 1.19], [1, 5.24, 1.31], [1, 5.94, 1.31]
];
const POLES = [
  [-0.3, -3.5], [-0.3, -1.9], [-0.3, 1.35], [-0.3, 3.17], [0.3, -2.48], [0.3, 0.55], [0.3, 2.45], [0.3, 5.05],
  [1.02, -3.66], [1.02, -1.18], [1.02, 0.18], [0.42, -0.5], [-0.62, -0.62], [1.02, 3.68], [1.02, 5.02], [-0.3, 4.9]
];
const DOOR_POINTS = [[0.95, -4.35], [0.95, -0.5], [0.95, 4.35]];
const LOD_DISTANCE = 75;
const LIVERY_SLOTS = { Paint: 'paint', Accent: 'accent' };
const INTERIOR_SLOTS = { Seat: 'seat', Seat_Fabric: 'seat', Floor: 'floor', InteriorPodium: 'floor', InteriorPole: 'pole' };
const DEFAULT_LIVERY = { paint: '#eef0f2', accent: '#1fc0a0' };
const DEFAULT_INTERIOR = { seat: '#2b4f93', floor: '#30343a', pole: '#e2a90f' };
const WIPER_SWEEP = 1.75;
const WIPER_HZ = 0.55;

const MODELS = {
  bus: { file: 'bus.glb', asset: 'bus', lod1: 'bus_lod1.glb', layout: 'bus', cab: 'bus', zShift: 0 },
  trolleybus: { file: 'trolleybus.glb', asset: 'trolleybus', lod1: 'trolleybus_lod1.glb', layout: 'bus', cab: 'bus', zShift: 0, poles: true },
  midibus: { file: 'fleet/midibus.glb', asset: 'fleet/midibus', lod1: 'fleet/midibus_lod1.glb', layout: 'midibus', cab: 'bus', zShift: 0.675 },
  artic18: { file: 'fleet/artic18.glb', asset: 'fleet/artic18', lod1: 'fleet/artic18_lod1.glb', layout: 'artic18', cab: 'bus', zShift: 0, articulated: { hitchZ: 4.17, frontEnd: 3.72, trailerFront: 4.62, axleZ: 9.27, rearZ: 12.67, halfWidth: 1.045 } },
  minibus: { file: 'fleet/minibus.glb', asset: 'fleet/minibus', lod1: 'fleet/minibus_lod1.glb', layout: 'minibus', cab: 'van', zShift: 0 }
};

const CAB_DECOR = {
  bus: { charm: [-0.12, 1.5, -5.36], mirror: [-0.28, 2.47, -5.47], flag: [0.32, 1.5, -5.36] },
  van: { charm: [0.02, 1.21, -2.02], mirror: [0.0, 1.98, -1.68], flag: [0.42, 1.21, -1.98] }
};

const gltfCache = new Map();

export function modelConfig(kind) {
  return MODELS[kind] || MODELS.bus;
}

export function loadVehicleGltf(world, file, asset) {
  const assets = world && world.assets ? world.assets : null;
  const given = assets && asset ? assets[asset] : null;
  if (given && given.scene) {
    return Promise.resolve(given);
  }
  if (gltfCache.has(file)) {
    return gltfCache.get(file);
  }
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }
  const job = import('three/addons/loaders/GLTFLoader.js').then(({ GLTFLoader }) => new GLTFLoader().loadAsync(`assets/${file}`)).catch((error) => {
    console.warn(`Vehicle model ${file} failed to load`, error);
    gltfCache.delete(file);
    return null;
  });
  gltfCache.set(file, job);
  return job;
}

export function preloadVehicle(world, kind) {
  const cfg = modelConfig(kind);
  return loadVehicleGltf(world, cfg.file, cfg.asset);
}

function mapZ(ops, z, clamp) {
  let v = z;
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    const k = op[0];
    if (k === 'cut') {
      if (v > op[2]) {
        v -= op[2] - op[1];
      } else if (v >= op[1]) {
        if (!clamp) {
          return NaN;
        }
        v = op[1];
      }
    } else if (k === 'trimRear') {
      if (v > op[1]) {
        if (!clamp) {
          return NaN;
        }
        v = op[1];
      }
    } else if (k === 'trimFront') {
      if (v < op[1]) {
        if (!clamp) {
          return NaN;
        }
        v = op[1];
      }
    } else if (k === 'insert') {
      if (v > op[1]) {
        v += op[2];
      }
    } else if (k === 'shift') {
      v += op[1];
    }
  }
  return v;
}

function nearCutEdge(ops, z) {
  for (const op of ops) {
    if (op[0] === 'cut' && (Math.abs(z - op[1]) < 0.06 || Math.abs(z - op[2]) < 0.06)) {
      return true;
    }
  }
  return false;
}

function busSection(ops, opt) {
  const map = (z) => mapZ(ops, z, false);
  const clampMap = (z) => mapZ(ops, z, true);
  const body = opt.body || 0;
  const podiums = [];
  for (const [x0, x1, z0, z1] of PODIUMS) {
    const a = clampMap(z0);
    const b = clampMap(z1);
    if (a === a && b === b && b - a > 0.3) {
      podiums.push([x0, x1, a, b]);
    }
  }
  const rearStep = opt.rearStep ? clampMap(REAR_STEP_Z) : Infinity;
  const floorY = (x, z) => {
    if (z > rearStep) {
      return REAR_Y;
    }
    for (let i = 0; i < podiums.length; i++) {
      const p = podiums[i];
      if (x > p[0] && x < p[1] && z > p[2] && z < p[3]) {
        return PODIUM_Y;
      }
    }
    return FLOOR_Y;
  };
  const seats = [];
  const addSeat = (side, zcBus, top, centre) => {
    if (opt.dropSeat(zcBus)) {
      return;
    }
    const zc = map(zcBus);
    if (!(zc === zc)) {
      return;
    }
    const xs = centre ? [0] : side < 0 ? [-0.97, -0.525] : [0.97, 0.525];
    for (let k = 0; k < xs.length; k++) {
      const x = xs[k];
      const z = zc + SEAT_BACK;
      seats.push({ x, z, y: top - SEAT_DROP, top, side: centre ? 0 : side, aisle: centre || k === 1, approachZ: z - 0.46, floor: floorY(x, z - 0.4), cushionZ: zc, body });
    }
  };
  for (const [side, zc, top] of SEAT_ROWS) {
    addSeat(side, zc, top, false);
  }
  addSeat(0, 5.94, 1.31, true);
  const poles = [];
  for (const [x, z] of POLES) {
    let m = map(z);
    if (!(m === m)) {
      if (!nearCutEdge(ops, z)) {
        continue;
      }
      m = clampMap(z);
    }
    if (m === m && !poles.some((p) => Math.abs(p[0] - x) < 0.3 && Math.abs(p[1] - m) < 0.3)) {
      poles.push([x, m]);
    }
  }
  const doors = [];
  for (const [x, z] of DOOR_POINTS) {
    const m = map(z);
    if (m === m) {
      doors.push({ x, z: m, body });
    }
  }
  const r0 = clampMap(-3.55);
  const r1 = clampMap(4.85);
  const rails = r1 - r0 > 0.6 ? [[-RAIL_X, r0, r1], [RAIL_X, r0, r1]] : [];
  const candidates = [];
  const xs = [-0.17, 0.17, -0.5, 0.5, -0.85];
  for (let zb = -3.85; zb <= 5.0; zb += 0.42) {
    for (let k = 0; k < xs.length; k++) {
      const x = xs[k];
      if (zb < -3.7 && x < 0.3) {
        continue;
      }
      const z = map(zb + (k % 2) * 0.21);
      if (!(z === z) || z > rearStep - 0.25) {
        continue;
      }
      if (seats.some((s) => Math.abs(s.x - x) < 0.32 && z > s.cushionZ - 0.42 && z < s.cushionZ + 0.48)) {
        continue;
      }
      if (podiums.some((p) => x > p[0] - 0.1 && x < p[1] + 0.1 && z > p[2] - 0.1 && z < p[3] + 0.1)) {
        continue;
      }
      if (x > 0.45 && doors.some((d) => Math.abs(d.z - z) < 0.75)) {
        continue;
      }
      if (poles.some((p) => Math.abs(p[0] - x) < 0.2 && Math.abs(p[1] - z) < 0.2)) {
        continue;
      }
      candidates.push({ x, z, y: FLOOR_Y, heading: Math.abs(x) < 0.3 ? (k % 2 ? Math.PI : 0) : x > 0 ? -Math.PI / 2 : Math.PI / 2, hold: Math.abs(x) < 0.3 ? 'rail' : 'free', body, rank: Math.abs(x) });
    }
  }
  candidates.sort((a, b) => a.rank - b.rank || a.z - b.z);
  return { seats, poles, doors, rails, podiums, rearStep, floorY, standing: candidates, body, zMin: mapZ(ops, -6, true), zMax: mapZ(ops, 6.4, true) };
}

function composeLayout(sections, standingCount, extra) {
  const seats = [];
  const pool = [];
  const doors = [];
  for (const sec of sections) {
    seats.push(...sec.seats);
    pool.push(...sec.standing);
    doors.push(...sec.doors);
  }
  pool.sort((a, b) => a.rank - b.rank);
  const standing = pool.slice(0, Math.max(0, standingCount)).map(({ rank, ...p }) => p);
  doors.sort((a, b) => a.z - b.z);
  const split = extra && Number.isFinite(extra.split) ? extra.split : Infinity;
  const sectionAt = (z) => (sections.length > 1 && z > split ? sections[1] : sections[0]);
  return {
    seats,
    standing,
    doors: doors.map((d, index) => ({ index, x: d.x, z: d.z, body: d.body })),
    aisleX: 0,
    entryX: 0.3,
    aisleMin: sections[0].zMin + 1.9,
    aisleMax: sections[sections.length - 1].zMax - 1.0,
    floorY: (x, z) => sectionAt(z).floorY(x, z),
    bodyOf: (z) => (z > split ? 1 : 0),
    split,
    bodies: sections.length,
    railY: RAIL_Y,
    railX: RAIL_X,
    sections
  };
}

function minibusLayout(standingCount) {
  const seats = [];
  const rows = [
    [-0.517, 1.04, [-0.72]],
    [0.203, 1.04, [-0.72, -0.27]],
    [0.923, 1.04, [-0.72, -0.27, 0.7]],
    [1.643, 1.04, [-0.72, -0.27, 0.7]],
    [2.363, 1.04, [-0.72, -0.27, 0.7]],
    [3.123, 1.09, [-0.7, -0.24, 0.24, 0.7]]
  ];
  const floorY = (x, z) => (x > 0.62 && z > -1.25 && z < 0.12 ? 0.44 : 0.55);
  for (const [centre, top, xs] of rows) {
    const zc = centre - 0.05;
    for (const x of xs) {
      const z = zc + SEAT_BACK;
      seats.push({ x, z, y: top - SEAT_DROP, top, side: x < 0.22 ? -1 : 1, aisle: Math.abs(x - 0.22) < 0.55, approachZ: z - 0.46, floor: 0.55, cushionZ: zc, body: 0 });
    }
  }
  for (const x of [0.3, 0.7]) {
    const zc = -1.417;
    seats.push({ x, z: zc + SEAT_BACK, y: 1.07 - SEAT_DROP, top: 1.07, side: 1, aisle: false, approachZ: zc + SEAT_BACK + 0.62, floor: 0.58, cushionZ: zc, body: 0, front: true });
  }
  const spots = [[0.22, -0.2], [0.22, 0.55], [0.22, 1.28], [0.22, 2.0], [0.55, -0.78], [0.5, -0.2], [0.22, 2.7]];
  const standing = spots.slice(0, Math.max(0, standingCount)).map(([x, z]) => ({ x, z, y: 0.55, heading: x > 0.4 ? -Math.PI / 2 : 0, hold: 'free', body: 0 }));
  const section = {
    poles: [[0.74, -1.27], [0.74, 0.16]],
    rails: [[0.22, -0.9, 2.9]],
    podiums: [],
    rearStep: Infinity,
    floorY,
    body: 0,
    seats,
    doors: [{ x: 0.8, z: -0.56, body: 0 }],
    ceiling: 2.42,
    railY: 2.2,
    zMin: -3.17,
    zMax: 3.57
  };
  return {
    seats,
    standing,
    doors: [{ index: 0, x: 0.8, z: -0.56, body: 0 }],
    aisleX: 0.22,
    entryX: 0.5,
    aisleMin: -1.0,
    aisleMax: 3.0,
    floorY,
    bodyOf: () => 0,
    split: Infinity,
    bodies: 1,
    railY: 2.2,
    railX: 0.22,
    sections: [section]
  };
}

export function interiorLayoutFor(kind, standingCount) {
  const cfg = modelConfig(kind);
  const standing = Number.isFinite(standingCount) ? standingCount : 66;
  if (cfg.layout === 'minibus') {
    return minibusLayout(standing);
  }
  if (cfg.layout === 'midibus') {
    const sec = busSection([['cut', 3.7, 5.0], ['cut', 0.175, 1.525], ['shift', 0.675]], { dropSeat: (zc) => (zc > 0.05 && zc < 1.9) || (zc > 3.55 && zc < 4.95), rearStep: true });
    return composeLayout([sec], standing);
  }
  if (cfg.layout === 'artic18') {
    const a = cfg.articulated;
    const front = busSection([['trimRear', a.frontEnd]], { dropSeat: (zc) => zc > 2.95, rearStep: false, body: 0 });
    const rear = busSection([['trimFront', -1.15], ['insert', 1.2, 0.55], ['shift', 5.77]], { dropSeat: (zc) => zc < -0.95, rearStep: true, body: 1 });
    front.zMax = a.frontEnd;
    rear.zMin = a.trailerFront;
    return composeLayout([front, rear], standing, { split: a.hitchZ });
  }
  return composeLayout([busSection([], { dropSeat: () => false, rearStep: true })], standing);
}

export function busFloorY(x, z) {
  if (z > REAR_STEP_Z) {
    return REAR_Y;
  }
  for (let i = 0; i < PODIUMS.length; i++) {
    const p = PODIUMS[i];
    if (x > p[0] && x < p[1] && z > p[2] && z < p[3]) {
      return PODIUM_Y;
    }
  }
  return FLOOR_Y;
}

function buildInterior(owned, section, zOffset, materials) {
  const group = new THREE.Group();
  group.name = 'interior_detail';
  const pole = [];
  const dark = [];
  const floor = [];
  const step = [];
  const button = [];
  const validator = [];
  const ceiling = section.ceiling || CEILING_Y;
  const railY = section.railY || RAIL_Y;
  const dz = zOffset || 0;
  const cyl = (list, r, x0, y0, z0, x1, y1, z1, seg) => {
    const a = new THREE.Vector3(x0, y0, z0 - dz);
    const b = new THREE.Vector3(x1, y1, z1 - dz);
    const len = a.distanceTo(b);
    const g = new THREE.CylinderGeometry(r, r, len, seg || 10, 1, true);
    const dir = b.clone().sub(a).normalize();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    list.push(g);
  };
  const box = (list, x0, x1, y0, y1, z0, z1) => {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2 - dz);
    list.push(g);
  };
  for (const [x0, x1, z0, z1] of section.podiums) {
    box(floor, x0, x1, FLOOR_Y, PODIUM_Y, z0, z1);
    const inner = x0 < 0 ? x1 : x0;
    box(step, inner - 0.025, inner + 0.025, PODIUM_Y - 0.004, PODIUM_Y + 0.004, z0, z1);
    box(step, x0, x1, PODIUM_Y - 0.004, PODIUM_Y + 0.004, z0, z0 + 0.05);
  }
  if (Number.isFinite(section.rearStep)) {
    box(step, -1.2, 1.2, REAR_Y - 0.004, REAR_Y + 0.004, section.rearStep, section.rearStep + 0.05);
  }
  for (const [x, z] of section.poles) {
    const y0 = section.floorY(x, z);
    cyl(pole, 0.019, x, y0, z, x, ceiling, z, 10);
    const face = x > 0.5 ? -1 : x < -0.5 ? 1 : x >= 0 ? -1 : 1;
    box(button, x + face * 0.02 - 0.025, x + face * 0.02 + 0.025, 1.38 + y0 - FLOOR_Y, 1.44 + y0 - FLOOR_Y, z - 0.03, z + 0.03);
  }
  for (const [x, z0, z1] of section.rails) {
    cyl(pole, 0.016, x, railY, z0, x, railY, z1, 8);
    for (let z = z0 + 0.15; z <= z1 - 0.05; z += 1.6) {
      cyl(dark, 0.012, x, railY, z, x, ceiling, z, 6);
    }
    for (let z = z0 + 0.45; z <= z1 - 0.2; z += 0.55) {
      cyl(dark, 0.011, x, railY - 0.2, z, x, railY, z, 5);
      const ring = new THREE.TorusGeometry(0.055, 0.011, 5, 12);
      ring.rotateY(Math.PI / 2);
      ring.translate(x, railY - 0.25, z - dz);
      dark.push(ring);
    }
  }
  if (section.ceiling) {
    for (const [x, z0, z1] of section.rails) {
      for (let z = z0 + 0.4; z < z1; z += 1.2) {
        box(button, x - 0.03, x + 0.03, ceiling - 0.03, ceiling, z - 0.03, z + 0.03);
      }
    }
    const d = section.doors[0];
    box(validator, d.x - 0.25, d.x - 0.13, 1.25, 1.45, d.z + 0.62, d.z + 0.74);
    cyl(dark, 0.02, d.x - 0.19, section.floorY(d.x, d.z), d.z + 0.68, d.x - 0.19, 1.25, d.z + 0.68, 8);
  }
  const make = (list, material, name) => {
    if (list.length === 0) {
      return null;
    }
    const g = mergeGeometries(list.map((item) => (item.index ? item.toNonIndexed() : item)), false);
    for (const item of list) {
      item.dispose();
    }
    owned.geometries.push(g);
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  make(pole, materials.pole, 'interior_poles');
  make(dark, materials.dark, 'interior_hangers');
  make(floor, materials.floor, 'interior_podiums');
  make(step, materials.step, 'interior_steps');
  make(button, materials.button, 'interior_buttons');
  make(validator, materials.validator, 'interior_validators');
  return group;
}

function interiorMaterials(owned) {
  const m = {
    pole: new THREE.MeshStandardMaterial({ color: 0xe2a90f, roughness: 0.32, metalness: 0.25, name: 'InteriorPole' }),
    dark: new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.6, metalness: 0.3, name: 'InteriorHanger' }),
    floor: new THREE.MeshStandardMaterial({ color: 0x2f3237, roughness: 0.9, metalness: 0, name: 'InteriorPodium' }),
    step: new THREE.MeshStandardMaterial({ color: 0xd8a000, roughness: 0.55, metalness: 0, name: 'InteriorStep' }),
    button: new THREE.MeshStandardMaterial({ color: 0xc0141c, roughness: 0.4, emissive: 0x400004, name: 'InteriorButton' }),
    validator: new THREE.MeshStandardMaterial({ color: 0xe8b818, roughness: 0.45, emissive: 0x201400, name: 'InteriorValidator' })
  };
  owned.materials.push(...Object.values(m));
  return m;
}

function collectMaterials(root) {
  const set = new Set();
  root.traverse((o) => {
    if (o.material) {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        set.add(m);
      }
    }
  });
  return [...set];
}

function slimPillars(mesh, owned, dz) {
  const geometry = mesh.geometry.clone();
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i) - dz;
    if (y < PILLAR_Y0 || y > PILLAR_Y1 || z < PILLAR_Z0 || z > PILLAR_Z1 || Math.abs(x) < PILLAR_X) {
      continue;
    }
    const side = Math.sign(x);
    pos.setXYZ(i, side * (PILLAR_APEX_X - (PILLAR_APEX_X - Math.abs(x)) * PILLAR_SLIM), y, PILLAR_APEX_Z + (z - PILLAR_APEX_Z) * PILLAR_SLIM + dz);
  }
  pos.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  owned.geometries.push(geometry);
  mesh.geometry = geometry;
}

function dashGlow(mesh, owned) {
  const material = mesh.material.clone();
  if (material.emissive) {
    material.emissive.setRGB(DASH_GLOW[0], DASH_GLOW[1], DASH_GLOW[2]);
  }
  owned.materials.push(material);
  mesh.material = material;
}

function cloneMaterialOn(mesh, owned, cache) {
  const source = mesh.material;
  let clone = cache.get(source);
  if (!clone) {
    clone = source.clone();
    cache.set(source, clone);
    owned.materials.push(clone);
  }
  mesh.material = clone;
  return clone;
}

function glassIslands(mesh, refInv) {
  const g = mesh.geometry;
  const pos = g.attributes.position;
  const index = g.index;
  const n = pos.count;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    parent[i] = i;
  }
  const find = (a) => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  };
  const tri = index ? index.count / 3 : n / 3;
  const at = (k) => (index ? index.getX(k) : k);
  for (let t = 0; t < tri; t++) {
    const a = find(at(t * 3));
    const b = find(at(t * 3 + 1));
    const c = find(at(t * 3 + 2));
    parent[b] = a;
    parent[find(c)] = a;
  }
  const boxes = new Map();
  const v = new THREE.Vector3();
  mesh.updateWorldMatrix(true, false);
  const toRef = new THREE.Matrix4().multiplyMatrices(refInv, mesh.matrixWorld);
  for (let i = 0; i < n; i++) {
    const r = find(i);
    v.fromBufferAttribute(pos, i).applyMatrix4(toRef);
    let b = boxes.get(r);
    if (!b) {
      b = { min: v.clone(), max: v.clone(), bottom: [], top: [] };
      boxes.set(r, b);
    }
    b.min.min(v);
    b.max.max(v);
  }
  return [...boxes.values()];
}

function wiperRig(frontPane, owned) {
  if (!frontPane) {
    return null;
  }
  const minX = frontPane.min.x;
  const maxX = frontPane.max.x;
  const width = maxX - minX;
  const height = frontPane.max.y - frontPane.min.y;
  const slope = frontPane.max.z - frontPane.min.z;
  const up = new THREE.Vector3(0, height, frontPane.slant > 0 ? slope : 0).normalize();
  const right = new THREE.Vector3(1, 0, 0);
  const normal = new THREE.Vector3().crossVectors(right, up).normalize();
  const length = Math.min(0.95, height * 0.82, width * 0.42);
  const group = new THREE.Group();
  group.name = 'wipers';
  const mat = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6, metalness: 0.2, name: 'Wiper' });
  owned.materials.push(mat);
  const armGeo = new THREE.BoxGeometry(length, 0.018, 0.012);
  armGeo.translate(length / 2, 0, 0);
  const bladeGeo = new THREE.BoxGeometry(length * 0.86, 0.03, 0.02);
  bladeGeo.translate(length * 0.55, 0.0, -0.012);
  owned.geometries.push(armGeo, bladeGeo);
  const arms = [];
  const bottomZ = frontPane.slant > 0 ? frontPane.min.z : (frontPane.min.z + frontPane.max.z) / 2;
  const basis = new THREE.Matrix4().makeBasis(right, up, normal);
  for (const fx of [0.22, 0.62]) {
    const pivot = new THREE.Group();
    pivot.position.set(minX + width * fx, frontPane.min.y + 0.05, bottomZ - 0.035);
    pivot.quaternion.setFromRotationMatrix(basis);
    const arm = new THREE.Group();
    arm.add(new THREE.Mesh(armGeo, mat));
    arm.add(new THREE.Mesh(bladeGeo, mat));
    arm.rotation.z = 0.12;
    pivot.add(arm);
    group.add(pivot);
    arms.push(arm);
  }
  return { group, arms, phase: 0 };
}

function frontPaneOf(root) {
  let best = null;
  root.updateWorldMatrix(true, true);
  const refInv = root.matrixWorld.clone().invert();
  root.traverse((o) => {
    if (!o.isMesh || !o.material || o.material.name !== 'Glass') {
      return;
    }
    if (o.parent && o.parent.name && o.parent.name.startsWith('door_')) {
      return;
    }
    if (o.name.startsWith('door_')) {
      return;
    }
    for (const b of glassIslands(o, refInv)) {
      const dx = b.max.x - b.min.x;
      if (dx < 1.2) {
        continue;
      }
      if (!best || b.min.z < best.min.z) {
        best = b;
      }
    }
  });
  if (best) {
    best.slant = best.max.z - best.min.z > 0.25 ? 1 : 0;
  }
  return best;
}

function sidePanes(root, bodyFilter) {
  const panes = [];
  root.updateWorldMatrix(true, true);
  const refInv = root.matrixWorld.clone().invert();
  root.traverse((o) => {
    if (!o.isMesh || !o.material || o.material.name !== 'Glass' || !bodyFilter(o)) {
      return;
    }
    let p = o;
    while (p) {
      if (p.name && p.name.startsWith('door_')) {
        return;
      }
      p = p.parent;
    }
    for (const b of glassIslands(o, refInv)) {
      const dx = b.max.x - b.min.x;
      const dz = b.max.z - b.min.z;
      if (dx < 0.12 && dz > 0.35 && Math.abs(b.min.x) > 0.8) {
        panes.push({ x: (b.min.x + b.max.x) / 2, z0: b.min.z, z1: b.max.z, top: b.max.y });
      }
    }
  });
  return panes;
}

function curtainMesh(panes, owned, material) {
  const pos = [];
  const pleat = 0.07;
  const drop = 0.13;
  for (const p of panes) {
    const side = Math.sign(p.x) || 1;
    const x = p.x - side * 0.05;
    const n = Math.max(2, Math.round((p.z1 - p.z0) / pleat));
    const step = (p.z1 - p.z0) / n;
    for (let i = 0; i < n; i++) {
      const za = p.z0 + i * step;
      const zb = za + step;
      const xa = x - side * (i % 2 ? 0.018 : 0);
      const xb = x - side * ((i + 1) % 2 ? 0.018 : 0);
      const y1 = p.top - 0.01;
      const y0 = y1 - drop;
      pos.push(xa, y1, za, xa, y0, za, xb, y1, zb, xb, y1, zb, xa, y0, za, xb, y0, zb);
    }
  }
  if (pos.length === 0) {
    return null;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  owned.geometries.push(g);
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'decor_curtains';
  mesh.castShadow = false;
  return mesh;
}

function decorationBuilders(owned) {
  const mats = {
    red: new THREE.MeshStandardMaterial({ color: 0xa3182e, roughness: 0.45, metalness: 0.1, name: 'DecorRed' }),
    gold: new THREE.MeshStandardMaterial({ color: 0xc9a13d, roughness: 0.35, metalness: 0.7, name: 'DecorGold' }),
    bead: new THREE.MeshStandardMaterial({ color: 0x3b2418, roughness: 0.35, metalness: 0.1, name: 'DecorBead' }),
    flag: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, name: 'DecorFlag' }),
    stick: new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.5, metalness: 0.4, name: 'DecorStick' }),
    curtain: new THREE.MeshStandardMaterial({ color: 0x7a1f2e, roughness: 0.95, side: THREE.DoubleSide, name: 'DecorCurtain' })
  };
  owned.materials.push(...Object.values(mats));
  const keep = (g) => {
    owned.geometries.push(g);
    return g;
  };
  return {
    mats,
    charm(at) {
      const g = new THREE.Group();
      g.name = 'decor_charm';
      const fruit = new THREE.Mesh(keep(new THREE.SphereGeometry(0.034, 14, 10)), mats.red);
      fruit.scale.set(1, 0.92, 1);
      fruit.position.y = 0.034;
      const crown = new THREE.Mesh(keep(new THREE.ConeGeometry(0.014, 0.024, 6)), mats.gold);
      crown.position.y = 0.074;
      const base = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.022, 0.026, 0.008, 12)), mats.gold);
      g.add(fruit, crown, base);
      g.position.fromArray(at);
      return { object: g, swing: null };
    },
    beads(at) {
      const g = new THREE.Group();
      g.name = 'decor_beads';
      const mirror = new THREE.Mesh(keep(new THREE.BoxGeometry(0.26, 0.07, 0.02)), mats.stick);
      g.add(mirror);
      const swing = new THREE.Group();
      swing.position.set(0.02, -0.04, 0.0);
      const bead = keep(new THREE.IcosahedronGeometry(0.0085, 0));
      const parts = [];
      const loop = 22;
      for (let i = 0; i < loop; i++) {
        const a = (i / loop) * Math.PI * 2;
        const b = bead.clone();
        b.translate(Math.sin(a) * 0.045, -0.12 - Math.cos(a) * 0.1, 0);
        parts.push(b);
      }
      const tassel = new THREE.ConeGeometry(0.014, 0.06, 6);
      tassel.translate(0, -0.25, 0);
      parts.push(tassel);
      const merged = keep(mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)), false));
      for (const p of parts) {
        p.dispose();
      }
      swing.add(new THREE.Mesh(merged, mats.bead));
      const cross = new THREE.Mesh(keep(new THREE.BoxGeometry(0.008, 0.04, 0.004)), mats.gold);
      cross.position.set(0, -0.3, 0);
      const bar = new THREE.Mesh(keep(new THREE.BoxGeometry(0.026, 0.008, 0.004)), mats.gold);
      bar.position.set(0, -0.292, 0);
      swing.add(cross, bar);
      g.add(swing);
      g.position.fromArray(at);
      return { object: g, swing };
    },
    flag(at) {
      const g = new THREE.Group();
      g.name = 'decor_flag';
      const stick = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.003, 0.003, 0.2, 6)), mats.stick);
      stick.position.y = 0.1;
      const base = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.018, 0.022, 0.01, 10)), mats.stick);
      const cloth = new THREE.PlaneGeometry(0.15, 0.1, 6, 3);
      const colors = [];
      const c = new THREE.Color();
      const p = cloth.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        c.set(y > 0.017 ? 0xd90012 : y > -0.017 ? 0x0033a0 : 0xf2a800);
        colors.push(c.r, c.g, c.b);
        p.setZ(i, Math.sin((p.getX(i) + 0.075) * 30) * 0.006);
      }
      cloth.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      cloth.computeVertexNormals();
      keep(cloth);
      const flag = new THREE.Mesh(cloth, mats.flag);
      flag.position.set(0.075, 0.15, 0);
      flag.rotation.y = -0.5;
      g.add(stick, base, flag);
      g.position.fromArray(at);
      return { object: g, swing: null };
    }
  };
}

export async function createBusModel(world, kind, spec, options = {}) {
  const owned = { materials: [], textures: [], geometries: [] };
  const cfg = modelConfig(kind);
  const gltf = await loadVehicleGltf(world, cfg.file, cfg.asset);
  let source;
  let procedural = false;
  if (gltf && gltf.scene) {
    source = gltf.scene.clone(true);
  } else {
    source = fallbackBus(spec, owned);
    procedural = true;
  }
  const root = new THREE.Group();
  root.name = `player_${kind}`;
  root.rotation.order = 'YXZ';
  const pivot = new THREE.Group();
  pivot.name = 'body_pivot';
  pivot.position.y = ROLL_CENTRE;
  const inner = new THREE.Group();
  inner.name = 'body_inner';
  inner.position.y = -ROLL_CENTRE;
  pivot.add(inner);
  root.add(pivot);
  const art = !procedural && cfg.articulated ? cfg.articulated : null;
  let trailer = null;
  if (art) {
    const node = source.getObjectByName('trailer');
    if (node) {
      const troot = new THREE.Group();
      troot.name = 'trailer_root';
      troot.rotation.order = 'YXZ';
      troot.position.copy(node.position);
      const tpivot = new THREE.Group();
      tpivot.name = 'trailer_pivot';
      tpivot.position.y = ROLL_CENTRE;
      const tinner = new THREE.Group();
      tinner.name = 'trailer_inner';
      tinner.position.y = -ROLL_CENTRE;
      tpivot.add(tinner);
      troot.add(tpivot);
      const twheels = [];
      for (const child of [...node.children]) {
        if (child.name === 'wheel_TL' || child.name === 'wheel_TR') {
          child.rotation.order = 'YXZ';
          troot.add(child);
          twheels.push(child);
        } else {
          tinner.add(child);
        }
      }
      node.parent.remove(node);
      root.add(troot);
      trailer = { root: troot, pivot: tpivot, inner: tinner, wheels: twheels, hitchZ: node.position.z };
    }
  }
  const wheels = [];
  for (const name of WHEELS) {
    const node = source.getObjectByName(name);
    if (node) {
      node.rotation.order = 'YXZ';
      wheels.push(node);
    } else {
      wheels.push(null);
    }
  }
  for (const child of [...source.children]) {
    if (WHEELS.includes(child.name)) {
      root.add(child);
    } else {
      inner.add(child);
    }
  }
  const cache = new Map();
  root.traverse((o) => {
    if (o.isMesh) {
      const name = o.material && o.material.name ? o.material.name : '';
      const glass = name === 'Glass' || (o.material && o.material.transparent);
      o.castShadow = !glass && !name.startsWith('light_');
      o.receiveShadow = !glass;
    }
  });
  const lamps = {};
  for (const [group, names] of Object.entries(LAMP_NODES)) {
    lamps[group] = [];
    for (const name of names) {
      const node = root.getObjectByName(name);
      if (node && node.isMesh) {
        const m = cloneMaterialOn(node, owned, cache);
        m.emissiveIntensity = 0;
        lamps[group].push(m);
      }
    }
  }
  const cabinLamps = [];
  root.traverse((o) => {
    if (o.isMesh && o.material && o.material.name === 'Light_Cabin') {
      cabinLamps.push(cloneMaterialOn(o, owned, cache));
    }
  });
  const scratch = createScratch();
  const displays = [];
  const destination = { ref: '', hy: '', en: '', pages: [''] };
  const destCanvases = {};
  for (const [name, cols, layout] of [['dest_front', 164, 'full'], ['dest_side', 96, 'full'], ['dest_rear', 60, 'number']]) {
    const node = root.getObjectByName(name);
    if (!node || !node.isMesh || !scratch) {
      continue;
    }
    const led = createLed(cols, owned);
    if (!led) {
      continue;
    }
    const m = cloneMaterialOn(node, owned, cache);
    m.color.setRGB(0.02, 0.02, 0.02);
    m.map = null;
    m.emissive.setRGB(1, 1, 1);
    m.emissiveMap = led.texture;
    m.emissiveIntensity = 1.5;
    m.roughness = 0.35;
    m.metalness = 0;
    m.needsUpdate = true;
    led.layout = layout;
    displays.push(led);
    destCanvases[name.replace('dest_', '')] = led.canvas;
  }
  const dash = createDash(owned);
  const dashNode = root.getObjectByName('dash_cluster');
  if (dash && dashNode && dashNode.isMesh) {
    const m = cloneMaterialOn(dashNode, owned, cache);
    m.color.setRGB(0, 0, 0);
    m.map = null;
    m.emissive.setRGB(1, 1, 1);
    m.emissiveMap = dash.texture;
    m.emissiveIntensity = 1.0;
    m.roughness = 0.25;
    m.needsUpdate = true;
  }
  root.traverse((o) => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) {
      return;
    }
    const m = owned.materials.includes(o.material) ? o.material : cloneMaterialOn(o, owned, cache);
    if (m.name === 'Interior' && m.color) {
      m.color.setRGB(0.045, 0.047, 0.05);
    }
    if (m.transparent && m.side === THREE.DoubleSide) {
      m.forceSinglePass = true;
    }
  });
  const busCab = !procedural && cfg.cab === 'bus';
  const steering = root.getObjectByName('steering_wheel');
  if (steering && busCab) {
    steering.position.y += WHEEL_RAISE;
    steering.position.z += WHEEL_PULL;
  }
  const mirrorLeft = busCab ? root.getObjectByName('mirror_L') : null;
  if (mirrorLeft) {
    mirrorLeft.scale.x *= MIRROR_REACH;
    mirrorLeft.rotation.y += MIRROR_SWING;
  }
  if (busCab) {
    for (const name of PILLAR_MESHES) {
      const node = inner.getObjectByName(name);
      if (node && node.isMesh) {
        slimPillars(node, owned, 0);
      }
    }
    const panel = inner.getObjectByName('cabin_3');
    if (panel && panel.isMesh) {
      dashGlow(panel, owned);
    }
  }
  const staticBellows = root.getObjectByName('bellows');
  const steeringBaseY = steering ? steering.rotation.y : 0;
  const imats = interiorMaterials(owned);
  let interior = null;
  if (!procedural) {
    const standing = Number.isFinite(options.standing) ? options.standing : Number.isFinite(spec.standing) ? spec.standing : 66;
    interior = interiorLayoutFor(kind, standing);
    const secs = interior.sections;
    inner.add(buildInterior(owned, secs[0], 0, imats));
    if (secs[1] && trailer) {
      trailer.inner.add(buildInterior(owned, secs[1], trailer.hitchZ, imats));
    }
  }
  const driverEye = root.getObjectByName('driver_eye') || (() => {
    const eye = new THREE.Object3D();
    eye.name = 'driver_eye';
    eye.position.set(-0.72, 1.86, -4.42);
    inner.add(eye);
    return eye;
  })();
  const steeringPos = steering ? steering.position.clone() : new THREE.Vector3(-0.72, 1.36, -4.98);
  const seatOrigin = cfg.cab === 'van' ? { x: steeringPos.x, top: 1.12, z: -1.33, floor: 0.58 } : { x: -0.72, top: 1.15, z: -4.36 + (cfg.zShift || 0), floor: 0.62 };
  const doorDefs = Array.isArray(spec.doorDefs) && spec.doorDefs.length ? spec.doorDefs : DEFAULT_DOORS;
  const doors = [];
  for (const def of doorDefs) {
    const node = root.getObjectByName(def.name);
    if (!node) {
      continue;
    }
    const m = /^door_(\d+)/.exec(def.name);
    doors.push({
      node,
      index: m ? Number(m[1]) - 1 : 0,
      base: node.quaternion.clone(),
      basePos: node.position.clone(),
      axis: new THREE.Vector3().fromArray(def.axis || [0, 1, 0]).normalize(),
      angle: THREE.MathUtils.degToRad(typeof def.openAngleDeg === 'number' ? def.openAngleDeg : 90),
      slide: Array.isArray(def.slide) ? new THREE.Vector3().fromArray(def.slide) : null
    });
  }
  let headlight = null;
  const quality = world && world.quality ? world.quality : 'medium';
  if (quality !== 'low' && options.headlight !== false) {
    const front = spec.bodyCentreZ - spec.length / 2;
    headlight = new THREE.SpotLight(0xfff4e0, 0, 90, 0.55, 0.6, 1.8);
    headlight.name = 'bus_headlight';
    headlight.castShadow = false;
    headlight.position.set(0, 0.85, front - 0.25);
    headlight.target.position.set(0, -0.6, front - 24);
    inner.add(headlight);
    inner.add(headlight.target);
  }

  let bellows = null;
  if (trailer && staticBellows && staticBellows.isMesh) {
    staticBellows.visible = false;
    bellows = createBellows(art, staticBellows.material, owned);
    root.add(bellows.mesh);
  }

  const wipers = procedural ? null : wiperRig(frontPaneOf(inner), owned);
  if (wipers) {
    inner.add(wipers.group);
  }

  const poleNodes = cfg.poles ? [root.getObjectByName('pole_L'), root.getObjectByName('pole_R')] : [null, null];
  const poleBase = poleNodes.map((p) => (p ? { y: p.rotation.y, x: p.rotation.x } : null));
  for (const p of poleNodes) {
    if (p) {
      p.rotation.order = 'YXZ';
    }
  }

  const liveryMats = [];
  const interiorMats = [];
  root.traverse((o) => {
    if (o.isMesh && o.material && !Array.isArray(o.material)) {
      if (LIVERY_SLOTS[o.material.name] && !liveryMats.includes(o.material)) {
        liveryMats.push(o.material);
      }
      if (INTERIOR_SLOTS[o.material.name] && !interiorMats.includes(o.material)) {
        interiorMats.push(o.material);
      }
    }
  });

  const decor = decorationBuilders(owned);
  const decorItems = {};
  const decorAt = CAB_DECOR[cfg.cab] || CAB_DECOR.bus;
  const decorShift = cfg.zShift || 0;
  function decoration(id) {
    if (decorItems[id] !== undefined) {
      return decorItems[id];
    }
    let item = null;
    if (!procedural) {
      const at = (p) => [p[0], p[1], p[2] + decorShift];
      if (id === 'charm') {
        item = decor.charm(at(decorAt.charm));
      } else if (id === 'beads') {
        item = decor.beads(at(decorAt.mirror));
      } else if (id === 'flag') {
        item = decor.flag(at(decorAt.flag));
      } else if (id === 'curtains') {
        const g = new THREE.Group();
        g.name = 'decor_curtains';
        const front = curtainMesh(sidePanes(inner, (o) => !trailer || !isInside(o, trailer.root)), owned, decor.mats.curtain);
        if (front) {
          inner.add(front);
          g.userData.parts = [front];
        }
        if (trailer) {
          const rear = curtainMesh(sidePanes(trailer.inner, () => true), owned, decor.mats.curtain);
          if (rear) {
            trailer.inner.add(rear);
            (g.userData.parts = g.userData.parts || []).push(rear);
          }
        }
        item = { object: g, swing: null, parts: g.userData.parts || [] };
      }
      if (item && item.object && id !== 'curtains') {
        inner.add(item.object);
      }
    }
    decorItems[id] = item;
    return item;
  }

  function setDecorations(ids) {
    const want = new Set(Array.isArray(ids) ? ids : []);
    for (const id of ['charm', 'beads', 'flag', 'curtains']) {
      const on = want.has(id);
      if (!on && decorItems[id] === undefined) {
        continue;
      }
      const item = decoration(id);
      if (!item) {
        continue;
      }
      if (item.parts) {
        for (const p of item.parts) {
          p.visible = on;
        }
      } else {
        item.object.visible = on;
      }
    }
  }

  const tmpColor = new THREE.Color();
  function setLivery(colors) {
    const c = colors || DEFAULT_LIVERY;
    for (const m of liveryMats) {
      const slot = LIVERY_SLOTS[m.name];
      const hex = c[slot] || DEFAULT_LIVERY[slot];
      if (m.color && hex) {
        m.color.set(hex);
      }
    }
    if (lod) {
      lod.setLivery(c);
    }
  }

  function setInterior(colors) {
    const c = colors || DEFAULT_INTERIOR;
    for (const m of interiorMats) {
      const slot = INTERIOR_SLOTS[m.name];
      const hex = c[slot] || DEFAULT_INTERIOR[slot];
      if (m.color && hex) {
        tmpColor.set(hex);
        if (slot === 'floor' && m.name === 'Floor') {
          tmpColor.multiplyScalar(0.9);
        }
        m.color.copy(tmpColor);
      }
    }
    for (const m of [imats.pole, imats.floor]) {
      const slot = INTERIOR_SLOTS[m.name];
      if (c[slot]) {
        m.color.set(c[slot]);
      }
    }
  }

  let lod = null;
  let lodActive = false;
  const lodPos = new THREE.Vector3();
  if (!procedural && options.lod !== false && cfg.lod1) {
    loadVehicleGltf(world, cfg.lod1, null).then((g) => {
      if (!g || !g.scene || disposed) {
        return;
      }
      lod = buildLod(g.scene, owned);
      lod.object.visible = false;
      root.add(lod.object);
      lod.setLivery(currentLivery);
    });
  }
  let currentLivery = DEFAULT_LIVERY;

  const lampState = { head: false, tail: false, brake: false, left: false, right: false, reverse: false, cabin: false };
  const lampApplied = { head: -1, tail: -1, brake: -1, left: -1, right: -1, reverse: -1, cabin: -1 };
  const tmpQ = new THREE.Quaternion();
  const halfWheelbase = spec.wheelbase / 2;
  let lastDoor = -1;
  let lastDoorMask = -1;
  let disposed = false;
  let wiperOn = false;
  let wiperT = 0;
  let beadAngle = 0;
  let beadVel = 0;

  function setLevel(group, level) {
    if (lampApplied[group] === level) {
      return;
    }
    lampApplied[group] = level;
    const list = group === 'cabin' ? cabinLamps : lamps[group];
    for (let i = 0; i < list.length; i++) {
      list[i].emissiveIntensity = level;
    }
  }

  function setLamps(l) {
    lampState.head = !!l.head;
    lampState.tail = !!l.tail;
    lampState.brake = !!l.brake;
    lampState.left = !!l.left;
    lampState.right = !!l.right;
    lampState.reverse = !!l.reverse;
    lampState.cabin = !!l.cabin;
    setLevel('head', lampState.head ? LAMP_LEVEL.head : LAMP_LEVEL.drl);
    setLevel('tail', lampState.tail ? LAMP_LEVEL.tail : 0);
    setLevel('brake', lampState.brake ? LAMP_LEVEL.brake : 0);
    setLevel('left', lampState.left ? LAMP_LEVEL.indicator : 0);
    setLevel('right', lampState.right ? LAMP_LEVEL.indicator : 0);
    setLevel('reverse', lampState.reverse ? LAMP_LEVEL.reverse : 0);
    setLevel('cabin', lampState.cabin ? LAMP_LEVEL.cabinOn : LAMP_LEVEL.cabinOff);
    if (headlight) {
      headlight.intensity = lampState.head ? HEADLIGHT_CANDELA : 0;
    }
  }

  function setDestination(ref, hy, en) {
    destination.ref = String(ref || '');
    destination.hy = String(hy || '');
    destination.en = String(en || '');
    if (!scratch) {
      return;
    }
    for (const led of displays) {
      const zone = led.cols - 30;
      led.pages = splitPages(scratch, destination.hy || destination.en, 15, zone);
      led.page = 0;
      led.timer = PAGE_TIME;
    }
    destination.pages = displays.length ? displays[0].pages : [''];
    for (const led of displays) {
      composeLed(led, scratch, destination.ref, led.pages, 0, led.layout);
      led.draw();
    }
  }

  function updateDisplays(dt) {
    for (let i = 0; i < displays.length; i++) {
      const led = displays[i];
      if (led.layout === 'number' || led.pages.length < 2) {
        continue;
      }
      led.timer -= dt;
      if (led.timer <= 0) {
        led.timer = PAGE_TIME;
        led.page = (led.page + 1) % led.pages.length;
        composeLed(led, scratch, destination.ref, led.pages, led.page, led.layout);
        led.draw();
      }
    }
  }

  function updateWheels(s) {
    const spin = -(s.wheelAngle % (Math.PI * 2));
    const delta = s.steerAngle;
    let left = 0;
    let right = 0;
    if (Math.abs(delta) > 1e-4) {
      const radius = spec.wheelbase / Math.tan(Math.abs(delta));
      const innerA = Math.atan(spec.wheelbase / Math.max(0.5, radius - spec.trackFront / 2));
      const outer = Math.atan(spec.wheelbase / (radius + spec.trackFront / 2));
      if (delta > 0) {
        right = innerA;
        left = outer;
      } else {
        left = -innerA;
        right = -outer;
      }
    }
    if (wheels[0]) {
      wheels[0].rotation.set(spin, -left, 0, 'YXZ');
    }
    if (wheels[1]) {
      wheels[1].rotation.set(spin, -right, 0, 'YXZ');
    }
    if (wheels[2]) {
      wheels[2].rotation.x = spin;
    }
    if (wheels[3]) {
      wheels[3].rotation.x = spin;
    }
    if (trailer) {
      for (let i = 0; i < trailer.wheels.length; i++) {
        trailer.wheels[i].rotation.x = spin;
      }
    }
  }

  function updateDoors(progress, mask) {
    if (progress === lastDoor && mask === lastDoorMask) {
      return;
    }
    lastDoor = progress;
    lastDoorMask = mask;
    const e = progress * progress * (3 - 2 * progress);
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      const active = mask === 0 || (mask & (1 << d.index)) !== 0;
      const p = active ? e : 0;
      if (d.slide) {
        d.node.position.copy(d.basePos).addScaledVector(d.slide, p);
      } else {
        tmpQ.setFromAxisAngle(d.axis, d.angle * p);
        d.node.quaternion.copy(d.base).multiply(tmpQ);
      }
    }
  }

  function updateTrailer(s) {
    if (!trailer) {
      return;
    }
    const a = Number.isFinite(s.articulation) ? s.articulation : 0;
    trailer.root.rotation.set(Number.isFinite(s.trailerPitch) ? s.trailerPitch : 0, -a, Number.isFinite(s.trailerRoll) ? s.trailerRoll : 0, 'YXZ');
    trailer.pivot.rotation.set(s.bodyPitch * 0.4, 0, (Number.isFinite(s.trailerBodyRoll) ? s.trailerBodyRoll : s.bodyRoll) - s.kneel * spec.kneelRoll * 0.6);
    trailer.pivot.position.y = ROLL_CENTRE - s.kneel * spec.kneelDrop * 0.7;
    if (bellows) {
      bellows.update(a, trailer.root.rotation.x);
    }
  }

  function updateWipers(dt) {
    if (!wipers) {
      return;
    }
    if (wiperOn || wiperT > 0) {
      wiperT += dt * WIPER_HZ;
      if (!wiperOn && wiperT % 1 < dt * WIPER_HZ * 1.5) {
        wiperT = 0;
      }
      const phase = wiperT % 1;
      const sweep = phase < 0.5 ? phase * 2 : 2 - phase * 2;
      const e = sweep * sweep * (3 - 2 * sweep);
      for (let i = 0; i < wipers.arms.length; i++) {
        wipers.arms[i].rotation.z = 0.12 + e * WIPER_SWEEP;
      }
    }
  }

  function updateBeads(dt, s) {
    const item = decorItems.beads;
    if (!item || !item.swing || !item.object.visible) {
      return;
    }
    const h = Math.min(dt, 0.05);
    const lat = Number.isFinite(s.latAccel) ? s.latAccel : 0;
    const acc = Number.isFinite(s.accel) ? s.accel : 0;
    beadVel += h * (-26 * beadAngle - 1.6 * beadVel - lat * 2.2);
    beadAngle += h * beadVel;
    item.swing.rotation.z = Math.max(-0.6, Math.min(0.6, beadAngle));
    item.swing.rotation.x = Math.max(-0.4, Math.min(0.4, acc * 0.04));
  }

  function updatePoles(s) {
    for (let i = 0; i < 2; i++) {
      const p = poleNodes[i];
      if (!p) {
        continue;
      }
      const yaw = i === 0 ? s.poleYawL : s.poleYawR;
      const pitch = i === 0 ? s.polePitchL : s.polePitchR;
      p.rotation.y = poleBase[i].y + (Number.isFinite(yaw) ? yaw : 0);
      p.rotation.x = poleBase[i].x - (Number.isFinite(pitch) ? pitch : 0);
    }
  }

  function updateLod() {
    if (!lod || !world || !world.camera) {
      return;
    }
    root.getWorldPosition(lodPos);
    const far = world.camera.position.distanceToSquared(lodPos) > LOD_DISTANCE * LOD_DISTANCE;
    if (far === lodActive) {
      return;
    }
    lodActive = far;
    lod.object.visible = far;
    pivot.visible = !far;
    for (const w of wheels) {
      if (w) {
        w.visible = !far;
      }
    }
    if (trailer) {
      trailer.pivot.visible = !far;
      for (const w of trailer.wheels) {
        w.visible = !far;
      }
    }
    if (bellows) {
      bellows.mesh.visible = !far;
    }
  }

  function update(dt, s, doorMask) {
    updateWheels(s);
    if (steering) {
      steering.rotation.y = steeringBaseY - s.steeringWheelAngle;
    }
    pivot.rotation.set(s.bodyPitch - s.kneel * spec.kneelRoll * 0.3, 0, s.bodyRoll - s.kneel * spec.kneelRoll);
    pivot.position.y = ROLL_CENTRE - s.kneel * spec.kneelDrop;
    updateTrailer(s);
    if (lod && lodActive && trailer && lod.trailer) {
      lod.trailer.rotation.copy(trailer.root.rotation);
    }
    updateDoors(s.doorProgress, doorMask | 0);
    updateDisplays(dt);
    updateWipers(dt);
    updateBeads(dt, s);
    updatePoles(s);
    updateLod();
    if (dash) {
      const hours = world && world.clock && typeof world.clock.hours === 'number' ? world.clock.hours : 12;
      dash.update(dt, s, hours);
    }
  }

  function dispose() {
    disposed = true;
    for (const m of owned.materials) {
      m.dispose();
    }
    for (const t of owned.textures) {
      t.dispose();
    }
    for (const g of owned.geometries) {
      g.dispose();
    }
    if (headlight) {
      headlight.dispose();
    }
    owned.materials.length = 0;
    owned.textures.length = 0;
    owned.geometries.length = 0;
  }

  setLamps(lampState);
  setDestination('', '', '');
  if (options.livery) {
    currentLivery = options.livery;
  }
  setLivery(currentLivery);
  setInterior(options.interior || DEFAULT_INTERIOR);
  setDecorations(options.decorations || []);

  const bodies = [{ inner, z0: 0 }];
  if (trailer) {
    bodies.push({ inner: trailer.inner, z0: trailer.hitchZ });
  }

  return {
    object3d: root,
    bodyPivot: pivot,
    driverEye,
    dashboardCanvas: dash ? dash.canvas : null,
    destinationCanvases: destCanvases,
    headlight,
    procedural,
    materials: collectMaterials(root),
    halfWheelbase,
    setLamps,
    setDestination,
    interior,
    inner,
    bodies,
    trailer: trailer ? { root: trailer.root, pivot: trailer.pivot, inner: trailer.inner, hitchZ: trailer.hitchZ } : null,
    articulated: art,
    driverSeat: seatOrigin,
    steering: steering ? { node: steering, baseY: steeringBaseY } : null,
    hasWipers: !!wipers,
    hasPoles: !!poleNodes[0],
    setPassengers() {},
    setLivery(colors) {
      currentLivery = colors || DEFAULT_LIVERY;
      setLivery(currentLivery);
    },
    setInterior,
    setDecorations,
    setWipers(on) {
      wiperOn = !!on;
    },
    collectMaterials() {
      return collectMaterials(root);
    },
    update,
    dispose
  };
}

function isInside(o, ancestor) {
  let p = o;
  while (p) {
    if (p === ancestor) {
      return true;
    }
    p = p.parent;
  }
  return false;
}

function buildLod(scene, owned) {
  const object = scene.clone(true);
  object.name = 'lod1';
  const paints = [];
  const cache = new Map();
  let trailerNode = null;
  object.traverse((o) => {
    if (o.name === 'trailer') {
      trailerNode = o;
      o.rotation.order = 'YXZ';
    }
    if (o.isMesh && o.material && !Array.isArray(o.material)) {
      let m = cache.get(o.material);
      if (!m) {
        m = o.material.clone();
        cache.set(o.material, m);
        owned.materials.push(m);
        if (m.name === 'Paint' || m.name === 'Accent') {
          paints.push(m);
        }
        if (m.name === 'Lights') {
          m.emissiveIntensity = 0.2;
        }
      }
      o.material = m;
      o.castShadow = m.name !== 'Glass';
      o.receiveShadow = false;
    }
  });
  return {
    object,
    trailer: trailerNode,
    setLivery(c) {
      for (const m of paints) {
        const hex = m.name === 'Paint' ? c.paint : c.accent;
        if (hex && m.color) {
          m.color.set(hex);
        }
      }
    }
  };
}

function createBellows(art, material, owned) {
  const profile = [];
  const half = art.halfWidth - 0.02;
  const r = 0.3;
  const z0 = 0.3;
  const z1 = 2.9;
  profile.push([half, z0]);
  const arc = 5;
  for (let i = 0; i <= arc; i++) {
    const a = (i / arc) * (Math.PI / 2);
    profile.push([half - r + r * Math.cos(a), z1 - r + r * Math.sin(a)]);
  }
  for (let i = 0; i <= arc; i++) {
    const a = Math.PI / 2 + (i / arc) * (Math.PI / 2);
    profile.push([-half + r + r * Math.cos(a), z1 - r + r * Math.sin(a)]);
  }
  profile.push([-half, z0]);
  const pn = profile.length;
  const pnx = new Float32Array(pn);
  const pny = new Float32Array(pn);
  for (let i = 0; i < pn; i++) {
    const a = profile[Math.max(0, i - 1)];
    const b = profile[Math.min(pn - 1, i + 1)];
    const tx = b[0] - a[0];
    const ty = b[1] - a[1];
    const len = Math.hypot(tx, ty) || 1;
    pnx[i] = ty / len;
    pny[i] = -tx / len;
  }
  const rings = 15;
  const count = rings * pn;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const indices = [];
  for (let k = 0; k < rings - 1; k++) {
    for (let i = 0; i < pn - 1; i++) {
      const a = k * pn + i;
      const b = a + 1;
      const c = a + pn;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(indices);
  owned.geometries.push(geometry);
  const mat = material.clone();
  mat.side = THREE.DoubleSide;
  owned.materials.push(mat);
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = 'bellows_dynamic';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const hz = art.hitchZ;
  const dFront = art.frontEnd - hz + 0.02;
  const dRear = art.trailerFront - hz - 0.02;
  let lastA = NaN;
  let lastP = NaN;
  function update(angle, pitch) {
    if (Math.abs(angle - lastA) < 0.0015 && Math.abs(pitch - lastP) < 0.0015) {
      return;
    }
    lastA = angle;
    lastP = pitch;
    for (let k = 0; k < rings; k++) {
      const t = k / (rings - 1);
      const yaw = -angle * t;
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const d = dFront + (dRear - dFront) * t;
      const bulge = k % 2 === 1 ? 0.045 : 0;
      const lift = -pitch * t * d;
      for (let i = 0; i < pn; i++) {
        const px = profile[i][0] + pnx[i] * bulge;
        const py = profile[i][1] + pny[i] * bulge;
        const o = (k * pn + i) * 3;
        position[o] = px * cy + d * sy;
        position[o + 1] = py + lift;
        position[o + 2] = hz - px * sy + d * cy;
        normal[o] = pnx[i] * cy;
        normal[o + 1] = pny[i];
        normal[o + 2] = -pnx[i] * sy;
      }
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.normal.needsUpdate = true;
  }
  update(0, 0);
  return { mesh, update };
}
