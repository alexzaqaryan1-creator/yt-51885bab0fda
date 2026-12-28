import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const CAR_KINDS = [
  { key: 'sedan_mid', cls: 'car', weight: 22, palette: 'car', dims: [1.84, 1.44, 4.89, 2.83, 0.33] },
  { key: 'sedan_exec', cls: 'car', weight: 14, palette: 'exec', dims: [1.86, 1.47, 4.95, 2.94, 0.33] },
  { key: 'sedan_old', cls: 'car', weight: 5, palette: 'old', dims: [1.62, 1.44, 4.13, 2.42, 0.29] },
  { key: 'hatch', cls: 'car', weight: 12, palette: 'car', dims: [1.78, 1.46, 4.3, 2.64, 0.31] },
  { key: 'coupe', cls: 'car', weight: 3, palette: 'sport', dims: [1.84, 1.36, 4.7, 2.8, 0.33] },
  { key: 'suv', cls: 'car', weight: 9, palette: 'suv', dims: [1.98, 1.9, 4.95, 2.85, 0.4] },
  { key: 'crossover', cls: 'car', weight: 12, palette: 'car', dims: [1.86, 1.68, 4.6, 2.69, 0.36] },
  { key: 'offroad_old', cls: 'car', weight: 3, palette: 'old', dims: [1.68, 1.64, 3.74, 2.2, 0.34] },
  { key: 'taxi', cls: 'taxi', weight: 6, palette: 'taxi', base: 'sedan_mid', kit: 'taxi_kit', dims: [1.84, 1.6, 4.89, 2.83, 0.33] },
  { key: 'van_box', cls: 'van', weight: 4, palette: 'van', dims: [2.1, 2.6, 6.1, 3.5, 0.36] },
  { key: 'truck_box', cls: 'truck', weight: 1.6, palette: 'truck', dims: [2.45, 3.4, 8.2, 4.6, 0.48] },
  { key: 'truck_dump', cls: 'truck', weight: 1.0, palette: 'fixed', dims: [2.5, 3.1, 7.6, 3.7, 0.52] },
  { key: 'bus_city', cls: 'bus', weight: 1.3, palette: 'fixed', plates: 'bus', sign: true, dims: [2.55, 3.1, 12.0, 6.0, 0.48] },
  { key: 'bus_midi', cls: 'bus', weight: 1.6, palette: 'fixed', plates: 'bus', sign: true, dims: [2.45, 3.1, 8.6, 4.2, 0.46] },
  { key: 'minibus', cls: 'minibus', weight: 3.2, palette: 'fixed', plates: 'bus', sign: true, dims: [2.2, 2.75, 6.6, 3.8, 0.37] },
  { key: 'scooter', cls: 'moto', weight: 3.2, palette: 'courier', asset: 'car_courier', dims: [0.78, 1.75, 1.95, 1.36, 0.28] },
  { key: 'moto', cls: 'moto', weight: 2.0, palette: 'courier', asset: 'car_courier', dims: [0.82, 1.8, 2.05, 1.32, 0.3] }
];

const BASE_ASSET = 'car_traffic';
const ATLAS_SCALE = { car_traffic: 1, car_courier: 0.5 };

export const FLAG = { none: 0, head: 1, tail: 2, brake: 3, indL: 4, indR: 5, rev: 6, sign: 7, plate: 8, drl: 9, taxi: 10, fog: 12 };

const SKIP_LOW = new Set(['calipers']);
const relative = new THREE.Matrix4();
const rootInverse = new THREE.Matrix4();
const tmpV = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();

export function assetRoot(asset) {
  if (!asset) {
    return null;
  }
  if (asset.scene && asset.scene.isObject3D) {
    return asset.scene;
  }
  if (asset.isObject3D) {
    return asset;
  }
  return null;
}

export function cleanGeometry(source, matrix, keepUv) {
  const g = new THREE.BufferGeometry();
  const pos = source.getAttribute('position');
  if (!pos) {
    return null;
  }
  g.setAttribute('position', pos.clone());
  const normal = source.getAttribute('normal');
  if (normal) {
    g.setAttribute('normal', normal.clone());
  }
  if (keepUv) {
    const uv = source.getAttribute('uv');
    g.setAttribute('uv', uv ? uv.clone() : new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }
  if (source.index) {
    g.setIndex(source.index.clone());
  } else {
    const idx = new (pos.count > 65535 ? Uint32Array : Uint16Array)(pos.count);
    for (let i = 0; i < pos.count; i++) {
      idx[i] = i;
    }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  g.applyMatrix4(matrix);
  if (!normal) {
    g.computeVertexNormals();
  }
  return g;
}

export function mergeList(list) {
  if (list.length === 1) {
    return list[0];
  }
  const merged = mergeGeometries(list, false);
  for (const g of list) {
    g.dispose();
  }
  return merged;
}

function baseName(name) {
  const i = name.indexOf('-');
  return i >= 0 ? name.slice(0, i) : name;
}

function flagOf(name) {
  if (name.startsWith('light_head')) return FLAG.head;
  if (name.startsWith('light_tail')) return FLAG.tail;
  if (name.startsWith('light_brake')) return FLAG.brake;
  if (name.startsWith('light_ind_FL') || name.startsWith('light_ind_RL') || name.startsWith('light_ind_L')) return FLAG.indL;
  if (name.startsWith('light_ind_FR') || name.startsWith('light_ind_RR') || name.startsWith('light_ind_R')) return FLAG.indR;
  if (name.startsWith('light_rev')) return FLAG.rev;
  if (name.startsWith('light_drl')) return FLAG.drl;
  if (name.startsWith('light_fog')) return FLAG.fog;
  if (name.startsWith('dest_') || name.startsWith('sign')) return FLAG.sign;
  if (name.startsWith('plate_')) return FLAG.plate;
  if (name.startsWith('taxi_sign')) return FLAG.taxi;
  return FLAG.none;
}

function indexArray(count, source) {
  const arr = new Uint32Array(source ? source.count : count);
  if (source) {
    for (let i = 0; i < source.count; i++) {
      arr[i] = source.getX(i);
    }
  } else {
    for (let i = 0; i < count; i++) {
      arr[i] = i;
    }
  }
  return new THREE.BufferAttribute(arr, 1);
}

function prepGeometry(mesh, matrix, flag) {
  const src = mesh.geometry;
  const pos = src.getAttribute('position');
  if (!pos) {
    return null;
  }
  const n = pos.count;
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    p[i * 3] = pos.getX(i);
    p[i * 3 + 1] = pos.getY(i);
    p[i * 3 + 2] = pos.getZ(i);
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const normal = src.getAttribute('normal');
  if (normal) {
    const nn = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      nn[i * 3] = normal.getX(i);
      nn[i * 3 + 1] = normal.getY(i);
      nn[i * 3 + 2] = normal.getZ(i);
    }
    g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  }
  const uv = src.getAttribute('uv');
  const uvOut = new Float32Array(n * 2);
  if (uv) {
    for (let i = 0; i < n; i++) {
      uvOut[i * 2] = uv.getX(i);
      uvOut[i * 2 + 1] = uv.getY(i);
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uvOut, 2));
  const col = src.getAttribute('color');
  const vd = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    vd[i * 2] = col ? Math.min(1, Math.max(0.05, col.getX(i))) : 1;
    vd[i * 2 + 1] = flag;
  }
  g.setAttribute('vdat', new THREE.BufferAttribute(vd, 2));
  g.setIndex(indexArray(n, src.index));
  g.applyMatrix4(matrix);
  if (matrix.determinant() < 0) {
    const idx = g.index.array;
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = t;
    }
  }
  if (!normal) {
    g.computeVertexNormals();
  }
  return g;
}

function finish(list) {
  if (list.length === 0) {
    return null;
  }
  const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
  if (list.length > 1) {
    for (const g of list) {
      g.dispose();
    }
  }
  const count = merged.getAttribute('position').count;
  if (count < 65536 && merged.index) {
    const src = merged.index.array;
    const arr = new Uint16Array(src.length);
    arr.set(src);
    merged.setIndex(new THREE.BufferAttribute(arr, 1));
  }
  merged.computeBoundingSphere();
  return merged;
}

function findNode(root, name) {
  let hit = null;
  root.traverse((o) => {
    if (!hit && o.name === name) {
      hit = o;
    }
  });
  return hit;
}

function collect(node, rootInv, out, wheels, skip, glassOut) {
  node.updateMatrixWorld(true);
  node.traverse((o) => {
    if (!o.isMesh || !o.geometry) {
      return;
    }
    let p = o;
    let wheelNode = null;
    let role = '';
    while (p && p !== node.parent) {
      const b = baseName(p.name || '');
      if (b.startsWith('wheel')) {
        wheelNode = p;
      }
      if (!role && b) {
        role = b;
      }
      p = p.parent;
    }
    if (wheelNode) {
      if (wheels) {
        wheels.push({ node: wheelNode, mesh: o });
      }
      return;
    }
    if (skip && skip.has(role)) {
      return;
    }
    relative.multiplyMatrices(rootInv, o.matrixWorld);
    const g = prepGeometry(o, relative, flagOf(role));
    if (g) {
      (role === 'glass' && glassOut ? glassOut : out).push(g);
    }
  });
}

function wheelSetsOf(wheels, rootInv) {
  const sets = [];
  for (const w of wheels) {
    relative.multiplyMatrices(rootInv, w.node.matrixWorld);
    relative.decompose(tmpV, tmpQ, tmpS);
    const flip = Math.abs(tmpQ.y) > 0.7 || tmpS.x < 0;
    const bn = baseName(w.node.name || '');
    const entry = { x: tmpV.x, y: tmpV.y, z: tmpV.z, front: false, flip, name: bn };
    let set = sets.find((s) => s.source === w.mesh.geometry);
    if (!set) {
      relative.copy(w.node.matrixWorld).invert().multiply(w.mesh.matrixWorld);
      const g = prepGeometry(w.mesh, relative, 0);
      g.computeBoundingBox();
      const radius = (g.boundingBox.max.y - g.boundingBox.min.y) * 0.5;
      set = { source: w.mesh.geometry, geometry: finish([g]), wheels: [], radius };
      sets.push(set);
    }
    set.wheels.push(entry);
  }
  let zMin = Infinity;
  for (const s of sets) {
    for (const w of s.wheels) {
      zMin = Math.min(zMin, w.z);
    }
  }
  for (const s of sets) {
    for (const w of s.wheels) {
      w.front = w.z < zMin + 0.3;
    }
    delete s.source;
  }
  return sets;
}

const PATCH_KEY = 'yerevan-vehicle-v2';

export function createVehicleMaterial(map, orm, world) {
  const material = new THREE.MeshStandardMaterial({ map, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1 });
  material.name = 'VehicleAtlas';
  const uniforms = {
    uPlateStride: { value: 38 / 1024 },
    uSignStride: { value: 40 / 1024 }
  };
  material.userData.vehicleUniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPlateStride = uniforms.uPlateStride;
    shader.uniforms.uSignStride = uniforms.uSignStride;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 vdat;
attribute vec3 iPaint;
attribute vec4 iLamp;
uniform float uPlateStride;
uniform float uSignStride;
varying vec3 vPaint;
varying float vAO;
varying float vGlow;
varying vec3 vGlowCol;
varying float vDust;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
float vFlag = vdat.y;
float vInd = mod(iLamp.w, 4.0);
float vVar = floor(iLamp.w / 4.0 + 0.01);
float vShift = 0.0;
if (abs(vFlag - 8.0) < 0.5) vShift = vVar * uPlateStride;
if (abs(vFlag - 7.0) < 0.5) vShift = vVar * uSignStride;
#ifdef USE_MAP
vMapUv.y += vShift;
#endif
#ifdef USE_ROUGHNESSMAP
vRoughnessMapUv.y += vShift;
#endif
#ifdef USE_METALNESSMAP
vMetalnessMapUv.y += vShift;
#endif
vPaint = iPaint;
vAO = vdat.x;
float vG = 0.0;
vec3 vGc = vec3(0.0);
if (vFlag > 0.5 && vFlag < 1.5) { vG = iLamp.x; vGc = vec3(1.0, 0.93, 0.82); }
else if (vFlag > 1.5 && vFlag < 2.5) { vG = iLamp.y; vGc = vec3(1.0, 0.05, 0.03); }
else if (vFlag > 2.5 && vFlag < 3.5) { vG = max(iLamp.y * 0.5, iLamp.z); vGc = vec3(1.0, 0.04, 0.02); }
else if (vFlag > 3.5 && vFlag < 4.5) { vG = (abs(vInd - 1.0) < 0.5 || abs(vInd - 3.0) < 0.5) ? 2.2 : 0.0; vGc = vec3(1.0, 0.42, 0.04); }
else if (vFlag > 4.5 && vFlag < 5.5) { vG = (abs(vInd - 2.0) < 0.5 || abs(vInd - 3.0) < 0.5) ? 2.2 : 0.0; vGc = vec3(1.0, 0.42, 0.04); }
else if (vFlag > 6.5 && vFlag < 7.5) { vG = 0.9 + iLamp.y * 0.6; vGc = vec3(1.0, 0.75, 0.4); }
else if (vFlag > 7.5 && vFlag < 8.5) { vG = iLamp.y * 0.12; vGc = vec3(1.0, 0.95, 0.85); }
else if (vFlag > 8.5 && vFlag < 9.5) { vG = 0.6 + iLamp.x * 0.5; vGc = vec3(0.92, 0.95, 1.0); }
else if (vFlag > 9.5 && vFlag < 10.5) { vG = 0.4 + iLamp.y * 1.2; vGc = vec3(1.0, 0.8, 0.3); }
else if (vFlag > 11.5 && vFlag < 12.5) { vG = iLamp.x * 0.6; vGc = vec3(1.0, 0.95, 0.85); }
vGlow = vG;
vGlowCol = vGc;
float vDustAmt = vVar > 0.5 ? fract(sin(vVar * 12.9898) * 43758.5453) : 0.0;
vDust = vDustAmt * vDustAmt * (1.0 - smoothstep(0.08, 0.85, position.y));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vPaint;
varying float vAO;
varying float vGlow;
varying vec3 vGlowCol;
varying float vDust;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
vec3 vBaseTex = diffuseColor.rgb;
#ifdef USE_METALNESSMAP
float vPaintMask = texture2D(metalnessMap, vMetalnessMapUv).r;
#else
float vPaintMask = 1.0;
#endif
diffuseColor.rgb *= mix(vec3(1.0), vPaint, vPaintMask);
if (vGlow < 0.001) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.38, 0.32), vDust * 0.55);
diffuseColor.rgb *= mix(1.0, vAO, 0.45);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
reflectedLight.indirectDiffuse *= vAO;
reflectedLight.indirectSpecular *= mix(1.0, vAO, 0.75);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (vGlow > 0.001) {
  float vLum = max(vBaseTex.r, max(vBaseTex.g, vBaseTex.b));
  totalEmissiveRadiance += vGlowCol * vGlow * (0.35 + 2.2 * smoothstep(0.12, 0.85, vLum));
}`);
  };
  material.customProgramCacheKey = () => PATCH_KEY;
  if (world && world.atmosphere && typeof world.atmosphere.applyTo === 'function') {
    world.atmosphere.applyTo(material);
  }
  return material;
}

const GLASS_KEY = 'yerevan-vehicle-glass-v1';

export function createGlassMaterial(world) {
  const material = new THREE.MeshStandardMaterial({ color: 0x10171c, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.58, depthWrite: false, envMapIntensity: 1.6 });
  material.name = 'VehicleGlass';
  material.premultipliedAlpha = true;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', 'vec3 outgoingLight = (totalDiffuse + totalEmissiveRadiance) * diffuseColor.a + totalSpecular;')
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  material.customProgramCacheKey = () => GLASS_KEY;
  if (world && world.atmosphere && typeof world.atmosphere.applyTo === 'function') {
    world.atmosphere.applyTo(material);
  }
  return material;
}

function fallbackTextures() {
  const color = new Uint8Array([255, 255, 255, 255, 18, 22, 26, 255, 22, 22, 22, 255, 240, 236, 228, 255]);
  const orm = new Uint8Array([255, 80, 60, 255, 0, 10, 40, 255, 0, 230, 0, 255, 0, 30, 0, 255]);
  const map = new THREE.DataTexture(color, 2, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  const ormTex = new THREE.DataTexture(orm, 2, 2);
  ormTex.needsUpdate = true;
  for (const t of [map, ormTex]) {
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
  }
  return { map, orm: ormTex };
}

const UV_PAINT = [0.25, 0.75];
const UV_GLASS = [0.75, 0.75];
const UV_RUBBER = [0.25, 0.25];
const UV_LAMP = [0.75, 0.25];

function plainPart(geometry, uv, flag) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  for (const k of Object.keys(g.attributes)) {
    if (k !== 'position' && k !== 'normal') {
      g.deleteAttribute(k);
    }
  }
  const n = g.getAttribute('position').count;
  const u = new Float32Array(n * 2);
  const vd = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    u[i * 2] = uv[0];
    u[i * 2 + 1] = uv[1];
    vd[i * 2] = 1;
    vd[i * 2 + 1] = flag;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
  g.setAttribute('vdat', new THREE.BufferAttribute(vd, 2));
  g.setIndex(indexArray(n, null));
  return g;
}

function proceduralKind(spec) {
  const [w, h, l, wb, r] = spec.dims;
  const moto = spec.cls === 'moto';
  const half = l / 2;
  const box = (bw, bh, bl, x, y, z, uv, flag) => plainPart(new THREE.BoxGeometry(bw, bh, bl).translate(x, y, z), uv, flag);
  const parts = [
    box(w, h * (moto ? 0.35 : 0.42), l, 0, r + h * 0.12, 0, UV_PAINT, 0),
    box(w * 0.84, h * 0.36, l * (spec.cls === 'car' || spec.cls === 'taxi' ? 0.52 : 0.82), 0, r + h * 0.5, l * 0.03, UV_GLASS, 0)
  ];
  const lx = moto ? 0 : w * 0.34;
  for (const s of moto ? [0] : [1, -1]) {
    parts.push(box(0.3, 0.12, 0.04, s * lx, r + h * 0.2, -half - 0.01, UV_LAMP, FLAG.head));
    parts.push(box(0.3, 0.1, 0.04, s * lx, r + h * 0.2, half + 0.01, UV_LAMP, FLAG.brake));
  }
  if (!moto) {
    parts.push(box(0.08, 0.08, 0.04, w * 0.46, r + h * 0.2, -half - 0.01, UV_LAMP, FLAG.indR));
    parts.push(box(0.08, 0.08, 0.04, -w * 0.46, r + h * 0.2, -half - 0.01, UV_LAMP, FLAG.indL));
  }
  const body = finish(parts);
  const wheelGeo = finish([plainPart(new THREE.CylinderGeometry(r, r, moto ? 0.12 : 0.22, 14).rotateZ(Math.PI / 2), UV_RUBBER, 0)]);
  const wx = moto ? 0 : w * 0.5 - 0.12;
  const list = moto
    ? [{ x: 0, y: r, z: -wb / 2, front: true, flip: false }, { x: 0, y: r, z: wb / 2, front: false, flip: false }]
    : [
        { x: -wx, y: r, z: -wb / 2, front: true, flip: true },
        { x: wx, y: r, z: -wb / 2, front: true, flip: false },
        { x: -wx, y: r, z: wb / 2, front: false, flip: true },
        { x: wx, y: r, z: wb / 2, front: false, flip: false }
      ];
  return {
    lod0: { body, wheelSets: [{ geometry: wheelGeo, wheels: list, radius: r }] },
    lod1: { body },
    dims: { length: l, front: half, rear: half, width: w, height: h + r, wheelbase: wb, axleF: wb / 2, axleR: wb / 2, wheelR: r }
  };
}

function manifestModel(world, key) {
  const list = world && world.assetsManifest && Array.isArray(world.assetsManifest.assets) ? world.assetsManifest.assets : [];
  for (const a of list) {
    if (Array.isArray(a.models)) {
      const hit = a.models.find((m) => m.key === key);
      if (hit) {
        return hit;
      }
    }
  }
  return null;
}

function extractModel(root, spec, world, quality) {
  const key = spec.base || spec.key;
  const node = findNode(root, key);
  if (!node) {
    return null;
  }
  node.updateMatrixWorld(true);
  rootInverse.copy(node.matrixWorld).invert();
  const lod0Node = findNode(node, `${key}_lod0`) || node;
  const lod1Node = findNode(node, `${key}_lod1`);
  const list0 = [];
  const glass0 = [];
  const wheels = [];
  collect(lod0Node, rootInverse, list0, wheels, quality === 'low' ? SKIP_LOW : null, glass0);
  const list1 = [];
  if (lod1Node) {
    collect(lod1Node, rootInverse, list1, null, null);
  }
  if (spec.kit) {
    const kit = findNode(root, spec.kit);
    if (kit) {
      kit.updateMatrixWorld(true);
      const kitInv = new THREE.Matrix4().copy(kit.matrixWorld).invert();
      const k0 = findNode(kit, `${spec.kit}_lod0`) || kit;
      const k1 = findNode(kit, `${spec.kit}_lod1`) || k0;
      collect(k0, kitInv, list0, null, null);
      collect(k1, kitInv, list1, null, null);
    }
  }
  if (list0.length === 0 || wheels.length === 0) {
    for (const g of list0.concat(list1, glass0)) {
      g.dispose();
    }
    return null;
  }
  const glass = glass0.length ? finish(glass0) : null;
  const body0 = finish(list0);
  const body1 = list1.length ? finish(list1) : body0;
  const wheelSets = wheelSetsOf(wheels, rootInverse);
  body0.computeBoundingBox();
  const box = body0.boundingBox;
  const meta = manifestModel(world, key);
  let zFront = Infinity;
  let zRear = -Infinity;
  let radius = 0;
  for (const s of wheelSets) {
    radius = Math.max(radius, s.radius);
    for (const w of s.wheels) {
      zFront = Math.min(zFront, w.z);
      zRear = Math.max(zRear, w.z);
    }
  }
  let rearSum = 0;
  let rearN = 0;
  for (const s of wheelSets) {
    for (const w of s.wheels) {
      if (!w.front) {
        rearSum += w.z;
        rearN++;
      }
    }
  }
  const axleRear = rearN ? rearSum / rearN : zRear;
  return {
    lod0: { body: body0, wheelSets, glass },
    lod1: { body: body1 },
    dims: {
      length: box.max.z - box.min.z,
      front: -box.min.z,
      rear: box.max.z,
      width: meta && meta.bodyWidth ? meta.bodyWidth : spec.dims[0],
      height: box.max.y,
      wheelbase: axleRear - zFront,
      axleF: -zFront,
      axleR: axleRear,
      wheelR: radius
    }
  };
}

function atlasTextures(root) {
  let map = null;
  let orm = null;
  root.traverse((o) => {
    if (!map && o.isMesh && o.material && o.material.map) {
      map = o.material.map;
      orm = o.material.roughnessMap || o.material.metalnessMap || null;
    }
  });
  return { map, orm };
}

export function buildCarKinds(world, quality) {
  const assets = (world && world.assets) || {};
  const notes = [];
  const sources = new Map();
  let fallbackMaterial = null;
  const sourceFor = (name) => {
    if (sources.has(name)) {
      return sources.get(name);
    }
    const root = assetRoot(assets[name]);
    let material = null;
    if (root) {
      root.updateMatrixWorld(true);
      const tex = atlasTextures(root);
      if (tex.map && tex.orm) {
        tex.map.anisotropy = quality === 'high' ? 8 : 4;
        material = createVehicleMaterial(tex.map, tex.orm, world);
        const scale = ATLAS_SCALE[name] || 1;
        material.userData.vehicleUniforms.uPlateStride.value = (38 / 1024) * scale;
        material.userData.vehicleUniforms.uSignStride.value = (40 / 1024) * scale;
      }
    }
    const src = { root, material };
    sources.set(name, src);
    return src;
  };
  const kinds = [];
  const glassMaterial = createGlassMaterial(world);
  for (const spec of CAR_KINDS) {
    let model = null;
    let mat = null;
    const order = spec.asset && spec.asset !== BASE_ASSET ? [spec.asset, BASE_ASSET] : [BASE_ASSET];
    for (const name of order) {
      const src = sourceFor(name);
      if (!src.root || !src.material) {
        continue;
      }
      try {
        model = extractModel(src.root, spec, world, quality);
      } catch (error) {
        notes.push(`${spec.key}@${name}: ${error.message}`);
        model = null;
      }
      if (model) {
        mat = src.material;
        break;
      }
    }
    let procedural = false;
    if (!model) {
      model = proceduralKind(spec);
      if (!fallbackMaterial) {
        const fb = fallbackTextures();
        fallbackMaterial = createVehicleMaterial(fb.map, fb.orm, world);
        fallbackMaterial.userData.textures = fb;
      }
      mat = fallbackMaterial;
      procedural = true;
      notes.push(`${spec.key}: procedural fallback`);
    }
    kinds.push({ key: spec.key, cls: spec.cls, weight: spec.weight, palette: spec.palette, plates: spec.plates || 'car', sign: !!spec.sign, material: mat, glassMaterial, procedural, ...model });
  }
  return { kinds, notes };
}

export function disposeKinds(kinds) {
  const seen = new Set();
  const drop = (g) => {
    if (g && !seen.has(g)) {
      seen.add(g);
      g.dispose();
    }
  };
  for (const kind of kinds) {
    drop(kind.lod0.body);
    drop(kind.lod1.body);
    drop(kind.lod0.glass);
    if (kind.glassMaterial && !seen.has(kind.glassMaterial)) {
      seen.add(kind.glassMaterial);
      kind.glassMaterial.dispose();
    }
    for (const set of kind.lod0.wheelSets) {
      drop(set.geometry);
    }
    if (kind.material && !seen.has(kind.material)) {
      seen.add(kind.material);
      const tex = kind.material.userData.textures;
      if (tex) {
        tex.map.dispose();
        tex.orm.dispose();
      }
      kind.material.dispose();
    }
  }
}
