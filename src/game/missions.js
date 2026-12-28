import { roundTo } from './economy.js';

export const DAILY_COUNT = 3;

export const DAILY_POOL = [
  { id: 'routes', kind: 'routes', target: 3, money: 9500, xp: 260 },
  { id: 'passengers', kind: 'passengers', target: 50, money: 8500, xp: 220 },
  { id: 'noMiss', kind: 'routeNoMiss', target: 1, money: 7000, xp: 190 },
  { id: 'earn', kind: 'earn', target: 40000, money: 9000, xp: 220, scale: true },
  { id: 'noCrash', kind: 'routeNoCollision', target: 1, money: 7000, xp: 190 },
  { id: 'perfect', kind: 'perfect', target: 5, money: 9000, xp: 240 },
  { id: 'trolley', kind: 'trolleyRoute', target: 1, money: 11000, xp: 260, needs: 'trolleybus' },
  { id: 'night', kind: 'nightRoute', target: 1, money: 9000, xp: 240 },
  { id: 'weather', kind: 'weatherRoute', target: 1, money: 9000, xp: 240 },
  { id: 'stops', kind: 'stops', target: 25, money: 8000, xp: 200 },
  { id: 'km', kind: 'km', target: 10, money: 8000, xp: 200 },
  { id: 'clean', kind: 'cleanRoute', target: 1, money: 8500, xp: 220 },
  { id: 'punctual', kind: 'punctualRoute', target: 1, money: 8500, xp: 220 },
  { id: 'comfort', kind: 'comfortRoute', target: 1, money: 8500, xp: 220 },
  { id: 'newRoute', kind: 'newRoute', target: 1, money: 9500, xp: 260 }
];

export const WEEKLY_POOL = [
  { id: 'wRoutes', kind: 'routes', target: 15, money: 40000, xp: 1400 },
  { id: 'wPassengers', kind: 'passengers', target: 500, money: 40000, xp: 1400 },
  { id: 'wPerfect', kind: 'perfect', target: 40, money: 45000, xp: 1500 },
  { id: 'wStops', kind: 'stops', target: 150, money: 40000, xp: 1400 },
  { id: 'wKm', kind: 'km', target: 60, money: 40000, xp: 1400 }
];

export const PUNCTUAL_MIN = 85;
export const COMFORT_MIN = 90;

function hash32(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function rngFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pad2(n) {
  return n < 10 ? `0${n}` : String(n);
}

export function dayKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function weekKey(date) {
  const d = date instanceof Date ? new Date(date.getTime()) : new Date(date);
  const local = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (local.getDay() + 6) % 7;
  local.setDate(local.getDate() - dow + 3);
  const firstThursday = new Date(local.getFullYear(), 0, 4);
  const week = 1 + Math.round(((local - firstThursday) / 86400000 - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
  return `${local.getFullYear()}-W${pad2(week)}`;
}

export function msToMidnight(date) {
  const d = date instanceof Date ? date : new Date(date);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  return Math.max(0, next.getTime() - d.getTime());
}

export function rewardScale(level) {
  return 1 + 0.12 * Math.max(0, (level | 0) - 1);
}

function instantiate(def, level) {
  const k = rewardScale(level);
  const target = def.scale ? roundTo(def.target * k, 5000) : def.target;
  return { id: def.id, kind: def.kind, target, progress: 0, done: false, money: roundTo(def.money * k, 500), xp: roundTo(def.xp * (1 + 0.08 * Math.max(0, (level | 0) - 1)), 10) };
}

export function pickDaily(key, seed, ctx = {}) {
  const rng = rngFrom(hash32(`${key}|${seed >>> 0}`));
  const level = ctx.level || 1;
  const owned = ctx.owned || {};
  const pool = DAILY_POOL.filter((d) => !d.needs || owned[d.needs]);
  const picked = [];
  const bag = pool.slice();
  while (picked.length < DAILY_COUNT && bag.length > 0) {
    const i = Math.floor(rng() * bag.length);
    picked.push(bag.splice(i, 1)[0]);
  }
  return picked.map((d) => instantiate(d, level));
}

export function pickWeekly(key, seed, ctx = {}) {
  const rng = rngFrom(hash32(`W${key}|${seed >>> 0}`));
  const def = WEEKLY_POOL[Math.floor(rng() * WEEKLY_POOL.length)];
  return instantiate(def, ctx.level || 1);
}

export function liveIncrements(event, data) {
  if (event === 'fare') {
    return { passengers: 1 };
  }
  if (event === 'stopDone') {
    return data && data.perfect ? { stops: 1, perfect: 1 } : { stops: 1 };
  }
  return null;
}

export function routeIncrements(run) {
  const r = run || {};
  const completed = r.completed === true;
  const inc = { routes: completed ? 1 : 0, km: Math.max(0, r.km || 0), earn: Math.max(0, r.money || 0) };
  if (completed) {
    if (r.skipped === 0) inc.routeNoMiss = 1;
    if (r.collisions === 0) inc.routeNoCollision = 1;
    if (r.vehicleId === 'trolleybus') inc.trolleyRoute = 1;
    if (r.night) inc.nightRoute = 1;
    if (r.weather === 'rain' || r.weather === 'snow' || r.weather === 'fog') inc.weatherRoute = 1;
    if (r.fines === 0 && r.warnings === 0) inc.cleanRoute = 1;
    if (r.punctuality >= PUNCTUAL_MIN) inc.punctualRoute = 1;
    if (r.comfort >= COMFORT_MIN) inc.comfortRoute = 1;
    if (r.firstCompletion) inc.newRoute = 1;
  }
  return inc;
}

export function applyIncrements(list, inc) {
  const finished = [];
  if (!inc) {
    return finished;
  }
  for (const m of list) {
    if (!m || m.done) {
      continue;
    }
    const add = inc[m.kind];
    if (!(add > 0)) {
      continue;
    }
    const before = m.progress;
    m.progress = Math.min(m.target, m.progress + add);
    if (m.kind === 'km') {
      m.progress = Math.round(m.progress * 10) / 10;
    }
    if (m.progress >= m.target) {
      m.done = true;
      finished.push(m);
    } else if (Math.floor(before) !== Math.floor(m.progress)) {
      m.changed = true;
    }
  }
  return finished;
}
