import { ClampToEdgeWrapping, DataTexture, ImageLoader, LinearFilter, LinearMipmapLinearFilter, NearestFilter, NoColorSpace, RGBAFormat, RepeatWrapping, SRGBColorSpace, Texture, UnsignedByteType } from 'three';
import { LITE, halve } from './lite.js';
import { createRng, hashUnit, positiveMod } from './rng.js';
import { WEAR_ATLAS } from './roadwear.js';

const SURFACE_SIZE = 512;
const SMALL_SIZE = 256;
const DETAIL_SIZE = 1024;
const LEAF_SIZE = 512;
const LEAF_CELL = LEAF_SIZE / 2;
const LEAF_BLEED = [196, 200, 168];
const BARK_PATCH = 56;
const ASHLAR_SIZE = 1024;
const ASHLAR_COLS = 10;
const ASHLAR_ROWS = 20;
const ASPHALT_REPEAT = 1.6;
const ASPHALT_IMAGES = { map: 'assets/textures/asphalt_color.jpg', normalMap: 'assets/textures/asphalt_normal.jpg', roughnessMap: 'assets/textures/asphalt_rough.jpg' };
const TWO_PI = Math.PI * 2;

export function valueNoise(x, y, period, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = positiveMod(ix, period);
  const x1 = positiveMod(ix + 1, period);
  const y0 = positiveMod(iy, period);
  const y1 = positiveMod(iy + 1, period);
  const a = hashUnit(x0, y0, seed);
  const b = hashUnit(x1, y0, seed);
  const c = hashUnit(x0, y1, seed);
  const d = hashUnit(x1, y1, seed);
  const top = a + (b - a) * sx;
  const bottom = c + (d - c) * sx;
  return top + (bottom - top) * sy;
}

export function fbm(x, y, period, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = x;
  let py = y;
  let per = period;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(px, py, per, seed + o * 131);
    norm += amp;
    px *= 2;
    py *= 2;
    per *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function newMaps(size) {
  return {
    size,
    color: new Uint8Array(size * size * 4),
    height: new Float32Array(size * size),
    rough: new Uint8Array(size * size * 4),
    emit: new Uint8Array(size * size * 4)
  };
}

function setPixel(array, idx, r, g, b, a = 255) {
  array[idx] = clamp255(r);
  array[idx + 1] = clamp255(g);
  array[idx + 2] = clamp255(b);
  array[idx + 3] = a;
}

function setRough(maps, p, value) {
  const v = clamp255(value * 255);
  setPixel(maps.rough, p * 4, 0, v, v);
}

function normalFromHeight(height, size, strength) {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = positiveMod(y - 1, size) * size;
    const yp = positiveMod(y + 1, size) * size;
    for (let x = 0; x < size; x++) {
      const xm = positiveMod(x - 1, size);
      const xp = positiveMod(x + 1, size);
      const dx = (height[y * size + xp] - height[y * size + xm]) * strength;
      const dy = (height[yp + x] - height[ym + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const p = (y * size + x) * 4;
      out[p] = clamp255(((-dx / len) * 0.5 + 0.5) * 255);
      out[p + 1] = clamp255(((-dy / len) * 0.5 + 0.5) * 255);
      out[p + 2] = clamp255(((1 / len) * 0.5 + 0.5) * 255);
      out[p + 3] = 255;
    }
  }
  return out;
}

function dataTexture(data, size, srgb, anisotropy) {
  if (LITE && size >= 512) {
    return dataTexture(halve(data, size), size >> 1, srgb, anisotropy);
  }
  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

function ashlarRows(size, seed) {
  const rows = [];
  for (let r = 0; r < ASHLAR_ROWS; r++) {
    const rng = createRng(seed * 977 + r * 131 + 7);
    const weights = [];
    let sum = 0;
    for (let i = 0; i < ASHLAR_COLS; i++) {
      const w = 0.72 + 0.56 * rng();
      weights.push(w);
      sum += w;
    }
    const start = ((r % 2) * 0.5 + (rng() - 0.5) * 0.3) * (size / ASHLAR_COLS);
    const cuts = [];
    let x = start;
    for (let i = 0; i < ASHLAR_COLS; i++) {
      cuts.push(positiveMod(x, size));
      x += (weights[i] / sum) * size;
    }
    cuts.sort((a, b) => a - b);
    rows.push(cuts);
  }
  return rows;
}

function ashlarLookup(size, rows) {
  const block = new Int32Array(ASHLAR_ROWS * size);
  const dist = new Float32Array(ASHLAR_ROWS * size);
  for (let r = 0; r < ASHLAR_ROWS; r++) {
    const cuts = rows[r];
    const n = cuts.length;
    for (let x = 0; x < size; x++) {
      const cx = x + 0.5;
      let index = n - 1;
      for (let i = 0; i < n; i++) {
        if (cuts[i] <= cx) {
          index = i;
        }
      }
      const left = cuts[index];
      const right = index + 1 < n ? cuts[index + 1] : cuts[0] + size;
      const dl = positiveMod(cx - left, size);
      const dr = positiveMod(right - cx, size);
      block[r * size + x] = r * 16 + index;
      dist[r * size + x] = Math.min(dl, dr);
    }
  }
  return { block, dist };
}

function blockTraits(seed) {
  const count = ASHLAR_ROWS * 16;
  const value = new Float32Array(count);
  const hue = new Float32Array(count);
  const pores = new Float32Array(count);
  for (let id = 0; id < count; id++) {
    const outlier = hashUnit(id, 1, seed) < 0.1 ? 2.2 : 1;
    value[id] = (hashUnit(id, 2, seed) - 0.5) * 0.08 * outlier;
    hue[id] = (hashUnit(id, 3, seed) - 0.5) * 0.8;
    pores[id] = 0.5 + hashUnit(id, 4, seed);
  }
  return { value, hue, pores };
}

function poreAt(px, py, size, seed) {
  const n = 0.6 * valueNoise(px * 0.5, py * 0.5, size / 2, seed) + 0.4 * valueNoise(px, py, size, seed + 1);
  return smooth01(0.68, 0.84, n);
}

function generateAshlar(seed) {
  const size = ASHLAR_SIZE;
  const rowH = size / ASHLAR_ROWS;
  const look = ashlarLookup(size, ashlarRows(size, seed));
  const traits = blockTraits(seed);
  const color = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  const extra = new Uint8Array(size * size * 2);
  for (let py = 0; py < size; py++) {
    const row = Math.min(ASHLAR_ROWS - 1, Math.floor(py / rowH));
    const ly = py + 0.5 - row * rowH;
    const dy = Math.min(ly, rowH - ly);
    for (let px = 0; px < size; px++) {
      const p = py * size + px;
      const k = row * size + px;
      const id = look.block[k];
      const d = Math.min(look.dist[k], dy);
      const joint = Math.max(0, Math.min(1, 1.3 - d));
      const bevel = smooth01(0, 2.2, d);
      const mott = fbm(px / size * 12, py / size * 12, 12, 3, seed + 5) - 0.5;
      const cloud = fbm(px / size * 40, py / size * 40, 40, 2, seed + 6) - 0.5;
      const grain = hashUnit(px, py, seed + 9) - 0.5;
      const pore = poreAt(px, py, size, seed + 11) * traits.pores[id];
      const fleck = hashUnit(px, py, seed + 13) > 0.996 ? 1 : 0;
      const value = 1 + traits.value[id] + 0.05 * mott + 0.03 * cloud + 0.035 * grain - 0.14 * pore + 0.06 * fleck - 0.07 * joint - 0.02 * (1 - bevel);
      const hue = traits.hue[id] + 0.6 * cloud - 0.35 * joint;
      const rough = 0.84 + 0.08 * (hashUnit(px >> 1, py >> 1, seed + 15) - 0.5) + 0.08 * pore + 0.06 * joint;
      color[p * 4] = clamp255(value * 0.5 * 255);
      color[p * 4 + 1] = clamp255((0.5 + 0.5 * hue) * 255);
      color[p * 4 + 2] = clamp255(rough * 255);
      color[p * 4 + 3] = clamp255(Math.max(joint, 1 - bevel) * 255);
      height[p] = 0.35 * bevel + 0.08 * mott + 0.05 * cloud + 0.02 * grain - 0.12 * pore - 0.15 * joint;
      extra[p * 2] = clamp255((0.5 + 0.9 * (fbm(px / size * 96, py / size * 96, 96, 2, seed + 17) - 0.5) + 0.25 * grain) * 255);
      extra[p * 2 + 1] = clamp255(fbm(px / size * 3, py / size * 3, 3, 4, seed + 19) * 255);
    }
  }
  const normal = normalFromHeight(height, size, 2.6);
  for (let p = 0; p < size * size; p++) {
    normal[p * 4 + 2] = extra[p * 2];
    normal[p * 4 + 3] = extra[p * 2 + 1];
  }
  return { size, color, normal };
}

export function createFacadeTextures(renderer, seed) {
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const maps = generateAshlar(seed);
  return {
    stone: dataTexture(maps.color, maps.size, false, anisotropy),
    detail: dataTexture(maps.normal, maps.size, false, anisotropy)
  };
}

function generateSurface(size, seed, options) {
  const maps = newMaps(size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const p = py * size + px;
      const shade = options.shade(px, py, size, seed);
      const joint = options.joint ? options.joint(px, py, size) : 0;
      const tone = shade * (1 - joint * 0.3);
      const [r, g, b] = options.base;
      setPixel(maps.color, p * 4, r * tone, g * tone, b * tone);
      maps.height[p] = options.height(px, py, size, seed) - joint * 0.4;
      setRough(maps, p, options.roughness(px, py, seed));
    }
  }
  return maps;
}

function asphaltShade(px, py, size, seed) {
  const blotch = fbm(px / size * 4, py / size * 4, 4, 3, seed);
  const grain = hashUnit(px >> 1, py >> 1, seed + 1);
  return 0.82 + 0.22 * blotch + 0.2 * (grain - 0.5);
}

function createSurfaceSet(renderer, size, seed, options) {
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const maps = generateSurface(size, seed, options);
  return {
    map: dataTexture(maps.color, size, true, anisotropy),
    normalMap: dataTexture(normalFromHeight(maps.height, size, options.strength), size, false, anisotropy),
    roughnessMap: dataTexture(maps.rough, size, false, anisotropy)
  };
}

function imageSlot(data, size, srgb, anisotropy, url) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), size, size), 0, 0);
  const texture = new Texture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  texture.repeat.set(ASPHALT_REPEAT, ASPHALT_REPEAT);
  texture.needsUpdate = true;
  new ImageLoader().load(url, (image) => {
    texture.image = image;
    texture.needsUpdate = true;
  });
  return texture;
}

export function createAsphaltTextures(renderer) {
  const options = {
    base: [92, 93, 94],
    shade: asphaltShade,
    height: (px, py, size, seed) => hashUnit(px >> 1, py >> 1, seed + 3) * 0.5 + fbm(px / size * 8, py / size * 8, 8, 2, seed) * 0.15,
    roughness: (px, py, seed) => 0.86 + 0.08 * hashUnit(px >> 2, py >> 2, seed + 4),
    strength: 1.6
  };
  if (typeof document === 'undefined') {
    return createSurfaceSet(renderer, SURFACE_SIZE, 31, options);
  }
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const maps = generateSurface(SURFACE_SIZE, 31, options);
  return {
    map: imageSlot(maps.color, SURFACE_SIZE, true, anisotropy, ASPHALT_IMAGES.map),
    normalMap: imageSlot(normalFromHeight(maps.height, SURFACE_SIZE, options.strength), SURFACE_SIZE, false, anisotropy, ASPHALT_IMAGES.normalMap),
    roughnessMap: imageSlot(maps.rough, SURFACE_SIZE, false, anisotropy, ASPHALT_IMAGES.roughnessMap)
  };
}

function cellEdges(x, y, density, seed) {
  const gx = x * density;
  const gy = y * density;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  let d1 = 9;
  let d2 = 9;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = ix + ox;
      const cy = iy + oy;
      const fx = cx + 0.15 + 0.7 * hashUnit(cx, cy, seed) - gx;
      const fy = cy + 0.15 + 0.7 * hashUnit(cx, cy, seed + 1) - gy;
      const d = Math.hypot(fx, fy);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  return d2 - d1;
}

function crackLine(x, y, scale, seed, width) {
  const e = 0.004;
  const v = fbm(x * scale, y * scale, 64, 4, seed) - 0.5;
  const gx = (fbm((x + e) * scale, y * scale, 64, 4, seed) - fbm((x - e) * scale, y * scale, 64, 4, seed)) / (2 * e);
  const gy = (fbm(x * scale, (y + e) * scale, 64, 4, seed) - fbm(x * scale, (y - e) * scale, 64, 4, seed)) / (2 * e);
  return Math.abs(v) / Math.max(Math.hypot(gx, gy), 0.05) < width;
}

function pebble(px, py, cell, seed) {
  const cx = Math.floor(px / cell);
  const cy = Math.floor(py / cell);
  let best = 0;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const gx = cx + ox;
      const gy = cy + oy;
      if (hashUnit(gx, gy, seed + 2) < 0.35) {
        continue;
      }
      const fx = (gx + 0.2 + 0.6 * hashUnit(gx, gy, seed)) * cell - px;
      const fy = (gy + 0.2 + 0.6 * hashUnit(gx, gy, seed + 1)) * cell - py;
      const radius = cell * (0.3 + 0.35 * hashUnit(gx, gy, seed + 3));
      const d = 1 - Math.hypot(fx, fy) / radius;
      if (d > best) {
        best = d;
      }
    }
  }
  return best;
}

function paintOut(out, r, g, b, a, h, rough) {
  out.r = r;
  out.g = g;
  out.b = b;
  out.a = a;
  out.h = h;
  out.rough = rough;
  return out;
}

function wearPothole(lx, ly, px, py, variant, out) {
  const seed = 401 + variant * 17;
  const ragged = variant === 2 ? 0.55 : 0.36;
  const n = fbm(lx * 2.2 + 8, ly * 2.2 + 8, 64, 3, seed);
  const r = (Math.hypot(lx, ly) / 0.8) * (1 - ragged * 0.5 + ragged * n);
  const fine = hashUnit(px, py, seed + 1);
  const stoneCell = hashUnit(px >> 2, py >> 2, seed + 2);
  if (r < 1) {
    const depth = 1 - smooth01(0.55, 1, r);
    const stone = pebble(px, py, variant === 2 ? 7 : 5, seed + 6);
    const dust = fbm(lx * 4 + 3, ly * 4 + 3, 64, 2, seed + 3);
    let cr = 58 + 36 * dust;
    let cg = 55 + 31 * dust;
    let cb = 50 + 25 * dust;
    if (stone > 0) {
      const t = (0.7 + 0.35 * fine) * (0.75 + 0.35 * Math.sqrt(stone));
      cr = 126 * t;
      cg = 120 * t;
      cb = 110 * t;
    }
    const shade = 0.72 + 0.28 * (1 - depth) + 0.1 * (fine - 0.5);
    if (variant === 1 && r < 0.5 + 0.12 * (n - 0.5)) {
      return paintOut(out, 30, 33, 35, 255, -0.9, 0.06);
    }
    return paintOut(out, cr * shade, cg * shade, cb * shade, 255, -depth * 0.8 + Math.sqrt(stone) * 0.4 + fine * 0.08, stone > 0 ? 0.8 : 0.95);
  }
  if (r < 1.3) {
    const crack = crackLine(lx + 1, ly + 1, 3.2, seed + 5, 0.012);
    const fade = 1 - smooth01(1.08, 1.3, r + 0.12 * (fine - 0.5));
    const lift = 0.9 + 0.25 * fine;
    if (crack) {
      return paintOut(out, 28, 28, 28, 255 * fade, -0.2, 0.9);
    }
    return paintOut(out, 112 * lift, 110 * lift, 106 * lift, 255 * fade, 0.15 + 0.2 * stoneCell, 0.95);
  }
  return paintOut(out, 0, 0, 0, 0, 0, 0.9);
}

function wearPatch(lx, ly, px, py, variant, out) {
  const seed = 503 + variant * 23;
  const grain = hashUnit(px >> 1, py >> 1, seed);
  const lump = hashUnit(px >> 2, py >> 2, seed + 1);
  const n = fbm(lx * 3 + 5, ly * 3 + 5, 64, 3, seed + 2);
  const m = Math.max(Math.abs(lx), Math.abs(ly));
  if (variant === 0 || variant === 3) {
    const edge = 0.985 - 0.02 * hashUnit(px >> 3, py >> 3, seed + 3);
    if (m >= edge) {
      return paintOut(out, 0, 0, 0, 0, 0, 0.9);
    }
    if (m > edge - 0.05) {
      return paintOut(out, 24, 24, 25, 255, 0.4, 0.38);
    }
    const tone = 0.86 + 0.24 * grain + 0.1 * (n - 0.5);
    if (variant === 3 && cellEdges(lx + 1, ly + 1, 5, seed + 4) < 0.07) {
      return paintOut(out, 30, 30, 30, 255, -0.4, 0.92);
    }
    const base = variant === 3 ? 84 : 72;
    return paintOut(out, base * tone, (base + 1) * tone, (base + 3) * tone, 255, grain * 0.4, 0.84);
  }
  const r = (m * 0.55 + Math.hypot(lx, ly) * 0.45) * (0.88 + 0.26 * n);
  if (r > 0.95) {
    return paintOut(out, 0, 0, 0, 0, 0, 0.9);
  }
  if (variant === 1) {
    if (r > 0.92) {
      return paintOut(out, 30, 30, 31, 255, -0.3, 0.6);
    }
    const tone = 0.88 + 0.2 * grain + 0.14 * (n - 0.5);
    const crack = r > 0.55 && crackLine(lx + 1, ly + 1, 3, seed + 5, 0.01);
    return crack ? paintOut(out, 34, 34, 34, 255, -0.3, 0.9) : paintOut(out, 86 * tone, 86 * tone, 84 * tone, 255, grain * 0.3, 0.9);
  }
  const tone = 0.75 + 0.5 * lump + 0.1 * grain;
  const fade = 1 - smooth01(0.82, 0.95, r);
  return paintOut(out, 48 * tone, 46 * tone, 44 * tone, 255 * fade, lump * 0.9, 0.9);
}

function wearManhole(lx, ly, px, py, variant, out) {
  const seed = 601 + variant * 31;
  const r = Math.hypot(lx, ly);
  const fine = hashUnit(px, py, seed);
  const n = fbm(lx * 3 + 2, ly * 3 + 2, 64, 3, seed + 1);
  const lid = variant === 2 ? 0.46 : 0.65;
  const frame = lid + 0.06;
  if (variant === 2 ? Math.max(Math.abs(lx), Math.abs(ly)) < lid * 0.92 : r < lid) {
    let raised = 0;
    if (variant === 0) {
      const ang = Math.atan2(ly, lx);
      const rib = Math.abs(((ang / TWO_PI) * 16 + 16) % 1 - 0.5) < 0.16 && r > 0.24 && r < 0.56;
      const ring = Math.abs(r - 0.2) < 0.025 || Math.abs(r - 0.58) < 0.025;
      const hub = r < 0.17 && (Math.abs(lx * 9 % 1) < 0.35 || Math.abs(ly * 9 % 1) < 0.35);
      raised = rib || ring || hub ? 1 : 0;
    } else if (variant === 1) {
      const u = (lx + 1) * 7;
      const v = (ly + 1) * 7;
      raised = Math.abs((u % 1) - 0.5) + Math.abs((v % 1) - 0.5) < 0.32 ? 1 : 0;
    } else {
      raised = Math.abs(((ly + 1) * 6) % 1 - 0.5) < 0.18 ? 1 : 0;
    }
    const rust = smooth01(0.5, 0.75, n);
    const tone = 0.85 + 0.2 * fine;
    const cr = (raised ? 98 : 58) * tone + rust * 34;
    const cg = (raised ? 95 : 55) * tone + rust * 12;
    const cb = (raised ? 90 : 52) * tone - rust * 4;
    return paintOut(out, cr, cg, cb, 255, raised ? 0.6 : 0.1, raised ? 0.42 : 0.7);
  }
  if (variant === 2 ? Math.max(Math.abs(lx), Math.abs(ly)) < lid : r < frame) {
    return paintOut(out, 74, 72, 68, 255, 0.4, 0.5);
  }
  const outer = 0.98 - 0.12 * n;
  if (r > outer) {
    return paintOut(out, 0, 0, 0, 0, 0, 0.9);
  }
  const fade = 1 - smooth01(outer - 0.08, outer, r);
  if (r < frame + 0.025) {
    return paintOut(out, 22, 22, 22, 255, -0.6, 0.9);
  }
  const crack = crackLine(lx + 1, ly + 1, 3.4, seed + 2, 0.011);
  if (crack) {
    return paintOut(out, 30, 30, 30, 255 * fade, -0.3, 0.9);
  }
  const tone = 0.85 + 0.25 * hashUnit(px >> 1, py >> 1, seed + 3);
  const base = variant === 1 ? 70 : 112;
  return paintOut(out, base * tone, (base - 2) * tone, (base - 6) * tone, 255 * fade, 0.2 * fine, 0.92);
}

function wearDrain(lx, ly, px, py, out) {
  const ax = Math.abs(lx);
  const ay = Math.abs(ly);
  const fine = hashUnit(px, py, 701);
  if (ax < 0.74 && ay < 0.84) {
    const slot = ((ly + 1) * 8.5) % 1 < 0.48 && ax < 0.66;
    if (slot) {
      return paintOut(out, 8, 8, 8, 255, -1, 0.95);
    }
    const tone = 0.85 + 0.25 * fine;
    return paintOut(out, 64 * tone, 61 * tone, 57 * tone, 255, 0.5, 0.5);
  }
  if (ax < 0.84 && ay < 0.93) {
    return paintOut(out, 80, 78, 74, 255, 0.6, 0.45);
  }
  const tone = 0.88 + 0.2 * hashUnit(px >> 1, py >> 1, 702);
  return paintOut(out, 122 * tone, 119 * tone, 113 * tone, 255, 0.3, 0.9);
}

function wearTrench(lx, ly, px, py, out) {
  const ay = Math.abs(ly);
  const grain = hashUnit(px >> 1, py >> 1, 801);
  if (ay > 0.97) {
    return paintOut(out, 0, 0, 0, 0, 0, 0.9);
  }
  if (ay > 0.91) {
    return paintOut(out, 22, 22, 23, 255, 0.35, 0.36);
  }
  const n = fbm(((lx + 1) / 2) * 8, ly * 2 + 4, 8, 3, 802);
  const tone = 0.86 + 0.22 * grain + 0.14 * (n - 0.5);
  return paintOut(out, 74 * tone, 75 * tone, 77 * tone, 255, grain * 0.4, 0.82);
}

function wearSeal(lx, ly, px, py, out) {
  const r = Math.hypot(lx, ly);
  const fade = 1 - smooth01(0.8, 0.98, r);
  if (fade <= 0) {
    return paintOut(out, 0, 0, 0, 0, 0, 0.9);
  }
  const line = crackLine(lx + 2, ly + 2, 1.1, 901, 0.012) && fbm(lx * 0.9 + 5, ly * 0.9 + 5, 64, 2, 903) > 0.38;
  return line ? paintOut(out, 16, 16, 17, 255 * fade, 0.5, 0.3) : paintOut(out, 0, 0, 0, 0, 0, 0.9);
}

function wearAlligator(lx, ly, px, py, out) {
  const n = fbm(lx * 2 + 1, ly * 2 + 1, 64, 3, 1001);
  const r = Math.hypot(lx, ly) * (0.82 + 0.36 * n);
  if (r > 0.95) {
    return paintOut(out, 0, 0, 0, 0, 0, 0.9);
  }
  const fade = 1 - smooth01(0.7, 0.95, r);
  const edge = cellEdges(lx + 1, ly + 1, 6, 1002);
  if (edge < 0.06) {
    return paintOut(out, 20, 20, 20, 255 * Math.min(1, fade * 1.4), -0.6, 0.92);
  }
  if (edge < 0.11) {
    return paintOut(out, 112, 110, 106, 120 * fade, 0.1, 0.95);
  }
  return paintOut(out, 52, 52, 52, 60 * fade, 0.3, 0.9);
}

function wearOil(lx, ly, px, py, out) {
  const n = fbm(lx * 2 + 6, ly * 2 + 6, 64, 3, 1101);
  const r = Math.hypot(lx, ly) * (0.8 + 0.4 * n);
  const a = (1 - smooth01(0.25, 0.95, r)) * (0.55 + 0.45 * fbm(lx * 5 + 2, ly * 5 + 2, 64, 2, 1102));
  return paintOut(out, 14, 13, 12, 200 * a, 0, 0.22);
}

function wearCell(cell, lx, ly, px, py, out) {
  const pothole = WEAR_ATLAS.potholes.indexOf(cell);
  if (pothole >= 0) {
    return wearPothole(lx, ly, px, py, pothole, out);
  }
  const patch = WEAR_ATLAS.patches.indexOf(cell);
  if (patch >= 0) {
    return wearPatch(lx, ly, px, py, patch, out);
  }
  const manhole = WEAR_ATLAS.manholes.indexOf(cell);
  if (manhole >= 0) {
    return wearManhole(lx, ly, px, py, manhole, out);
  }
  if (cell === WEAR_ATLAS.valve) {
    return wearManhole(lx, ly, px, py, 2, out);
  }
  if (cell === WEAR_ATLAS.drain) {
    return wearDrain(lx, ly, px, py, out);
  }
  if (cell === WEAR_ATLAS.trench) {
    return wearTrench(lx, ly, px, py, out);
  }
  if (cell === WEAR_ATLAS.seal) {
    return wearSeal(lx, ly, px, py, out);
  }
  if (cell === WEAR_ATLAS.alligator) {
    return wearAlligator(lx, ly, px, py, out);
  }
  if (cell === WEAR_ATLAS.oil) {
    return wearOil(lx, ly, px, py, out);
  }
  return paintOut(out, 0, 0, 0, 0, 0, 0.9);
}

export function createWearAtlas(renderer) {
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const size = WEAR_ATLAS.size;
  const grid = WEAR_ATLAS.grid;
  const span = size / grid;
  const maps = newMaps(size);
  const out = { r: 0, g: 0, b: 0, a: 0, h: 0, rough: 0.9 };
  for (let py = 0; py < size; py++) {
    const cv = Math.floor(py / span);
    const ly = ((py - cv * span + 0.5) / span) * 2 - 1;
    for (let px = 0; px < size; px++) {
      const cu = Math.floor(px / span);
      const lx = ((px - cu * span + 0.5) / span) * 2 - 1;
      const p = py * size + px;
      wearCell(cv * grid + cu, lx, ly, px, py, out);
      setPixel(maps.color, p * 4, out.r, out.g, out.b, clamp255(out.a));
      maps.height[p] = out.a > 8 ? out.h : 0;
      setRough(maps, p, out.rough);
    }
  }
  return {
    map: dataTexture(maps.color, size, true, anisotropy),
    normalMap: dataTexture(normalFromHeight(maps.height, size, 2.4), size, false, anisotropy),
    roughnessMap: dataTexture(maps.rough, size, false, anisotropy)
  };
}

function concreteJoint(px, py, size) {
  const slab = size / 4;
  const onX = px % slab < 2;
  const onY = py % slab < 2;
  return onX || onY ? 1 : 0;
}

export function createConcreteTextures(renderer) {
  return createSurfaceSet(renderer, SURFACE_SIZE, 41, {
    base: [186, 184, 178],
    shade: (px, py, size, seed) => 0.92 + 0.12 * fbm(px / size * 6, py / size * 6, 6, 3, seed) + 0.06 * (hashUnit(px, py, seed) - 0.5),
    joint: concreteJoint,
    height: (px, py, size, seed) => 0.7 + 0.2 * fbm(px / size * 8, py / size * 8, 8, 2, seed),
    roughness: (px, py, seed) => 0.88 + 0.06 * hashUnit(px >> 1, py >> 1, seed),
    strength: 4
  });
}

export function createBallastTextures(renderer) {
  return createSurfaceSet(renderer, SMALL_SIZE, 53, {
    base: [112, 106, 98],
    shade: (px, py, size, seed) => 0.7 + 0.6 * hashUnit(px >> 2, py >> 2, seed),
    height: (px, py, size, seed) => hashUnit(px >> 2, py >> 2, seed + 1),
    roughness: () => 0.93,
    strength: 3
  });
}

export function createRoofTextures(renderer) {
  return createSurfaceSet(renderer, SURFACE_SIZE, 67, {
    base: [168, 164, 160],
    shade: (px, py, size, seed) => 0.86 + 0.2 * hashUnit(px >> 1, py >> 1, seed) + 0.12 * (fbm(px / size * 4, py / size * 4, 4, 2, seed + 5) - 0.5),
    height: (px, py, size, seed) => hashUnit(px >> 1, py >> 1, seed + 2) * 0.8 + fbm(px / size * 16, py / size * 16, 16, 2, seed) * 0.2,
    roughness: () => 0.9,
    strength: 4
  });
}

export function createGroundDetail(renderer) {
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const size = DETAIL_SIZE;
  const maps = newMaps(size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const p = py * size + px;
      const grass = fbm(px / size * 64, py / size * 64, 64, 3, 71);
      const speck = hashUnit(px, py, 73);
      const mottle = fbm(px / size * 8, py / size * 8, 8, 4, 75);
      const cx = px >> 4;
      const cy = py >> 4;
      const ox = (cx + 0.2 + 0.6 * hashUnit(cx, cy, 77)) * 16 - px;
      const oy = (cy + 0.2 + 0.6 * hashUnit(cx, cy, 78)) * 16 - py;
      const radius = 1.5 + 4.5 * hashUnit(cx, cy, 79);
      const pebble = hashUnit(cx, cy, 80) < 0.55 && ox * ox + oy * oy < radius * radius;
      const tuft = smooth01(0.58, 0.72, fbm(px / size * 12, py / size * 12, 12, 3, 81)) * (hashUnit(px >> 1, py * 3 >> 3, 82) > 0.45 ? 1 : 0.35);
      let tone = 0.9 + 0.22 * (mottle - 0.5) + 0.08 * (speck - 0.5);
      if (pebble) {
        tone *= 0.7 + 0.6 * hashUnit(cx, cy, 83);
      }
      const r = tone * (1 + 0.1 * tuft);
      const g = tone * (1 + 0.04 * tuft);
      const b = tone * (1 - 0.22 * tuft);
      setPixel(maps.color, p * 4, r * 128, g * 128, b * 128);
      maps.height[p] = 0.6 * grass + 0.4 * speck + (pebble ? 0.5 : 0);
      setRough(maps, p, 0.88 + 0.08 * speck);
    }
  }
  return {
    map: dataTexture(maps.color, size, false, anisotropy),
    normalMap: dataTexture(normalFromHeight(maps.height, size, 2.2), size, false, anisotropy),
    roughnessMap: dataTexture(maps.rough, size, false, anisotropy)
  };
}

function smooth01(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function stampLeaf(color, size, x0, y0, cell, leaf) {
  const reach = Math.ceil(leaf.rx) + 1;
  const cos = Math.cos(leaf.angle);
  const sin = Math.sin(leaf.angle);
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const lx = leaf.x + dx;
      const ly = leaf.y + dy;
      if (lx < 1 || ly < 1 || lx >= cell - 1 || ly >= cell - 1) {
        continue;
      }
      const u = (dx * cos + dy * sin) / leaf.rx;
      const v = (-dx * sin + dy * cos) / leaf.ry;
      const r = u * u + v * v;
      if (r > 1) {
        continue;
      }
      const vein = Math.abs(v) < 0.18 ? 0.9 : 1;
      const shade = 255 * leaf.value * (0.88 + 0.12 * (1 - r)) * vein;
      const p = ((y0 + Math.floor(ly)) * size + x0 + Math.floor(lx)) * 4;
      setPixel(color, p, shade * leaf.tint[0], shade * leaf.tint[1], shade * leaf.tint[2], 255);
    }
  }
}

function leafCluster(color, size, x0, y0, seed) {
  const rng = createRng(seed);
  const cell = LEAF_CELL;
  const center = cell / 2;
  const radius = cell * 0.46;
  const leaves = [];
  while (leaves.length < 230) {
    const x = rng() * cell;
    const y = rng() * cell;
    const d = Math.hypot(x - center, y - center) / radius;
    if (d > 1 || rng() > 1 - d * d * 0.85) {
      continue;
    }
    leaves.push({ x, y, rx: 8 + rng() * 7, ry: 3.5 + rng() * 3, angle: rng() * Math.PI, value: 0.62 + 0.38 * rng() * (1 - 0.35 * d), tint: [0.98 + 0.06 * rng(), 1, 0.82 + 0.1 * rng()] });
  }
  leaves.sort((a, b) => a.value - b.value);
  for (const leaf of leaves) {
    stampLeaf(color, size, x0, y0, cell, leaf);
  }
}

function leafMass(color, size, x0, y0, seed) {
  const rng = createRng(seed);
  const cell = LEAF_CELL;
  for (let y = 0; y < cell; y++) {
    for (let x = 0; x < cell; x++) {
      setPixel(color, ((y0 + y) * size + x0 + x) * 4, 120, 122, 102, 255);
    }
  }
  for (let i = 0; i < 900; i++) {
    stampLeaf(color, size, x0, y0, cell, { x: rng() * cell, y: rng() * cell, rx: 7 + rng() * 6, ry: 3 + rng() * 2.5, angle: rng() * Math.PI, value: 0.55 + 0.45 * rng(), tint: [0.98 + 0.06 * rng(), 1, 0.82 + 0.1 * rng()] });
  }
  for (let y = cell - BARK_PATCH; y < cell; y++) {
    for (let x = cell - BARK_PATCH; x < cell; x++) {
      setPixel(color, ((y0 + y) * size + x0 + x) * 4, 255, 255, 255, 255);
    }
  }
}

export function createLeafAtlas(renderer) {
  const size = LEAF_SIZE;
  const color = new Uint8Array(size * size * 4);
  for (let p = 0; p < size * size; p++) {
    setPixel(color, p * 4, LEAF_BLEED[0], LEAF_BLEED[1], LEAF_BLEED[2], 0);
  }
  leafCluster(color, size, 0, 0, 811);
  leafCluster(color, size, LEAF_CELL, 0, 823);
  leafCluster(color, size, 0, LEAF_CELL, 839);
  leafMass(color, size, LEAF_CELL, LEAF_CELL, 857);
  return dataTexture(color, size, true, renderer.capabilities.getMaxAnisotropy());
}

export function createLampMask() {
  const data = new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255]);
  const texture = new DataTexture(data, 2, 1, RGBAFormat, UnsignedByteType);
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createTextureSet(renderer) {
  return {
    lampMask: createLampMask(),
    facade: createFacadeTextures(renderer, 7),
    asphalt: createAsphaltTextures(renderer),
    roadwear: createWearAtlas(renderer),
    concrete: createConcreteTextures(renderer),
    ballast: createBallastTextures(renderer),
    roof: createRoofTextures(renderer),
    ground: createGroundDetail(renderer),
    leaves: createLeafAtlas(renderer)
  };
}
