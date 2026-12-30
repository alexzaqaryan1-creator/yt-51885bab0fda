import { createRng, hashUnit } from './rng.js';
import { LITE } from './lite.js';

export const WEAR_ATLAS = {
  grid: 4,
  size: 1024,
  potholes: [0, 1, 13],
  manholes: [3, 12],
  patches: [4, 5, 6, 15],
  drain: 7,
  trench: 8,
  seal: 9,
  alligator: 10,
  oil: 11,
  valve: 14
};

const POTHOLE = 0;
const PATCH = 1;
const MANHOLE = 2;
const DRAIN = 3;
const TRENCH = 4;
const FLAT = 5;
const STRIDE = 10;
const CELL = 6;
const CELL_BIAS = 32768;
const CELL_SPAN = 65536;
const WEAR_CELL = 4;
const END_GAP = 9;
const EDGE_GAP = 0.35;
const RIM = 1.25;
const BOWL_FLAT = 0.55;
const LANE_GUESS = 3.3;
const TRACK = 0.88;
const DECAL_LIFT = 0.004;
const ATLAS_INSET = 3;
const CLASS_WEAR = {
  motorway: 0.18,
  motorway_link: 0.24,
  trunk: 0.26,
  trunk_link: 0.34,
  primary: 0.36,
  primary_link: 0.42,
  secondary: 0.46,
  secondary_link: 0.5,
  tertiary: 0.56,
  tertiary_link: 0.58,
  unclassified: 0.7,
  residential: 0.72,
  living_street: 0.74,
  service: 0.8,
  track: 0.95
};
const QUIET = new Set(['service', 'track', 'living_street']);

function smooth(a, b, v) {
  const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a);
  return t * t * (3 - 2 * t);
}

function idSeed(id, salt) {
  const n = Number(id) || 0;
  return Math.floor(hashUnit(n % 2147483647, Math.floor(n / 2147483647), salt) * 4294967296) >>> 0;
}

export function wayWear(way) {
  const base = CLASS_WEAR[way.cls] ?? 0.6;
  const n = Number(way.id) || 0;
  const v = base + (hashUnit(n % 2147483647, Math.floor(n / 2147483647), 71) - 0.5) * 0.34;
  return v < 0.08 ? 0.08 : v > 1 ? 1 : v;
}

function cellKey(ix, iz) {
  return (ix + CELL_BIAS) * CELL_SPAN + (iz + CELL_BIAS);
}

function profile(f, data, x, z) {
  const o = f * STRIDE;
  const dx = x - data[o + 1];
  const dz = z - data[o + 2];
  const ux = data[o + 3];
  const uz = data[o + 4];
  const a = data[o + 5];
  const b = data[o + 6];
  const la = (dx * ux + dz * uz) / a;
  const lb = (dz * ux - dx * uz) / b;
  const type = data[o];
  if (type === POTHOLE) {
    const r = Math.sqrt(la * la + lb * lb);
    return r >= 1 ? 0 : -data[o + 7] * (1 - smooth(BOWL_FLAT, 1, r));
  }
  if (type === MANHOLE) {
    const r = Math.sqrt(la * la + lb * lb) * a;
    return data[o + 7] * (1 - smooth(a - 0.05, a + 0.04, r));
  }
  if (type === PATCH || type === DRAIN || type === TRENCH) {
    const m = Math.max(Math.abs(la), Math.abs(lb));
    const edge = type === PATCH ? 1 - Math.min(0.2, 0.12 / Math.min(a, b)) : 0.9;
    return m >= 1 ? 0 : data[o + 7] * (1 - smooth(edge, 1, m));
  }
  return 0;
}

function texture(f, data, x, z) {
  const o = f * STRIDE;
  const dx = x - data[o + 1];
  const dz = z - data[o + 2];
  const ux = data[o + 3];
  const uz = data[o + 4];
  const la = (dx * ux + dz * uz) / data[o + 5];
  const lb = (dz * ux - dx * uz) / data[o + 6];
  const type = data[o];
  if (type === POTHOLE) {
    const r = Math.sqrt(la * la + lb * lb);
    return r < 1 ? 1 : r < RIM ? 0.5 : 0;
  }
  if (type === MANHOLE) {
    return Math.sqrt(la * la + lb * lb) < 1.3 ? 0.45 : 0;
  }
  const m = Math.max(Math.abs(la), Math.abs(lb));
  if (m >= 1) {
    return 0;
  }
  return type === PATCH ? 0.12 : type === TRENCH ? 0.2 : type === DRAIN ? 0.35 : data[o + 7];
}

export function createRoadWear() {
  let data = new Float64Array(STRIDE * 4096);
  let count = 0;
  const cells = new Map();
  const wearCells = new Map();
  const stats = { potholes: 0, patches: 0, manholes: 0, drains: 0, trenches: 0, flats: 0, ways: 0, vertices: 0 };
  const frame = { x: 0, z: 0, ux: 1, uz: 0 };

  function push(type, x, z, ux, uz, a, b, h, cell, extra) {
    if ((count + 1) * STRIDE > data.length) {
      const next = new Float64Array(data.length * 2);
      next.set(data);
      data = next;
    }
    const o = count * STRIDE;
    data[o] = type;
    data[o + 1] = x;
    data[o + 2] = z;
    data[o + 3] = ux;
    data[o + 4] = uz;
    data[o + 5] = a;
    data[o + 6] = b;
    data[o + 7] = h;
    data[o + 8] = cell;
    data[o + 9] = extra;
    const reach = Math.max(a, b) * (type === MANHOLE ? 1.4 : RIM) + 0.1;
    const x0 = Math.floor((x - reach) / CELL);
    const x1 = Math.floor((x + reach) / CELL);
    const z0 = Math.floor((z - reach) / CELL);
    const z1 = Math.floor((z + reach) / CELL);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const key = cellKey(ix, iz);
        let list = cells.get(key);
        if (!list) {
          list = [];
          cells.set(key, list);
        }
        list.push(count);
      }
    }
    return count++;
  }

  function bumpAt(x, z) {
    const list = cells.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!list) {
      return 0;
    }
    let sum = 0;
    let hole = 0;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      const v = profile(f, data, x, z);
      if (data[f * STRIDE] === POTHOLE) {
        if (v < hole) {
          hole = v;
        }
      } else {
        sum += v;
      }
    }
    return sum + hole;
  }

  function featureRough(x, z) {
    const list = cells.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!list) {
      return 0;
    }
    let best = 0;
    for (let i = 0; i < list.length; i++) {
      const v = texture(list[i], data, x, z);
      if (v > best) {
        best = v;
      }
    }
    return best;
  }

  function roughnessAt(x, z) {
    const base = wearCells.get(cellKey(Math.floor(x / WEAR_CELL), Math.floor(z / WEAR_CELL)));
    if (base === undefined) {
      return 0;
    }
    const v = 0.08 + base * 0.42 + featureRough(x, z);
    return v > 1 ? 1 : v;
  }

  function markWear(pts, half, wear) {
    const total = pts[pts.length - 1].s;
    for (let s = 0; s <= total; s += 2) {
      frameAt(pts, s, frame);
      for (let o = -half; o <= half + 1e-6; o += Math.min(2, half)) {
        const x = frame.x - frame.uz * o;
        const z = frame.z + frame.ux * o;
        const key = cellKey(Math.floor(x / WEAR_CELL), Math.floor(z / WEAR_CELL));
        const prev = wearCells.get(key);
        if (prev === undefined || wear > prev) {
          wearCells.set(key, wear);
        }
      }
    }
  }

  function place(bucket, way, pts, half, drape, lift, visible, kerbed, laneTotal) {
    if (pts.length < 2 || half < 1.2) {
      return 0;
    }
    const total = pts[pts.length - 1].s;
    const wear = wayWear(way);
    if (LITE) {
      return 0;
    }
    markWear(pts, half, wear);
    if (total < END_GAP * 2 + 2) {
      return 0;
    }
    stats.ways++;
    const rng = createRng(idSeed(way.id, 17));
    const lanes = laneTotal || Math.max(1, Math.round((half * 2) / LANE_GUESS));
    const laneWidth = (half * 2) / lanes;
    const quiet = QUIET.has(way.cls);
    const bridge = drape && drape.bridge;
    const scale = quiet ? 0.45 : 1;
    const first = count;
    const heightAt = (s, x, z) => (drape ? drape.height(s, x, z) : 0) + lift;
    const fits = (s, off, a, b, gap) => {
      if (s - a < END_GAP || s + a > total - END_GAP || Math.abs(off) + b > half - gap) {
        return false;
      }
      for (let k = 0; k < 5; k++) {
        const sa = s + (k === 1 || k === 2 ? a : k === 0 ? 0 : -a);
        const ob = off + (k === 2 || k === 3 ? b : k === 0 ? 0 : -b);
        frameAt(pts, sa, frame);
        const x = frame.x - frame.uz * ob;
        const z = frame.z + frame.ux * ob;
        if (drape && drape.covered && drape.covered(sa, x, z)) {
          return false;
        }
        if (!visible(x, z, heightAt(sa, x, z))) {
          return false;
        }
      }
      return true;
    };
    const add = (type, s, off, a, b, h, cell, extra) => {
      if (!fits(s, off, a * (type === POTHOLE ? RIM : 1), b * (type === POTHOLE ? RIM : 1), type === DRAIN ? 0.04 : EDGE_GAP)) {
        return -1;
      }
      frameAt(pts, s, frame);
      const x = frame.x - frame.uz * off;
      const z = frame.z + frame.ux * off;
      return push(type, x, z, frame.ux, frame.uz, a, b, h, cell, extra);
    };
    const track = () => {
      const lane = Math.floor(rng() * lanes);
      const side = rng() < 0.5 ? -1 : 1;
      return -half + (lane + 0.5) * laneWidth + side * TRACK + (rng() - 0.5) * 0.4;
    };
    const walk = (rate, fn) => {
      if (rate <= 0) {
        return;
      }
      let s = END_GAP - Math.log(1 - rng() * 0.999) / rate;
      while (s < total - END_GAP) {
        fn(s);
        s += -Math.log(1 - rng() * 0.999) / rate;
      }
    };
    const widthShare = Math.min(2, (half * 2) / 7);
    if (!bridge) {
      walk((0.0012 + 0.02 * wear * wear) * widthShare * scale, (s) => {
        const n = rng() < 0.35 ? 1 + Math.floor(rng() * 3) : 1;
        const base = rng() < 0.25 ? (half - 0.75) * (rng() < 0.5 ? -1 : 1) : track();
        for (let k = 0; k < n; k++) {
          const a = 0.28 + rng() * 0.32;
          const b = Math.min(a, 0.22 + rng() * 0.3);
          const depth = 0.03 + rng() * 0.05 * (0.5 + wear * 0.5);
          const cell = WEAR_ATLAS.potholes[Math.floor(rng() * WEAR_ATLAS.potholes.length)];
          if (add(POTHOLE, s + k * (0.9 + rng() * 1.2), base + (rng() - 0.5) * 0.6, a, b, depth, cell, 0) >= 0) {
            stats.potholes++;
          }
        }
      });
    }
    walk((0.004 + 0.03 * wear * wear) * widthShare * scale, (s) => {
      const variant = Math.floor(rng() * WEAR_ATLAS.patches.length);
      const a = 0.7 + rng() * (variant === 0 ? 2.6 : 1.4);
      const b = 0.5 + rng() * (variant === 0 ? 1.4 : 0.9);
      const off = rng() < 0.5 ? track() : (rng() * 2 - 1) * (half - b - EDGE_GAP);
      const h = rng() < 0.75 ? 0.004 + rng() * 0.009 : -(0.004 + rng() * 0.008);
      if (add(PATCH, s, off, a, b, h, WEAR_ATLAS.patches[variant], 0) >= 0) {
        stats.patches++;
      }
    });
    if (!bridge && !quiet) {
      walk(1 / (55 + 45 * (1 - wear)), (s) => {
        const lane = Math.floor(rng() * lanes);
        const off = -half + (lane + 0.5) * laneWidth + (rng() - 0.5) * 1.2;
        const r = 0.34 + rng() * 0.04;
        const h = rng() < 0.7 ? -(0.008 + rng() * 0.03 * wear) : 0.006 + rng() * 0.012;
        const cell = h < -0.02 ? WEAR_ATLAS.manholes[1] : WEAR_ATLAS.manholes[rng() < 0.75 ? 0 : 1];
        if (add(MANHOLE, s, off, r, r, h, cell, 0) >= 0) {
          stats.manholes++;
        }
      });
      walk(1 / 160, (s) => {
        const off = (rng() * 2 - 1) * (half - 0.8);
        if (add(MANHOLE, s, off, 0.16, 0.16, -0.008, WEAR_ATLAS.valve, 0) >= 0) {
          stats.manholes++;
        }
      });
    }
    if (!bridge && kerbed && !quiet) {
      walk(1 / 42, (s) => {
        const side = rng() < 0.5 ? -1 : 1;
        if (add(DRAIN, s, side * (half - 0.36), 0.48, 0.24, -0.025, WEAR_ATLAS.drain, 0) >= 0) {
          stats.drains++;
        }
      });
    }
    walk((0.0008 + 0.0035 * wear) * scale, (s) => {
      const a = 0.45 + rng() * 0.45;
      if (add(TRENCH, s, 0, a, half - EDGE_GAP - 0.05, 0.005 + rng() * 0.006, WEAR_ATLAS.trench, 0) >= 0) {
        stats.trenches++;
      }
    });
    walk((0.004 + 0.02 * wear) * widthShare * scale, (s) => {
      const pick = rng();
      if (pick < 0.45) {
        const a = 1.2 + rng() * 2.5;
        const b = 0.8 + rng() * 1.4;
        if (add(FLAT, s, (rng() * 2 - 1) * (half - b - EDGE_GAP), a, b, 0.12, WEAR_ATLAS.seal, 0) >= 0) {
          stats.flats++;
        }
      } else if (pick < 0.45 + 0.4 * wear) {
        const a = 0.8 + rng() * 1.6;
        const b = 0.6 + rng() * 0.7;
        if (add(FLAT, s, track(), a, b, 0.3, WEAR_ATLAS.alligator, 0) >= 0) {
          stats.flats++;
        }
      } else {
        const lane = Math.floor(rng() * lanes);
        const a = 0.35 + rng() * 0.6;
        if (add(FLAT, s, -half + (lane + 0.5) * laneWidth + (rng() - 0.5) * 0.5, a, a * (0.6 + rng() * 0.4), 0.02, WEAR_ATLAS.oil, 0) >= 0) {
          stats.flats++;
        }
      }
    });
    for (let f = first; f < count; f++) {
      emit(bucket, f, pts, drape, lift);
    }
    return count - first;
  }

  function emit(bucket, f, pts, drape, lift) {
    const o = f * STRIDE;
    const type = data[o];
    const x = data[o + 1];
    const z = data[o + 2];
    const a = data[o + 5];
    const b = data[o + 6];
    const builder = bucket.part('roadwear', x, z);
    const ext = type === POTHOLE ? RIM : type === MANHOLE ? 1.45 : 1;
    const s0 = nearestS(pts, x, z);
    if (type === TRENCH) {
      const tiles = Math.max(1, Math.round(b / (a * 1.6)));
      for (let t = 0; t < tiles; t++) {
        grid(builder, f, s0, drape, lift, a, b, -1 + (2 * t) / tiles, -1 + (2 * (t + 1)) / tiles, 1, 1);
      }
      return;
    }
    const n = type === POTHOLE ? 6 : type === MANHOLE ? 4 : 0;
    const na = n || Math.max(1, Math.ceil(a / 2));
    const nb = n || Math.max(1, Math.ceil(b / 2));
    grid(builder, f, s0, drape, lift, a * ext, b * ext, -1, 1, na, nb);
  }

  function grid(builder, f, s0, drape, lift, ea, eb, lb0, lb1, na, nb) {
    const o = f * STRIDE;
    const type = data[o];
    const x = data[o + 1];
    const z = data[o + 2];
    const ux = data[o + 3];
    const uz = data[o + 4];
    const cell = data[o + 8];
    const gu = WEAR_ATLAS.grid;
    const cu = cell % gu;
    const cv = Math.floor(cell / gu);
    const inset = ATLAS_INSET / WEAR_ATLAS.size;
    const cellSpan = 1 / gu - inset * 2;
    const shaped = type === POTHOLE || type === MANHOLE;
    const first = builder.vertexCount;
    for (let i = 0; i <= na; i++) {
      const la = -1 + (2 * i) / na;
      for (let j = 0; j <= nb; j++) {
        const t = j / nb;
        const lb = lb0 + (lb1 - lb0) * t;
        const px = x + ux * la * ea - uz * lb * eb;
        const pz = z + uz * la * ea + ux * lb * eb;
        const bump = bumpAt(px, pz);
        const y = (drape ? drape.height(s0 + la * ea, px, pz) : 0) + lift + bump + DECAL_LIFT;
        let nx = 0;
        let ny = 1;
        let nz = 0;
        if (shaped) {
          const e = 0.04;
          const gx = (bumpAt(px + e, pz) - bumpAt(px - e, pz)) / (2 * e);
          const gz = (bumpAt(px, pz + e) - bumpAt(px, pz - e)) / (2 * e);
          const len = Math.hypot(gx, 1, gz);
          nx = -gx / len;
          ny = 1 / len;
          nz = -gz / len;
        }
        const tu = lb0 === -1 && lb1 === 1 ? lb * 0.5 + 0.5 : t;
        const u = cu / gu + inset + tu * cellSpan;
        const v = cv / gu + inset + (la * 0.5 + 0.5) * cellSpan;
        builder.vertex(px, y, pz, nx, ny, nz, u, v, Math.max(0, -bump), 0);
      }
    }
    const w = nb + 1;
    for (let i = 0; i < na; i++) {
      for (let j = 0; j < nb; j++) {
        const k = first + i * w + j;
        builder.quad(k, k + w, k + w + 1, k + 1);
      }
    }
    stats.vertices += (na + 1) * w;
  }

  return {
    place,
    bumpAt,
    roughnessAt,
    wayWear,
    stats,
    get count() {
      return count;
    }
  };
}

function frameAt(pts, s, out) {
  let lo = 0;
  let hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].s <= s) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const a = pts[lo];
  const b = pts[hi];
  const len = b.s - a.s;
  const t = len > 1e-9 ? Math.max(0, Math.min(1, (s - a.s) / len)) : 0;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz) || 1;
  out.x = a.x + dx * t;
  out.z = a.z + dz * t;
  out.ux = dx / d;
  out.uz = dz / d;
  return out;
}

function nearestS(pts, x, z) {
  let best = Infinity;
  let bestS = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k];
    const b = pts[k + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    const t = len2 > 1e-12 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2)) : 0;
    const px = a.x + dx * t - x;
    const pz = a.z + dz * t - z;
    const d = px * px + pz * pz;
    if (d < best) {
      best = d;
      bestS = a.s + (b.s - a.s) * t;
    }
  }
  return bestS;
}
