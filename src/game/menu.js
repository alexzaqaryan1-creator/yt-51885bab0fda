import { t, getLang, setLang, onLangChange, formatAmd, formatKm, formatNumber, routeEnds, routeMode } from './i18n.js';
import { ensureUiStyles, UI_ICONS } from './hud.js';
import { FARE_AMD } from './transit.js';
import { VEHICLE_ORDER, VEHICLE_ECON, levelProgress, econOf, shiftOptions, shiftPlan, vehicleFits, roundTo } from './economy.js';

const STORAGE_KEY = 'yerevan-transit.menu';
const TABS = ['drive', 'garage', 'missions', 'achievements', 'settings', 'credits'];
const TIMES = ['auto', 'morning', 'day', 'evening', 'night'];
const WEATHERS = ['auto', 'clear', 'cloudy', 'rain', 'snow', 'fog'];
const SHIFT_KEYS = ['short', 'half', 'full'];
const TRAFFIC = ['low', 'normal', 'heavy'];
const QUALITY = ['low', 'medium', 'high'];
const FILTERS = ['available', 'all', 'bus', 'trolleybus'];
const KINDS = ['livery', 'interior', 'decoration'];
const ICON_TABS = ['settings', 'credits'];
const MAP_SIZE = 1600;
const CONFIRM_MS = 3500;
const CONTROLS = [
  [['W', '↑'], 'ctl.throttle'],
  [['S', '↓'], 'ctl.brake'],
  [['A', 'D', '←', '→'], 'ctl.steer'],
  [['Space'], 'ctl.handbrake'],
  [['R', 'N', 'D'], 'ctl.gears'],
  [['O'], 'ctl.doors'],
  [['H'], 'ctl.horn'],
  [['Q', 'E'], 'ctl.indicators'],
  [['F'], 'ctl.hazard'],
  [['L'], 'ctl.lights'],
  [['J'], 'ctl.ac'],
  [['U'], 'ctl.windows'],
  [['I'], 'ctl.wipers'],
  [['1', '2', '3'], 'ctl.answer'],
  [['Shift'], 'ctl.fine'],
  [['C'], 'ctl.camera'],
  [['V'], 'ctl.resetLook'],
  [['K'], 'ctl.autopilot'],
  [['Esc'], 'ctl.pause']
];
const BASE_CREDITS = ['Map data © OpenStreetMap contributors (ODbL)', 'Terrain: AWS Terrain Tiles (Mapzen, SRTM)', 'People: Microsoft Rocketbox Avatar Library (MIT)', 'Asphalt: Poly Haven (CC0)'];
const MODE_COLOR = { bus: '#0a6fd1', minibus: '#f6a96b', trolleybus: '#1f9d5c' };
const ROAD_W = { motorway: 5, trunk: 4.5, primary: 4, secondary: 3.2, tertiary: 2.6, motorway_link: 3, trunk_link: 3, primary_link: 2.6, secondary_link: 2.2, tertiary_link: 2, residential: 1.4, unclassified: 1.4, living_street: 1, service: 0.7 };

const TAB_ICONS = {
  drive: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 0 1 6.9 6h-3.1a4 4 0 0 0-7.6 0H5.1A7 7 0 0 1 12 5zm0 5.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM5.1 13h3.1a4 4 0 0 0 2.8 2.9v3A7 7 0 0 1 5.1 13zm7.9 5.9v-3a4 4 0 0 0 2.8-2.9h3.1a7 7 0 0 1-5.9 5.9z"/></svg>',
  garage: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 1 8v14h4V11h14v11h4V8zM7 13h10v2H7zm0 4h10v2H7zm0 4h10v1H7z"/></svg>',
  missions: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 2h6v2h4v18H5V4h4zm2 2v2h2V4zM8 10v2h2v-2zm4 0v2h4v-2zm-4 4v2h2v-2zm4 0v2h4v-2z"/></svg>',
  achievements: UI_ICONS.trophy,
  settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m13.7 2 .6 2.6 1.6.7 2.3-1.4 2 2-1.4 2.3.7 1.6 2.6.6v2.9l-2.6.6-.7 1.6 1.4 2.3-2 2-2.3-1.4-1.6.7-.6 2.6h-2.9l-.6-2.6-1.6-.7-2.3 1.4-2-2 1.4-2.3-.7-1.6L2 13.4v-2.9l2.6-.6.7-1.6-1.4-2.3 2-2 2.3 1.4 1.6-.7.6-2.6zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/></svg>',
  credits: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2zm0-8h-2V7h2z"/></svg>'
};

const WEATHER_ICONS = {
  auto: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4a8 8 0 0 1 7.7 6H22l-3.5 4-3.5-4h2.6A6 6 0 0 0 6.3 9.4L4.6 8.3A8 8 0 0 1 12 4zM2 14l3.5-4L9 14H6.4a6 6 0 0 0 11.3 1.6l1.7 1.1A8 8 0 0 1 4.3 14z"/></svg>',
  clear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM4.2 5.6l1.4-1.4 2.8 2.8-1.4 1.4zM15.6 17l1.4-1.4 2.8 2.8-1.4 1.4zM4.2 18.4 7 15.6l1.4 1.4-2.8 2.8zM15.6 7 18.4 4.2l1.4 1.4L17 8.4z"/></svg>',
  cloudy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 19a5 5 0 0 1-.6-10A6.5 6.5 0 0 1 18.8 10 4.5 4.5 0 0 1 18 19z"/></svg>',
  rain: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 15a5 5 0 0 1-.6-10A6.5 6.5 0 0 1 18.8 6 4.5 4.5 0 0 1 18 15zM8 17h2l-1.5 5h-2zm5 0h2l-1.5 5h-2zm5 0h2l-1.5 5h-2z"/></svg>',
  snow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 2h2v4.3l2.6-2.6 1.4 1.4-4 4V11h1.9l4-4 1.4 1.4-2.6 2.6H22v2h-4.3l2.6 2.6-1.4 1.4-4-4H13v1.9l4 4-1.4 1.4-2.6-2.6V22h-2v-4.3l-2.6 2.6L7 18.9l4-4V13H9.1l-4 4-1.4-1.4L6.3 13H2v-2h4.3L3.7 8.4 5.1 7l4 4H11V9.1l-4-4 1.4-1.4L11 6.3z"/></svg>',
  fog: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18v2H3zm2 4h14v2H5zm-2 4h18v2H3zm3 4h12v2H6z"/></svg>'
};

const TIME_ICONS = {
  auto: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 3v6l5 3 1-1.6-4-2.4V7z"/></svg>',
  morning: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 24h24v2H4zM16 13a7 7 0 0 1 7 7H9a7 7 0 0 1 7-7zM15 6h2v4h-2zM6.2 10.6l1.4-1.4 2.8 2.8-1.4 1.4zM21.6 12l2.8-2.8 1.4 1.4-2.8 2.8z"/></svg>',
  day: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="6"/><path d="M15 2h2v5h-2zM15 25h2v5h-2zM2 15h5v2H2zM25 15h5v2h-5zM5.4 6.8l1.4-1.4 3.5 3.5-1.4 1.4zM21.7 23.1l1.4-1.4 3.5 3.5-1.4 1.4zM5.4 25.2l3.5-3.5 1.4 1.4-3.5 3.5zM21.7 8.9l3.5-3.5 1.4 1.4-3.5 3.5z"/></svg>',
  evening: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 22h24v2H4zM4 27h24v2H4zM16 12a8 8 0 0 1 8 8H8a8 8 0 0 1 8-8z"/></svg>',
  night: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M20 4a11 11 0 1 0 8 18A12 12 0 0 1 20 4z"/><circle cx="9" cy="7" r="1.3"/><circle cx="5" cy="14" r="1"/></svg>'
};

const ACH_ICONS = {
  flag: UI_ICONS.flag,
  people: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="6" r="3"/><circle cx="16.5" cy="7" r="2.5"/><path d="M2 20v-3a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v3zm13 0v-3a6 6 0 0 0-1.4-3.9A4 4 0 0 1 22 16.5V20z"/></svg>',
  route: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm12 12a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM7 10h8a4 4 0 0 1 0 8h-1v-2h1a2 2 0 0 0 0-4H7a4 4 0 0 1 0-8V6a2 2 0 0 0 0 4z"/></svg>',
  trolley: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 1 4 6 4-6h2l-4 6h3a2 2 0 0 1 2 2v9a2 2 0 0 1-1 1.7V22h-3v-2H9v2H6v-2.3A2 2 0 0 1 5 18V9a2 2 0 0 1 2-2h3L6 1zM7 10v4h10v-4z"/></svg>',
  star: UI_ICONS.star,
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 2a10 10 0 1 0 7 16A11 11 0 0 1 15 2z"/></svg>',
  coin: UI_ICONS.coin,
  target: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/></svg>',
  garage: TAB_ICONS.garage,
  brush: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.7 2.3a1 1 0 0 1 0 1.4L12 12.4 11.6 12 20 2.3a1 1 0 0 1 .7 0zM10.3 13.3l.4.4C10.4 17 8 20 4 20c-1 0-2-.3-2-.3s1.6-1.2 1.9-3.3c.3-2 2.4-3.5 4.4-3.5z"/></svg>',
  map: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zm6 0v14l6 2V7z"/></svg>',
  cloud: WEATHER_ICONS.rain,
  clock: TIME_ICONS.auto,
  badge: UI_ICONS.up,
  calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2h2v2h6V2h2v2h3v18H4V4h3zM6 9v11h12V9zm2 2h3v3H8z"/></svg>',
  road: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 2h2l-1 20H4zm4 0h2l5 20h-6zm-1.5 4h1v3h-1zm0 5h1v3h-1zm0 5h1v3h-1z"/></svg>',
  artic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 7h10v10H1zm12 0h10v10H13zm-2 2h2v6h-2zM2 9v3h8V9zm12 0v3h8V9z"/></svg>',
  cup: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h13v5a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6zm13 1h1a3 3 0 0 1 0 6h-1.3l.2-2h1.1a1 1 0 0 0 0-2H17zM8 2h2v4H8zm4 1h2v3h-2zM3 20h15v2H3z"/></svg>',
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1 3 5v6c0 5.5 3.8 10.7 9 12 5.2-1.3 9-6.5 9-12V5zm-1.5 15L6 11.5l1.4-1.4 3.1 3.1 6.1-6.1L18 8.5z"/></svg>'
};

function el(tag, className, parent, html) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (html !== undefined) {
    node.innerHTML = html;
  }
  if (parent) {
    parent.appendChild(node);
  }
  return node;
}

function setText(node, text) {
  if (node.__v !== text) {
    node.__v = text;
    node.textContent = text;
  }
}

function readSaved() {
  try {
    const raw = globalThis.localStorage ? globalThis.localStorage.getItem(STORAGE_KEY) : null;
    const value = raw ? JSON.parse(raw) : null;
    return value && typeof value === 'object' ? value : {};
  } catch (error) {
    return {};
  }
}

function writeSaved(value) {
  try {
    if (globalThis.localStorage) {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    }
  } catch (error) {
    return false;
  }
  return true;
}

function refNumber(ref) {
  const m = /\d+/.exec(String(ref || ''));
  return m ? Number(m[0]) : 9999;
}

function routeList(routes) {
  const list = Array.isArray(routes) ? routes : routes && Array.isArray(routes.routes) ? routes.routes : [];
  return list.filter((r) => r && Array.isArray(r.path) && r.path.length > 1 && Array.isArray(r.stops) && r.stops.length > 0);
}

function normalise(text) {
  return String(text || '').toLowerCase().replace(/\s+/g, ' ');
}

function colorsOf(item) {
  const c = item && item.colors;
  if (Array.isArray(c)) {
    return { paint: c[0] || '#eef0f2', accent: c[1] || '#1fc0a0', stripe: c[1] || '#1fc0a0', seat: c[0] };
  }
  if (c && typeof c === 'object') {
    return { paint: c.paint || c.seat || '#eef0f2', accent: c.accent || c.pole || '#1fc0a0', stripe: c.stripe || c.accent || '#1fc0a0', seat: c.seat, floor: c.floor, pole: c.pole };
  }
  return { paint: '#eef0f2', accent: '#1fc0a0', stripe: '#1fc0a0' };
}

function safeColor(v, fallback) {
  return typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : fallback;
}

function vehicleSvg(id, colors) {
  const paint = safeColor(colors && colors.paint, '#eef0f2');
  const accent = safeColor(colors && colors.accent, '#1fc0a0');
  const stripe = safeColor(colors && colors.stripe, accent);
  const glass = '#16283c';
  const wheel = (x) => `<circle cx="${x}" cy="84" r="11" fill="#1b1b1f"/><circle cx="${x}" cy="84" r="4.5" fill="#9aa3ad"/>`;
  const door = (x) => `<rect x="${x}" y="30" width="15" height="50" rx="2" fill="${glass}" stroke="${accent}" stroke-width="1.5"/>`;
  if (id === 'minibus') {
    return `<svg class="yt-veh-art" viewBox="0 0 320 100" aria-hidden="true"><path d="M70 22h150q26 0 34 22l8 28v8a6 6 0 0 1-6 6H64a6 6 0 0 1-6-6V34q0-12 12-12z" fill="${paint}"/><path d="M226 28h10q12 0 17 14l4 14h-31z" fill="${glass}"/><rect x="70" y="30" width="150" height="22" rx="3" fill="${glass}"/><rect x="58" y="62" width="206" height="5" fill="${stripe}"/>${door(196)}${wheel(98)}${wheel(222)}</svg>`;
  }
  if (id === 'midibus') {
    return `<svg class="yt-veh-art" viewBox="0 0 320 100" aria-hidden="true"><rect x="36" y="14" width="254" height="70" rx="12" fill="${paint}"/><rect x="40" y="24" width="244" height="28" rx="4" fill="${glass}"/><rect x="36" y="60" width="254" height="6" fill="${stripe}"/>${door(262)}${door(150)}${wheel(84)}${wheel(236)}<rect x="244" y="16" width="34" height="7" rx="2" fill="#111"/></svg>`;
  }
  if (id === 'artic18') {
    return `<svg class="yt-veh-art" viewBox="0 0 320 100" aria-hidden="true"><rect x="4" y="14" width="146" height="70" rx="10" fill="${paint}"/><rect x="164" y="14" width="152" height="70" rx="10" fill="${paint}"/><rect x="148" y="18" width="18" height="64" rx="3" fill="#2b2f36"/><path d="M151 20v60M155 20v60M159 20v60M163 20v60" stroke="#4a515c" stroke-width="1.2"/><rect x="8" y="24" width="138" height="28" rx="4" fill="${glass}"/><rect x="168" y="24" width="144" height="28" rx="4" fill="${glass}"/><rect x="4" y="60" width="312" height="6" fill="${stripe}"/>${door(290)}${door(204)}${door(110)}${door(30)}${wheel(70)}${wheel(232)}${wheel(282)}</svg>`;
  }
  const poles = id === 'trolleybus' ? `<path d="M120 14 30 2M136 14 46 2" stroke="#333" stroke-width="3" stroke-linecap="round"/><rect x="112" y="10" width="34" height="6" rx="2" fill="#555"/>` : '';
  return `<svg class="yt-veh-art" viewBox="0 0 320 100" aria-hidden="true">${poles}<rect x="10" y="14" width="300" height="70" rx="12" fill="${paint}"/><rect x="14" y="24" width="292" height="28" rx="4" fill="${glass}"/><rect x="10" y="60" width="300" height="6" fill="${stripe}"/>${door(282)}${door(170)}${door(44)}${wheel(80)}${wheel(242)}<rect x="262" y="16" width="38" height="7" rx="2" fill="#111"/></svg>`;
}

function formatWait(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(m / 60);
  const mm = m - h * 60;
  return h > 0 ? `${h} ${t('unit.h')} ${mm} ${t('unit.min')}` : `${mm} ${t('unit.min')}`;
}

export function createMenu(root, options = {}) {
  ensureUiStyles();
  const host = root || document.body;
  const career = options.career || null;
  const world = options.world || null;
  const renderer = options.renderer || null;
  let audio = options.audio || null;
  const routes = routeList(options.routes);
  const routeById = new Map(routes.map((r) => [String(r.id), r]));
  const saved = Object.assign({}, readSaved(), options.initial && typeof options.initial === 'object' ? options.initial : {});
  const prefs = career ? career.profile.prefs : {};
  const uid = `yt${Math.floor(Math.random() * 1e6)}`;
  const config = {
    routeId: null,
    vehicleId: career ? career.profile.selected : 'bus12',
    shift: SHIFT_KEYS.includes(prefs.shift) ? prefs.shift : 'short',
    weather: WEATHERS.includes(prefs.weather) ? prefs.weather : 'auto',
    time: TIMES.includes(prefs.time) ? prefs.time : 'day',
    traffic: TRAFFIC.includes(saved.traffic) ? saved.traffic : 'normal',
    quality: QUALITY.includes(saved.quality) ? saved.quality : QUALITY.includes(options.quality) ? options.quality : 'medium'
  };
  const wantRoute = prefs.routeId !== undefined && prefs.routeId !== null ? prefs.routeId : saved.routeId;
  let tab = 'drive';
  let filter = 'available';
  let query = '';
  let disposed = false;
  let dirty = true;
  let garageVehicle = config.vehicleId;
  let garageKind = 'livery';
  let confirmTimer = null;
  let confirmKey = '';
  let countdownTimer = null;
  let showroom = null;
  let showroomState = 'none';
  let showroomActive = false;
  let turntable = true;
  let mapBase = null;
  let mapBounds = null;
  let creditsLoaded = false;
  let resetArmed = false;
  const menuToastTimers = new Set();

  function sfx(name) {
    if (audio && typeof audio.sfx === 'function') {
      try {
        audio.sfx(name);
      } catch (error) {
        audio = audio || null;
      }
    }
  }

  function routeInfo(id) {
    return career ? career.routeInfo(id) : null;
  }

  function specOf(id) {
    if (career) {
      return career.spec(id);
    }
    return { id, nameHy: id, nameEn: id, seats: 0, standing: 0 };
  }

  function vName(id) {
    const s = specOf(id);
    return s ? (getLang() === 'en' ? s.nameEn : s.nameHy) : id;
  }

  function iName(item) {
    return item ? (getLang() === 'en' ? item.nameEn : item.nameHy) : '';
  }

  function owned(id) {
    return Boolean(career && career.profile.owned[id]);
  }

  function unlocked(routeId) {
    return career ? career.isRouteUnlocked(routeId) : true;
  }

  const menu = el('div', 'yt-menu yt-m', host);
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-modal', 'true');
  menu.setAttribute('aria-labelledby', `${uid}-title`);
  menu.hidden = true;
  menu.dataset.tab = tab;
  el('div', 'yt-menu-sky', menu, `<svg class="yt-skyline" viewBox="0 0 1200 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path class="yt-ararat-far" d="M0 220V170l120-10 140-48 70 22 60-26 90 40 120 10 200 2 400-10V220z"/><path class="yt-ararat" d="M520 170 700 48l40 18 30-14 140 92 70 26-90 10H470z"/><path class="yt-ararat-snow" d="M664 73 700 48l40 18 30-14 40 26-26-6-22 12-22-10-18 12-22-8z"/><path class="yt-ararat-small" d="M860 178 930 120l30 14 110 60H840z"/><path class="yt-city" d="M0 220V182h40v-22h30v14h26v-30h24v30h30v-12h40v24h22v-40h28v40h30v-20h36v8h40v-26h22v26h44v-16h30v24h50v-34h26v34h34v-18h40v20h36v-44l20-10 20 10v44h30v-22h44v18h40v-30h26v30h36v-14h40v20h44v-26h30v26h40v-36h22v36h34v-12h40v18h40v-24h30v24h46V220z"/></svg>`);
  const shell = el('div', 'yt-m-shell', menu);

  const head = el('header', 'yt-m-head', shell);
  const brand = el('div', 'yt-m-brand', head);
  el('div', 'yt-logo', brand, '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" class="yt-logo-ring"/><rect x="14" y="18" width="36" height="26" rx="5" class="yt-logo-bus"/><rect x="18" y="22" width="28" height="10" rx="2" class="yt-logo-glass"/><circle cx="22" cy="46" r="4" class="yt-logo-wheel"/><circle cx="42" cy="46" r="4" class="yt-logo-wheel"/><rect x="20" y="36" width="24" height="3" rx="1.5" class="yt-logo-stripe"/></svg>');
  const brandText = el('div', 'yt-m-brand-text', brand);
  const title = el('h1', 'yt-m-title', brandText);
  title.id = `${uid}-title`;
  const subtitle = el('p', 'yt-m-subtitle', brandText);

  const nav = el('nav', 'yt-m-tabs', head);
  nav.setAttribute('role', 'tablist');
  const tabButtons = {};
  const tabBadges = {};
  for (const name of TABS) {
    const b = el('button', 'yt-m-tab', nav);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.id = `${uid}-tab-${name}`;
    b.dataset.tab = name;
    el('i', 'yt-m-tab-icon', b, TAB_ICONS[name]);
    const label = el('span', ICON_TABS.includes(name) ? 'yt-sr' : '', b);
    if (ICON_TABS.includes(name)) {
      b.classList.add('yt-m-tab-icon-only');
    }
    const badge = el('b', 'yt-m-badge', b);
    badge.hidden = true;
    tabButtons[name] = { b, label };
    tabBadges[name] = badge;
  }

  const profile = el('div', 'yt-m-profile', head);
  const pLevel = el('div', 'yt-m-plevel', profile);
  const pRing = el('div', 'yt-m-ring', pLevel, '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" class="yt-m-ring-bg"/><circle cx="20" cy="20" r="17" class="yt-m-ring-fg" pathLength="100"/></svg>');
  const pLevelNum = el('b', 'yt-num', pLevel);
  const pMid = el('div', 'yt-m-pmid', profile);
  const pLevelText = el('span', 'yt-m-plabel', pMid);
  const pBar = el('div', 'yt-xpbar', pMid);
  const pBarFill = el('i', 'yt-xp-fill', pBar);
  const pXp = el('small', 'yt-num', pMid);
  const pMoney = el('div', 'yt-m-pmoney', profile);
  el('i', 'yt-m-coin', pMoney, UI_ICONS.coin);
  const pMoneyVal = el('b', 'yt-num', pMoney);
  const langBtn = el('button', 'yt-btn yt-btn-chip yt-lang', head);
  langBtn.type = 'button';

  const toastBox = el('div', 'yt-m-toasts', menu);
  toastBox.setAttribute('aria-live', 'polite');

  const panes = el('main', 'yt-m-panes', shell);
  const pane = {};
  for (const name of TABS) {
    const p = el('section', `yt-m-pane yt-m-pane-${name}`, panes);
    p.setAttribute('role', 'tabpanel');
    p.setAttribute('aria-labelledby', `${uid}-tab-${name}`);
    p.hidden = name !== tab;
    pane[name] = p;
  }

  const drive = pane.drive;
  const colVehicle = el('div', 'yt-m-card yt-m-col-veh', drive);
  const vehTitle = el('h2', '', colVehicle);
  const vehList = el('div', 'yt-m-vlist', colVehicle);
  vehList.setAttribute('role', 'radiogroup');
  const vehStats = el('div', 'yt-m-vstats', colVehicle);
  const vehMore = el('button', 'yt-m-link', colVehicle);
  vehMore.type = 'button';

  const colRoutes = el('div', 'yt-m-card yt-m-col-routes', drive);
  const routesTitle = el('h2', '', colRoutes);
  const tools = el('div', 'yt-m-rtools', colRoutes);
  const searchLabel = el('label', 'yt-search', tools);
  const searchText = el('span', 'yt-sr', searchLabel);
  const search = el('input', '', searchLabel);
  search.type = 'search';
  search.autocomplete = 'off';
  search.spellcheck = false;
  const filterRow = el('div', 'yt-m-chips', tools);
  filterRow.setAttribute('role', 'radiogroup');
  const filterInputs = FILTERS.map((name) => {
    const label = el('label', 'yt-m-chip', filterRow);
    const input = el('input', '', label);
    input.type = 'radio';
    input.name = `${uid}-filter`;
    input.value = name;
    input.checked = name === filter;
    const span = el('span', '', label);
    input.addEventListener('change', () => {
      if (input.checked) {
        filter = name;
        sfx('ui_click');
        applyFilter();
      }
    });
    return { name, input, span };
  });
  const list = el('div', 'yt-m-rlist', colRoutes);
  list.setAttribute('role', 'radiogroup');
  const empty = el('p', 'yt-empty', colRoutes);
  empty.hidden = true;

  const items = routes.map((route) => {
    const mode = routeMode(route);
    const info = routeInfo(route.id);
    const label = el('label', 'yt-m-route', list);
    label.dataset.mode = mode;
    const input = el('input', '', label);
    input.type = 'radio';
    input.name = `${uid}-route`;
    input.value = String(route.id);
    const ref = el('span', 'yt-ref', label);
    ref.dataset.mode = mode;
    ref.textContent = route.ref;
    const main = el('span', 'yt-m-route-main', label);
    const hy = el('b', '', main);
    const en = el('small', '', main);
    const meta = el('span', 'yt-m-route-meta yt-num', main);
    const side = el('span', 'yt-m-route-side', label);
    const tag = el('span', 'yt-m-tag', side);
    const est = el('span', 'yt-m-est yt-num', side);
    const ends = routeEnds(route);
    const haystack = normalise(`${route.ref} ${ends.from} ${ends.to} ${ends.fromEn} ${ends.toEn} ${route.nameEn || ''}`);
    const item = { route, info, mode, label, input, hy, en, meta, tag, est, ends, haystack };
    input.addEventListener('change', () => {
      if (input.checked) {
        selectRoute(route.id, true);
      }
    });
    label.addEventListener('mouseenter', () => sfx('ui_hover'));
    return item;
  });

  const colTrip = el('div', 'yt-m-card yt-m-col-trip', drive);
  const tripTitle = el('h2', '', colTrip);
  const mapWrap = el('div', 'yt-m-map', colTrip);
  const mapCanvas = el('canvas', '', mapWrap);
  mapCanvas.width = 680;
  mapCanvas.height = 320;
  mapCanvas.setAttribute('role', 'img');
  const mapLegend = el('div', 'yt-m-map-legend', mapWrap);
  const tripHead = el('div', 'yt-m-trip-head', colTrip);
  const tripRef = el('span', 'yt-ref', tripHead);
  const tripMain = el('div', 'yt-m-route-main', tripHead);
  const tripHy = el('b', '', tripMain);
  const tripEn = el('small', '', tripMain);
  const tripFacts = el('div', 'yt-m-facts yt-num', colTrip);

  function seg(name, values, icons) {
    const field = el('fieldset', 'yt-m-seg', colTrip);
    field.dataset.name = name;
    const legend = el('legend', '', field);
    const row = el('div', 'yt-m-seg-row', field);
    const entries = values.map((value) => {
      const label = el('label', 'yt-m-seg-item', row);
      const input = el('input', '', label);
      input.type = 'radio';
      input.name = `${uid}-${name}`;
      input.value = value;
      if (icons && icons[value]) {
        el('i', 'yt-m-seg-icon', label, icons[value]);
      }
      const span = el('span', '', label);
      const small = el('small', 'yt-num', label);
      return { value, input, span, small, label };
    });
    return { field, legend, entries };
  }

  const shiftSeg = seg('shift', SHIFT_KEYS, null);
  const weatherSeg = seg('weather', WEATHERS, WEATHER_ICONS);
  const timeSeg = seg('time', TIMES, TIME_ICONS);
  const estimate = el('div', 'yt-m-estimate', colTrip);
  const estLabel = el('span', 'yt-label', estimate);
  const estValue = el('b', 'yt-num', estimate);
  const estNote = el('small', '', estimate);
  const reason = el('p', 'yt-m-reason', colTrip);
  reason.hidden = true;
  const actions = el('div', 'yt-m-actions', colTrip);
  const startBtn = el('button', 'yt-btn yt-btn-primary yt-start yt-m-start', actions);
  startBtn.type = 'button';
  const secondary = el('div', 'yt-m-secondary', actions);
  const demoBtn = el('button', 'yt-btn yt-btn-ghost yt-m-small', secondary);
  demoBtn.type = 'button';
  const demoLabel = el('span', '', demoBtn);
  const demoHint = el('small', '', demoBtn);
  const exploreBtn = el('button', 'yt-btn yt-btn-ghost yt-m-small', secondary);
  exploreBtn.type = 'button';
  const exploreLabel = el('span', '', exploreBtn);
  const exploreHint = el('small', '', exploreBtn);

  const garage = pane.garage;
  const gStage = el('div', 'yt-m-gstage', garage);
  const gArt = el('div', 'yt-m-gart', gStage);
  const gStageName = el('div', 'yt-m-gname', gStage);
  const gTurn = el('button', 'yt-btn yt-btn-chip yt-m-turn', gStage);
  gTurn.type = 'button';
  const gList = el('div', 'yt-m-card yt-m-glist', garage);
  const gListTitle = el('h2', '', gList);
  const gCards = el('div', 'yt-m-gcards', gList);
  const gPanel = el('div', 'yt-m-card yt-m-gpanel', garage);
  const gTitle = el('h2', '', gPanel);
  const gDesc = el('p', 'yt-m-gdesc', gPanel);
  const gStats = el('div', 'yt-m-vstats', gPanel);
  const gBuyRow = el('div', 'yt-m-gbuy', gPanel);
  const gBuy = el('button', 'yt-btn yt-btn-primary', gBuyRow);
  gBuy.type = 'button';
  const gBuyNote = el('small', 'yt-m-gnote', gBuyRow);
  const gKinds = el('div', 'yt-m-chips yt-m-gkinds', gPanel);
  gKinds.setAttribute('role', 'tablist');
  const kindButtons = KINDS.map((k) => {
    const b = el('button', 'yt-m-chip-btn', gKinds);
    b.type = 'button';
    b.dataset.kind = k;
    b.addEventListener('click', () => {
      garageKind = k;
      sfx('ui_click');
      renderGarage();
    });
    return b;
  });
  const gItems = el('div', 'yt-m-gitems', gPanel);

  const missions = pane.missions;
  const misCard = el('div', 'yt-m-card yt-m-mis', missions);
  const misTitle = el('h2', '', misCard);
  const misTimer = el('p', 'yt-m-timer yt-num', misCard);
  const misList = el('div', 'yt-m-mlist', misCard);
  const misWeeklyTitle = el('h3', '', misCard);
  const misWeekly = el('div', 'yt-m-mlist', misCard);
  const misHint = el('p', 'yt-note', misCard);
  const recentCard = el('div', 'yt-m-card yt-m-recent', missions);
  const recentTitle = el('h2', '', recentCard);
  const recentList = el('ol', 'yt-m-history', recentCard);
  const statsTitle = el('h3', '', recentCard);
  const statsGrid = el('div', 'yt-stat-grid yt-m-pstats', recentCard);

  const achv = pane.achievements;
  const achCard = el('div', 'yt-m-card yt-m-ach', achv);
  const achTitle = el('h2', '', achCard);
  const achCount = el('p', 'yt-m-timer yt-num', achCard);
  const achGrid = el('div', 'yt-m-agrid', achCard);

  const settings = pane.settings;
  const setCard = el('div', 'yt-m-card yt-m-set', settings);
  const setTitle = el('h2', '', setCard);
  function setSeg(name, values) {
    const field = el('fieldset', 'yt-m-seg', setCard);
    const legend = el('legend', '', field);
    const row = el('div', 'yt-m-seg-row', field);
    const entries = values.map((value) => {
      const label = el('label', 'yt-m-seg-item', row);
      const input = el('input', '', label);
      input.type = 'radio';
      input.name = `${uid}-set-${name}`;
      input.value = value;
      const span = el('span', '', label);
      return { value, input, span };
    });
    return { legend, entries };
  }
  const langSeg = setSeg('lang', ['hy', 'en']);
  const trafficSeg = setSeg('traffic', TRAFFIC);
  const qualitySeg = setSeg('quality', QUALITY);
  const savedNote = el('p', 'yt-note', setCard);
  const resetBox = el('div', 'yt-m-reset', setCard);
  const resetBtn = el('button', 'yt-btn yt-btn-ghost yt-m-danger', resetBox);
  resetBtn.type = 'button';
  const resetHint = el('small', '', resetBox);
  const resetConfirm = el('div', 'yt-m-confirm', resetBox);
  resetConfirm.hidden = true;
  const resetQ = el('b', '', resetConfirm);
  const resetYes = el('button', 'yt-btn yt-btn-primary yt-m-danger-solid', resetConfirm);
  resetYes.type = 'button';
  const resetNo = el('button', 'yt-btn yt-btn-ghost', resetConfirm);
  resetNo.type = 'button';
  const ctlCard = el('div', 'yt-m-card yt-m-ctl', settings);
  const ctlTitle = el('h2', '', ctlCard);
  const keys = el('dl', 'yt-keys', ctlCard);
  const keyLabels = CONTROLS.map(([combo, key]) => {
    const dt = el('dt', '', keys);
    for (const k of combo) {
      const kbd = el('kbd', '', dt);
      kbd.textContent = k;
    }
    const dd = el('dd', '', keys);
    return { dd, key };
  });
  const cabMouse = el('p', 'yt-note', ctlCard);
  const gamepad = el('p', 'yt-note', ctlCard);

  const credits = pane.credits;
  const credCard = el('div', 'yt-m-card yt-m-cred', credits);
  const credTitle = el('h2', '', credCard);
  const credBase = el('ul', 'yt-m-credlist', credCard);
  for (const line of BASE_CREDITS) {
    const li = el('li', '', credBase);
    li.textContent = line;
  }
  const credMore = el('div', 'yt-m-credmore', credCard);

  function persist() {
    writeSaved({ routeId: config.routeId, traffic: config.traffic, quality: config.quality, hour: hourNow() });
    if (career) {
      career.setPrefs({ routeId: config.routeId, shift: config.shift, weather: config.weather, time: config.time });
    }
  }

  function hourNow() {
    if (career && typeof career.hourFor === 'function') {
      const h = career.hourFor(config.time, world);
      if (Number.isFinite(h)) {
        return h;
      }
    }
    return 13;
  }

  function currentRoute() {
    return routeById.get(String(config.routeId)) || null;
  }

  function currentItem() {
    return items.find((x) => String(x.route.id) === String(config.routeId)) || null;
  }

  function bestBus() {
    const ownedList = VEHICLE_ORDER.filter((id) => owned(id) && id !== 'trolleybus');
    return ownedList.length ? ownedList[ownedList.length - 1] : 'minibus';
  }

  function fits(vehicleId, item) {
    return item && item.info ? vehicleFits(vehicleId, item.info) : true;
  }

  function selectRoute(id, user) {
    config.routeId = id;
    const item = currentItem();
    if (item && career) {
      if (!fits(config.vehicleId, item)) {
        if (item.info && item.info.needs === 'trolleybus' && owned('trolleybus')) {
          config.vehicleId = 'trolleybus';
        } else if (item.info && item.info.needs !== 'trolleybus' && config.vehicleId === 'trolleybus') {
          config.vehicleId = bestBus();
        }
      }
    }
    if (item) {
      item.input.checked = true;
    }
    if (user) {
      sfx('ui_click');
    }
    persist();
    renderVehicles();
    renderRouteMeta();
    renderTrip();
  }

  function selectVehicle(id, user) {
    if (!owned(id) && career) {
      return;
    }
    config.vehicleId = id;
    if (career) {
      career.selectVehicle(id);
    }
    if (user) {
      sfx('ui_click');
    }
    const item = currentItem();
    if (item && !fits(id, item)) {
      const alt = items.find((x) => fits(id, x) && unlocked(x.route.id));
      if (alt) {
        config.routeId = alt.route.id;
        alt.input.checked = true;
      }
    }
    renderVehicles();
    renderRouteMeta();
    renderTrip();
    applyFilter();
  }

  function statRows(parent, id) {
    parent.innerHTML = '';
    const s = specOf(id);
    if (!s) {
      return;
    }
    const e = econOf(id);
    const rows = [
      ['stat.capacity', (s.seats + s.standing) / 160, `${s.seats + s.standing}`],
      ['stat.speed', s.maxSpeedKmh / 100, `${s.maxSpeedKmh} ${t('unit.kmh')}`],
      ['stat.accel', s.accel / 1.8, `${s.accel.toFixed(1)} ${t('unit.ms2')}`],
      ['stat.handling', Math.max(0.08, 1 - (s.turnRadiusM - 6) / 7.5), `${s.turnRadiusM.toFixed(1)} ${t('unit.m')}`],
      ['stat.cost', (e.energyKm + e.wearKm) / 950, `${formatAmd(e.energyKm + e.wearKm)}/${t('unit.km')}`],
      ['stat.pay', e.payKm / 9500, `${formatAmd(e.payKm)}/${t('unit.km')}`]
    ];
    for (const [key, frac, text] of rows) {
      const row = el('div', `yt-m-stat yt-m-stat-${key.split('.')[1]}`, parent);
      const lab = el('span', '', row);
      lab.textContent = t(key);
      const bar = el('div', 'yt-m-sbar', row);
      const fill = el('i', '', bar);
      fill.style.transform = `scaleX(${Math.max(0.04, Math.min(1, frac)).toFixed(3)})`;
      const val = el('b', 'yt-num', row);
      val.textContent = text;
    }
    const facts = el('p', 'yt-m-vfacts', parent);
    facts.textContent = [t('stat.seats', { s: s.seats, st: s.standing }), t('stat.length', { m: s.lengthM }), t(s.doors === 1 ? 'stat.door1' : 'stat.doors', { n: s.doors }), t(s.electric ? 'stat.electric' : 'stat.diesel')].join(' · ');
  }

  function renderVehicles() {
    vehList.innerHTML = '';
    const ids = career ? VEHICLE_ORDER.filter((id) => owned(id)) : ['bus12'];
    for (const id of ids) {
      const s = specOf(id);
      const entry = career ? career.profile.owned[id] : null;
      const liv = career && entry ? career.itemList(id, 'livery').find((x) => x.id === entry.livery) : null;
      const label = el('label', 'yt-m-vcard', vehList);
      const input = el('input', '', label);
      input.type = 'radio';
      input.name = `${uid}-veh`;
      input.value = id;
      input.checked = id === config.vehicleId;
      const art = el('span', 'yt-m-vart', label, vehicleSvg(id, colorsOf(liv)));
      art.setAttribute('aria-hidden', 'true');
      const txt = el('span', 'yt-m-vtext', label);
      const b = el('b', '', txt);
      b.textContent = vName(id);
      const sm = el('small', 'yt-num', txt);
      sm.textContent = s ? t('veh.capShort', { n: s.seats + s.standing }) : '';
      const item = currentItem();
      if (item && !fits(id, item)) {
        label.classList.add('yt-m-unfit');
      }
      input.addEventListener('change', () => {
        if (input.checked) {
          selectVehicle(id, true);
        }
      });
    }
    statRows(vehStats, config.vehicleId);
    const next = career ? VEHICLE_ORDER.find((id) => !owned(id)) : null;
    vehMore.hidden = !next;
    if (next) {
      setText(vehMore, t('drv.moreVehicles', { name: vName(next) }));
    }
  }

  function shiftFor(route) {
    const opts = shiftOptions(route);
    if (config.shift === 'half' && !opts.half) {
      return opts.full ? 'full' : 'short';
    }
    if (config.shift === 'full' && !opts.full) {
      return 'short';
    }
    return config.shift;
  }

  function estimateFor(item, shift) {
    if (!career) {
      const plan = shiftPlan(item.route, shift);
      return { plan, money: 0, xp: 0, minutes: plan.seconds / 60 };
    }
    return career.estimate(item.route.id, item.route, shift, config.vehicleId, { weather: config.weather, night: config.time === 'night' });
  }

  function routeStatus(item) {
    if (!career) {
      return 'ok';
    }
    if (!unlocked(item.route.id)) {
      return 'locked';
    }
    if (!fits(config.vehicleId, item)) {
      if (item.info && item.info.needs === 'trolleybus') {
        return owned('trolleybus') ? 'switch' : 'needsTrolley';
      }
      return 'switchBus';
    }
    return 'ok';
  }

  function renderRouteMeta() {
    for (const item of items) {
      const len = item.info ? item.info.lengthM : item.route.lengthM;
      const plan = shiftPlan(item.route, 'full');
      setText(item.hy, `${item.ends.from} → ${item.ends.to}`);
      setText(item.en, `${item.ends.fromEn} → ${item.ends.toEn}`);
      setText(item.meta, `${t('menu.km', { km: formatKm(len) })} · ~${Math.round(plan.seconds / 60)} ${t('unit.min')} · ${t('menu.stops', { n: item.route.stops.length })}`);
      const st = routeStatus(item);
      item.label.dataset.status = st;
      item.input.disabled = st === 'locked' || st === 'needsTrolley';
      const done = career && career.profile.routes[String(item.route.id)] ? career.profile.routes[String(item.route.id)].completed > 0 : false;
      let tag = '';
      if (st === 'locked') {
        tag = t('drv.locked', { n: item.info.unlockLevel });
      } else if (st === 'needsTrolley') {
        tag = t('drv.needsTrolley');
      } else if (!done && career) {
        tag = t('drv.new');
      } else if (item.info && item.info.trunk) {
        tag = t('drv.trunk');
      }
      setText(item.tag, tag);
      item.tag.dataset.kind = st === 'locked' || st === 'needsTrolley' ? 'lock' : !done ? 'new' : 'trunk';
      item.tag.hidden = tag === '';
      if (st === 'ok' || st === 'switch' || st === 'switchBus') {
        const est = estimateFor(item, shiftFor(item.route));
        setText(item.est, career ? `≈ ${formatAmd(est.money)}` : '');
      } else {
        setText(item.est, '');
      }
      item.input.setAttribute('aria-label', `${t('menu.route')} ${item.route.ref}: ${item.ends.from} → ${item.ends.to}${tag ? ` (${tag})` : ''}`);
    }
  }

  function sortItems() {
    const level = career ? career.profile.level : 99;
    const sorted = items.slice().sort((a, b) => {
      const la = a.info ? a.info.unlockLevel : 1;
      const lb = b.info ? b.info.unlockLevel : 1;
      const ua = la <= level || (career && career.profile.unlockAll) ? 0 : 1;
      const ub = lb <= level || (career && career.profile.unlockAll) ? 0 : 1;
      if (ua !== ub) return ua - ub;
      if (la !== lb) return la - lb;
      const ta = a.info && a.info.needs === 'trolleybus' ? 1 : 0;
      const tb = b.info && b.info.needs === 'trolleybus' ? 1 : 0;
      if (ta !== tb) return ta - tb;
      const na = refNumber(a.route.ref);
      const nb = refNumber(b.route.ref);
      if (na !== nb) return na - nb;
      return String(a.ends.from).localeCompare(String(b.ends.from));
    });
    for (const item of sorted) {
      list.appendChild(item.label);
    }
  }

  function applyFilter() {
    const q = normalise(query.trim());
    let shown = 0;
    for (const item of items) {
      const st = routeStatus(item);
      let okMode = true;
      if (filter === 'available') {
        okMode = st === 'ok' || st === 'switch' || st === 'switchBus';
      } else if (filter === 'bus') {
        okMode = item.mode !== 'trolleybus';
      } else if (filter === 'trolleybus') {
        okMode = item.mode === 'trolleybus';
      }
      const okText = q === '' || item.haystack.includes(q);
      const show = okMode && okText;
      item.label.hidden = !show;
      if (show) {
        shown++;
      }
    }
    empty.hidden = shown > 0;
  }

  function buildMapBase() {
    if (mapBase !== null) {
      return mapBase;
    }
    mapBase = false;
    const city = world && world.city;
    const roads = city && Array.isArray(city.roads) ? city.roads : [];
    let minX = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxZ = -Infinity;
    for (const r of routes) {
      for (const p of r.path) {
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minZ) minZ = p[1];
        if (p[1] > maxZ) maxZ = p[1];
      }
    }
    if (!Number.isFinite(minX)) {
      return mapBase;
    }
    const pad = 600;
    minX -= pad;
    minZ -= pad;
    maxX += pad;
    maxZ += pad;
    const span = Math.max(maxX - minX, maxZ - minZ);
    mapBounds = { minX, minZ, span, scale: MAP_SIZE / span };
    const canvas = document.createElement('canvas');
    canvas.width = MAP_SIZE;
    canvas.height = MAP_SIZE;
    const g = canvas.getContext('2d');
    g.fillStyle = '#0e1d2f';
    g.fillRect(0, 0, MAP_SIZE, MAP_SIZE);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const k = mapBounds.scale;
    const passes = [['#1c3048', 1.9], ['#2b4766', 1]];
    for (const [color, mul] of passes) {
      g.strokeStyle = color;
      for (const road of roads) {
        const w = ROAD_W[road.cls];
        if (!w || !Array.isArray(road.pts) || road.pts.length < 2) {
          continue;
        }
        g.lineWidth = Math.max(0.6, w * mul * 0.9);
        g.beginPath();
        const pts = road.pts;
        const flat = typeof pts[0] === 'number';
        if (flat) {
          g.moveTo((pts[0] - minX) * k, (pts[1] - minZ) * k);
          for (let i = 2; i < pts.length; i += 2) {
            g.lineTo((pts[i] - minX) * k, (pts[i + 1] - minZ) * k);
          }
        } else {
          g.moveTo((pts[0][0] - minX) * k, (pts[0][1] - minZ) * k);
          for (let i = 1; i < pts.length; i++) {
            g.lineTo((pts[i][0] - minX) * k, (pts[i][1] - minZ) * k);
          }
        }
        g.stroke();
      }
    }
    g.strokeStyle = 'rgba(255,255,255,0.07)';
    g.lineWidth = 2;
    for (const r of routes) {
      g.beginPath();
      g.moveTo((r.path[0][0] - minX) * k, (r.path[0][1] - minZ) * k);
      for (let i = 1; i < r.path.length; i++) {
        g.lineTo((r.path[i][0] - minX) * k, (r.path[i][1] - minZ) * k);
      }
      g.stroke();
    }
    mapBase = canvas;
    return mapBase;
  }

  function drawMap(route, plan) {
    const g = mapCanvas.getContext('2d');
    const W = mapCanvas.width;
    const H = mapCanvas.height;
    g.fillStyle = '#0e1d2f';
    g.fillRect(0, 0, W, H);
    if (!route) {
      return;
    }
    const base = buildMapBase();
    let minX = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxZ = -Infinity;
    for (const p of route.path) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minZ) minZ = p[1];
      if (p[1] > maxZ) maxZ = p[1];
    }
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    let w = (maxX - minX) * 1.18 + 300;
    let h = (maxZ - minZ) * 1.18 + 300;
    if (w / h > W / H) {
      h = w * H / W;
    } else {
      w = h * W / H;
    }
    const x0 = cx - w / 2;
    const z0 = cz - h / 2;
    const k = W / w;
    if (base && mapBounds) {
      const s = mapBounds.scale;
      g.drawImage(base, (x0 - mapBounds.minX) * s, (z0 - mapBounds.minZ) * s, w * s, h * s, 0, 0, W, H);
    }
    const color = MODE_COLOR[routeMode(route)] || '#0a6fd1';
    const sx = (p) => (p[0] - x0) * k;
    const sz = (p) => (p[1] - z0) * k;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(sx(route.path[0]), sz(route.path[0]));
    for (let i = 1; i < route.path.length; i++) g.lineTo(sx(route.path[i]), sz(route.path[i]));
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 5;
    g.stroke();
    const stops = route.stops.filter((s) => Number.isFinite(s.s)).slice().sort((a, b) => a.s - b.s);
    const endS = plan ? plan.endS : Infinity;
    g.strokeStyle = color;
    g.lineWidth = 5.5;
    g.beginPath();
    let acc = 0;
    g.moveTo(sx(route.path[0]), sz(route.path[0]));
    for (let i = 1; i < route.path.length; i++) {
      const a = route.path[i - 1];
      const b = route.path[i];
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (acc + segLen > endS + 20) {
        const f = Math.max(0, (endS + 20 - acc) / Math.max(1e-6, segLen));
        g.lineTo((a[0] + (b[0] - a[0]) * f - x0) * k, (a[1] + (b[1] - a[1]) * f - z0) * k);
        break;
      }
      g.lineTo(sx(b), sz(b));
      acc += segLen;
    }
    g.stroke();
    stops.forEach((st, i) => {
      const inShift = st.s <= endS + 1;
      g.beginPath();
      g.arc((st.x - x0) * k, (st.z - z0) * k, i === 0 ? 6 : 3.6, 0, Math.PI * 2);
      g.fillStyle = inShift ? '#ffffff' : 'rgba(255,255,255,0.35)';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = inShift ? color : 'rgba(0,0,0,0.3)';
      g.stroke();
    });
    const lastIn = stops.filter((st) => st.s <= endS + 1).pop();
    if (lastIn) {
      const lx = (lastIn.x - x0) * k;
      const lz = (lastIn.z - z0) * k;
      g.fillStyle = '#ffb347';
      g.beginPath();
      g.moveTo(lx, lz - 4);
      g.lineTo(lx, lz - 22);
      g.lineTo(lx + 14, lz - 17);
      g.lineTo(lx, lz - 12);
      g.fill();
      g.fillRect(lx - 1, lz - 22, 2, 20);
    }
  }

  function renderTrip() {
    const route = currentRoute();
    const item = currentItem();
    if (!route || !item) {
      startBtn.disabled = true;
      demoBtn.disabled = true;
      drawMap(null);
      return;
    }
    setText(tripRef, String(route.ref));
    tripRef.dataset.mode = item.mode;
    setText(tripHy, `${item.ends.from} → ${item.ends.to}`);
    setText(tripEn, `${item.ends.fromEn} → ${item.ends.toEn}`);
    const opts = shiftOptions(route);
    const shift = shiftFor(route);
    for (const e of shiftSeg.entries) {
      const ok = opts[e.value] === true;
      e.input.disabled = !ok;
      e.label.classList.toggle('yt-off', !ok);
      e.input.checked = e.value === shift;
      const p = shiftPlan(route, e.value);
      setText(e.small, ok ? t('drv.shiftMeta', { n: p.stops, m: Math.max(1, Math.round(p.seconds / 60)) }) : '—');
    }
    for (const e of weatherSeg.entries) {
      e.input.checked = e.value === config.weather;
    }
    for (const e of timeSeg.entries) {
      e.input.checked = e.value === config.time;
    }
    const est = estimateFor(item, shift);
    drawMap(route, est.plan);
    setText(mapLegend, `${t('shift.' + est.plan.shift)} · ${t('drv.shiftMeta', { n: est.plan.stops, m: Math.max(1, Math.round(est.plan.seconds / 60)) })}`);
    mapCanvas.setAttribute('aria-label', `${t('menu.route')} ${route.ref}`);
    const info = item.info;
    const facts = [
      `${formatKm(est.plan.distance)} ${t('unit.km')}`,
      `~${Math.round(est.plan.seconds / 60)} ${t('unit.min')}`,
      t('menu.stops', { n: est.plan.stops }),
      info ? t(info.needs === 'trolleybus' ? 'drv.class.trolleybus' : 'drv.class.bus') : '',
      t('menu.fare', { fare: formatAmd(FARE_AMD) })
    ].filter(Boolean);
    setText(tripFacts, facts.join(' · '));
    const st = routeStatus(item);
    let why = '';
    if (st === 'locked') {
      why = t('drv.lockedLong', { n: info.unlockLevel });
    } else if (st === 'needsTrolley') {
      why = t('drv.needsTrolleyLong');
    } else if (st === 'switchBus') {
      why = t('drv.trolleyOnly');
    }
    reason.hidden = why === '';
    setText(reason, why);
    const can = st === 'ok';
    startBtn.disabled = !can;
    demoBtn.disabled = !can;
    if (career && can) {
      const rec = career.profile.routes[String(route.id)];
      const first = !rec || !rec.completed;
      setText(estValue, `≈ ${formatAmd(est.money)} · ${formatNumber(est.xp)} XP`);
      const notes = [];
      if (first) notes.push(t('drv.firstBonus'));
      if (info && info.trunk && config.vehicleId === 'artic18') notes.push(t('drv.trunkHint'));
      if (config.weather === 'rain' || config.weather === 'snow' || config.weather === 'fog') notes.push(t('drv.weatherBonus'));
      if (config.time === 'night') notes.push(t('drv.nightBonus'));
      setText(estNote, notes.join(' · '));
      estimate.hidden = false;
    } else {
      estimate.hidden = !career;
      setText(estValue, '—');
      setText(estNote, '');
    }
  }

  function renderProfile() {
    if (!career) {
      profile.hidden = true;
      return;
    }
    const p = career.profile;
    const lp = levelProgress(p.xp);
    setText(pLevelNum, String(lp.level));
    setText(pLevelText, t('prof.level', { n: lp.level }));
    pBarFill.style.transform = `scaleX(${lp.frac.toFixed(3)})`;
    const ring = pRing.querySelector('.yt-m-ring-fg');
    if (ring) {
      ring.setAttribute('stroke-dasharray', `${(lp.frac * 100).toFixed(1)} 100`);
    }
    setText(pXp, lp.max ? t('hud.maxLevel') : `${formatNumber(lp.into)} / ${formatNumber(lp.next - lp.base)} XP`);
    setText(pMoneyVal, formatAmd(p.money));
    const doneCount = p.daily && Array.isArray(p.daily.list) ? p.daily.list.filter((m) => m.done).length : 0;
    const total = p.daily && Array.isArray(p.daily.list) ? p.daily.list.length : 0;
    tabBadges.missions.hidden = total === 0 || doneCount === total;
    setText(tabBadges.missions, `${doneCount}/${total}`);
    const canBuy = VEHICLE_ORDER.some((id) => !owned(id) && VEHICLE_ECON[id].unlockLevel <= p.level && VEHICLE_ECON[id].price <= p.money);
    tabBadges.garage.hidden = !canBuy;
    setText(tabBadges.garage, '!');
  }

  function vehicleStatus(id) {
    const e = VEHICLE_ECON[id];
    const p = career.profile;
    if (owned(id)) return 'owned';
    if (!p.unlockAll && p.level < e.unlockLevel) return 'locked';
    if (p.money < e.price) return 'money';
    return 'buy';
  }

  function garageEntry(id) {
    return career ? career.profile.owned[id] : null;
  }

  function previewItems(id) {
    const entry = garageEntry(id);
    const liv = career ? career.itemList(id, 'livery') : [];
    const ints = career ? career.itemList(id, 'interior') : [];
    return {
      livery: entry ? entry.livery : liv[0] ? liv[0].id : undefined,
      interior: entry ? entry.interior : ints[0] ? ints[0].id : undefined,
      decorations: entry ? entry.decorations.slice() : []
    };
  }

  function updateStage(preview) {
    const id = garageVehicle;
    const look = Object.assign(previewItems(id), preview || {});
    const liv = career ? career.itemList(id, 'livery').find((x) => x.id === look.livery) : null;
    gArt.innerHTML = vehicleSvg(id, colorsOf(liv));
    setText(gStageName, vName(id));
    if (showroom && showroomActive && typeof showroom.show === 'function') {
      try {
        showroom.show(id, look);
      } catch (error) {
        console.warn('showroom.show failed', error);
      }
    }
  }

  function renderGarage() {
    if (!career) {
      return;
    }
    gCards.innerHTML = '';
    for (const id of VEHICLE_ORDER) {
      const st = vehicleStatus(id);
      const e = VEHICLE_ECON[id];
      const card = el('button', `yt-m-gcard yt-m-g-${st}${id === garageVehicle ? ' yt-on' : ''}`, gCards);
      card.type = 'button';
      const art = el('span', 'yt-m-vart', card, vehicleSvg(id, colorsOf(career.itemList(id, 'livery').find((x) => x.id === previewItems(id).livery))));
      art.setAttribute('aria-hidden', 'true');
      const txt = el('span', 'yt-m-vtext', card);
      const b = el('b', '', txt);
      b.textContent = vName(id);
      const sm = el('small', 'yt-num', txt);
      sm.textContent = st === 'owned' ? (career.profile.selected === id ? t('gar.selected') : t('gar.owned')) : st === 'locked' ? t('drv.locked', { n: e.unlockLevel }) : formatAmd(e.price);
      card.addEventListener('click', () => {
        garageVehicle = id;
        sfx('ui_click');
        renderGarage();
      });
      card.addEventListener('mouseenter', () => sfx('ui_hover'));
    }
    const id = garageVehicle;
    const st = vehicleStatus(id);
    const e = VEHICLE_ECON[id];
    setText(gTitle, vName(id));
    setText(gDesc, t(`gar.desc.${id}`));
    statRows(gStats, id);
    gBuy.disabled = false;
    gBuy.classList.toggle('yt-m-confirming', confirmKey === `veh:${id}`);
    if (st === 'owned') {
      const sel = career.profile.selected === id;
      setText(gBuy, sel ? t('gar.selected') : t('gar.select'));
      gBuy.disabled = sel;
      setText(gBuyNote, t('gar.km', { km: formatNumber(Math.round(garageEntry(id).km)) }));
    } else if (st === 'locked') {
      setText(gBuy, t('gar.lockedLevel', { n: e.unlockLevel }));
      gBuy.disabled = true;
      setText(gBuyNote, t('gar.price', { price: formatAmd(e.price) }));
    } else if (st === 'money') {
      setText(gBuy, t('gar.buy', { price: formatAmd(e.price) }));
      gBuy.disabled = true;
      setText(gBuyNote, t('gar.needMoney', { left: formatAmd(e.price - career.profile.money) }));
    } else {
      setText(gBuy, confirmKey === `veh:${id}` ? t('gar.confirm', { price: formatAmd(e.price) }) : t('gar.buy', { price: formatAmd(e.price) }));
      setText(gBuyNote, t('gar.after', { left: formatAmd(career.profile.money - e.price) }));
    }
    for (const b of kindButtons) {
      b.classList.toggle('yt-on', b.dataset.kind === garageKind);
      b.setAttribute('aria-selected', b.dataset.kind === garageKind ? 'true' : 'false');
      setText(b, t(`gar.${b.dataset.kind}`));
    }
    gItems.innerHTML = '';
    const itemsList = career.itemList(id, garageKind);
    for (const it of itemsList) {
      const s = career.itemState(id, garageKind, it.id);
      const cls = s.equipped ? 'yt-equipped' : s.owned ? 'yt-owned' : s.locked ? 'yt-locked' : '';
      const card = el('button', `yt-m-gitem ${cls}`, gItems);
      card.type = 'button';
      const c = colorsOf(it);
      const sw = el('span', 'yt-m-swatch', card);
      if (garageKind === 'decoration') {
        sw.innerHTML = UI_ICONS.star;
        sw.style.background = '#26364b';
      } else {
        sw.style.background = `linear-gradient(135deg, ${safeColor(c.paint, '#eee')} 0 55%, ${safeColor(c.accent, '#1fc0a0')} 55% 100%)`;
      }
      const tx = el('span', 'yt-m-gitem-text', card);
      const nb = el('b', '', tx);
      nb.textContent = iName(it);
      const sm = el('small', 'yt-num', tx);
      const key = `${garageKind}:${id}:${it.id}`;
      if (!s.vehicleOwned) {
        sm.textContent = s.price > 0 ? formatAmd(s.price) : t('gar.free');
      } else if (s.equipped) {
        sm.textContent = garageKind === 'decoration' ? t('gar.remove') : t('gar.equipped');
      } else if (s.owned) {
        sm.textContent = t('gar.equip');
      } else if (s.locked) {
        sm.textContent = t('drv.locked', { n: s.level });
      } else if (confirmKey === key) {
        sm.textContent = t('gar.confirmShort', { price: formatAmd(s.price) });
        card.classList.add('yt-m-confirming');
      } else {
        sm.textContent = formatAmd(s.price);
        if (!s.affordable) {
          card.classList.add('yt-poor');
        }
      }
      card.addEventListener('mouseenter', () => {
        const look = {};
        if (garageKind === 'livery') look.livery = it.id;
        if (garageKind === 'interior') look.interior = it.id;
        if (garageKind === 'decoration') {
          const cur = previewItems(id).decorations;
          look.decorations = cur.includes(it.id) ? cur : cur.concat(it.id);
        }
        updateStage(look);
      });
      card.addEventListener('mouseleave', () => updateStage());
      card.addEventListener('click', () => onItem(id, it, s, key));
    }
    updateStage();
    renderProfile();
  }

  function armConfirm(key) {
    confirmKey = key;
    if (confirmTimer !== null) {
      clearTimeout(confirmTimer);
    }
    confirmTimer = setTimeout(() => {
      confirmTimer = null;
      confirmKey = '';
      if (tab === 'garage') {
        renderGarage();
      }
    }, CONFIRM_MS);
  }

  function onItem(id, it, s, key) {
    if (!s.vehicleOwned) {
      menuToast(t('gar.buyFirst'), 'warn');
      sfx('warning');
      return;
    }
    if (s.owned) {
      career.equip(id, garageKind, it.id);
      sfx('ui_click');
      renderGarage();
      return;
    }
    if (s.locked) {
      menuToast(t('drv.lockedLong', { n: s.level }), 'warn');
      sfx('warning');
      return;
    }
    if (!s.affordable) {
      menuToast(t('gar.needMoney', { left: formatAmd(s.price - career.profile.money) }), 'warn');
      sfx('warning');
      return;
    }
    if (confirmKey !== key) {
      armConfirm(key);
      sfx('ui_click');
      renderGarage();
      return;
    }
    confirmKey = '';
    const res = career.buyItem(id, garageKind, it.id);
    if (res.ok) {
      sfx('purchase');
      menuToast(t('gar.bought', { name: iName(it) }), 'good');
      for (const a of res.achievements || []) {
        menuToast(t('toast.achievement', { name: t(`ach.${a.id}`) }), 'good');
      }
    }
    renderGarage();
  }

  function onBuyVehicle() {
    const id = garageVehicle;
    const st = vehicleStatus(id);
    if (st === 'owned') {
      career.selectVehicle(id);
      config.vehicleId = id;
      sfx('ui_click');
      renderGarage();
      renderVehicles();
      renderTrip();
      return;
    }
    if (st !== 'buy') {
      return;
    }
    const key = `veh:${id}`;
    if (confirmKey !== key) {
      armConfirm(key);
      sfx('ui_click');
      renderGarage();
      return;
    }
    confirmKey = '';
    const res = career.buyVehicle(id);
    if (res.ok) {
      sfx('purchase');
      config.vehicleId = id;
      menuToast(t('gar.boughtVehicle', { name: vName(id) }), 'good');
      for (const a of res.achievements || []) {
        menuToast(t('toast.achievement', { name: t(`ach.${a.id}`) }), 'good');
      }
      gStage.classList.remove('yt-m-celebrate');
      void gStage.offsetWidth;
      gStage.classList.add('yt-m-celebrate');
    }
    renderGarage();
    renderVehicles();
    renderRouteMeta();
    applyFilter();
    renderTrip();
  }

  function missionText(m) {
    return t(`mission.${m.kind}`, { n: m.kind === 'earn' ? formatAmd(m.target) : formatNumber(m.target) });
  }

  function missionCard(parent, m) {
    const card = el('div', `yt-m-mcard${m.done ? ' yt-done' : ''}`, parent);
    el('i', 'yt-m-micon', card, m.done ? UI_ICONS.star : UI_ICONS.flag);
    const body = el('div', 'yt-m-mbody', card);
    const b = el('b', '', body);
    b.textContent = missionText(m);
    const bar = el('div', 'yt-bar', body);
    const fill = el('i', '', bar);
    fill.style.transform = `scaleX(${Math.min(1, m.progress / Math.max(1, m.target)).toFixed(3)})`;
    const meta = el('small', 'yt-num', body);
    const prog = m.kind === 'earn' ? `${formatAmd(m.progress)} / ${formatAmd(m.target)}` : `${formatNumber(Math.floor(m.progress * 10) / 10)} / ${formatNumber(m.target)}`;
    meta.textContent = `${m.done ? t('mis.done') : prog} · ${t('mis.reward', { money: formatAmd(m.money), xp: formatNumber(m.xp) })}`;
  }

  function renderMissions() {
    if (!career) {
      return;
    }
    career.ensureDay();
    const p = career.profile;
    misList.innerHTML = '';
    for (const m of p.daily.list) {
      missionCard(misList, m);
    }
    misWeekly.innerHTML = '';
    if (p.weekly.mission) {
      missionCard(misWeekly, p.weekly.mission);
    }
    const snap = career.snapshot();
    setText(misTimer, p.daily.list.every((m) => m.done) ? t('mis.allDone') : t('mis.refresh', { t: formatWait(snap.msToMidnight) }));
    recentList.innerHTML = '';
    const hist = p.history.slice().reverse();
    if (hist.length === 0) {
      const li = el('li', 'yt-note', recentList);
      li.textContent = t('mis.noHistory');
    }
    for (const h of hist.slice(0, 8)) {
      const li = el('li', '', recentList);
      const ref = el('span', 'yt-ref', li);
      ref.textContent = h.ref || '?';
      const r = routeById.get(String(h.routeId));
      ref.dataset.mode = r ? routeMode(r) : 'bus';
      const txt = el('span', 'yt-m-htext', li);
      txt.textContent = `${vName(h.vehicleId)} · ${t(`shift.${h.shift}`)}${h.result === 'completed' ? '' : ` · ${t('sum.failed')}`}`;
      const v = el('b', 'yt-num', li);
      v.textContent = `+${formatAmd(h.total)}`;
    }
    statsGrid.innerHTML = '';
    const s = p.stats;
    const cell = (label, value) => {
      const c = el('div', 'yt-stat', statsGrid);
      const vb = el('b', 'yt-num', c);
      vb.textContent = value;
      const l = el('span', '', c);
      l.textContent = label;
    };
    cell(t('pst.routes'), formatNumber(s.routes));
    cell(t('pst.passengers'), formatNumber(s.passengers));
    cell(t('pst.perfect'), formatNumber(s.perfectStops));
    cell(t('pst.km'), `${formatKm(s.km * 1000)} ${t('unit.km')}`);
    cell(t('pst.earned'), formatAmd(s.earned));
    cell(t('pst.discovered'), formatNumber(Object.values(p.routes).filter((r) => r.completed > 0).length));
  }

  function renderAchievements() {
    if (!career) {
      return;
    }
    const snap = career.snapshot();
    achGrid.innerHTML = '';
    let got = 0;
    for (const a of snap.achievementsList) {
      if (a.unlocked) got++;
      const card = el('div', `yt-m-acard${a.unlocked ? ' yt-done' : ''}`, achGrid);
      el('i', 'yt-m-aicon', card, ACH_ICONS[a.icon] || UI_ICONS.trophy);
      const body = el('div', 'yt-m-abody', card);
      const b = el('b', '', body);
      b.textContent = t(`ach.${a.id}`);
      const d = el('small', '', body);
      d.textContent = t(`ach.${a.id}.d`);
      const bar = el('div', 'yt-bar', body);
      const fill = el('i', '', bar);
      fill.style.transform = `scaleX(${a.frac.toFixed(3)})`;
      const meta = el('small', 'yt-num yt-m-ameta', body);
      meta.textContent = a.unlocked ? t('achv.unlocked') : `${formatNumber(a.id === 'millionaire' ? Math.floor(a.value) : a.value)} / ${formatNumber(a.target)} · +${formatAmd(a.money)}`;
    }
    setText(achCount, t('achv.count', { a: got, b: snap.achievementsList.length }));
  }

  function renderSettings() {
    for (const e of langSeg.entries) e.input.checked = e.value === getLang();
    for (const e of trafficSeg.entries) e.input.checked = e.value === config.traffic;
    for (const e of qualitySeg.entries) e.input.checked = e.value === config.quality;
    resetConfirm.hidden = !resetArmed;
    resetBtn.hidden = resetArmed;
  }

  function loadCredits() {
    if (creditsLoaded) {
      return;
    }
    creditsLoaded = true;
    setText(credMore, t('cred.loading'));
    const url = new URL('../../assets/CREDITS.md', import.meta.url).href;
    fetch(url).then((r) => (r.ok ? r.text() : '')).then((text) => {
      credMore.textContent = '';
      let ul = null;
      for (const raw of String(text).split('\n')) {
        const lineText = raw.trim();
        if (!lineText) continue;
        if (lineText.startsWith('#')) {
          const h = el('h3', '', credMore);
          h.textContent = lineText.replace(/^#+\s*/, '');
          ul = null;
        } else {
          if (!ul) ul = el('ul', 'yt-m-credlist', credMore);
          const li = el('li', '', ul);
          li.textContent = lineText.replace(/^[-*]\s*/, '').replace(/`/g, '');
        }
      }
    }, () => {
      credMore.textContent = '';
    });
  }

  function menuToast(text, kind) {
    const node = el('div', `yt-m-toast yt-m-toast-${kind || 'info'}`, toastBox);
    node.textContent = text;
    while (toastBox.children.length > 3) {
      toastBox.removeChild(toastBox.firstChild);
    }
    const id = setTimeout(() => {
      menuToastTimers.delete(id);
      node.classList.add('yt-out');
      const id2 = setTimeout(() => {
        menuToastTimers.delete(id2);
        if (node.parentNode) node.parentNode.removeChild(node);
      }, 350);
      menuToastTimers.add(id2);
    }, 3200);
    menuToastTimers.add(id);
  }

  async function ensureShowroom() {
    if (showroomState !== 'none') {
      return showroom;
    }
    showroomState = 'loading';
    try {
      const mod = await import('./showroom.js');
      if (mod && typeof mod.createShowroom === 'function' && world && renderer) {
        showroom = mod.createShowroom(world, renderer);
        showroomState = 'ready';
      } else {
        showroomState = 'missing';
      }
    } catch (error) {
      showroomState = 'missing';
      showroom = null;
    }
    return showroom;
  }

  function enterShowroom() {
    ensureShowroom().then((sr) => {
      if (!sr || tab !== 'garage' || menu.hidden || disposed) {
        return;
      }
      try {
        if (typeof sr.enter === 'function') sr.enter();
        if (typeof sr.setTurntable === 'function') sr.setTurntable(turntable);
        showroomActive = true;
        menu.classList.add('yt-m-3d');
        updateStage();
      } catch (error) {
        console.warn('showroom failed', error);
        showroomActive = false;
        menu.classList.remove('yt-m-3d');
      }
    });
  }

  function exitShowroom() {
    if (showroom && showroomActive && typeof showroom.exit === 'function') {
      try {
        showroom.exit();
      } catch (error) {
        console.warn('showroom exit failed', error);
      }
    }
    showroomActive = false;
    menu.classList.remove('yt-m-3d');
  }

  function setTab(name, user) {
    if (!TABS.includes(name)) {
      return;
    }
    const prev = tab;
    tab = name;
    menu.dataset.tab = name;
    for (const n of TABS) {
      const on = n === name;
      tabButtons[n].b.classList.toggle('yt-on', on);
      tabButtons[n].b.setAttribute('aria-selected', on ? 'true' : 'false');
      tabButtons[n].b.tabIndex = on ? 0 : -1;
      pane[n].hidden = !on;
    }
    if (user && prev !== name) {
      sfx('ui_click');
    }
    if (name === 'garage') {
      garageVehicle = garageVehicle || config.vehicleId;
      renderGarage();
      enterShowroom();
    } else if (prev === 'garage') {
      exitShowroom();
    }
    if (name === 'missions') renderMissions();
    if (name === 'achievements') renderAchievements();
    if (name === 'settings') renderSettings();
    if (name === 'credits') loadCredits();
    if (name === 'drive') {
      renderVehicles();
      renderRouteMeta();
      renderTrip();
    }
    syncCountdown();
  }

  function syncCountdown() {
    const want = !menu.hidden && tab === 'missions';
    if (want && countdownTimer === null) {
      countdownTimer = setInterval(() => {
        if (career && tab === 'missions' && !menu.hidden) {
          const rolled = career.ensureDay();
          if (rolled) renderMissions();
          else setText(misTimer, career.profile.daily.list.every((m) => m.done) ? t('mis.allDone') : t('mis.refresh', { t: formatWait(career.snapshot().msToMidnight) }));
        }
      }, 30000);
    } else if (!want && countdownTimer !== null) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }

  function refreshAll() {
    dirty = false;
    if (career) {
      config.vehicleId = owned(config.vehicleId) ? config.vehicleId : career.profile.selected;
    }
    renderProfile();
    sortItems();
    renderVehicles();
    renderRouteMeta();
    applyFilter();
    renderTrip();
    if (tab === 'garage') renderGarage();
    if (tab === 'missions') renderMissions();
    if (tab === 'achievements') renderAchievements();
    if (tab === 'settings') renderSettings();
  }

  function relabel() {
    menu.setAttribute('lang', getLang());
    setText(title, t('app.title'));
    setText(subtitle, t('app.subtitle'));
    setText(langBtn, t('lang.switch'));
    langBtn.setAttribute('aria-label', `${t('lang.label')}: ${t('lang.switch')}`);
    for (const n of TABS) {
      setText(tabButtons[n].label, t(`tab.${n}`));
      tabButtons[n].b.title = ICON_TABS.includes(n) ? t(`tab.${n}`) : '';
    }
    setText(vehTitle, t('drv.vehicle'));
    setText(routesTitle, t('menu.routes'));
    setText(searchText, t('menu.searchLabel'));
    search.placeholder = t('menu.search');
    for (const f of filterInputs) {
      setText(f.span, f.name === 'all' ? t('menu.filterAll') : f.name === 'available' ? t('drv.filterAvail') : t(`mode.${f.name}`));
    }
    setText(empty, t('menu.noRoutes'));
    setText(tripTitle, t('drv.trip'));
    shiftSeg.legend.textContent = t('drv.shift');
    for (const e of shiftSeg.entries) setText(e.span, t(`drv.shift.${e.value}`));
    weatherSeg.legend.textContent = t('drv.weather');
    for (const e of weatherSeg.entries) setText(e.span, t(`weather.${e.value}`));
    timeSeg.legend.textContent = t('drv.time');
    for (const e of timeSeg.entries) setText(e.span, t(e.value === 'day' ? 'time.day' : `time.${e.value}`));
    setText(estLabel, t('drv.estimate'));
    setText(startBtn, t('drv.start'));
    setText(demoLabel, t('menu.demo'));
    setText(demoHint, t('drv.demoHint'));
    setText(exploreLabel, t('menu.explore'));
    setText(exploreHint, t('menu.exploreHint'));
    setText(gListTitle, t('gar.fleet'));
    setText(gTurn, t('gar.turntable'));
    setText(misTitle, t('mis.daily'));
    setText(misWeeklyTitle, t('mis.weekly'));
    setText(misHint, t('mis.hint'));
    setText(recentTitle, t('mis.recent'));
    setText(statsTitle, t('mis.stats'));
    setText(achTitle, t('tab.achievements'));
    setText(setTitle, t('tab.settings'));
    langSeg.legend.textContent = t('lang.label');
    for (const e of langSeg.entries) setText(e.span, e.value === 'hy' ? 'Հայերեն' : 'English');
    trafficSeg.legend.textContent = t('menu.traffic');
    for (const e of trafficSeg.entries) setText(e.span, t(`traffic.${e.value}`));
    qualitySeg.legend.textContent = t('menu.quality');
    for (const e of qualitySeg.entries) setText(e.span, t(`quality.${e.value}`));
    setText(savedNote, t('set.saved'));
    setText(resetBtn, t('set.reset'));
    setText(resetHint, t('set.resetHint'));
    setText(resetQ, t('set.resetConfirm'));
    setText(resetYes, t('set.resetYes'));
    setText(resetNo, t('set.cancel'));
    setText(ctlTitle, t('menu.controls'));
    for (const k of keyLabels) setText(k.dd, t(k.key));
    setText(gamepad, t('menu.gamepad'));
    setText(cabMouse, t('ctl.cabMouse'));
    setText(credTitle, t('cred.title'));
    refreshAll();
  }

  function startConfig(demo) {
    const route = currentRoute();
    const look = career ? career.startConfig(config.vehicleId) : { vehicleId: config.vehicleId };
    return {
      routeId: route ? route.id : null,
      vehicleId: look.vehicleId,
      vehicle: look.vehicleId,
      livery: look.livery,
      interior: look.interior,
      decorations: look.decorations,
      shift: route ? shiftFor(route) : config.shift,
      weather: config.weather,
      timeOfDay: config.time,
      hour: hourNow(),
      traffic: config.traffic,
      quality: config.quality,
      autopilot: demo === true
    };
  }

  function onStartClick() {
    if (startBtn.disabled || !currentRoute()) {
      return;
    }
    persist();
    sfx('ui_click');
    if (typeof options.onStart === 'function') {
      options.onStart(startConfig(false));
    }
  }

  function onDemoClick() {
    if (demoBtn.disabled || !currentRoute()) {
      return;
    }
    persist();
    sfx('ui_click');
    if (typeof options.onDemo === 'function') {
      options.onDemo(startConfig(true));
    }
  }

  function onExploreClick() {
    persist();
    sfx('ui_click');
    if (typeof options.onExplore === 'function') {
      options.onExplore({ hour: hourNow(), traffic: config.traffic, quality: config.quality, weather: config.weather });
    }
  }

  function onKey(event) {
    if (event.key === 'Enter' && event.target && event.target.name === `${uid}-route`) {
      event.preventDefault();
      onStartClick();
      return;
    }
    if (event.target && event.target.getAttribute && event.target.getAttribute('role') === 'tab' && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      event.preventDefault();
      const i = TABS.indexOf(tab);
      const next = TABS[(i + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
      setTab(next, true);
      tabButtons[next].b.focus({ preventScroll: true });
    }
  }

  for (const n of TABS) {
    tabButtons[n].b.addEventListener('click', () => setTab(n, true));
    tabButtons[n].b.addEventListener('mouseenter', () => sfx('ui_hover'));
  }
  for (const e of shiftSeg.entries) {
    e.input.addEventListener('change', () => {
      if (e.input.checked) {
        config.shift = e.value;
        sfx('ui_click');
        persist();
        renderRouteMeta();
        renderTrip();
      }
    });
  }
  for (const e of weatherSeg.entries) {
    e.input.addEventListener('change', () => {
      if (e.input.checked) {
        config.weather = e.value;
        sfx('ui_click');
        persist();
        renderRouteMeta();
        renderTrip();
      }
    });
  }
  for (const e of timeSeg.entries) {
    e.input.addEventListener('change', () => {
      if (e.input.checked) {
        config.time = e.value;
        sfx('ui_click');
        persist();
        renderRouteMeta();
        renderTrip();
      }
    });
  }
  for (const e of langSeg.entries) {
    e.input.addEventListener('change', () => {
      if (e.input.checked) setLang(e.value);
    });
  }
  for (const e of trafficSeg.entries) {
    e.input.addEventListener('change', () => {
      if (e.input.checked) {
        config.traffic = e.value;
        persist();
      }
    });
  }
  for (const e of qualitySeg.entries) {
    e.input.addEventListener('change', () => {
      if (e.input.checked) {
        config.quality = e.value;
        persist();
      }
    });
  }
  resetBtn.addEventListener('click', () => {
    resetArmed = true;
    sfx('warning');
    renderSettings();
    resetNo.focus({ preventScroll: true });
  });
  resetNo.addEventListener('click', () => {
    resetArmed = false;
    renderSettings();
  });
  resetYes.addEventListener('click', () => {
    resetArmed = false;
    if (career) {
      career.reset();
      config.vehicleId = career.profile.selected;
      garageVehicle = config.vehicleId;
      config.routeId = null;
      pickInitialRoute();
    }
    menuToast(t('set.resetDone'), 'info');
    renderSettings();
    refreshAll();
  });
  vehMore.addEventListener('click', () => setTab('garage', true));
  gBuy.addEventListener('click', onBuyVehicle);
  gTurn.addEventListener('click', () => {
    turntable = !turntable;
    gTurn.classList.toggle('yt-on', turntable);
    if (showroom && typeof showroom.setTurntable === 'function') {
      try {
        showroom.setTurntable(turntable);
      } catch (error) {
        turntable = !turntable;
      }
    }
  });
  gTurn.classList.toggle('yt-on', turntable);
  search.addEventListener('input', () => {
    query = search.value;
    applyFilter();
  });
  langBtn.addEventListener('click', () => setLang(getLang() === 'hy' ? 'en' : 'hy'));
  startBtn.addEventListener('click', onStartClick);
  demoBtn.addEventListener('click', onDemoClick);
  exploreBtn.addEventListener('click', onExploreClick);
  menu.addEventListener('keydown', onKey);
  for (const b of [startBtn, demoBtn, exploreBtn, langBtn]) {
    b.addEventListener('mouseenter', () => sfx('ui_hover'));
  }

  function pickInitialRoute() {
    const wanted = items.find((x) => String(x.route.id) === String(wantRoute));
    if (wanted && routeStatus(wanted) === 'ok' && config.routeId === null) {
      config.routeId = wanted.route.id;
    }
    if (config.routeId === null || !currentItem() || routeStatus(currentItem()) !== 'ok') {
      const first = items.filter((x) => routeStatus(x) === 'ok').sort((a, b) => (a.info ? a.info.score : 0) - (b.info ? b.info.score : 0))[0] || items[0];
      config.routeId = first ? first.route.id : null;
    }
    const item = currentItem();
    if (item) {
      item.input.checked = true;
    }
  }

  pickInitialRoute();
  const offLang = onLangChange(relabel);
  const offCareer = career ? career.on('change', () => {
    if (menu.hidden) {
      dirty = true;
    } else {
      refreshAll();
    }
  }) : () => {};
  setTab('drive', false);
  relabel();

  function show() {
    if (disposed) {
      return;
    }
    menu.hidden = false;
    if (career) {
      career.ensureDay();
    }
    if (dirty) {
      refreshAll();
    } else {
      renderProfile();
    }
    setTab(tab, false);
    const item = currentItem();
    if (item && tab === 'drive') {
      item.label.scrollIntoView({ block: 'nearest' });
    }
    if (tab === 'drive') {
      startBtn.focus({ preventScroll: true });
    }
    menu.classList.remove('yt-m-enter');
    void menu.offsetWidth;
    menu.classList.add('yt-m-enter');
  }

  function hide() {
    exitShowroom();
    menu.hidden = true;
    syncCountdown();
  }

  function open(name) {
    if (TABS.includes(name)) {
      if (name === 'garage') {
        garageVehicle = VEHICLE_ORDER.find((id) => career && !owned(id)) || config.vehicleId;
      }
      setTab(name, false);
    }
    show();
  }

  function dispose() {
    if (disposed) {
      return;
    }
    disposed = true;
    offLang();
    offCareer();
    exitShowroom();
    if (showroom && typeof showroom.dispose === 'function') {
      try {
        showroom.dispose();
      } catch (error) {
        showroom = null;
      }
    }
    if (confirmTimer !== null) clearTimeout(confirmTimer);
    if (countdownTimer !== null) clearInterval(countdownTimer);
    for (const id of menuToastTimers) clearTimeout(id);
    menuToastTimers.clear();
    menu.removeEventListener('keydown', onKey);
    if (menu.parentNode) {
      menu.parentNode.removeChild(menu);
    }
  }

  return {
    root: menu,
    show,
    hide,
    open,
    dispose,
    setAudio(a) {
      audio = a || null;
    },
    get config() {
      return { ...config, hour: hourNow() };
    },
    get visible() {
      return !menu.hidden;
    },
    get tab() {
      return tab;
    },
    get showroom() {
      return showroom;
    },
    get showroomActive() {
      return showroomActive && !menu.hidden;
    }
  };
}
