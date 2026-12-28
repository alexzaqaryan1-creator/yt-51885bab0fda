import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createBusModel, preloadVehicle } from './busmodel.js';
import { specFromManifest, vehicleKindOf, resolveLook } from './vehicle.js';
import { getSpec } from './fleetspec.js';

const FONT = '"Noto Sans Armenian", "Arial Armenian", "Mshtakan", "Sylfaen", "Segoe UI", Arial, sans-serif';
const HALL_W = 44;
const HALL_D = 36;
const HALL_H = 9.5;
const TURN_SPEED = 0.16;
const CAMERA_SMOOTH = 2.6;
const PANEL_SHARE = 0.32;
const SIGN_HY = 'ԵՐԵՎԱՆ · ԱՎՏՈԲՈՒՍԱՅԻՆ ԴԵՊՈ 3';
const SIGN_EN = 'Yerevan city transport · Depot 3';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function texture(canvas, repeatX, repeatY, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  if (srgb) {
    t.colorSpace = THREE.SRGBColorSpace;
  }
  return t;
}

function concreteCanvas() {
  const c = makeCanvas(512, 512);
  const g = c.getContext('2d');
  const r = seeded(77);
  g.fillStyle = '#8d8a84';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = 120 + Math.floor(r() * 40);
    g.fillStyle = `rgba(${v},${v - 2},${v - 6},${0.05 + r() * 0.08})`;
    g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3);
  }
  for (let i = 0; i < 14; i++) {
    const x = r() * 512;
    const y = r() * 512;
    const rad = 10 + r() * 40;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, 'rgba(40,36,32,0.22)');
    grd.addColorStop(1, 'rgba(40,36,32,0)');
    g.fillStyle = grd;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.strokeStyle = 'rgba(60,58,54,0.35)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, 256);
  g.lineTo(512, 256);
  g.moveTo(256, 0);
  g.lineTo(256, 512);
  g.stroke();
  return c;
}

function tuffCanvas() {
  const c = makeCanvas(512, 512);
  const g = c.getContext('2d');
  const r = seeded(19);
  g.fillStyle = '#8a7268';
  g.fillRect(0, 0, 512, 512);
  const rows = 8;
  const h = 512 / rows;
  for (let row = 0; row < rows; row++) {
    const offset = row % 2 ? 64 : 0;
    for (let col = -1; col < 5; col++) {
      const x = col * 128 + offset;
      const hue = 14 + r() * 16;
      const light = 58 + r() * 10;
      g.fillStyle = `hsl(${hue}, ${22 + r() * 12}%, ${light}%)`;
      g.fillRect(x + 3, row * h + 3, 122, h - 6);
      for (let k = 0; k < 120; k++) {
        g.fillStyle = `rgba(${r() < 0.5 ? '40,20,14' : '235,200,180'},${0.05 + r() * 0.08})`;
        g.fillRect(x + 3 + r() * 120, row * h + 3 + r() * (h - 8), 1 + r() * 3, 1 + r() * 2);
      }
    }
  }
  return c;
}

function signCanvas() {
  const c = makeCanvas(1024, 192);
  const g = c.getContext('2d');
  g.fillStyle = '#123b63';
  g.fillRect(0, 0, 1024, 192);
  g.strokeStyle = '#e8b04a';
  g.lineWidth = 8;
  g.strokeRect(10, 10, 1004, 172);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 58px ${FONT}`;
  g.fillText(SIGN_HY, 512, 78);
  g.font = `500 34px ${FONT}`;
  g.fillStyle = '#cfe3f5';
  g.fillText(SIGN_EN, 512, 140);
  return c;
}

function skyCanvas() {
  const c = makeCanvas(64, 256);
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#7fb6e8');
  grd.addColorStop(0.55, '#d6e7f2');
  grd.addColorStop(0.62, '#c9b8a2');
  grd.addColorStop(1, '#8b7f70');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 256);
  return c;
}

function floorMarks() {
  const c = makeCanvas(1024, 1024);
  const g = c.getContext('2d');
  g.clearRect(0, 0, 1024, 1024);
  g.strokeStyle = 'rgba(232,176,40,0.85)';
  g.lineWidth = 10;
  for (const x of [140, 884]) {
    g.beginPath();
    g.setLineDash([60, 40]);
    g.moveTo(x, 40);
    g.lineTo(x, 984);
    g.stroke();
  }
  g.setLineDash([]);
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 6;
  g.beginPath();
  g.arc(512, 512, 430, 0, Math.PI * 2);
  g.stroke();
  return c;
}

function fakeState() {
  return {
    wheelAngle: 0,
    steerAngle: 0,
    steeringWheelAngle: 0,
    bodyPitch: 0,
    bodyRoll: 0,
    kneel: 0,
    doorProgress: 0,
    articulation: 0,
    trailerPitch: 0,
    trailerRoll: 0,
    trailerBodyRoll: 0,
    latAccel: 0,
    accel: 0,
    speed: 0,
    rpm: 0,
    gear: 'N',
    gearIndex: 0,
    indicator: 0,
    indicatorLamp: false,
    hazard: false,
    parkingBrake: true,
    retarder: 0,
    stopRequest: false,
    headlights: false,
    poleYawL: 0,
    poleYawR: 0,
    polePitchL: 0,
    polePitchR: 0,
    doorsOpen: false,
    cabinTemp: 22,
    outsideTemp: 22,
    ac: false,
    passengers: 0
  };
}

export function createShowroom(world, renderer) {
  const scene = new THREE.Scene();
  scene.name = 'showroom';
  scene.background = new THREE.Color(0x1d1a18);
  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 200);
  const owned = { geometries: [], materials: [], textures: [] };
  const keepG = (g) => (owned.geometries.push(g), g);
  const keepM = (m) => (owned.materials.push(m), m);
  const keepT = (t) => (owned.textures.push(t), t);
  let envTarget = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();
  } catch (error) {
    envTarget = null;
  }

  const hall = new THREE.Group();
  hall.name = 'depot_hall';
  scene.add(hall);
  const concrete = keepT(texture(concreteCanvas(), HALL_W / 6, HALL_D / 6));
  const floorMat = keepM(new THREE.MeshStandardMaterial({ map: concrete, color: 0xb9b4ac, roughness: 0.78, metalness: 0 }));
  const floor = new THREE.Mesh(keepG(new THREE.PlaneGeometry(HALL_W, HALL_D)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  hall.add(floor);
  const marksTex = keepT(texture(floorMarks(), 1, 1));
  const marks = new THREE.Mesh(keepG(new THREE.PlaneGeometry(26, 26)), keepM(new THREE.MeshStandardMaterial({ map: marksTex, transparent: true, roughness: 0.6, depthWrite: false })));
  marks.rotation.x = -Math.PI / 2;
  marks.position.y = 0.012;
  marks.receiveShadow = true;
  hall.add(marks);

  const tuff = keepT(texture(tuffCanvas(), 6, 2.4));
  const wallMat = keepM(new THREE.MeshStandardMaterial({ map: tuff, roughness: 0.92, metalness: 0 }));
  const wallGeo = keepG(new THREE.PlaneGeometry(HALL_W, HALL_H));
  const back = new THREE.Mesh(wallGeo, wallMat);
  back.position.set(0, HALL_H / 2, -HALL_D / 2);
  back.receiveShadow = true;
  hall.add(back);
  const sideGeo = keepG(new THREE.PlaneGeometry(HALL_D, HALL_H));
  const left = new THREE.Mesh(sideGeo, wallMat);
  left.position.set(-HALL_W / 2, HALL_H / 2, 0);
  left.rotation.y = Math.PI / 2;
  hall.add(left);
  const rightWall = new THREE.Group();
  rightWall.position.set(HALL_W / 2, 0, 0);
  rightWall.rotation.y = -Math.PI / 2;
  hall.add(rightWall);
  const doorW = 14;
  const doorH = 6.5;
  const pieceW = (HALL_D - doorW) / 2;
  for (const s of [-1, 1]) {
    const piece = new THREE.Mesh(keepG(new THREE.PlaneGeometry(pieceW, HALL_H)), wallMat);
    piece.position.set(s * (doorW / 2 + pieceW / 2), HALL_H / 2, 0);
    rightWall.add(piece);
  }
  const lintel = new THREE.Mesh(keepG(new THREE.PlaneGeometry(doorW, HALL_H - doorH)), wallMat);
  lintel.position.set(0, doorH + (HALL_H - doorH) / 2, 0);
  rightWall.add(lintel);
  const skyTex = keepT(texture(skyCanvas(), 1, 1));
  const sky = new THREE.Mesh(keepG(new THREE.PlaneGeometry(doorW + 6, doorH + 4)), keepM(new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false })));
  sky.position.set(0, (doorH + 4) / 2 - 0.5, -6);
  rightWall.add(sky);
  const frontWall = new THREE.Mesh(keepG(new THREE.PlaneGeometry(HALL_W, HALL_H)), wallMat);
  frontWall.position.set(0, HALL_H / 2, HALL_D / 2);
  frontWall.rotation.y = Math.PI;
  hall.add(frontWall);

  const steel = keepM(new THREE.MeshStandardMaterial({ color: 0x3d4247, roughness: 0.55, metalness: 0.6 }));
  const ceiling = new THREE.Mesh(keepG(new THREE.PlaneGeometry(HALL_W, HALL_D)), keepM(new THREE.MeshStandardMaterial({ color: 0x4a4744, roughness: 0.9 })));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = HALL_H;
  hall.add(ceiling);
  const beamGeo = keepG(new THREE.BoxGeometry(HALL_W, 0.45, 0.3));
  const beams = new THREE.InstancedMesh(beamGeo, steel, 7);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 7; i++) {
    m4.makeTranslation(0, HALL_H - 0.4, -HALL_D / 2 + 3 + i * 5);
    beams.setMatrixAt(i, m4);
  }
  hall.add(beams);
  const panelMat = keepM(new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xfff3dc, emissiveIntensity: 2.2 }));
  const panelGeo = keepG(new THREE.BoxGeometry(0.5, 0.08, 3.2));
  const panels = new THREE.InstancedMesh(panelGeo, panelMat, 18);
  let n = 0;
  for (let i = 0; i < 6; i++) {
    for (const x of [-9, 0, 9]) {
      m4.makeTranslation(x, HALL_H - 0.7, -HALL_D / 2 + 5.5 + i * 5);
      panels.setMatrixAt(n++, m4);
    }
  }
  hall.add(panels);

  const signTex = keepT(new THREE.CanvasTexture(signCanvas()));
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.anisotropy = 8;
  const sign = new THREE.Mesh(keepG(new THREE.PlaneGeometry(10, 1.875)), keepM(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.35 })));
  sign.position.set(0, 6.6, -HALL_D / 2 + 0.05);
  hall.add(sign);

  const rubber = keepM(new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.85 }));
  const tyreGeo = keepG(new THREE.TorusGeometry(0.42, 0.17, 10, 24));
  tyreGeo.rotateX(Math.PI / 2);
  const tyres = new THREE.InstancedMesh(tyreGeo, rubber, 9);
  n = 0;
  for (const [x, z] of [[-17.5, -14.5], [-16.3, -15.2], [-17.0, -12.8]]) {
    for (let k = 0; k < 3; k++) {
      m4.makeTranslation(x, 0.17 + k * 0.34, z);
      tyres.setMatrixAt(n++, m4);
    }
  }
  tyres.castShadow = true;
  hall.add(tyres);
  const drumGeo = keepG(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16));
  const drumMats = [keepM(new THREE.MeshStandardMaterial({ color: 0x1f6fb2, roughness: 0.45, metalness: 0.4 })), keepM(new THREE.MeshStandardMaterial({ color: 0xa3182e, roughness: 0.45, metalness: 0.4 }))];
  for (const [x, z, mi] of [[15.2, -15.6, 0], [15.9, -15.0, 1], [16.4, -15.8, 0], [-18.5, 13.5, 1]]) {
    const d = new THREE.Mesh(drumGeo, drumMats[mi]);
    d.position.set(x, 0.45, z);
    d.castShadow = true;
    hall.add(d);
  }
  const bench = new THREE.Mesh(keepG(new THREE.BoxGeometry(4.5, 0.9, 0.8)), keepM(new THREE.MeshStandardMaterial({ color: 0x5a3b2a, roughness: 0.7 })));
  bench.position.set(-6, 0.45, -HALL_D / 2 + 0.7);
  bench.castShadow = true;
  hall.add(bench);
  const cabinet = new THREE.Mesh(keepG(new THREE.BoxGeometry(1.6, 2.0, 0.6)), keepM(new THREE.MeshStandardMaterial({ color: 0xa3182e, roughness: 0.5, metalness: 0.3 })));
  cabinet.position.set(6.5, 1.0, -HALL_D / 2 + 0.4);
  cabinet.castShadow = true;
  hall.add(cabinet);

  const turntable = new THREE.Group();
  turntable.name = 'turntable';
  scene.add(turntable);
  const discMat = keepM(new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.4, metalness: 0.7 }));
  const disc = new THREE.Mesh(keepG(new THREE.CylinderGeometry(1, 1.02, 0.12, 96)), discMat);
  disc.position.y = 0.06;
  disc.receiveShadow = true;
  turntable.add(disc);
  const ringMat = keepM(new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x7fd8ff, emissiveIntensity: 1.4 }));
  const ring = new THREE.Mesh(keepG(new THREE.TorusGeometry(1.0, 0.012, 6, 128)), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.122;
  turntable.add(ring);
  const stage = new THREE.Group();
  stage.position.y = 0.12;
  turntable.add(stage);

  scene.add(new THREE.HemisphereLight(0xf4efe6, 0x3a3229, 0.55));
  const key = new THREE.DirectionalLight(0xfff1de, 1.8);
  key.position.set(8, 14, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -14;
  key.shadow.camera.right = 14;
  key.shadow.camera.top = 14;
  key.shadow.camera.bottom = -14;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 40;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  scene.add(key.target);
  const fill = new THREE.DirectionalLight(0xcfe0ff, 0.55);
  fill.position.set(-10, 6, -8);
  scene.add(fill);
  const spots = [];
  for (const [x, z] of [[-6, 6], [6, -6], [0, 0]]) {
    const sp = new THREE.SpotLight(0xffe9c8, 60, 30, 0.7, 0.6, 1.6);
    sp.position.set(x, HALL_H - 1, z);
    sp.target.position.set(x * 0.3, 0, z * 0.3);
    scene.add(sp);
    scene.add(sp.target);
    spots.push(sp);
  }

  const lookState = fakeState();
  const target = new THREE.Vector3(0, 1.5, 0);
  const desiredTarget = new THREE.Vector3(0, 1.5, 0);
  const desiredPos = new THREE.Vector3(10, 4, 12);
  const camPos = new THREE.Vector3(14, 5, 16);
  const sizeTmp = new THREE.Vector2();
  let current = null;
  let currentId = null;
  let currentKey = '';
  let currentLook = { livery: null, interior: null, decorations: '' };
  let focus = 'exterior';
  let turning = true;
  let angle = -0.6;
  let orbit = 0.65;
  let active = false;
  let disposed = false;
  let loadToken = 0;
  let clock = 0;
  let lastSize = { w: 0, h: 0 };
  let turnWanted = true;
  let desiredFov = 38;

  function frameFor(spec) {
    const len = spec && spec.length > 0 ? spec.length : 12;
    const centre = spec && Number.isFinite(spec.bodyCentreZ) ? spec.bodyCentreZ : 0;
    return { len, centre, radius: len * 0.5 + 1.4 };
  }

  function placeCamera(instant) {
    if (!current) {
      return;
    }
    const f = frameFor(current.spec);
    const seat = current.model.driverSeat || { x: -0.72, top: 1.15, z: -4.4 };
    const dz = -f.centre;
    desiredFov = focus === 'exterior' ? 38 : 56;
    if (focus === 'cab' && f.len < 8) {
      desiredPos.set(seat.x + 0.5, 2.12, seat.z + 0.3 + dz);
      desiredTarget.set(seat.x + 0.5, 1.42, seat.z - 0.9 + dz);
    } else if (focus === 'cab') {
      desiredPos.set(seat.x + 0.5, 2.25, seat.z + 0.75 + dz);
      desiredTarget.set(seat.x + 0.45, 1.98, seat.z - 1.2 + dz);
    } else if (focus === 'interior') {
      const s = current.spec;
      const front = Number.isFinite(s.bodyFrontZ) ? s.bodyFrontZ : f.centre - f.len / 2;
      const rear = Number.isFinite(s.bodyRearZ) ? s.bodyRearZ : f.centre + f.len / 2;
      const van = f.len < 8;
      desiredPos.set(van ? 0.6 : 0.05, van ? 2.1 : 1.95, front + (van ? 2.3 : 2.7) + dz);
      desiredTarget.set(van ? -0.15 : 0, 1.0, rear - 1.5 + dz);
    } else {
      const dist = f.len * 0.82 + 7;
      desiredPos.set(Math.sin(orbit) * dist, 2.6 + f.len * 0.12, -Math.cos(orbit) * dist);
      desiredTarget.set(0, 1.35, 0);
    }
    if (instant) {
      camPos.copy(desiredPos);
      target.copy(desiredTarget);
      camera.fov = desiredFov;
      camera.updateProjectionMatrix();
    }
  }

  function resize() {
    const size = renderer.getSize(sizeTmp);
    if (size.x === lastSize.w && size.y === lastSize.h) {
      return;
    }
    lastSize = { w: size.x, h: size.y };
    camera.aspect = size.x / Math.max(1, size.y);
    const shift = size.x > 900 ? Math.round(size.x * PANEL_SHARE * 0.5) : 0;
    camera.setViewOffset(size.x, size.y, shift, Math.round(size.y * 0.1), size.x, size.y);
    camera.updateProjectionMatrix();
  }

  function applyLook(look) {
    if (!current) {
      return;
    }
    const resolved = resolveLook(currentId, look || {});
    current.model.setLivery(resolved.livery);
    current.model.setInterior(resolved.interior);
    current.model.setDecorations(resolved.decorations);
    const deco = resolved.decorations.slice().sort().join(',');
    let next = 'exterior';
    if (currentLook.interior !== null && resolved.interiorId !== currentLook.interior) {
      next = 'interior';
    } else if (currentLook.livery !== null && deco !== currentLook.decorations) {
      next = deco.includes('curtains') && !currentLook.decorations.includes('curtains') ? 'interior' : 'cab';
    }
    if (currentLook.livery !== null && resolved.liveryId !== currentLook.livery) {
      next = 'exterior';
    }
    if (look && typeof look.focus === 'string') {
      next = look.focus;
    }
    currentLook = { livery: resolved.liveryId, interior: resolved.interiorId, decorations: deco };
    if (next !== focus) {
      focus = next;
      if (focus !== 'exterior') {
        turning = false;
        angle = 0;
      }
    }
    placeCamera(false);
  }

  function clearCurrent() {
    if (!current) {
      return;
    }
    stage.remove(current.model.object3d);
    current.model.dispose();
    current = null;
  }

  async function show(vehicleId, look) {
    if (disposed) {
      return false;
    }
    const fleet = getSpec(vehicleId) || getSpec('bus12');
    const id = fleet.id;
    const kind = vehicleKindOf(id);
    if (current && currentId === id) {
      applyLook(look);
      return true;
    }
    const token = ++loadToken;
    const spec = specFromManifest(kind, world && world.assetsManifest);
    const resolved = resolveLook(id, look || {});
    const model = await createBusModel(world, kind, spec, { livery: resolved.livery, interior: resolved.interior, decorations: resolved.decorations, standing: spec.standing, lod: false, headlight: false });
    if (disposed || token !== loadToken) {
      model.dispose();
      return false;
    }
    clearCurrent();
    model.object3d.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = o.castShadow || (o.material && o.material.name === 'Paint');
      }
    });
    model.object3d.position.set(0, 0, -spec.bodyCentreZ);
    stage.add(model.object3d);
    model.setLamps({ head: false, tail: true, brake: false, left: false, right: false, reverse: false, cabin: true });
    model.setDestination('', 'Դեպո', 'Depot');
    if (model.update) {
      lookState.wheelAngle = 0;
      model.update(0, lookState, 0);
    }
    current = { id, model, spec };
    currentId = id;
    currentKey = id;
    currentLook = { livery: resolved.liveryId, interior: resolved.interiorId, decorations: resolved.decorations.slice().sort().join(',') };
    const r = frameFor(spec).radius;
    disc.scale.set(r, 1, r);
    ring.scale.set(r, r, 1);
    key.shadow.camera.left = -r - 2;
    key.shadow.camera.right = r + 2;
    key.shadow.camera.top = r + 2;
    key.shadow.camera.bottom = -r - 2;
    key.shadow.camera.updateProjectionMatrix();
    focus = look && typeof look.focus === 'string' ? look.focus : 'exterior';
    if (focus === 'exterior') {
      turning = turnWanted;
    }
    placeCamera(!active);
    return true;
  }

  function setTurntable(on) {
    turnWanted = on !== false;
    turning = turnWanted && focus === 'exterior';
    return turnWanted;
  }

  function frame(dt) {
    if (!active || disposed) {
      return;
    }
    const step = Math.min(0.05, Math.max(0, dt || 0));
    clock += step;
    resize();
    if (turning) {
      angle += step * TURN_SPEED;
    } else if (focus !== 'exterior') {
      angle += (0 - Math.atan2(Math.sin(angle), Math.cos(angle))) * (1 - Math.exp(-step * 3));
    }
    turntable.rotation.y = angle;
    if (current) {
      current.model.update(step, lookState, 0);
    }
    const k = 1 - Math.exp(-step * CAMERA_SMOOTH);
    camPos.lerp(desiredPos, k);
    target.lerp(desiredTarget, k);
    if (Math.abs(camera.fov - desiredFov) > 0.01) {
      camera.fov += (desiredFov - camera.fov) * k;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(camPos);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    ringMat.emissiveIntensity = 1.1 + Math.sin(clock * 1.6) * 0.3;
    renderer.setRenderTarget(null);
    if (!renderer.info.autoReset) {
      renderer.info.reset();
    }
    renderer.render(scene, camera);
  }

  function enter() {
    if (disposed) {
      return;
    }
    active = true;
    lastSize = { w: 0, h: 0 };
    if (world) {
      world.showroom = api;
    }
    if (!current) {
      const pick = world && world.lastVehicleId ? world.lastVehicleId : 'bus12';
      show(pick, {});
    }
    placeCamera(true);
  }

  function exit() {
    active = false;
    if (world && world.showroom === api) {
      world.showroom = null;
    }
    camera.clearViewOffset();
  }

  function dispose() {
    exit();
    disposed = true;
    clearCurrent();
    for (const g of owned.geometries) g.dispose();
    for (const m of owned.materials) m.dispose();
    for (const t of owned.textures) t.dispose();
    beams.dispose();
    panels.dispose();
    tyres.dispose();
    for (const sp of spots) sp.dispose();
    key.dispose();
    fill.dispose();
    if (envTarget) {
      envTarget.dispose();
    }
  }

  function preload(ids) {
    for (const id of ids || []) {
      preloadVehicle(world, vehicleKindOf(id));
    }
  }

  const api = {
    scene,
    camera,
    show,
    setTurntable,
    setFocus(name) {
      focus = name === 'cab' || name === 'interior' ? name : 'exterior';
      turning = turnWanted && focus === 'exterior';
      placeCamera(false);
      return focus;
    },
    orbit(delta) {
      orbit += Number(delta) || 0;
      placeCamera(false);
    },
    enter,
    exit,
    frame,
    preload,
    get active() {
      return active && !disposed;
    },
    get vehicleId() {
      return currentId;
    },
    get focus() {
      return focus;
    },
    get turntable() {
      return turning;
    },
    stats() {
      return { vehicle: currentId, focus, turning, key: currentKey, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    },
    dispose
  };
  return api;
}
