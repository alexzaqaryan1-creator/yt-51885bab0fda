export const DEFAULT_FARE = 150;
export const START_MONEY = 10000;
export const MAX_LEVEL = 30;
export const XP_K = 480;
export const XP_EXP = 1.55;
export const TIMETABLE_SPEED = 18 / 3.6;
export const TIMETABLE_DWELL = 25;
export const SHIFTS = ['short', 'half', 'full'];
export const SHORT_STOPS = 6;
export const TRUNK_M = 11500;
export const FINE_CAP_SHARE = 0.5;
export const AUTOPILOT_CUT = 0.7;
export const TIP_AMD = 200;
export const VEHICLE_ORDER = ['minibus', 'midibus', 'bus12', 'trolleybus', 'artic18'];

export const VEHICLE_ECON = {
  minibus: { price: 0, unlockLevel: 1, payKm: 4800, stopPay: 480, perfectPay: 600, energyKm: 180, wearKm: 90, demand: 1, xp: 1, completion: 1, energy: 'diesel', custom: 1 },
  midibus: { price: 80000, unlockLevel: 3, payKm: 5400, stopPay: 520, perfectPay: 650, energyKm: 260, wearKm: 130, demand: 1.35, xp: 1.08, completion: 1.25, energy: 'diesel', custom: 1.3 },
  bus12: { price: 220000, unlockLevel: 6, payKm: 7600, stopPay: 720, perfectPay: 800, energyKm: 420, wearKm: 200, demand: 1.8, xp: 1.15, completion: 1.6, energy: 'diesel', custom: 1.6 },
  trolleybus: { price: 110000, unlockLevel: 7, payKm: 7400, stopPay: 700, perfectPay: 800, energyKm: 140, wearKm: 190, demand: 1.75, xp: 1.2, completion: 1.65, energy: 'electric', custom: 1.6 },
  artic18: { price: 320000, unlockLevel: 9, payKm: 9200, stopPay: 850, perfectPay: 900, energyKm: 620, wearKm: 300, demand: 2.3, xp: 1.25, completion: 2, energy: 'diesel', custom: 2 }
};

export const XP_RATES = { perKm: 26, perStop: 17, perPerfect: 25, perPax: 1.2, completion: { short: 110, half: 200, full: 360 }, discovery: 160, mission: 1 };
export const COMPLETION_PAY = { short: 2000, half: 4000, full: 7500 };
export const WEATHER_BONUS = { rain: 0.1, snow: 0.2, fog: 0.15 };
export const NIGHT_BONUS = 0.1;
export const TRUNK_BONUS = 0.25;
export const DISCOVERY = { base: 3000, perKm: 500 };

export const LIVERY_PRICES = [0, 5000, 9000, 15000, 22000, 30000];
export const INTERIOR_PRICES = [0, 12000, 20000, 30000];
export const DECORATION_PRICES = [2500, 4000, 5500, 7500, 10000, 13000];

const ROUTE_TIERS = [
  { level: 1, count: 4 },
  { level: 2, count: 4 },
  { level: 3, count: 5 },
  { level: 4, count: 5 },
  { level: 5, count: 6 },
  { level: 6, count: 6 },
  { level: 8, count: 6 },
  { level: 10, count: 6 },
  { level: 12, count: 99 }
];
const TROLLEY_TIERS = [
  { level: 7, count: 4 },
  { level: 10, count: 99 }
];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function num(v, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function roundTo(v, step) {
  return Math.round(v / step) * step;
}

export function econOf(vehicleId) {
  return VEHICLE_ECON[vehicleId] || VEHICLE_ECON.minibus;
}

export function cumulativeXp(level) {
  const l = clamp(Math.floor(level), 1, MAX_LEVEL);
  if (l <= 1) {
    return 0;
  }
  return roundTo(XP_K * Math.pow(l - 1, XP_EXP), 10);
}

export function levelFromXp(xp) {
  const x = Math.max(0, num(xp));
  let level = 1;
  while (level < MAX_LEVEL && x >= cumulativeXp(level + 1)) {
    level++;
  }
  return level;
}

export function levelProgress(xp) {
  const x = Math.max(0, num(xp));
  const level = levelFromXp(x);
  const base = cumulativeXp(level);
  if (level >= MAX_LEVEL) {
    return { level, base, next: base, into: x - base, need: 0, frac: 1, max: true };
  }
  const next = cumulativeXp(level + 1);
  return { level, base, next, into: x - base, need: next - x, frac: clamp((x - base) / Math.max(1, next - base), 0, 1), max: false };
}

export function routeMode(route) {
  if (!route) {
    return 'bus';
  }
  if (route.vehicle === 'trolleybus' || route.mode === 'trolleybus') {
    return 'trolleybus';
  }
  return route.vehicle === 'minibus' ? 'minibus' : 'bus';
}

export function pathLength(path) {
  let len = 0;
  if (!Array.isArray(path)) {
    return 0;
  }
  for (let i = 1; i < path.length; i++) {
    len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  }
  return len;
}

function centrality(route) {
  const path = Array.isArray(route.path) ? route.path : [];
  if (path.length === 0) {
    return 0;
  }
  let inside = 0;
  for (const p of path) {
    if (Math.hypot(p[0], p[1]) < 2500) {
      inside++;
    }
  }
  return inside / path.length;
}

function stopSpan(route) {
  const stops = Array.isArray(route.stops) ? route.stops.filter((s) => Number.isFinite(s.s)) : [];
  if (stops.length < 2) {
    return num(route.lengthM, pathLength(route.path));
  }
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of stops) {
    lo = Math.min(lo, s.s);
    hi = Math.max(hi, s.s);
  }
  return Math.max(0, hi - lo);
}

function sortedStops(route) {
  return (Array.isArray(route.stops) ? route.stops : []).filter((s) => s && Number.isFinite(s.s)).slice().sort((a, b) => a.s - b.s);
}

export function shiftStopCount(total, shift) {
  const n = Math.max(0, total | 0);
  if (shift === 'full' || n <= SHORT_STOPS) {
    return n;
  }
  const short = Math.min(n, SHORT_STOPS);
  if (shift === 'short') {
    return short;
  }
  return Math.min(n, Math.max(short + 3, Math.ceil(n / 2) + 1));
}

export function shiftOptions(route) {
  const n = sortedStops(route).length;
  const short = shiftStopCount(n, 'short');
  const half = shiftStopCount(n, 'half');
  return { short: true, half: half > short && half < n, full: n > short };
}

export function shiftPlan(route, shift) {
  const stops = sortedStops(route);
  const total = stops.length;
  const name = SHIFTS.includes(shift) ? shift : 'full';
  let count = shiftStopCount(total, name);
  let effective = name;
  if (count >= total) {
    count = total;
    effective = name === 'short' && total <= SHORT_STOPS ? 'short' : 'full';
  }
  const first = total > 0 ? stops[0].s : 0;
  const lastS = count > 0 ? stops[count - 1].s : first;
  const distance = Math.max(0, lastS - first);
  const seconds = distance / TIMETABLE_SPEED + count * TIMETABLE_DWELL;
  return { shift: effective, requested: name, stops: count, totalStops: total, distance, seconds, endS: lastS };
}

export function trimRoute(route, shift) {
  const plan = shiftPlan(route, shift);
  if (!route || plan.stops >= plan.totalStops || !Array.isArray(route.path)) {
    return { route, plan };
  }
  const keep = sortedStops(route).slice(0, plan.stops);
  const cut = plan.endS + 45;
  const path = [route.path[0]];
  let s = 0;
  for (let i = 1; i < route.path.length; i++) {
    const a = route.path[i - 1];
    const b = route.path[i];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s + seg >= cut) {
      const f = seg > 1e-6 ? (cut - s) / seg : 0;
      path.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      s = cut;
      break;
    }
    path.push(b);
    s += seg;
  }
  const lastStop = keep[keep.length - 1];
  const trimmed = Object.assign({}, route, {
    stops: keep,
    path,
    lengthM: s,
    shiftEnd: lastStop && lastStop.name ? lastStop.name : '',
    shiftEndEn: lastStop && lastStop.nameEn ? lastStop.nameEn : '',
    shift: plan.shift
  });
  return { route: trimmed, plan };
}

export function buildCatalog(routes) {
  const list = (Array.isArray(routes) ? routes : routes && Array.isArray(routes.routes) ? routes.routes : []).filter((r) => r && Array.isArray(r.path) && r.path.length > 1 && Array.isArray(r.stops) && r.stops.length > 0);
  const info = list.map((r) => {
    const mode = routeMode(r);
    const lengthM = num(r.lengthM, pathLength(r.path));
    const central = centrality(r);
    const stops = sortedStops(r).length;
    const score = lengthM / 1000 + (1 - central) * 10 + stops * 0.08;
    return { id: r.id, ref: String(r.ref || ''), mode, lengthM, span: stopSpan(r), stops, central, score, trunk: mode !== 'trolleybus' && lengthM >= TRUNK_M, needs: mode === 'trolleybus' ? 'trolleybus' : 'bus', unlockLevel: 1, tier: 0 };
  });
  function assign(items, tiers) {
    items.sort((a, b) => a.score - b.score || String(a.id).localeCompare(String(b.id)));
    const starters = [];
    const rest = [];
    if (tiers[0].level === 1) {
      const refs = new Set();
      for (const it of items) {
        if (starters.length < tiers[0].count && !refs.has(it.ref)) {
          refs.add(it.ref);
          starters.push(it);
        } else {
          rest.push(it);
        }
      }
    } else {
      rest.push(...items);
    }
    let cursor = 0;
    tiers.forEach((tier, k) => {
      const group = k === 0 && tier.level === 1 ? starters : rest.slice(cursor, cursor + tier.count);
      if (!(k === 0 && tier.level === 1)) {
        cursor += group.length;
      }
      for (const it of group) {
        it.unlockLevel = tier.level;
        it.tier = k + 1;
      }
    });
    for (let i = cursor; i < rest.length; i++) {
      rest[i].unlockLevel = tiers[tiers.length - 1].level;
      rest[i].tier = tiers.length;
    }
  }
  assign(info.filter((x) => x.mode !== 'trolleybus'), ROUTE_TIERS);
  assign(info.filter((x) => x.mode === 'trolleybus'), TROLLEY_TIERS);
  const map = new Map();
  for (const it of info) {
    map.set(String(it.id), it);
  }
  return map;
}

export function vehicleFits(vehicleId, routeInfo) {
  if (!routeInfo) {
    return false;
  }
  if (routeInfo.needs === 'trolleybus') {
    return vehicleId === 'trolleybus';
  }
  return vehicleId !== 'trolleybus';
}

export function qualityMultiplier(comfort, punctuality, clean) {
  const q = (clamp(num(comfort, 100), 0, 100) + clamp(num(punctuality, 100), 0, 100)) / 200;
  return 1 + 0.25 * clamp((q - 0.6) / 0.4, 0, 1) + (clean ? 0.05 : 0);
}

export function isNightHour(hour) {
  const h = ((num(hour, 13) % 24) + 24) % 24;
  return h >= 20.5 || h < 5.5;
}

export function computeReward(input = {}) {
  const vehicleId = VEHICLE_ECON[input.vehicleId] ? input.vehicleId : 'minibus';
  const e = econOf(vehicleId);
  const shift = SHIFTS.includes(input.shift) ? input.shift : 'full';
  const completed = input.result === 'completed';
  const fare = num(input.fare, DEFAULT_FARE);
  const boarded = Math.max(0, Math.round(num(input.boarded)));
  const routeKm = Math.max(0, num(input.routeDistance)) / 1000;
  const drivenKm = Math.max(routeKm, Math.max(0, num(input.distance)) / 1000);
  const served = Math.max(0, Math.round(num(input.stopsServed)));
  const perfect = Math.max(0, Math.round(num(input.perfectStops)));
  const comfort = num(input.comfort, 100);
  const punctuality = num(input.punctuality, 100);
  const clean = input.clean === true;
  const lines = [];
  const add = (key, amount, detail, kind = 'earn') => {
    const a = Math.round(amount);
    if (a !== 0 || kind === 'always') {
      lines.push({ key, amount: a, detail: detail || null, kind: kind === 'always' ? 'earn' : kind });
    }
    return a;
  };
  let earn = 0;
  earn += add('fares', boarded * fare, { n: boarded, each: fare }, 'always');
  const distPay = routeKm * e.payKm;
  earn += add('distance', distPay, { km: routeKm, each: e.payKm });
  const stopPay = served * e.stopPay;
  earn += add('stops', stopPay, { n: served, each: e.stopPay });
  earn += add('perfect', perfect * e.perfectPay, { n: perfect, each: e.perfectPay });
  const base = distPay + stopPay;
  const mult = qualityMultiplier(comfort, punctuality, clean);
  earn += add('quality', base * (mult - 1), { mult, comfort, punctuality, clean });
  if (completed) {
    earn += add('completion', COMPLETION_PAY[shift] * e.completion, { shift });
  }
  const wb = WEATHER_BONUS[input.weather] || 0;
  if (wb > 0) {
    earn += add('weather', base * wb, { kind: input.weather, pct: Math.round(wb * 100) });
  }
  if (input.night === true) {
    earn += add('night', base * NIGHT_BONUS, { pct: Math.round(NIGHT_BONUS * 100) });
  }
  if (vehicleId === 'artic18' && input.trunk === true) {
    earn += add('trunk', base * TRUNK_BONUS, { pct: Math.round(TRUNK_BONUS * 100) });
  }
  if (completed && input.firstCompletion === true) {
    earn += add('discovery', DISCOVERY.base + DISCOVERY.perKm * Math.max(0, num(input.routeLengthM)) / 1000, null);
  }
  const tips = Math.max(0, Math.round(num(input.tips)));
  if (tips > 0) {
    earn += add('tips', tips, null);
  }
  const costs = [];
  const energy = Math.round(drivenKm * e.energyKm);
  const wear = Math.round(drivenKm * e.wearKm);
  costs.push({ key: e.energy === 'electric' ? 'power' : 'fuel', amount: -energy, detail: { km: drivenKm, each: e.energyKm }, kind: 'cost' });
  costs.push({ key: 'wear', amount: -wear, detail: { km: drivenKm, each: e.wearKm }, kind: 'cost' });
  const costTotal = energy + wear;
  const finesRaw = Math.max(0, Math.round(num(input.fines)));
  const afterCosts = Math.max(0, earn - costTotal);
  const fineCap = Math.floor(afterCosts * FINE_CAP_SHARE);
  const fines = Math.min(finesRaw, fineCap);
  const penalties = [];
  if (finesRaw > 0) {
    penalties.push({ key: 'fines', amount: -fines, detail: { raw: finesRaw, capped: fines < finesRaw }, kind: 'fine' });
  }
  let subtotal = earn - costTotal - fines;
  const auto = clamp(num(input.autoShare), 0, 1);
  let autoCut = 0;
  if (auto > 0.001 && subtotal > 0) {
    autoCut = Math.round(subtotal * AUTOPILOT_CUT * auto);
    penalties.push({ key: 'autopilot', amount: -autoCut, detail: { pct: Math.round(auto * 100) }, kind: 'cost' });
    subtotal -= autoCut;
  }
  let floor = 0;
  if (subtotal < 0) {
    floor = -subtotal;
    penalties.push({ key: 'floor', amount: floor, detail: null, kind: 'earn' });
    subtotal = 0;
  }
  const total = Math.round(subtotal);
  const xpLines = [];
  const xpAdd = (key, amount) => {
    const a = Math.round(amount);
    if (a > 0) {
      xpLines.push({ key, amount: a });
    }
    return a;
  };
  let xp = 0;
  xp += xpAdd('xpDistance', routeKm * XP_RATES.perKm * e.xp);
  xp += xpAdd('xpStops', served * XP_RATES.perStop * e.xp);
  xp += xpAdd('xpPerfect', perfect * XP_RATES.perPerfect);
  xp += xpAdd('xpPassengers', boarded * XP_RATES.perPax);
  if (completed) {
    xp += xpAdd('xpCompletion', XP_RATES.completion[shift] * e.xp);
    if (input.firstCompletion === true) {
      xp += xpAdd('xpDiscovery', XP_RATES.discovery);
    }
  }
  const xpQuality = Math.round(xp * (mult - 1));
  xp += xpAdd('xpQuality', xpQuality);
  if (auto > 0.001 && xp > 0) {
    const cut = Math.round(xp * AUTOPILOT_CUT * auto);
    xpLines.push({ key: 'xpAutopilot', amount: -cut });
    xp -= cut;
  }
  return {
    vehicleId,
    shift,
    completed,
    lines,
    costs,
    penalties,
    earn: Math.round(earn),
    costTotal,
    fines,
    finesRaw,
    autoCut,
    floor,
    total,
    xp: Math.max(0, Math.round(xp)),
    xpLines,
    mult
  };
}

export function estimateRoute(routeInfo, plan, vehicleId, opts = {}) {
  const e = econOf(vehicleId);
  const km = plan.distance / 1000;
  const minutes = plan.seconds / 60;
  const pax = Math.round(plan.stops * 3.1 * e.demand * num(opts.demand, 0.8));
  const reward = computeReward({
    vehicleId,
    shift: plan.shift,
    result: 'completed',
    boarded: pax,
    routeDistance: plan.distance,
    distance: plan.distance * 1.02,
    stopsServed: plan.stops,
    perfectStops: Math.round(plan.stops * 0.3),
    comfort: 88,
    punctuality: 88,
    clean: true,
    trunk: routeInfo ? routeInfo.trunk : false,
    weather: opts.weather,
    night: opts.night === true,
    firstCompletion: opts.firstCompletion === true,
    routeLengthM: routeInfo ? routeInfo.lengthM : plan.distance
  });
  return { km, minutes, pax, money: roundTo(reward.total, 500), xp: roundTo(reward.xp, 10) };
}

export function customPrice(kind, vehicleId, index) {
  const e = econOf(vehicleId);
  const table = kind === 'livery' ? LIVERY_PRICES : kind === 'interior' ? INTERIOR_PRICES : DECORATION_PRICES;
  const i = Math.max(0, index | 0);
  const base = i < table.length ? table[i] : table[table.length - 1] * (1 + 0.3 * (i - table.length + 1));
  return roundTo(base * e.custom, 250);
}

export function levelReward(level) {
  const l = clamp(level | 0, 2, MAX_LEVEL);
  const money = roundTo(2000 + l * 1000 + (l % 5 === 0 ? 7000 : 0), 500);
  const gift = l % 4 === 0 ? 'livery' : l % 4 === 2 ? 'decoration' : null;
  return { level: l, money, gift };
}

export function vehiclesUnlockedAt(level) {
  return VEHICLE_ORDER.filter((id) => VEHICLE_ECON[id].unlockLevel === level);
}

export function nextGoal(profile) {
  const owned = profile && profile.owned ? profile.owned : {};
  const money = num(profile && profile.money);
  for (const id of VEHICLE_ORDER) {
    if (!owned[id]) {
      const e = VEHICLE_ECON[id];
      return { vehicleId: id, price: e.price, left: Math.max(0, e.price - money), unlockLevel: e.unlockLevel };
    }
  }
  return null;
}
