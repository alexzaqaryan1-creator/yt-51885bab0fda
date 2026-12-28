import {
  trimRoute,
  START_MONEY,
  MAX_LEVEL,
  VEHICLE_ORDER,
  VEHICLE_ECON,
  TIP_AMD,
  DEFAULT_FARE,
  econOf,
  cumulativeXp,
  levelFromXp,
  levelProgress,
  buildCatalog,
  vehicleFits,
  computeReward,
  customPrice,
  levelReward,
  nextGoal,
  shiftPlan,
  estimateRoute,
  isNightHour,
  XP_RATES
} from './economy.js';
import { pickDaily, pickWeekly, dayKey, weekKey, msToMidnight, applyIncrements, liveIncrements, routeIncrements } from './missions.js';
import { ACHIEVEMENTS, checkAchievements, achievementProgress, achievementById } from './achievements.js';

export const SAVE_KEY = 'yerevan-transit-career';
export const CAREER_VERSION = 1;
export const EVENTS = ['fare', 'stopDone', 'levelup', 'unlock', 'mission', 'achievement', 'warning', 'fine', 'forgive', 'tip', 'purchase', 'change', 'xp'];

const LIVERY_LEVELS = [1, 2, 4, 6, 9, 12];
const INTERIOR_LEVELS = [1, 3, 6, 10];
const DECORATION_LEVELS = [1, 2, 3, 5, 7, 10];
const HISTORY = 12;
const TIME_HOURS = { morning: 7.5, day: 13, evening: 19, night: 22 };
const WEATHER_KINDS = ['clear', 'cloudy', 'rain', 'snow', 'fog'];
const WEATHER_SAMPLE = 2;

export const FALLBACK_FLEET = [
  { id: 'minibus', nameHy: 'Միկրոավտոբուս', nameEn: 'Minibus', lengthM: 7, widthM: 2.1, seats: 16, standing: 9, doors: 1, maxSpeedKmh: 85, accel: 1.4, brake: 6.5, turnRadiusM: 6.8, electric: false, needsWires: false, asset: 'minibus.glb' },
  { id: 'midibus', nameHy: 'Միջին ավտոբուս', nameEn: 'Midibus', lengthM: 9.5, widthM: 2.4, seats: 24, standing: 26, doors: 2, maxSpeedKmh: 80, accel: 1.25, brake: 6, turnRadiusM: 8.2, electric: false, needsWires: false, asset: 'bus.glb' },
  { id: 'bus12', nameHy: '12 մ ավտոբուս', nameEn: '12 m bus', lengthM: 12, widthM: 2.55, seats: 30, standing: 75, doors: 3, maxSpeedKmh: 75, accel: 1.1, brake: 5.5, turnRadiusM: 10.5, electric: false, needsWires: false, asset: 'bus.glb' },
  { id: 'trolleybus', nameHy: 'Տրոլեյբուս', nameEn: 'Trolleybus', lengthM: 12, widthM: 2.55, seats: 28, standing: 72, doors: 3, maxSpeedKmh: 65, accel: 1.3, brake: 5.5, turnRadiusM: 10.8, electric: true, needsWires: true, asset: 'trolleybus.glb' },
  { id: 'artic18', nameHy: 'Հոդակապավոր ավտոբուս', nameEn: 'Articulated bus', lengthM: 18, widthM: 2.55, seats: 42, standing: 108, doors: 4, maxSpeedKmh: 70, accel: 0.95, brake: 5, turnRadiusM: 11.5, electric: false, needsWires: false, asset: 'bus.glb' }
].map((v) => Object.assign(v, {
  liveries: [
    { id: 'city', nameHy: 'Քաղաքային', nameEn: 'City', colors: ['#0a6fd1', '#ffffff'] },
    { id: 'apricot', nameHy: 'Ծիրանագույն', nameEn: 'Apricot', colors: ['#f6a96b', '#fff8f1'] },
    { id: 'tuff', nameHy: 'Տուֆ', nameEn: 'Tuff', colors: ['#c98b84', '#f1d6cf'] },
    { id: 'night', nameHy: 'Գիշերային', nameEn: 'Night', colors: ['#16263b', '#ffb347'] }
  ],
  interiors: [
    { id: 'standard', nameHy: 'Ստանդարտ', nameEn: 'Standard' },
    { id: 'comfort', nameHy: 'Հարմարավետ', nameEn: 'Comfort' }
  ],
  decorations: [
    { id: 'flag', nameHy: 'Դրոշակներ', nameEn: 'Flags' },
    { id: 'plants', nameHy: 'Բույսեր', nameEn: 'Plants' },
    { id: 'lights', nameHy: 'Լուսային ժապավեն', nameEn: 'Light strip' }
  ]
}));

function clone(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

function num(v, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

function defaultStorage() {
  try {
    if (globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch (error) {
    return memoryStorage();
  }
  return memoryStorage();
}

function newSeed() {
  return (Math.floor(Math.random() * 4294967295) >>> 0) || 1;
}

function vehicleEntry(spec) {
  const livery = spec && Array.isArray(spec.liveries) && spec.liveries[0] ? spec.liveries[0].id : 'default';
  const interior = spec && Array.isArray(spec.interiors) && spec.interiors[0] ? spec.interiors[0].id : 'standard';
  return { livery, interior, decorations: [], liveries: [livery], interiors: [interior], owned: [], km: 0, routes: 0, boughtAt: Date.now() };
}

export function newProfile(fleet) {
  const list = Array.isArray(fleet) && fleet.length > 0 ? fleet : FALLBACK_FLEET;
  const mini = list.find((v) => v.id === 'minibus') || list[0];
  return {
    version: CAREER_VERSION,
    created: Date.now(),
    seed: newSeed(),
    money: START_MONEY,
    xp: 0,
    level: 1,
    owned: { minibus: vehicleEntry(mini) },
    selected: 'minibus',
    routes: {},
    stats: {
      routes: 0,
      attempts: 0,
      passengers: 0,
      perfectStops: 0,
      stops: 0,
      km: 0,
      earned: 0,
      spent: 0,
      fines: 0,
      forgiven: 0,
      warnings: 0,
      nightRoutes: 0,
      weatherKinds: [],
      trolleyRuns: 0,
      trolleyRoutes: [],
      punctual100: 0,
      cleanRoutes: 0,
      perfectRuns: 0,
      comfort100: 0,
      longHaul: 0,
      articTrunk: 0,
      customs: 0,
      dailyAllDays: 0,
      missions: 0,
      playSeconds: 0
    },
    achievements: {},
    daily: { day: '', list: [], allDone: false },
    weekly: { week: '', mission: null },
    prefs: { routeId: null, shift: 'short', weather: 'auto', time: 'day' },
    unlockAll: false,
    dayOffset: 0,
    history: []
  };
}

function migrateV0(raw) {
  const p = newProfile();
  if (Number.isFinite(raw.money)) p.money = Math.max(0, Math.round(raw.money));
  if (Number.isFinite(raw.xp)) p.xp = Math.max(0, Math.round(raw.xp));
  if (Array.isArray(raw.owned)) {
    for (const id of raw.owned) {
      if (VEHICLE_ECON[id] && !p.owned[id]) p.owned[id] = vehicleEntry(null);
    }
  }
  if (typeof raw.selected === 'string' && p.owned[raw.selected]) p.selected = raw.selected;
  return p;
}

const MIGRATIONS = { 0: migrateV0 };

export function migrate(raw, fleet) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { profile: newProfile(fleet), migrated: false, fresh: true };
  }
  let data = raw;
  let version = Number.isInteger(data.version) ? data.version : 0;
  let migrated = false;
  if (version > CAREER_VERSION) {
    version = CAREER_VERSION;
    migrated = true;
  }
  while (version < CAREER_VERSION && MIGRATIONS[version]) {
    data = MIGRATIONS[version](data);
    version = Number.isInteger(data.version) ? data.version : version + 1;
    migrated = true;
  }
  return { profile: sanitize(data, fleet), migrated, fresh: false };
}

export function sanitize(data, fleet) {
  const base = newProfile(fleet);
  const p = Object.assign(base, {});
  const d = data && typeof data === 'object' ? data : {};
  p.version = CAREER_VERSION;
  p.created = num(d.created, base.created);
  p.seed = Number.isInteger(d.seed) && d.seed > 0 ? d.seed >>> 0 : base.seed;
  p.money = Math.max(0, Math.round(num(d.money, START_MONEY)));
  p.xp = Math.max(0, Math.round(num(d.xp, 0)));
  p.level = levelFromXp(p.xp);
  if (d.owned && typeof d.owned === 'object') {
    const owned = {};
    for (const id of Object.keys(d.owned)) {
      if (!VEHICLE_ECON[id]) continue;
      const src = d.owned[id] && typeof d.owned[id] === 'object' ? d.owned[id] : {};
      const entry = vehicleEntry(null);
      entry.livery = typeof src.livery === 'string' ? src.livery : entry.livery;
      entry.interior = typeof src.interior === 'string' ? src.interior : entry.interior;
      entry.decorations = Array.isArray(src.decorations) ? src.decorations.filter((x) => typeof x === 'string').slice(0, 12) : [];
      entry.liveries = Array.isArray(src.liveries) ? src.liveries.filter((x) => typeof x === 'string') : [entry.livery];
      entry.interiors = Array.isArray(src.interiors) ? src.interiors.filter((x) => typeof x === 'string') : [entry.interior];
      entry.owned = Array.isArray(src.owned) ? src.owned.filter((x) => typeof x === 'string') : [];
      entry.km = Math.max(0, num(src.km));
      entry.routes = Math.max(0, Math.round(num(src.routes)));
      entry.boughtAt = num(src.boughtAt, Date.now());
      if (!entry.liveries.includes(entry.livery)) entry.liveries.push(entry.livery);
      if (!entry.interiors.includes(entry.interior)) entry.interiors.push(entry.interior);
      owned[id] = entry;
    }
    if (!owned.minibus) {
      owned.minibus = base.owned.minibus;
    }
    p.owned = owned;
  }
  p.selected = typeof d.selected === 'string' && p.owned[d.selected] ? d.selected : 'minibus';
  p.routes = {};
  if (d.routes && typeof d.routes === 'object') {
    for (const k of Object.keys(d.routes)) {
      const r = d.routes[k];
      if (r && typeof r === 'object') {
        p.routes[k] = { completed: Math.max(0, Math.round(num(r.completed))), runs: Math.max(0, Math.round(num(r.runs))), bestStars: Math.max(0, Math.min(5, Math.round(num(r.bestStars)))), bestPay: Math.max(0, Math.round(num(r.bestPay))) };
      }
    }
  }
  if (d.stats && typeof d.stats === 'object') {
    for (const k of Object.keys(base.stats)) {
      const v = d.stats[k];
      if (Array.isArray(base.stats[k])) {
        p.stats[k] = Array.isArray(v) ? v.filter((x) => typeof x === 'string' || typeof x === 'number').map(String) : [];
      } else {
        p.stats[k] = Math.max(0, num(v, 0));
      }
    }
  }
  p.achievements = {};
  if (d.achievements && typeof d.achievements === 'object') {
    for (const k of Object.keys(d.achievements)) {
      if (achievementById(k)) p.achievements[k] = num(d.achievements[k], Date.now());
    }
  }
  if (d.daily && typeof d.daily === 'object' && typeof d.daily.day === 'string' && Array.isArray(d.daily.list)) {
    p.daily = { day: d.daily.day, list: d.daily.list.filter((m) => m && typeof m.id === 'string' && Number.isFinite(m.target)).map(cleanMission), allDone: d.daily.allDone === true };
  }
  if (d.weekly && typeof d.weekly === 'object' && typeof d.weekly.week === 'string') {
    p.weekly = { week: d.weekly.week, mission: d.weekly.mission && Number.isFinite(d.weekly.mission.target) ? cleanMission(d.weekly.mission) : null };
  }
  if (d.prefs && typeof d.prefs === 'object') {
    p.prefs = Object.assign(base.prefs, {
      routeId: d.prefs.routeId !== undefined ? d.prefs.routeId : null,
      shift: ['short', 'half', 'full'].includes(d.prefs.shift) ? d.prefs.shift : 'short',
      weather: ['auto', 'clear', 'cloudy', 'rain', 'snow', 'fog'].includes(d.prefs.weather) ? d.prefs.weather : 'auto',
      time: ['auto', 'morning', 'day', 'evening', 'night'].includes(d.prefs.time) ? d.prefs.time : 'day'
    });
  }
  p.unlockAll = d.unlockAll === true;
  p.dayOffset = Number.isInteger(d.dayOffset) ? d.dayOffset : 0;
  p.history = Array.isArray(d.history) ? d.history.filter((h) => h && typeof h === 'object').slice(-HISTORY) : [];
  return p;
}

function cleanMission(m) {
  return { id: String(m.id), kind: String(m.kind || m.id), target: Math.max(1, num(m.target, 1)), progress: Math.max(0, num(m.progress)), done: m.done === true, money: Math.max(0, Math.round(num(m.money))), xp: Math.max(0, Math.round(num(m.xp))) };
}

export function createCareer(options = {}) {
  const storage = options.storage || defaultStorage();
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const listeners = new Map();
  let fleet = Array.isArray(options.fleet) && options.fleet.length > 0 ? options.fleet : FALLBACK_FLEET;
  let catalog = buildCatalog(options.routes || []);
  let loadInfo = { migrated: false, fresh: true, corrupt: false };
  let profile = load();
  let run = null;
  let lastResult = null;
  let levelSink = null;

  function on(name, fn) {
    if (typeof fn !== 'function') {
      return () => {};
    }
    let set = listeners.get(name);
    if (!set) {
      set = new Set();
      listeners.set(name, set);
    }
    set.add(fn);
    return () => set.delete(fn);
  }

  function emit(name, data) {
    if (name === 'fare' || name === 'stopDone' || name === 'warning' || name === 'fine' || name === 'forgive' || name === 'tip') {
      track(name, data);
    }
    const set = listeners.get(name);
    if (!set) {
      return;
    }
    for (const fn of Array.from(set)) {
      try {
        fn(data);
      } catch (error) {
        console.warn('career listener failed', name, error);
      }
    }
  }

  function load() {
    let raw = null;
    try {
      raw = storage.getItem(SAVE_KEY);
    } catch (error) {
      raw = null;
    }
    if (!raw) {
      loadInfo = { migrated: false, fresh: true, corrupt: false };
      return newProfile(fleet);
    }
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      parsed = null;
    }
    if (!parsed || typeof parsed !== 'object') {
      loadInfo = { migrated: false, fresh: true, corrupt: true };
      try {
        storage.setItem(`${SAVE_KEY}.corrupt`, String(raw).slice(0, 200000));
      } catch (error) {
        loadInfo.corrupt = true;
      }
      return newProfile(fleet);
    }
    try {
      const out = migrate(parsed, fleet);
      loadInfo = { migrated: out.migrated, fresh: out.fresh, corrupt: false };
      return out.profile;
    } catch (error) {
      loadInfo = { migrated: false, fresh: true, corrupt: true };
      return newProfile(fleet);
    }
  }

  function save() {
    try {
      profile.level = levelFromXp(profile.xp);
      storage.setItem(SAVE_KEY, JSON.stringify(profile));
      return true;
    } catch (error) {
      return false;
    }
  }

  function changed() {
    emit('change', null);
  }

  function nowDate() {
    return new Date(now() + profile.dayOffset * 86400000);
  }

  function ensureDay() {
    const d = nowDate();
    const key = dayKey(d);
    let rolled = false;
    if (profile.daily.day !== key) {
      profile.daily = { day: key, list: pickDaily(key, profile.seed, { level: profile.level, owned: profile.owned }), allDone: false };
      rolled = true;
    }
    const wk = weekKey(d);
    if (profile.weekly.week !== wk || !profile.weekly.mission) {
      profile.weekly = { week: wk, mission: pickWeekly(wk, profile.seed, { level: profile.level }) };
      rolled = true;
    }
    if (rolled) {
      save();
    }
    return rolled;
  }

  function spec(id) {
    return fleet.find((v) => v.id === id) || FALLBACK_FLEET.find((v) => v.id === id) || null;
  }

  function capacityOf(id) {
    const s = spec(id);
    return s ? Math.max(1, num(s.seats) + num(s.standing)) : 0;
  }

  function routeInfo(routeId) {
    return catalog.get(String(routeId)) || null;
  }

  function isRouteUnlocked(routeId) {
    const info = routeInfo(routeId);
    if (!info) {
      return false;
    }
    return profile.unlockAll || info.unlockLevel <= profile.level;
  }

  function canDrive(vehicleId, routeId) {
    const info = routeInfo(routeId);
    return Boolean(info && profile.owned[vehicleId] && vehicleFits(vehicleId, info) && isRouteUnlocked(routeId));
  }

  function itemLevel(kind, index) {
    const table = kind === 'livery' ? LIVERY_LEVELS : kind === 'interior' ? INTERIOR_LEVELS : DECORATION_LEVELS;
    return index < table.length ? table[index] : table[table.length - 1] + 2 * (index - table.length + 1);
  }

  function itemList(vehicleId, kind) {
    const s = spec(vehicleId);
    if (!s) return [];
    const list = kind === 'livery' ? s.liveries : kind === 'interior' ? s.interiors : s.decorations;
    return Array.isArray(list) ? list : [];
  }

  function itemState(vehicleId, kind, itemId) {
    const list = itemList(vehicleId, kind);
    const index = list.findIndex((x) => x.id === itemId);
    const entry = profile.owned[vehicleId];
    const price = index < 0 ? 0 : customPrice(kind, vehicleId, index);
    const level = index < 0 ? 1 : itemLevel(kind, index);
    let owned = false;
    let equipped = false;
    if (entry) {
      if (kind === 'livery') {
        owned = entry.liveries.includes(itemId) || (index === 0);
        equipped = entry.livery === itemId;
      } else if (kind === 'interior') {
        owned = entry.interiors.includes(itemId) || (index === 0);
        equipped = entry.interior === itemId;
      } else {
        owned = entry.owned.includes(itemId);
        equipped = entry.decorations.includes(itemId);
      }
    }
    const locked = !profile.unlockAll && level > profile.level;
    return { index, price: index === 0 && kind !== 'decoration' ? 0 : price, level, owned, equipped, locked, vehicleOwned: Boolean(entry), affordable: profile.money >= price };
  }

  function grantXp(amount) {
    const before = profile.level;
    profile.xp = Math.max(0, Math.round(profile.xp + Math.max(0, num(amount))));
    const after = levelFromXp(profile.xp);
    const ups = [];
    for (let l = before + 1; l <= after; l++) {
      profile.level = l;
      ups.push(levelUp(l));
    }
    profile.level = after;
    return ups;
  }

  function giftItem(kind) {
    const order = [profile.selected, ...VEHICLE_ORDER.filter((id) => id !== profile.selected)];
    for (const vid of order) {
      const entry = profile.owned[vid];
      if (!entry) continue;
      const list = itemList(vid, kind);
      for (let i = 1; i < list.length; i++) {
        const id = list[i].id;
        const has = kind === 'livery' ? entry.liveries.includes(id) : entry.owned.includes(id);
        if (!has) {
          if (kind === 'livery') entry.liveries.push(id);
          else entry.owned.push(id);
          return { kind, vehicleId: vid, itemId: id };
        }
      }
    }
    return null;
  }

  function levelUp(level) {
    const r = levelReward(level);
    profile.money += r.money;
    profile.stats.earned += r.money;
    const gift = r.gift ? giftItem(r.gift) : null;
    const vehicles = VEHICLE_ORDER.filter((id) => VEHICLE_ECON[id].unlockLevel === level);
    const routes = [];
    for (const info of catalog.values()) {
      if (info.unlockLevel === level) routes.push(info.id);
    }
    const data = { level, money: r.money, gift, vehicles, routes };
    if (levelSink) {
      levelSink.push(data);
    }
    emit('levelup', data);
    for (const id of vehicles) emit('unlock', { kind: 'vehicle', id });
    if (routes.length > 0) emit('unlock', { kind: 'routes', id: routes.length, routes });
    return data;
  }

  function completeMission(m, weekly, out) {
    profile.money += m.money;
    profile.stats.earned += m.money;
    profile.stats.missions += 1;
    const ups = grantXp(m.xp);
    const data = { id: m.id, kind: m.kind, target: m.target, money: m.money, xp: m.xp, weekly: weekly === true, levelUps: ups };
    if (out) out.push(data);
    if (run) run.missions.push(data);
    emit('mission', data);
    if (!weekly && !profile.daily.allDone && profile.daily.list.length > 0 && profile.daily.list.every((x) => x.done)) {
      profile.daily.allDone = true;
      profile.stats.dailyAllDays += 1;
    }
    return data;
  }

  function progressMissions(inc, out) {
    ensureDay();
    const done = applyIncrements(profile.daily.list, inc).map((m) => completeMission(m, false, out));
    if (profile.weekly.mission) {
      for (const m of applyIncrements([profile.weekly.mission], inc)) {
        done.push(completeMission(m, true, out));
      }
    }
    const progressed = [];
    for (const m of profile.daily.list.concat(profile.weekly.mission ? [profile.weekly.mission] : [])) {
      if (m.changed) {
        delete m.changed;
        progressed.push({ id: m.id, kind: m.kind, progress: m.progress, target: m.target });
      }
    }
    return { done, progressed };
  }

  function awardAchievements(out) {
    const fresh = checkAchievements(profile);
    const list = [];
    for (const def of fresh) {
      profile.achievements[def.id] = now();
      profile.money += def.money;
      profile.stats.earned += def.money;
      if (def.xp > 0) grantXp(def.xp);
      const data = { id: def.id, money: def.money, xp: def.xp, icon: def.icon };
      list.push(data);
      emit('achievement', data);
    }
    if (out) out.push(...list);
    if (list.length > 0 && checkAchievements(profile).length > 0) {
      awardAchievements(out);
    }
    return list;
  }

  function track(name, data) {
    if (!run) {
      return;
    }
    const d = data || {};
    const e = econOf(run.vehicleId);
    if (name === 'fare') {
      run.boarded += 1;
      run.fares += num(d.amount, DEFAULT_FARE);
      run.xpPax += XP_RATES.perPax;
    } else if (name === 'stopDone') {
      run.stops += 1;
      if (d.perfect) run.perfect += 1;
      const seg = Math.max(0, run.routeDist - run.credited);
      run.credited = run.routeDist;
      const pay = Math.round((seg / 1000) * e.payKm + e.stopPay + (d.perfect ? e.perfectPay : 0));
      const xp = Math.round((seg / 1000) * XP_RATES.perKm * e.xp + XP_RATES.perStop * e.xp + (d.perfect ? XP_RATES.perPerfect : 0));
      run.paid += pay;
      run.xpEarned += xp;
      d.pay = pay;
      d.xp = xp;
    } else if (name === 'warning') {
      run.warnings += 1;
    } else if (name === 'fine') {
      run.finesCount += 1;
      if (d.reason === 'collision') run.collisions += 1;
    } else if (name === 'tip') {
      run.tips += num(d.amount, TIP_AMD);
    }
    run.live.money = Math.round(run.fares + run.paid + run.tips);
    run.live.xp = Math.round(run.xpEarned + run.xpPax);
    const inc = liveIncrements(name, d);
    if (inc) {
      const res = progressMissions(inc, null);
      for (const p of res.progressed) {
        run.progressed.push(p);
        emit('missionProgress', p);
      }
    }
  }

  function hourFor(slot, world) {
    if (slot === 'auto') {
      const d = new Date(now());
      return d.getHours() + d.getMinutes() / 60;
    }
    const w = world && world.weather;
    const key = slot === 'day' ? 'midday' : slot;
    if (w && typeof w.hoursFor === 'function' && TIME_HOURS[slot] !== undefined) {
      try {
        const h = w.hoursFor(key);
        if (Number.isFinite(h)) {
          return Math.round(h * 4) / 4;
        }
      } catch (error) {
        return TIME_HOURS[slot];
      }
    }
    return TIME_HOURS[slot] !== undefined ? TIME_HOURS[slot] : null;
  }

  function prepare(config, world) {
    const c = Object.assign({}, config && typeof config === 'object' ? config : {});
    const chosen = typeof c.vehicleId === 'string' && VEHICLE_ECON[c.vehicleId] ? c.vehicleId : null;
    const base = startConfig(chosen || profile.selected);
    if (!chosen) {
      c.vehicleId = base.vehicleId;
    }
    if (profile.owned[c.vehicleId]) {
      if (c.livery === undefined) c.livery = base.livery;
      if (c.interior === undefined) c.interior = base.interior;
      if (c.decorations === undefined) c.decorations = base.decorations;
    }
    if (!['short', 'half', 'full'].includes(c.shift)) {
      c.shift = 'full';
    }
    if (typeof c.timeOfDay === 'string' && !Number.isFinite(c.hour)) {
      const h = hourFor(c.timeOfDay, world);
      if (Number.isFinite(h)) {
        c.hour = h;
      }
    }
    if (typeof c.weather !== 'string' || (c.weather !== 'auto' && !WEATHER_KINDS.includes(c.weather))) {
      c.weather = null;
    }
    return c;
  }

  function shiftRoute(route, shift) {
    return trimRoute(route, shift);
  }

  function applyWeather(world, choice) {
    const w = world && world.weather;
    if (!w || !choice) {
      return false;
    }
    try {
      if (choice === 'auto') {
        if (typeof w.setAuto === 'function') w.setAuto(true);
      } else {
        if (typeof w.set === 'function') w.set({ kind: choice, intensity: 1 }, { instant: true });
        if (typeof w.setAuto === 'function') w.setAuto(false);
      }
      return true;
    } catch (error) {
      console.warn('career: weather choice failed', error);
      return false;
    }
  }

  function demandScale(vehicleId) {
    return econOf(vehicleId).demand;
  }

  function sampleWeather(world) {
    const w = world && world.weather;
    if (!w || typeof w.get !== 'function') {
      return 'clear';
    }
    try {
      const g = w.get();
      return g && WEATHER_KINDS.includes(g.kind) ? g.kind : 'clear';
    } catch (error) {
      return 'clear';
    }
  }

  function beginRun(cfg = {}) {
    ensureDay();
    const info = routeInfo(cfg.routeId);
    const vehicleId = VEHICLE_ECON[cfg.vehicleId] ? cfg.vehicleId : profile.selected;
    const plan = cfg.plan || null;
    run = {
      routeId: cfg.routeId,
      ref: info ? info.ref : '',
      vehicleId,
      shift: plan ? plan.shift : cfg.shift || 'full',
      plan,
      info,
      weather: WEATHER_KINDS.includes(cfg.weather) ? cfg.weather : sampleWeather(cfg.world),
      world: cfg.world || null,
      weatherTime: { clear: 0, cloudy: 0, rain: 0, snow: 0, fog: 0 },
      weatherClock: 0,
      hour: num(cfg.hour, 13),
      night: isNightHour(num(cfg.hour, 13)),
      demo: cfg.demo === true,
      firstS: num(cfg.firstS, 0),
      startedAt: now(),
      boarded: 0,
      fares: 0,
      stops: 0,
      perfect: 0,
      warnings: 0,
      finesCount: 0,
      collisions: 0,
      tips: 0,
      routeDist: 0,
      credited: 0,
      paid: 0,
      xpEarned: 0,
      xpPax: 0,
      drive: 0,
      auto: 0,
      seconds: 0,
      missions: [],
      levelUps: [],
      progressed: [],
      live: { money: 0, xp: 0 }
    };
    levelSink = run.levelUps;
    return run;
  }

  function updateRun(dt, st, autopilotOn) {
    if (!run || !st || !(dt > 0)) {
      return;
    }
    run.seconds += dt;
    run.weatherClock += dt;
    if (run.weatherClock >= WEATHER_SAMPLE) {
      const kind = run.world ? sampleWeather(run.world) : run.weather;
      run.weatherTime[kind] = (run.weatherTime[kind] || 0) + run.weatherClock;
      run.weatherClock = 0;
    }
    const d = Number.isFinite(st.routeDistance) ? st.routeDistance : Math.max(0, num(st.progress) - run.firstS);
    if (d > run.routeDist) {
      run.routeDist = Math.min(d, run.plan ? run.plan.distance + 60 : d);
    }
    const v = Math.abs(num(st.speedKmh)) / 3.6;
    run.drive += v * dt;
    if (autopilotOn || run.demo) {
      run.auto += v * dt;
    }
  }

  function finishRun(summary) {
    if (!run) {
      return null;
    }
    const s = summary || {};
    const r = run;
    let wTotal = 0;
    let wBest = '';
    for (const k of WEATHER_KINDS) {
      wTotal += r.weatherTime[k] || 0;
    }
    for (const k of ['rain', 'snow', 'fog']) {
      if (wTotal > 20 && (r.weatherTime[k] || 0) >= wTotal * 0.4 && (!wBest || r.weatherTime[k] > r.weatherTime[wBest])) {
        wBest = k;
      }
    }
    if (wTotal > 20) {
      r.weather = wBest || (r.weatherTime.cloudy > wTotal * 0.5 ? 'cloudy' : 'clear');
    }
    const info = r.info || routeInfo(s.routeId);
    const completed = s.result === 'completed';
    const routeKey = String(r.routeId);
    const rec = profile.routes[routeKey] || { completed: 0, runs: 0, bestStars: 0, bestPay: 0 };
    const firstCompletion = completed && rec.completed === 0;
    const autoShare = r.drive > 1 ? Math.min(1, r.auto / r.drive) : r.demo ? 1 : 0;
    const finesNet = Math.max(0, num(s.fines));
    const reward = computeReward({
      vehicleId: r.vehicleId,
      shift: r.shift,
      result: s.result,
      fare: num(s.fare, DEFAULT_FARE),
      boarded: Math.max(r.boarded, num(s.boarded)),
      routeDistance: Math.max(r.routeDist, num(s.routeDistance)),
      distance: num(s.distance),
      stopsServed: num(s.stopsServed),
      perfectStops: Math.max(r.perfect, num(s.perfectStops)),
      comfort: num(s.comfort, 100),
      punctuality: num(s.punctuality, 100),
      clean: finesNet === 0 && num(s.warnings) === 0 && r.warnings === 0,
      fines: finesNet,
      autoShare,
      weather: r.weather,
      night: r.night,
      trunk: info ? info.trunk : false,
      firstCompletion,
      routeLengthM: info ? info.lengthM : num(s.distance),
      tips: r.tips
    });
    const moneyBefore = profile.money;
    const xpBefore = profile.xp;
    const levelBefore = profile.level;
    profile.money += reward.total;
    profile.stats.earned += reward.total;
    profile.stats.attempts += 1;
    profile.stats.passengers += Math.max(r.boarded, num(s.boarded));
    profile.stats.perfectStops += Math.max(r.perfect, num(s.perfectStops));
    profile.stats.stops += num(s.stopsServed);
    profile.stats.km += Math.round(num(s.distance)) / 1000;
    profile.stats.fines += reward.fines;
    profile.stats.forgiven += num(s.forgiven);
    profile.stats.warnings += num(s.warnings);
    profile.stats.playSeconds += num(s.duration, r.seconds);
    rec.runs += 1;
    if (completed) {
      rec.completed += 1;
      profile.stats.routes += 1;
      if (r.night) profile.stats.nightRoutes += 1;
      if (['rain', 'snow', 'fog'].includes(r.weather) && !profile.stats.weatherKinds.includes(r.weather)) profile.stats.weatherKinds.push(r.weather);
      if (r.vehicleId === 'trolleybus') {
        profile.stats.trolleyRuns += 1;
        if (!profile.stats.trolleyRoutes.includes(routeKey)) profile.stats.trolleyRoutes.push(routeKey);
      }
      if (num(s.punctuality) >= 100) profile.stats.punctual100 += 1;
      if (finesNet === 0 && num(s.warnings) === 0) profile.stats.cleanRoutes += 1;
      if (r.shift === 'full' && finesNet === 0 && num(s.warnings) === 0 && num(s.comfort) >= 90 && num(s.punctuality) >= 90 && num(s.stopsSkipped) === 0) profile.stats.perfectRuns += 1;
      if (num(s.comfort) >= 100 && r.shift === 'full') profile.stats.comfort100 += 1;
      if (info && info.lengthM >= 12000 && r.shift === 'full') profile.stats.longHaul += 1;
      if (r.vehicleId === 'artic18' && info && info.trunk) profile.stats.articTrunk += 1;
    }
    rec.bestStars = Math.max(rec.bestStars, num(s.stars));
    rec.bestPay = Math.max(rec.bestPay, reward.total);
    profile.routes[routeKey] = rec;
    const vEntry = profile.owned[r.vehicleId];
    if (vEntry) {
      vEntry.km += Math.round(num(s.distance)) / 1000;
      vEntry.routes += completed ? 1 : 0;
    }
    levelSink = r.levelUps;
    grantXp(reward.xp);
    const missions = r.missions.slice();
    const inc = routeIncrements({
      completed,
      km: num(s.distance) / 1000,
      money: reward.total,
      skipped: num(s.stopsSkipped),
      collisions: r.collisions,
      vehicleId: r.vehicleId,
      night: r.night,
      weather: r.weather,
      fines: finesNet,
      warnings: Math.max(num(s.warnings), r.warnings),
      punctuality: num(s.punctuality),
      comfort: num(s.comfort),
      firstCompletion
    });
    run = null;
    const tail = [];
    progressMissions(inc, tail);
    missions.push(...tail);
    const achievements = [];
    awardAchievements(achievements);
    levelSink = null;
    const levelUps = r.levelUps.slice();
    const unlocks = [];
    for (const up of levelUps) {
      for (const id of up.vehicles) unlocks.push({ kind: 'vehicle', id });
      for (const id of up.routes) unlocks.push({ kind: 'route', id });
      if (up.gift) unlocks.push({ kind: up.gift.kind, id: up.gift.itemId, vehicleId: up.gift.vehicleId });
    }
    profile.history.push({ at: now(), routeId: r.routeId, ref: r.ref, vehicleId: r.vehicleId, shift: r.shift, result: s.result, total: reward.total, xp: reward.xp, stars: num(s.stars) });
    if (profile.history.length > HISTORY) profile.history.splice(0, profile.history.length - HISTORY);
    profile.level = levelFromXp(profile.xp);
    save();
    changed();
    lastResult = {
      routeId: r.routeId,
      vehicleId: r.vehicleId,
      shift: r.shift,
      completed,
      firstCompletion,
      reward,
      moneyBefore,
      moneyAfter: profile.money,
      xpBefore,
      xpAfter: profile.xp,
      levelBefore,
      levelAfter: profile.level,
      progressBefore: levelProgress(xpBefore),
      progressAfter: levelProgress(profile.xp),
      levelUps,
      unlocks,
      missions,
      achievements,
      next: nextGoal(profile),
      level: profile.level,
      money: profile.money,
      autoShare,
      weather: r.weather,
      night: r.night
    };
    return lastResult;
  }

  function cancelRun() {
    run = null;
    levelSink = null;
  }

  function buyVehicle(id) {
    const e = VEHICLE_ECON[id];
    if (!e) return { ok: false, reason: 'unknown' };
    if (profile.owned[id]) return { ok: false, reason: 'owned' };
    if (!profile.unlockAll && profile.level < e.unlockLevel) return { ok: false, reason: 'level', level: e.unlockLevel };
    if (profile.money < e.price) return { ok: false, reason: 'money', left: e.price - profile.money };
    profile.money -= e.price;
    profile.stats.spent += e.price;
    profile.owned[id] = vehicleEntry(spec(id));
    profile.selected = id;
    const out = [];
    awardAchievements(out);
    save();
    emit('purchase', { kind: 'vehicle', id, price: e.price });
    changed();
    return { ok: true, price: e.price, achievements: out };
  }

  function buyItem(vehicleId, kind, itemId) {
    const st = itemState(vehicleId, kind, itemId);
    if (st.index < 0 || !st.vehicleOwned) return { ok: false, reason: 'unknown' };
    if (st.owned) return { ok: false, reason: 'owned' };
    if (st.locked) return { ok: false, reason: 'level', level: st.level };
    if (profile.money < st.price) return { ok: false, reason: 'money', left: st.price - profile.money };
    const entry = profile.owned[vehicleId];
    profile.money -= st.price;
    profile.stats.spent += st.price;
    profile.stats.customs += 1;
    if (kind === 'livery') entry.liveries.push(itemId);
    else if (kind === 'interior') entry.interiors.push(itemId);
    else entry.owned.push(itemId);
    equip(vehicleId, kind, itemId, true);
    const out = [];
    awardAchievements(out);
    save();
    emit('purchase', { kind, id: itemId, vehicleId, price: st.price });
    changed();
    return { ok: true, price: st.price, achievements: out };
  }

  function equip(vehicleId, kind, itemId, quiet) {
    const st = itemState(vehicleId, kind, itemId);
    if (st.index < 0 || !st.owned) return false;
    const entry = profile.owned[vehicleId];
    if (kind === 'livery') entry.livery = itemId;
    else if (kind === 'interior') entry.interior = itemId;
    else {
      const i = entry.decorations.indexOf(itemId);
      if (i >= 0 && !quiet) entry.decorations.splice(i, 1);
      else if (i < 0) entry.decorations.push(itemId);
    }
    if (!quiet) {
      save();
      changed();
    }
    return true;
  }

  function selectVehicle(id) {
    if (!profile.owned[id]) return false;
    profile.selected = id;
    save();
    changed();
    return true;
  }

  function setPrefs(next) {
    if (!next || typeof next !== 'object') return;
    profile.prefs = Object.assign({}, profile.prefs, next);
    save();
  }

  function startConfig(vehicleId) {
    const id = vehicleId && profile.owned[vehicleId] ? vehicleId : profile.selected;
    const entry = profile.owned[id] || {};
    return { vehicleId: id, livery: entry.livery, interior: entry.interior, decorations: Array.isArray(entry.decorations) ? entry.decorations.slice() : [] };
  }

  function grant(g = {}) {
    const money = Math.round(num(g.money));
    if (money !== 0) {
      profile.money = Math.max(0, profile.money + money);
      if (money > 0) profile.stats.earned += money;
    }
    const ups = num(g.xp) > 0 ? grantXp(g.xp) : [];
    awardAchievements(null);
    save();
    changed();
    return { money: profile.money, xp: profile.xp, level: profile.level, levelUps: ups };
  }

  function setDay(n) {
    profile.dayOffset = Number.isFinite(n) ? Math.round(n) : 0;
    const rolled = ensureDay();
    save();
    changed();
    return { day: profile.daily.day, week: profile.weekly.week, rolled, missions: clone(profile.daily.list) };
  }

  function reset() {
    run = null;
    levelSink = null;
    profile = newProfile(fleet);
    try {
      storage.removeItem(SAVE_KEY);
    } catch (error) {
      profile.created = now();
    }
    ensureDay();
    save();
    changed();
    return snapshot();
  }

  function unlockAll() {
    profile.unlockAll = true;
    if (profile.xp < cumulativeXp(MAX_LEVEL)) {
      profile.xp = cumulativeXp(MAX_LEVEL);
    }
    profile.level = MAX_LEVEL;
    for (const id of VEHICLE_ORDER) {
      if (!profile.owned[id]) profile.owned[id] = vehicleEntry(spec(id));
    }
    profile.money = Math.max(profile.money, 10000000);
    save();
    changed();
    return snapshot();
  }

  function routesFor(vehicleId) {
    const out = [];
    for (const info of catalog.values()) {
      out.push({ info, unlocked: isRouteUnlocked(info.id), fits: vehicleFits(vehicleId, info), completed: profile.routes[String(info.id)] ? profile.routes[String(info.id)].completed : 0 });
    }
    return out;
  }

  function estimate(routeId, route, shift, vehicleId, opts = {}) {
    const info = routeInfo(routeId);
    const plan = shiftPlan(route, shift);
    const rec = profile.routes[String(routeId)];
    return Object.assign(estimateRoute(info, plan, vehicleId || profile.selected, Object.assign({ firstCompletion: !rec || !rec.completed }, opts)), { plan });
  }

  function snapshot() {
    ensureDay();
    const p = clone(profile);
    p.progress = levelProgress(profile.xp);
    p.next = nextGoal(profile);
    p.msToMidnight = msToMidnight(nowDate());
    p.achievementsList = ACHIEVEMENTS.map((def) => Object.assign({ id: def.id, icon: def.icon, money: def.money, xp: def.xp, unlocked: Boolean(profile.achievements[def.id]) }, achievementProgress(profile, def)));
    p.loadInfo = Object.assign({}, loadInfo);
    p.run = run ? { routeId: run.routeId, vehicleId: run.vehicleId, shift: run.shift, boarded: run.boarded, stops: run.stops, perfect: run.perfect, warnings: run.warnings, live: Object.assign({}, run.live), routeDist: Math.round(run.routeDist), autoShare: run.drive > 1 ? run.auto / run.drive : 0 } : null;
    return p;
  }

  function setFleet(list) {
    if (Array.isArray(list) && list.length > 0) {
      fleet = list;
      changed();
    }
  }

  function setRoutes(routes) {
    catalog = buildCatalog(routes || []);
  }

  ensureDay();

  const testApi = {
    get: snapshot,
    reset,
    grant,
    setDay,
    unlockAll,
    on,
    emit,
    buyVehicle,
    buyItem,
    equip,
    selectVehicle,
    last: () => clone(lastResult),
    save: () => save(),
    raw: () => {
      try {
        return storage.getItem(SAVE_KEY);
      } catch (error) {
        return null;
      }
    }
  };

  return {
    on,
    emit,
    get profile() {
      return profile;
    },
    get run() {
      return run;
    },
    get fleet() {
      return fleet;
    },
    get catalog() {
      return catalog;
    },
    get loadInfo() {
      return loadInfo;
    },
    spec,
    capacityOf,
    routeInfo,
    isRouteUnlocked,
    canDrive,
    itemList,
    itemState,
    itemLevel,
    prepare,
    shiftRoute,
    applyWeather,
    demandScale,
    hourFor,
    beginRun,
    updateRun,
    finishRun,
    cancelRun,
    buyVehicle,
    buyItem,
    equip,
    selectVehicle,
    setPrefs,
    startConfig,
    routesFor,
    estimate,
    ensureDay,
    snapshot,
    setFleet,
    setRoutes,
    grant,
    setDay,
    reset,
    unlockAll,
    save,
    lastResult: () => lastResult,
    testApi
  };
}
