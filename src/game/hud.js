import { t, getLang, onLangChange, formatAmd, formatClock, formatDistance, formatDelta, formatMinutes, formatDuration, formatNumber, routeEnds } from './i18n.js';
import { levelProgress } from './economy.js';

const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Armenian:wght@400;500;600;700;800&family=Noto+Serif+Armenian:wght@600;700&display=swap';
const UPDATE_MS = 80;
const TOAST_MS = 4200;
const TOAST_LIMIT = 4;
const GAUGE_ARC = 75;
const GAUGE_MAX_KMH = 100;
const RPM_MAX = 2400;
const SVG_NS = 'http://www.w3.org/2000/svg';
const POP_POOL = 8;
const COIN_SFX_GAP = 70;
const COIN_FX_GAP = 140;
const BANNER_MS = 2300;
const NOTICE_MS = 7000;
const HEAT_BELOW = 18;

const ICONS = {
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5 3 12l7 7v-4.5h11v-5H10z"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 7 7-7 7v-4.5H3v-5h11z"/></svg>',
  hazard: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 20h20L12 3zm0 5.2 5.6 9.8H6.4L12 8.2z"/></svg>',
  head: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 5c4.4 0 8 3.1 8 7s-3.6 7-8 7V5zM2 7h8v2H2zm0 4h8v2H2zm0 4h8v2H2z"/></svg>',
  doors: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h16v18h-2V5h-5v16h-2V5H6v16H4z"/></svg>',
  person: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="3"/><path d="M8 10h8l1 7h-3l-.5 5h-3L10 17H7z"/></svg>',
  bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22a2.5 2.5 0 0 0 2.5-2.5h-5A2.5 2.5 0 0 0 12 22zm7-6V11a7 7 0 0 0-5.5-6.8V3h-3v1.2A7 7 0 0 0 5 11v5l-2 2v1h18v-1z"/></svg>',
  turnRight: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M14 44V22a6 6 0 0 1 6-6h12V8l12 12-12 12v-8H22v20z"/></svg>',
  turnLeft: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M34 44V22a6 6 0 0 0-6-6H16V8L4 20l12 12v-8h10v20z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
  ac: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 2h2v4.2l2.3-2.3 1.4 1.4L13 9v2h2l3.7-3.7 1.4 1.4-2.3 2.3H22v2h-4.2l2.3 2.3-1.4 1.4L15 13h-2v2l3.7 3.7-1.4 1.4-2.3-2.3V22h-2v-4.2l-2.3 2.3-1.4-1.4L11 15v-2H9l-3.7 3.7-1.4-1.4L6.2 13H2v-2h4.2L3.9 8.7l1.4-1.4L9 11h2V9L7.3 5.3l1.4-1.4L11 6.2z"/></svg>',
  window: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18v16H3zm2 2v4h14V6zm0 6v6h14v-6zm7 1 3 3h-2v2h-2v-2H9z"/></svg>',
  thermo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v8.3a5 5 0 1 0 6 0V5a3 3 0 0 0-3-3zm0 2a1 1 0 0 1 1 1v9.4l.5.3a3 3 0 1 1-3 0l.5-.3V5a1 1 0 0 1 1-1zm-1 6v6.2a2 2 0 1 0 2 0V10z"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/></svg>',
  heat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 3.5 5 5.6 5 10.5A5 5 0 0 1 12 18a5 5 0 0 1-5-5.5c0-2.2 1-3.7 2.2-4.8.2 1.7.9 2.9 2 3.6C11 8.4 11.2 5 12 2zM5 20h14v2H5z"/></svg>',
  coin: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6v12M9 9h5a2 2 0 0 1 0 4h-4a2 2 0 0 0 0 4h5" fill="none" stroke="#7a4d00" stroke-width="1.8"/></svg>',
  trophy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v2h4v3a5 5 0 0 1-5 5 5 5 0 0 1-3 2.8V19h4v2H7v-2h4v-3.2A5 5 0 0 1 8 13a5 5 0 0 1-5-5V5h4zm-2 4v1a3 3 0 0 0 2 2.8V7zm14 0h-2v3.8A3 3 0 0 0 19 8z"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 8 8h-5v10H9V11H4z"/></svg>',
  key: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3a7 7 0 1 1-4.9 12l-1.1 1.1V18H6v2H3v-3l6.9-6.9A7 7 0 0 1 14 3zm2 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg>',
  flag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2h2v20H5zM8 3h11l-3 4 3 4H8z"/></svg>',
  bus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14a2 2 0 0 1 2 2v12a2 2 0 0 1-1 1.7V21h-3v-2H7v2H4v-2.3A2 2 0 0 1 3 17V5a2 2 0 0 1 2-2zm0 3v5h14V6zm1 8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm12 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/></svg>'
};

export const UI_ICONS = ICONS;

export function ensureUiStyles() {
  const doc = globalThis.document;
  if (!doc || !doc.head || doc.getElementById('yt-ui-css')) {
    return;
  }
  const pre1 = doc.createElement('link');
  pre1.rel = 'preconnect';
  pre1.href = 'https://fonts.googleapis.com';
  const pre2 = doc.createElement('link');
  pre2.rel = 'preconnect';
  pre2.href = 'https://fonts.gstatic.com';
  pre2.crossOrigin = 'anonymous';
  const font = doc.createElement('link');
  font.rel = 'stylesheet';
  font.href = FONT_HREF;
  const css = doc.createElement('link');
  css.id = 'yt-ui-css';
  css.rel = 'stylesheet';
  css.href = new URL('./ui.css', import.meta.url).href;
  doc.head.append(pre1, pre2, font, css);
}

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

function setFlag(node, name, on) {
  const key = `__f_${name}`;
  const value = on === true;
  if (node[key] !== value) {
    node[key] = value;
    node.classList.toggle(name, value);
  }
}

function setHidden(node, hidden) {
  if (node.__h !== hidden) {
    node.__h = hidden;
    node.hidden = hidden;
  }
}

function setAttr(node, name, value) {
  const key = `__a_${name}`;
  if (node[key] !== value) {
    node[key] = value;
    node.setAttribute(name, value);
  }
}

function setStyle(node, name, value) {
  const key = `__s_${name}`;
  if (node[key] !== value) {
    node[key] = value;
    node.style[name] = value;
  }
}

function setData(node, name, value) {
  if (node.dataset[name] !== value) {
    node.dataset[name] = value;
  }
}

function clampNum(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function nowMs() {
  return globalThis.performance && typeof globalThis.performance.now === 'function' ? globalThis.performance.now() : Date.now();
}

function readLights(bs) {
  const src = bs && bs.lights && typeof bs.lights === 'object' ? bs.lights : bs || {};
  const indicator = bs && Number.isFinite(bs.indicator) ? bs.indicator : 0;
  const hazard = src.hazard === true;
  return {
    left: hazard || src.indL === true || src.indicatorLeft === true || indicator < 0,
    right: hazard || src.indR === true || src.indicatorRight === true || indicator > 0,
    hazard,
    head: src.head === true || src.headlights === true
  };
}

function gaugeArc(radius, className) {
  const circle = document.createElementNS(SVG_NS, 'circle');
  circle.setAttribute('cx', '60');
  circle.setAttribute('cy', '60');
  circle.setAttribute('r', String(radius));
  circle.setAttribute('pathLength', '100');
  circle.setAttribute('class', className);
  circle.setAttribute('stroke-dasharray', `${GAUGE_ARC} 100`);
  circle.setAttribute('transform', 'rotate(135 60 60)');
  return circle;
}

export function createHud(root) {
  ensureUiStyles();
  const host = root || document.body;
  const hud = el('div', 'yt-hud', host);
  hud.dataset.mode = 'hidden';
  hud.setAttribute('lang', 'hy');

  const drive = el('div', 'yt-drive', hud);
  const top = el('div', 'yt-top', drive);

  const routeChip = el('div', 'yt-route-chip yt-panel', top);
  const pauseBtn = el('button', 'yt-icon-btn yt-pause-btn', routeChip, ICONS.pause);
  pauseBtn.type = 'button';
  const led = el('div', 'yt-led', routeChip);
  const routeTo = el('div', 'yt-route-to', routeChip);
  const routeToHy = el('div', 'yt-hy', routeTo);
  const routeToEn = el('div', 'yt-en', routeTo);
  const clockBox = el('div', 'yt-clock', routeChip);
  const clockLabel = el('span', 'yt-label', clockBox);
  const clockValue = el('b', 'yt-num', clockBox);

  const next = el('section', 'yt-next yt-panel', top);
  const nextLabel = el('div', 'yt-label', next);
  const nextHy = el('div', 'yt-next-hy', next);
  const nextEn = el('div', 'yt-next-en', next);
  const nextMeta = el('div', 'yt-next-meta', next);
  const nextDist = el('span', 'yt-num', nextMeta);
  const nextEta = el('span', 'yt-num', nextMeta);
  const nextSched = el('span', 'yt-num', nextMeta);
  const delay = el('div', 'yt-delay', next);
  const delayLabel = el('span', '', delay);
  const delayValue = el('b', 'yt-num', delay);
  const waitRow = el('div', 'yt-next-flags', next);
  const waiting = el('span', 'yt-flag yt-waiting', waitRow);
  const waitingIcon = el('i', '', waiting, ICONS.person);
  const waitingText = el('span', '', waiting);
  const request = el('span', 'yt-flag yt-request', waitRow);
  el('i', '', request, ICONS.bell);
  const requestText = el('span', '', request);
  waitingIcon.setAttribute('aria-hidden', 'true');

  const mapWrap = el('div', 'yt-map yt-panel', top);
  const minimapCanvas = el('canvas', 'yt-minimap', mapWrap);
  minimapCanvas.setAttribute('role', 'img');

  const turn = el('div', 'yt-turn yt-panel', drive);
  const turnIcon = el('div', 'yt-turn-icon', turn);
  const turnText = el('div', 'yt-turn-text', turn);
  const turnLabel = el('b', '', turnText);
  const turnDist = el('span', 'yt-num', turnText);
  turn.hidden = true;

  const prompt = el('div', 'yt-prompt', drive);
  prompt.setAttribute('role', 'status');
  prompt.hidden = true;
  const offRoute = el('div', 'yt-offroute');
  next.insertBefore(offRoute, nextLabel);
  offRoute.setAttribute('role', 'alert');
  offRoute.hidden = true;

  const toasts = el('div', 'yt-toasts', hud);
  toasts.setAttribute('aria-live', 'polite');
  const banner = el('div', 'yt-banner', hud);
  banner.setAttribute('role', 'status');
  const bannerIcon = el('i', 'yt-banner-icon', banner);
  const bannerText = el('div', 'yt-banner-text', banner);
  const bannerTitle = el('b', '', bannerText);
  const bannerSub = el('span', 'yt-num', bannerText);
  banner.hidden = true;

  const left = el('div', 'yt-left yt-panel', drive);
  const xpRow = el('div', 'yt-xp-row', left);
  const xpBadge = el('b', 'yt-lvl yt-num', xpRow);
  const xpBody = el('div', 'yt-xp-body', xpRow);
  const xpHead = el('div', 'yt-xp-head', xpBody);
  const xpLabel = el('span', 'yt-label', xpHead);
  const xpText = el('small', 'yt-num yt-xp-text', xpHead);
  const xpBar = el('div', 'yt-xpbar', xpBody);
  const xpFill = el('i', 'yt-xp-fill', xpBar);
  const xpPend = el('i', 'yt-xp-pend', xpBar);
  xpRow.hidden = true;
  const paxRow = el('div', 'yt-row yt-pax', left);
  const paxLabel = el('span', 'yt-label', paxRow);
  const paxValue = el('b', 'yt-num', paxRow);
  const paxBar = el('div', 'yt-bar', left);
  const paxFill = el('i', '', paxBar);
  const earnRow = el('div', 'yt-row', left);
  const earnLabel = el('span', 'yt-label', earnRow);
  const earnValue = el('b', 'yt-num yt-money', earnRow);
  const pops = el('div', 'yt-pops', earnRow);
  pops.setAttribute('aria-hidden', 'true');
  const popPool = [];
  for (let i = 0; i < POP_POOL; i++) {
    popPool.push(el('span', 'yt-pop', pops));
  }
  const fineRow = el('div', 'yt-row yt-fine-row', left);
  const fineLabel = el('span', 'yt-label', fineRow);
  const fineValue = el('b', 'yt-num yt-fines', fineRow);
  const comfortRow = el('div', 'yt-row', left);
  const comfortLabel = el('span', 'yt-label', comfortRow);
  const comfortValue = el('b', 'yt-num', comfortRow);
  const comfortBar = el('div', 'yt-bar yt-comfort', left);
  const comfortFill = el('i', '', comfortBar);
  const comfortNow = el('b', 'yt-comfort-now', comfortBar);
  const tempRow = el('div', 'yt-row yt-temp-row', left);
  const tempLabel = el('span', 'yt-label', tempRow);
  const tempBox = el('span', 'yt-temp', tempRow);
  el('i', 'yt-temp-icon', tempBox, ICONS.thermo);
  const tempValue = el('b', 'yt-num', tempBox);
  const tempOutside = el('small', 'yt-num yt-temp-out', tempBox);

  const cluster = el('div', 'yt-cluster yt-panel', drive);
  const gauge = document.createElementNS(SVG_NS, 'svg');
  gauge.setAttribute('viewBox', '0 0 120 120');
  gauge.setAttribute('class', 'yt-gauge');
  gauge.setAttribute('aria-hidden', 'true');
  gauge.appendChild(gaugeArc(50, 'yt-gauge-track'));
  const speedArc = gaugeArc(50, 'yt-gauge-speed');
  gauge.appendChild(speedArc);
  gauge.appendChild(gaugeArc(41, 'yt-gauge-track yt-thin'));
  const rpmArc = gaugeArc(41, 'yt-gauge-rpm');
  gauge.appendChild(rpmArc);
  cluster.appendChild(gauge);
  const speedBox = el('div', 'yt-speed', cluster);
  const speedValue = el('b', 'yt-num', speedBox);
  const speedUnit = el('small', '', speedBox);
  const rpmValue = el('small', 'yt-rpm yt-num', speedBox);
  const limit = el('div', 'yt-limit', cluster);
  const limitValue = el('span', 'yt-num', limit);
  const gears = el('div', 'yt-gears', cluster);
  const gearR = el('span', '', gears);
  gearR.textContent = 'R';
  const gearN = el('span', '', gears);
  gearN.textContent = 'N';
  const gearD = el('span', '', gears);
  gearD.textContent = 'D';
  const gearIndex = el('sup', 'yt-num', gearD);
  const lamps = el('div', 'yt-lamps', cluster);
  const lampLeft = el('i', 'yt-lamp yt-lamp-ind', lamps, ICONS.left);
  const lampHead = el('i', 'yt-lamp yt-lamp-head', lamps, ICONS.head);
  const lampAc = el('i', 'yt-lamp yt-lamp-ac', lamps, ICONS.ac);
  const lampDoors = el('i', 'yt-lamp yt-lamp-doors', lamps, ICONS.doors);
  const lampWindow = el('i', 'yt-lamp yt-lamp-window', lamps, ICONS.window);
  const lampHazard = el('i', 'yt-lamp yt-lamp-hazard', lamps, ICONS.hazard);
  const lampRight = el('i', 'yt-lamp yt-lamp-ind', lamps, ICONS.right);
  const doorText = el('div', 'yt-door-text', cluster);

  const explore = el('div', 'yt-explore yt-panel', hud);
  const exploreTitle = el('b', '', explore);
  const exploreHelp = el('span', '', explore);
  const exploreMenuBtn = el('button', 'yt-btn yt-btn-ghost yt-explore-menu', explore);
  exploreMenuBtn.type = 'button';

  const pause = el('div', 'yt-overlay yt-pause', hud);
  pause.setAttribute('role', 'dialog');
  pause.setAttribute('aria-modal', 'true');
  const pauseCard = el('div', 'yt-card', pause);
  const pauseTitle = el('h2', '', pauseCard);
  pauseTitle.id = 'yt-pause-title';
  pause.setAttribute('aria-labelledby', pauseTitle.id);
  const pauseActions = el('div', 'yt-actions', pauseCard);
  const resumeBtn = el('button', 'yt-btn yt-btn-primary', pauseActions);
  resumeBtn.type = 'button';
  const quitBtn = el('button', 'yt-btn yt-btn-ghost', pauseActions);
  quitBtn.type = 'button';
  const pauseHint = el('p', 'yt-hint', pauseCard);

  const summary = el('div', 'yt-overlay yt-summary', hud);
  summary.setAttribute('role', 'dialog');
  summary.setAttribute('aria-modal', 'true');
  const summaryCard = el('div', 'yt-card yt-summary-card', summary);

  let mode = 'hidden';
  let prevMode = 'drive';
  let last = 0;
  let handlers = {};
  let summaryClose = null;
  let lastSummary = null;
  let routeKey = null;
  let disposed = false;
  const prevBus = { ac: null, windows: null, denied: 0, heat: null };
  const timers = new Set();
  const money = { shown: 0, target: 0, t: 0 };
  let careerRef = null;
  let audioRef = null;
  let worldRef = null;
  let careerOff = [];
  let popCursor = 0;
  let lastCoinSfx = 0;
  let lastCoinFx = 0;
  let bannerTimer = null;
  let xpSeenXp = -1;
  let xpSeenPend = -1;
  let xpSeenLang = '';
  let summaryRun = null;
  let summaryExtra = null;

  function relabel() {
    hud.setAttribute('lang', getLang());
    setText(clockLabel, t('hud.clock'));
    setText(nextLabel, t('hud.nextStop'));
    setText(paxLabel, t('hud.passengers'));
    setText(earnLabel, t('hud.earnings'));
    setText(fineLabel, t('hud.fines'));
    setText(comfortLabel, t('hud.comfort'));
    setText(speedUnit, t('hud.kmh'));
    setText(requestText, t('hud.stopRequested'));
    setText(exploreTitle, t('hud.explore'));
    setText(exploreHelp, t('hud.exploreHelp'));
    setText(pauseTitle, t('pause.title'));
    setText(resumeBtn, t('pause.resume'));
    setText(quitBtn, t('pause.quit'));
    setText(pauseHint, t('pause.hint'));
    setText(exploreMenuBtn, t('hud.menu'));
    pauseBtn.setAttribute('aria-label', t('hud.pause'));
    pauseBtn.title = t('hud.pause');
    lampLeft.title = t('hud.indicatorLeft');
    lampRight.title = t('hud.indicatorRight');
    lampHazard.title = t('hud.hazard');
    lampHead.title = t('hud.headlights');
    lampDoors.title = t('hud.doors');
    lampAc.title = `${t('hud.ac')} (J)`;
    lampWindow.title = `${t('hud.windows')} (U)`;
    setText(tempLabel, t('hud.cabinTemp'));
    setText(xpLabel, t('hud.level'));
    xpSeenXp = -1;
    prevBus.heat = null;
    gearR.title = t('hud.reverse');
    limit.title = t('hud.limit');
    speedBox.title = t('hud.speed');
    gears.title = t('hud.gear');
    nextDist.title = t('hud.distance');
    minimapCanvas.setAttribute('aria-label', t('hud.minimap'));
    routeKey = null;
    last = 0;
    if (lastSummary && mode === 'summary') {
      const again = renderSummary(lastSummary, summaryExtra);
      if (again && again.run) {
        again.run.skip();
      }
    }
  }

  function emit(action) {
    hud.dispatchEvent(new CustomEvent('yt-hud', { bubbles: true, detail: { action } }));
  }

  resumeBtn.addEventListener('click', () => {
    emit('resume');
    if (typeof handlers.onResume === 'function') {
      handlers.onResume();
    } else {
      show(prevMode === 'pause' ? 'drive' : prevMode);
    }
  });
  pauseBtn.addEventListener('click', () => {
    emit('pause');
    if (typeof handlers.onPause === 'function') {
      handlers.onPause();
    }
  });
  exploreMenuBtn.addEventListener('click', () => {
    emit('menu');
    if (typeof handlers.onMenu === 'function') {
      handlers.onMenu();
    }
  });
  quitBtn.addEventListener('click', () => {
    emit('quit');
    if (typeof handlers.onQuit === 'function') {
      handlers.onQuit();
    }
  });

  function show(next) {
    const value = ['drive', 'explore', 'pause', 'summary', 'hidden'].includes(next) ? next : 'hidden';
    if (value !== mode) {
      prevMode = mode;
      mode = value;
    }
    hud.dataset.mode = mode;
    if (mode === 'hidden') {
      prevBus.ac = null;
      prevBus.windows = null;
      prevBus.denied = 0;
      prevBus.heat = null;
      money.shown = 0;
      money.target = 0;
      money.t = 0;
      setText(earnValue, formatAmd(0));
      setHidden(banner, true);
    }
    if (mode !== 'summary') {
      stopSummaryRun();
    }
    if (mode === 'pause') {
      resumeBtn.focus({ preventScroll: true });
    }
    last = 0;
  }

  function updateRoute(session, route) {
    const r = route || (session && session.route) || null;
    const key = r ? `${r.id}|${getLang()}` : '';
    if (key === routeKey) {
      return;
    }
    routeKey = key;
    if (!r) {
      setText(led, '');
      setText(routeToHy, '');
      setText(routeToEn, '');
      return;
    }
    const ends = routeEnds(r);
    setText(led, String(r.ref || ''));
    setText(routeToHy, ends.to);
    setText(routeToEn, ends.toEn);
    routeChip.title = `${t('hud.route')} ${r.ref}`;
  }

  function promptText(s) {
    if (!s.prompt) {
      return '';
    }
    if (s.prompt === 'prompt.waitDeparture') {
      return t(s.prompt, { time: formatClock(s.promptValue, true) });
    }
    if (s.prompt === 'prompt.stopAhead') {
      return t(s.prompt, { d: formatDistance(s.promptValue) });
    }
    return t(s.prompt);
  }

  function animateMoney(s, now) {
    const run = careerRef ? careerRef.run : null;
    const target = run && run.live ? run.live.money : s ? s.earnings : 0;
    money.target = Number.isFinite(target) ? target : 0;
    const dt = money.t > 0 ? Math.min(0.1, (now - money.t) / 1000) : 0;
    money.t = now;
    const diff = money.target - money.shown;
    if (diff === 0) {
      return;
    }
    const step = Math.sign(diff) * Math.max(Math.abs(diff) * (1 - Math.exp(-dt * 6)), Math.min(Math.abs(diff), 400 * dt + 1));
    money.shown = Math.abs(step) >= Math.abs(diff) ? money.target : money.shown + step;
    setText(earnValue, formatAmd(Math.round(money.shown)));
  }

  function updateXp() {
    const c = careerRef;
    if (!c || !c.profile) {
      setHidden(xpRow, true);
      return;
    }
    setHidden(xpRow, false);
    const run = c.run;
    const pending = run && run.live ? run.live.xp : 0;
    const lang = getLang();
    if (c.profile.xp === xpSeenXp && pending === xpSeenPend && lang === xpSeenLang) {
      return;
    }
    xpSeenXp = c.profile.xp;
    xpSeenPend = pending;
    xpSeenLang = lang;
    const p = levelProgress(c.profile.xp);
    setText(xpBadge, String(p.level));
    const span = Math.max(1, p.next - p.base);
    const pendFrac = p.max ? 0 : clampNum(pending / span, 0, 1 - p.frac);
    setStyle(xpFill, 'transform', `scaleX(${p.frac.toFixed(3)})`);
    setStyle(xpPend, 'transform', `translateX(${(p.frac * 100).toFixed(2)}%) scaleX(${pendFrac.toFixed(3)})`);
    setText(xpText, p.max ? t('hud.maxLevel') : pending > 0 ? `+${formatNumber(pending)} XP` : `${formatNumber(p.into)} / ${formatNumber(span)} XP`);
  }

  function update(session, busState, route) {
    if (disposed || mode === 'hidden') {
      return;
    }
    const now = nowMs();
    animateMoney(session && session.state ? session.state : null, now);
    if (now - last < UPDATE_MS) {
      return;
    }
    last = now;
    const bs = busState || {};
    const s = session && session.state ? session.state : null;
    updateRoute(session, route);

    const kmh = Math.abs(Number.isFinite(bs.speed) ? bs.speed : 0) * 3.6;
    setText(speedValue, String(Math.round(kmh)));
    setAttr(speedArc, 'stroke-dasharray', `${(GAUGE_ARC * Math.min(1, kmh / GAUGE_MAX_KMH)).toFixed(1)} 100`);
    const rpm = Number.isFinite(bs.rpm) ? bs.rpm : 0;
    setAttr(rpmArc, 'stroke-dasharray', `${(GAUGE_ARC * Math.min(1, rpm / RPM_MAX)).toFixed(1)} 100`);
    setText(rpmValue, `${Math.round(rpm / 50) * 50} ${t('hud.rpm')}`);
    setFlag(rpmArc, 'yt-red', rpm > 2100);
    const gear = bs.gear === 'R' || bs.gear === 'N' ? bs.gear : 'D';
    setFlag(gearR, 'yt-on', gear === 'R');
    setFlag(gearR, 'yt-rev', gear === 'R');
    setFlag(cluster, 'yt-reversing', gear === 'R');
    setFlag(gearN, 'yt-on', gear === 'N');
    setFlag(gearD, 'yt-on', gear === 'D');
    setText(gearIndex, gear === 'D' && Number.isFinite(bs.gearIndex) && bs.gearIndex > 0 ? String(bs.gearIndex) : '');
    const lights = readLights(bs);
    setFlag(lampLeft, 'yt-blink', lights.left);
    setFlag(lampRight, 'yt-blink', lights.right);
    setFlag(lampHazard, 'yt-blink-red', lights.hazard);
    setFlag(lampHead, 'yt-on', lights.head);
    const doorsOpen = bs.doorsOpen === true || (Number.isFinite(bs.doorProgress) && bs.doorProgress > 0.05);
    setFlag(lampDoors, 'yt-warn', doorsOpen);
    setText(doorText, t('hud.doorsState', { state: doorsOpen ? t('hud.doorsOpen') : t('hud.doorsClosed') }));
    setFlag(doorText, 'yt-warn-text', doorsOpen);
    const ac = bs.ac === true;
    const windowsOpen = bs.windowsOpen === true;
    setFlag(lampAc, 'yt-on', ac);
    setFlag(lampWindow, 'yt-open', windowsOpen);
    const heating = Number.isFinite(bs.outsideTemp) && bs.outsideTemp < HEAT_BELOW;
    if (prevBus.heat !== heating) {
      prevBus.heat = heating;
      lampAc.innerHTML = heating ? ICONS.heat : ICONS.ac;
      lampAc.title = `${t(heating ? 'hud.heating' : 'hud.ac')} (J)`;
      setFlag(lampAc, 'yt-heat', heating);
    }
    if (prevBus.ac !== null && prevBus.ac !== ac) {
      toast(t(ac ? (heating ? 'toast.heatOn' : 'toast.acOn') : (heating ? 'toast.heatOff' : 'toast.acOff')), 'info');
    }
    if (prevBus.windows !== null && prevBus.windows !== windowsOpen) {
      toast(t(windowsOpen ? 'toast.windowsOpen' : 'toast.windowsClosed'), 'info');
    }
    prevBus.ac = ac;
    prevBus.windows = windowsOpen;
    const denied = Number.isFinite(bs.gearDenied) ? bs.gearDenied : 0;
    if (denied > prevBus.denied + 0.5) {
      toast(t('toast.gearDenied'), 'warn');
    }
    prevBus.denied = denied;
    if (Number.isFinite(bs.cabinTemp)) {
      setHidden(tempRow, false);
      setText(tempValue, `${Math.round(bs.cabinTemp)}°`);
      setText(tempOutside, t('hud.outsideTemp', { t: `${Math.round(bs.outsideTemp)}°` }));
      const feels = Number.isFinite(bs.feelsTemp) ? bs.feelsTemp : bs.cabinTemp;
      setData(tempBox, 'level', feels > 30.5 ? 'hot' : feels > 28.5 ? 'warm' : feels < 19.5 ? 'cold' : 'ok');
    } else {
      setHidden(tempRow, true);
    }

    if (!s) {
      setHidden(next, true);
      setHidden(prompt, true);
      setHidden(turn, true);
      setHidden(offRoute, true);
      return;
    }
    setHidden(next, false);
    setText(clockValue, formatClock(s.clock));
    if (limitValue.__v !== String(s.limit)) {
      const had = limitValue.__v !== undefined;
      setText(limitValue, String(s.limit));
      if (had && typeof limit.animate === 'function') {
        limit.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1.2)' });
      }
    }
    setFlag(limit, 'yt-over', s.speeding === true);
    setFlag(speedBox, 'yt-over', s.speeding === true);

    const k = s.nextStop;
    const records = s.records || [];
    const rec = k >= 0 ? records[k] : null;
    if (rec) {
      const isLast = k === records.length - 1;
      setText(nextLabel, s.atStop ? t('hud.atStop') : isLast ? t('hud.terminus') : t('hud.nextStop'));
      setText(nextHy, rec.name);
      setText(nextEn, rec.nameEn);
      setText(nextDist, formatDistance(s.distanceToNext));
      setText(nextEta, `${t('hud.eta')} ~${formatMinutes(s.etaNext)}`);
      setText(nextSched, t('hud.scheduled', { time: formatClock(s.schedNext) }));
      const status = s.delayStatus || 'onTime';
      setData(delay, 'status', status);
      setText(delayLabel, status === 'late' ? t('hud.late') : status === 'early' ? t('hud.early') : t('hud.onTime'));
      setText(delayValue, formatDelta(s.scheduleDelta));
      setHidden(waiting, !(s.waitingNext > 0));
      setText(waitingText, t('hud.waiting', { n: s.waitingNext }));
      setHidden(request, s.stopRequested !== true);
    } else {
      setText(nextLabel, s.finished ? (s.result === 'completed' ? t('toast.routeDone') : t('toast.routeFailed')) : t('hud.nextStop'));
      setText(nextHy, '');
      setText(nextEn, '');
      setText(nextDist, '');
      setText(nextEta, '');
      setText(nextSched, '');
      setText(delayLabel, '');
      setText(delayValue, '');
      setHidden(waiting, true);
      setHidden(request, true);
    }

    setText(paxValue, `${s.onBoard} / ${s.capacity}`);
    setStyle(paxFill, 'transform', `scaleX(${Math.min(1, s.onBoard / Math.max(1, s.capacity)).toFixed(3)})`);
    setFlag(paxBar, 'yt-full', s.onBoard >= s.capacity * 0.9);
    updateXp();
    setHidden(fineRow, !(s.fines > 0));
    setText(fineValue, formatAmd(-s.fines));
    setText(comfortValue, `${Math.round(s.comfort)}%`);
    setStyle(comfortFill, 'transform', `scaleX(${(Math.max(0, s.comfort) / 100).toFixed(3)})`);
    setData(comfortBar, 'level', s.comfort >= 75 ? 'good' : s.comfort >= 45 ? 'mid' : 'bad');
    setStyle(comfortNow, 'opacity', (s.comfortNow > 0.02 ? Math.min(1, 0.35 + s.comfortNow) : 0).toFixed(1));

    const ptext = promptText(s);
    setHidden(prompt, ptext === '');
    setText(prompt, ptext);
    setData(prompt, 'kind', s.prompt === 'prompt.openDoors' || s.prompt === 'prompt.closeDoors' || s.prompt === 'prompt.depart' ? 'action' : 'info');

    if (s.turnDir !== 0 && !s.offRoute) {
      setHidden(turn, false);
      const dir = s.turnDir > 0 ? 'right' : 'left';
      if (turn.dataset.dir !== dir) {
        turn.dataset.dir = dir;
        turnIcon.innerHTML = dir === 'right' ? ICONS.turnRight : ICONS.turnLeft;
      }
      setText(turnLabel, t(dir === 'right' ? 'turn.right' : 'turn.left'));
      setText(turnDist, t('turn.in', { d: formatDistance(s.turnDist) }));
    } else {
      setHidden(turn, true);
    }
    setHidden(offRoute, !s.offRoute);
    if (s.offRoute) {
      setText(offRoute, t('hud.offRoute', { d: formatDistance(s.offRouteLeft) }));
    }
  }

  function notice(n) {
    if (disposed || !n || !n.title) {
      return;
    }
    const kind = n.kind === 'fine' ? 'fine' : n.kind === 'warning' ? 'warn' : n.kind === 'forgive' || n.kind === 'good' ? 'good' : n.kind === 'mission' ? 'mission' : 'info';
    const node = el('div', `yt-toast yt-notice yt-toast-${kind}`, toasts);
    const head = el('b', 'yt-notice-title', node);
    head.textContent = n.title;
    if (n.rule) {
      const rule = el('span', 'yt-notice-rule', node);
      rule.textContent = n.rule;
    }
    if (n.tip) {
      const tip = el('span', 'yt-notice-tip', node);
      tip.textContent = n.tip;
    }
    retire(node, n.ms || NOTICE_MS);
  }

  function retire(node, ms) {
    while (toasts.children.length > TOAST_LIMIT) {
      toasts.removeChild(toasts.firstChild);
    }
    const fade = setTimeout(() => {
      timers.delete(fade);
      node.classList.add('yt-out');
      const drop = setTimeout(() => {
        timers.delete(drop);
        if (node.parentNode) {
          node.parentNode.removeChild(node);
        }
      }, 400);
      timers.add(drop);
    }, ms);
    timers.add(fade);
  }

  function toast(text, kind) {
    if (disposed || !text) {
      return;
    }
    const node = el('div', `yt-toast yt-toast-${kind || 'info'}`, toasts);
    node.textContent = text;
    while (toasts.children.length > TOAST_LIMIT) {
      toasts.removeChild(toasts.firstChild);
    }
    const fade = setTimeout(() => {
      timers.delete(fade);
      node.classList.add('yt-out');
      const drop = setTimeout(() => {
        timers.delete(drop);
        if (node.parentNode) {
          node.parentNode.removeChild(node);
        }
      }, 400);
      timers.add(drop);
    }, kind === 'fine' ? TOAST_MS + 1500 : TOAST_MS);
    timers.add(fade);
  }

  function statCell(parent, label, value, extra) {
    const cell = el('div', `yt-stat${extra ? ` ${extra}` : ''}`, parent);
    const v = el('b', 'yt-num', cell);
    v.textContent = value;
    const l = el('span', '', cell);
    l.textContent = label;
    return cell;
  }

  function easeOut(f) {
    return 1 - Math.pow(1 - f, 3);
  }

  function stopSummaryRun() {
    if (summaryRun) {
      summaryRun.cancel();
      summaryRun = null;
    }
  }

  function runSteps(steps, onDone) {
    let idx = 0;
    let begin = -1;
    let raf = 0;
    let dead = false;
    const raff = globalThis.requestAnimationFrame || ((fn) => setTimeout(() => fn(nowMs()), 16));
    const caf = globalThis.cancelAnimationFrame || clearTimeout;
    function frame(now) {
      if (dead) {
        return;
      }
      while (idx < steps.length) {
        const st = steps[idx];
        if (!st.started) {
          st.started = true;
          begin = now;
          if (st.start) {
            st.start(false);
          }
        }
        const f = st.dur > 0 ? Math.min(1, (now - begin) / st.dur) : 1;
        if (st.tick) {
          st.tick(f);
        }
        if (f < 1) {
          break;
        }
        if (st.end) {
          st.end();
        }
        idx++;
      }
      if (idx >= steps.length) {
        dead = true;
        if (onDone) {
          onDone();
        }
        return;
      }
      raf = raff(frame);
    }
    raf = raff(frame);
    return {
      cancel() {
        dead = true;
        caf(raf);
      },
      skip() {
        if (dead) {
          return;
        }
        caf(raf);
        while (idx < steps.length) {
          const st = steps[idx];
          if (!st.started) {
            st.started = true;
            if (st.start) {
              st.start(true);
            }
          }
          if (st.tick) {
            st.tick(1);
          }
          if (st.end) {
            st.end();
          }
          idx++;
        }
        dead = true;
        if (onDone) {
          onDone();
        }
      },
      get done() {
        return dead;
      }
    };
  }

  function lineLabel(line) {
    const d = line.detail || {};
    switch (line.key) {
      case 'fares':
        return { label: t('rw.fares'), detail: t('rw.timesEach', { n: formatNumber(d.n || 0), each: formatAmd(d.each || 0) }) };
      case 'distance':
        return { label: t('rw.distance'), detail: t('rw.kmEach', { km: (d.km || 0).toFixed(1), each: formatAmd(d.each || 0) }) };
      case 'stops':
        return { label: t('rw.stops'), detail: t('rw.timesEach', { n: formatNumber(d.n || 0), each: formatAmd(d.each || 0) }) };
      case 'perfect':
        return { label: t('rw.perfect'), detail: t('rw.timesEach', { n: formatNumber(d.n || 0), each: formatAmd(d.each || 0) }) };
      case 'quality':
        return { label: t('rw.quality'), detail: t('rw.qualityDetail', { comfort: Math.round(d.comfort || 0), punct: Math.round(d.punctuality || 0), mult: (d.mult || 1).toFixed(2) }) };
      case 'completion':
        return { label: t('rw.completion'), detail: t(`shift.${d.shift || 'full'}`) };
      case 'weather':
        return { label: t('rw.weather'), detail: `${t(`weather.${d.kind}`)} · +${d.pct}%` };
      case 'night':
        return { label: t('rw.night'), detail: `+${d.pct}%` };
      case 'trunk':
        return { label: t('rw.trunk'), detail: `+${d.pct}%` };
      case 'discovery':
        return { label: t('rw.discovery'), detail: t('rw.discoveryDetail') };
      case 'tips':
        return { label: t('rw.tips'), detail: '' };
      case 'fuel':
      case 'power':
      case 'wear':
        return { label: t(`rw.${line.key}`), detail: t('rw.kmEach', { km: (d.km || 0).toFixed(1), each: formatAmd(d.each || 0) }) };
      case 'fines':
        return { label: t('rw.fines'), detail: d.capped ? t('rw.finesCapped', { raw: formatAmd(d.raw || 0) }) : '' };
      case 'autopilot':
        return { label: t('rw.autopilot'), detail: t('rw.autopilotDetail', { pct: d.pct || 0 }) };
      case 'floor':
        return { label: t('rw.floor'), detail: t('rw.floorDetail') };
      default:
        return { label: line.key, detail: '' };
    }
  }

  function vehicleName(id) {
    const s = careerRef && typeof careerRef.spec === 'function' ? careerRef.spec(id) : null;
    if (s) {
      return getLang() === 'en' ? s.nameEn : s.nameHy;
    }
    return t(`veh.${id}`);
  }

  function itemName(vehicleId, kind, itemId) {
    const list = careerRef && typeof careerRef.itemList === 'function' ? careerRef.itemList(vehicleId, kind) : [];
    const it = list.find((x) => x.id === itemId);
    return it ? (getLang() === 'en' ? it.nameEn : it.nameHy) : itemId;
  }

  function rewardCard(parent, kind, icon, title, sub) {
    const card = el('div', `yt-rw-card yt-rw-card-${kind} yt-pending`, parent);
    el('i', 'yt-rw-card-icon', card, icon);
    const text = el('div', 'yt-rw-card-text', card);
    const b = el('b', '', text);
    b.textContent = title;
    if (sub) {
      const span = el('span', '', text);
      span.textContent = sub;
    }
    return card;
  }

  function nextLine(next) {
    if (!next) {
      return { text: t('rw.nextAll'), frac: 1 };
    }
    const name = vehicleName(next.vehicleId);
    const level = careerRef && careerRef.profile ? careerRef.profile.level : 1;
    const money = careerRef && careerRef.profile ? careerRef.profile.money : 0;
    const frac = next.price > 0 ? clampNum(money / next.price, 0, 1) : 1;
    if (level < next.unlockLevel && next.left > 0) {
      return { text: t('rw.nextLevelMoney', { name, level: next.unlockLevel, left: formatAmd(next.left) }), frac };
    }
    if (level < next.unlockLevel) {
      return { text: t('rw.nextLevel', { name, level: next.unlockLevel }), frac };
    }
    if (next.left > 0) {
      return { text: t('rw.nextMoney', { name, left: formatAmd(next.left) }), frac };
    }
    return { text: t('rw.nextReady', { name }), frac: 1, ready: true };
  }

  function renderSummary(data, extra) {
    stopSummaryRun();
    summaryCard.innerHTML = '';
    const res = extra && extra.result ? extra.result : null;
    summaryCard.classList.toggle('yt-reward', Boolean(res));
    const head = el('header', 'yt-sum-head', summaryCard);
    const chip = el('div', 'yt-led', head);
    chip.textContent = String(data.ref || '');
    const titles = el('div', 'yt-sum-titles', head);
    const h2 = el('h2', '', titles);
    h2.id = 'yt-summary-title';
    summary.setAttribute('aria-labelledby', h2.id);
    h2.textContent = t('sum.title');
    const sub = el('p', `yt-sum-result yt-${data.result === 'completed' ? 'good' : 'bad'}`, titles);
    sub.textContent = data.result === 'completed' ? t('sum.completed') : t('sum.failed');
    if (data.failReason) {
      const why = el('p', 'yt-sum-reason', titles);
      why.textContent = t(`sum.reason.${data.failReason}`);
    }
    const routeP = el('p', 'yt-sum-route', titles);
    routeP.textContent = `${data.from} → ${data.to}${res && res.shift ? ` · ${t(`shift.${res.shift}`)}` : ''}`;
    const starsBox = el('div', 'yt-stars', head);
    starsBox.setAttribute('role', 'img');
    starsBox.setAttribute('aria-label', t('sum.stars', { n: data.stars }));
    const starNodes = [];
    for (let i = 0; i < 5; i++) {
      starNodes.push(el('i', 'yt-star', starsBox, ICONS.star));
    }
    const score = el('div', 'yt-score', head);
    score.textContent = t('sum.scoreLine', { score: data.score });

    const steps = [];
    for (let i = 0; i < 5; i++) {
      const on = i < data.stars;
      steps.push({
        dur: on ? 140 : 0,
        start(skip) {
          if (on) {
            starNodes[i].classList.add('yt-on');
            if (!skip) {
              sfx('ui_click');
            }
          }
        }
      });
    }

    if (res) {
      const body = el('div', 'yt-rw-body', summaryCard);
      const ledger = el('section', 'yt-ledger', body);
      const lh = el('h3', '', ledger);
      lh.textContent = t('rw.title');
      const list = el('ul', 'yt-rw-lines', ledger);
      const all = res.reward.lines.concat(res.reward.costs, res.reward.penalties);
      for (const line of all) {
        if (line.amount === 0 && line.key !== 'fares') {
          continue;
        }
        const info = lineLabel(line);
        const li = el('li', `yt-rw-line yt-rw-${line.kind} yt-pending`, list);
        const lab = el('span', 'yt-rw-label', li);
        lab.textContent = info.label;
        if (info.detail) {
          const sm = el('small', '', lab);
          sm.textContent = info.detail;
        }
        const amt = el('b', 'yt-num', li);
        amt.textContent = formatAmd(0);
        const value = line.amount;
        steps.push({
          dur: Math.abs(value) > 0 ? 260 : 100,
          start(skip) {
            li.classList.remove('yt-pending');
            if (!skip) {
              sfx(line.kind === 'earn' ? 'cash_tick' : 'ui_hover');
            }
          },
          tick(f) {
            const v = Math.round(value * easeOut(f));
            amt.textContent = v > 0 && line.kind === 'earn' ? `+${formatAmd(v)}` : formatAmd(v);
          }
        });
      }
      const totalBox = el('div', 'yt-rw-total yt-pending', ledger);
      const tl = el('span', '', totalBox);
      tl.textContent = t('rw.total');
      const tv = el('b', 'yt-num', totalBox);
      tv.textContent = formatAmd(0);
      const bal = el('div', 'yt-rw-balance yt-pending', ledger);
      bal.textContent = t('rw.balance', { amount: formatAmd(res.moneyAfter) });
      steps.push({
        dur: 700,
        start(skip) {
          totalBox.classList.remove('yt-pending');
          if (!skip) {
            sfx('cash_total');
          }
        },
        tick(f) {
          tv.textContent = `+${formatAmd(Math.round(res.reward.total * easeOut(f)))}`;
        },
        end() {
          bal.classList.remove('yt-pending');
          totalBox.classList.add('yt-pulse');
        }
      });

      const side = el('section', 'yt-rw-side', body);
      const xpBox = el('div', 'yt-rw-xp yt-pending', side);
      const xpLvl = el('b', 'yt-lvl yt-lvl-big yt-num', xpBox);
      const xpMid = el('div', 'yt-rw-xp-mid', xpBox);
      const xpTitle = el('span', 'yt-label', xpMid);
      xpTitle.textContent = t('hud.level');
      const xpBarR = el('div', 'yt-xpbar yt-xpbar-big', xpMid);
      const xpFillR = el('i', 'yt-xp-fill', xpBarR);
      const xpTextR = el('small', 'yt-num', xpMid);
      const xpGain = el('b', 'yt-rw-xp-gain yt-num', xpBox);
      xpGain.textContent = `+${formatNumber(res.xpAfter - res.xpBefore)} XP`;
      let shownLevel = res.levelBefore;
      xpLvl.textContent = String(shownLevel);
      const setXp = (v) => {
        const p = levelProgress(v);
        if (p.level !== shownLevel) {
          shownLevel = p.level;
          xpLvl.textContent = String(p.level);
          if (typeof xpLvl.animate === 'function') {
            xpLvl.animate([{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 500, easing: 'cubic-bezier(.2,.8,.2,1.3)' });
          }
          sfx('levelup');
        }
        xpFillR.style.transform = `scaleX(${p.frac.toFixed(3)})`;
        xpTextR.textContent = p.max ? t('hud.maxLevel') : t('rw.xpLeft', { n: formatNumber(p.need) });
      };
      setXp(res.xpBefore);
      steps.push({
        dur: res.xpAfter > res.xpBefore ? 1200 : 200,
        start() {
          xpBox.classList.remove('yt-pending');
        },
        tick(f) {
          setXp(res.xpBefore + (res.xpAfter - res.xpBefore) * easeOut(f));
        }
      });

      const cards = el('div', 'yt-rw-cards', side);
      const addCard = (kind, icon, title, subText, sound) => {
        const card = rewardCard(cards, kind, icon, title, subText);
        steps.push({
          dur: 420,
          start(skip) {
            card.classList.remove('yt-pending');
            if (!skip && sound) {
              sfx(sound);
            }
          }
        });
      };
      for (const up of res.levelUps) {
        const gift = up.gift ? ` · ${t(`gift.${up.gift.kind}`, { name: itemName(up.gift.vehicleId, up.gift.kind, up.gift.itemId) })}` : '';
        addCard('level', ICONS.up, t('rw.levelUp', { n: up.level }), `+${formatAmd(up.money)}${gift}`, 'levelup');
      }
      for (const u of res.unlocks) {
        if (u.kind === 'vehicle') {
          addCard('unlock', ICONS.bus, t('rw.unlockVehicle', { name: vehicleName(u.id) }), t('rw.unlockVehicleSub'), 'unlock');
        }
      }
      const routeUnlocks = res.unlocks.filter((u) => u.kind === 'route');
      if (routeUnlocks.length > 0) {
        addCard('unlock', ICONS.key, t('rw.unlockRoutes', { n: routeUnlocks.length }), routeUnlocks.slice(0, 6).map((u) => (careerRef && careerRef.routeInfo(u.id) ? careerRef.routeInfo(u.id).ref : '')).filter(Boolean).join(' · '), 'unlock');
      }
      if (res.firstCompletion) {
        addCard('discover', ICONS.flag, t('rw.discovered'), t('rw.discoveredSub'), 'unlock');
      }
      for (const m of res.missions) {
        addCard('mission', ICONS.flag, t(m.weekly ? 'rw.weeklyDone' : 'rw.missionDone'), `${missionText(m)} · +${formatAmd(m.money)} · +${formatNumber(m.xp)} XP`, 'mission_done');
      }
      for (const a of res.achievements) {
        addCard('achievement', ICONS.trophy, t('toast.achievement', { name: t(`ach.${a.id}`) }), `${t(`ach.${a.id}.d`)} · +${formatAmd(a.money)}`, 'achievement');
      }
      const nx = nextLine(res.next);
      const nextBox = el('div', `yt-rw-next yt-pending${nx.ready ? ' yt-ready' : ''}`, side);
      const nh = el('span', 'yt-label', nextBox);
      nh.textContent = t('rw.nextSteps');
      const nt = el('b', '', nextBox);
      nt.textContent = nx.text;
      const nb = el('div', 'yt-bar yt-rw-next-bar', nextBox);
      const nf = el('i', '', nb);
      nf.style.transform = `scaleX(${nx.frac.toFixed(3)})`;
      if (res.autoShare > 0.05) {
        const note = el('small', 'yt-rw-note', nextBox);
        note.textContent = t('rw.autoNote');
      }
      steps.push({
        dur: 300,
        start() {
          nextBox.classList.remove('yt-pending');
        }
      });
    }

    const statsBox = el('details', 'yt-sum-section yt-sum-stats', summaryCard);
    if (!res) {
      statsBox.open = true;
    }
    const ssum = el('summary', '', statsBox);
    ssum.textContent = t('sum.details');
    const grid = el('div', 'yt-stat-grid', statsBox);
    statCell(grid, t('sum.stops'), `${data.stopsServed} / ${data.stopsTotal}`);
    statCell(grid, t('sum.passengers'), formatNumber(data.passengersCarried));
    statCell(grid, t('sum.perfectStops'), formatNumber(data.perfectStops || 0), data.perfectStops > 0 ? 'yt-good' : '');
    statCell(grid, t('sum.punctuality'), `${data.punctuality}%`);
    statCell(grid, t('sum.comfort'), `${data.comfort}%`);
    statCell(grid, t('sum.fines'), formatAmd(-data.fines), data.fines > 0 ? 'yt-bad' : '');
    statCell(grid, t('sum.duration'), formatDuration(data.duration));
    statCell(grid, t('sum.distance'), formatDistance(data.distance));
    statCell(grid, t('sum.fares'), formatAmd(data.earnings), 'yt-good');

    const vio = el('section', 'yt-sum-section', statsBox);
    const vh = el('h3', '', vio);
    vh.textContent = t('sum.violations');
    if (!data.violations || data.violations.length === 0) {
      const none = el('p', 'yt-good', vio);
      none.textContent = t('sum.noViolations');
    } else {
      const vlist = el('ul', 'yt-vio-list', vio);
      for (const v of data.violations) {
        const li = el('li', '', vlist);
        const name = el('span', '', li);
        const extraBits = [];
        if (v.warnings > 0) {
          extraBits.push(t('sum.warnings', { n: v.warnings }));
        }
        if (v.forgiven > 0) {
          extraBits.push(t('sum.forgiven', { n: v.forgiven }));
        }
        name.textContent = `${t(`v.${v.kind}`)} × ${v.count}${extraBits.length ? ` (${extraBits.join(', ')})` : ''}`;
        const amount = el('b', `yt-num ${v.fines > 0 ? 'yt-bad' : ''}`, li);
        amount.textContent = formatAmd(-v.fines);
      }
    }

    if (Array.isArray(data.stops) && data.stops.length > 0) {
      const sec = el('details', 'yt-sum-section yt-sum-stops', statsBox);
      const sm = el('summary', '', sec);
      sm.textContent = `${t('sum.stopList')} (${data.stops.length})`;
      const table = el('ol', 'yt-stop-list', sec);
      for (const st of data.stops) {
        const li = el('li', `yt-st-${st.status}`, table);
        const nm = el('span', 'yt-st-name', li);
        nm.textContent = st.name;
        if (st.perfect) {
          el('i', 'yt-st-perfect', nm, ICONS.star);
        }
        const nmEn = el('small', '', nm);
        nmEn.textContent = st.nameEn;
        const when = el('span', 'yt-num', li);
        when.textContent = formatClock(st.scheduled);
        const rs = el('b', `yt-num yt-rate-${st.rating || st.status}`, li);
        if (st.delta !== null && st.delta !== undefined) {
          rs.textContent = formatDelta(st.delta);
        } else {
          rs.textContent = t(`status.${st.status === 'serving' ? 'served' : st.status}`);
        }
      }
    }

    const actions = el('div', 'yt-actions yt-rw-actions', summaryCard);
    const buttons = [];
    if (extra && typeof extra.onAgain === 'function') {
      const again = el('button', 'yt-btn yt-btn-primary', actions);
      again.type = 'button';
      again.textContent = t('rw.again');
      again.addEventListener('click', () => leave(extra.onAgain));
      buttons.push(again);
    }
    if (extra && typeof extra.onGarage === 'function') {
      const garage = el('button', 'yt-btn yt-btn-ghost', actions);
      garage.type = 'button';
      garage.textContent = t('rw.garage');
      garage.addEventListener('click', () => leave(extra.onGarage));
      buttons.push(garage);
    }
    const close = el('button', `yt-btn ${buttons.length ? 'yt-btn-ghost' : 'yt-btn-primary'}`, actions);
    close.type = 'button';
    close.textContent = t('sum.close');
    close.addEventListener('click', () => leave(null));
    buttons.unshift(close);
    const skipHint = el('p', 'yt-hint yt-rw-skip', summaryCard);
    skipHint.textContent = t('rw.skip');

    function leave(fn) {
      stopSummaryRun();
      emit('close-summary');
      const closeFn = summaryClose;
      summaryClose = null;
      if (typeof fn === 'function') {
        fn();
      } else if (typeof closeFn === 'function') {
        closeFn();
      }
    }

    const primary = actions.querySelector('.yt-btn-primary') || close;
    summaryRun = runSteps(steps, () => {
      skipHint.hidden = true;
      if (mode === 'summary') {
        primary.focus({ preventScroll: true });
      }
    });
    return { primary, run: summaryRun };
  }

  function onSummaryKey(event) {
    if (mode !== 'summary' || !summaryRun || summaryRun.done) {
      return;
    }
    if (event.code === 'Space' || event.code === 'Enter' || event.code === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      summaryRun.skip();
    }
  }

  function onSummaryClick(event) {
    if (!summaryRun || summaryRun.done) {
      return;
    }
    if (event.target && event.target.closest && event.target.closest('button, summary, details')) {
      return;
    }
    summaryRun.skip();
  }

  summary.addEventListener('keydown', onSummaryKey, true);
  summary.addEventListener('click', onSummaryClick);

  function showSummary(data, onClose, extra) {
    if (disposed || !data) {
      return;
    }
    lastSummary = data;
    summaryExtra = extra || null;
    summaryClose = onClose;
    show('summary');
    const out = renderSummary(data, summaryExtra);
    if (summaryRun && !summaryRun.done) {
      summaryCard.setAttribute('tabindex', '-1');
      summaryCard.focus({ preventScroll: true });
    } else {
      out.primary.focus({ preventScroll: true });
    }
  }

  function setHandlers(next) {
    handlers = next || {};
  }

  function sfx(name) {
    const a = audioRef;
    if (!a) {
      return;
    }
    try {
      if (typeof a.sfx === 'function') {
        a.sfx(name);
      } else if ((name === 'coin' || name === 'cash_tick') && typeof a.tick === 'function') {
        a.tick();
      }
    } catch (error) {
      console.warn('hud: sfx failed', name, error);
    }
  }

  function burst(kind, pos) {
    const fx = worldRef && worldRef.fx;
    if (fx && typeof fx.burst === 'function' && pos) {
      try {
        fx.burst(kind, pos);
      } catch (error) {
        console.warn('hud: fx failed', kind, error);
      }
    }
  }

  function busPos() {
    const b = worldRef && worldRef.bus && worldRef.bus.state ? worldRef.bus.state : null;
    return b ? { x: b.x, y: (Number.isFinite(b.y) ? b.y : 0) + 3, z: b.z } : null;
  }

  function pop(text, kind) {
    const node = popPool[popCursor];
    popCursor = (popCursor + 1) % popPool.length;
    node.textContent = text;
    node.className = `yt-pop yt-pop-${kind || 'coin'}`;
    if (typeof node.animate === 'function') {
      const dx = (popCursor % 3) * 12 - 12;
      node.animate([
        { transform: `translate(${dx}px, 6px) scale(0.8)`, opacity: 0 },
        { transform: `translate(${dx}px, -6px) scale(1.08)`, opacity: 1, offset: 0.18 },
        { transform: `translate(${dx}px, -38px) scale(1)`, opacity: 0 }
      ], { duration: kind === 'coin' ? 950 : 1600, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
    if (kind !== 'coin' && typeof earnValue.animate === 'function') {
      earnValue.animate([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
    }
  }

  function showBanner(kind, title, sub, icon) {
    if (mode !== 'drive') {
      return;
    }
    banner.className = `yt-banner yt-banner-${kind}`;
    bannerIcon.innerHTML = icon || ICONS.star;
    setText(bannerTitle, title);
    setText(bannerSub, sub || '');
    setHidden(banner, false);
    if (typeof banner.animate === 'function') {
      banner.animate([
        { transform: 'translate(-50%, -12px) scale(0.9)', opacity: 0 },
        { transform: 'translate(-50%, 0) scale(1.04)', opacity: 1, offset: 0.15 },
        { transform: 'translate(-50%, 0) scale(1)', opacity: 1, offset: 0.8 },
        { transform: 'translate(-50%, -8px) scale(0.98)', opacity: 0 }
      ], { duration: BANNER_MS, easing: 'ease-out' });
    }
    if (bannerTimer !== null) {
      clearTimeout(bannerTimer);
      timers.delete(bannerTimer);
    }
    const id = setTimeout(() => {
      timers.delete(id);
      if (bannerTimer === id) {
        bannerTimer = null;
        setHidden(banner, true);
      }
    }, BANNER_MS);
    bannerTimer = id;
    timers.add(id);
  }

  function missionText(m) {
    return t(`mission.${m.kind}`, { n: m.kind === 'earn' ? formatAmd(m.target) : formatNumber(m.target) });
  }

  function onCareer(name, d) {
    if (disposed || mode !== 'drive') {
      return;
    }
    const now = nowMs();
    if (name === 'fare' || name === 'tip') {
      const amount = Number.isFinite(d.amount) ? d.amount : 0;
      pop(`+${formatAmd(amount)}`, name === 'tip' ? 'tip' : 'coin');
      if (now - lastCoinSfx > COIN_SFX_GAP) {
        lastCoinSfx = now;
        sfx('coin');
      }
      if (now - lastCoinFx > COIN_FX_GAP) {
        lastCoinFx = now;
        burst('coin', d.worldPos);
      }
      if (name === 'tip') {
        toast(t('toast.tip', { amount: formatAmd(amount) }), 'good');
      }
    } else if (name === 'stopDone') {
      const pay = Number.isFinite(d.pay) ? d.pay : 0;
      if (d.perfect) {
        sfx('perfect_stop');
        burst('perfect', d.worldPos);
        showBanner('perfect', t('hud.perfectStop'), `+${formatAmd(pay)} · +${formatNumber(d.xp || 0)} XP`, ICONS.star);
        pop(`+${formatAmd(pay)}`, 'perfect');
      } else {
        sfx('cash_tick');
        burst('stop', d.worldPos);
        if (pay > 0) {
          pop(`+${formatAmd(pay)}`, 'stop');
        }
      }
    } else if (name === 'levelup') {
      sfx('levelup');
      burst('levelup', busPos());
      showBanner('level', t('hud.levelUp', { n: d.level }), `+${formatAmd(d.money || 0)}`, ICONS.up);
    } else if (name === 'mission') {
      sfx('mission_done');
      notice({ kind: 'mission', title: t('toast.missionDone', { name: missionText(d) }), tip: `+${formatAmd(d.money || 0)} · +${formatNumber(d.xp || 0)} XP` });
    } else if (name === 'missionProgress') {
      const target = Math.max(1, d.target || 1);
      const q = Math.floor((d.progress / target) * 4);
      const before = Math.floor((Math.max(0, d.progress - 1) / target) * 4);
      if (target <= 10 || q !== before) {
        toast(t('toast.missionProgress', { name: missionText(d), p: formatNumber(Math.floor(d.progress)), n: formatNumber(target) }), 'mission');
      }
    } else if (name === 'achievement') {
      sfx('achievement');
      notice({ kind: 'mission', title: t('toast.achievement', { name: t(`ach.${d.id}`) }), tip: t(`ach.${d.id}.d`) });
    } else if (name === 'warning' || name === 'fine') {
      sfx('warning');
    } else if (name === 'forgive') {
      sfx('coin');
    }
  }

  function attachCareer(career, ctx = {}) {
    for (const off of careerOff) {
      off();
    }
    careerOff = [];
    careerRef = career || null;
    audioRef = ctx.audio || audioRef;
    worldRef = ctx.world || worldRef;
    xpSeenXp = -1;
    if (!careerRef || typeof careerRef.on !== 'function') {
      return;
    }
    for (const name of ['fare', 'tip', 'stopDone', 'levelup', 'mission', 'missionProgress', 'achievement', 'warning', 'fine', 'forgive']) {
      careerOff.push(careerRef.on(name, (d) => onCareer(name, d || {})));
    }
  }


  const offLang = onLangChange(relabel);
  relabel();

  function dispose() {
    if (disposed) {
      return;
    }
    disposed = true;
    stopSummaryRun();
    for (const off of careerOff) {
      off();
    }
    careerOff = [];
    offLang();
    for (const id of timers) {
      clearTimeout(id);
    }
    timers.clear();
    if (hud.parentNode) {
      hud.parentNode.removeChild(hud);
    }
  }

  return {
    root: hud,
    minimapCanvas,
    show,
    update,
    toast,
    notice,
    showSummary,
    attachCareer,
    sfx,
    setHandlers,
    relabel,
    get mode() {
      return mode;
    },
    dispose
  };
}
