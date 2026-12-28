import * as THREE from 'three';
import { t, line, lineCount, getLang, onLangChange } from './i18n.js';
import { createPersona } from './persona.js';

export const NOOP_CABIN = {
  object3d: null,
  count: 0,
  capacitySeated: 0,
  setCount() {},
  seatWorldPosition() {
    return null;
  },
  headWorldPosition() {
    return null;
  },
  randomOccupied() {
    return -1;
  },
  gesture() {},
  update() {},
  dispose() {}
};

const BUBBLES = 3;
const GAP_MIN = 7;
const GAP_MAX = 12;
const SHOW_BASE = 2.3;
const SHOW_PER_CHAR = 0.055;
const SHOW_MAX = 6.5;
const FADE = 0.3;
const BOX_DROP = 12;
const HEAD_LIFT = 0.32;
const EDGE = 0.92;
const SIDE = 14;
const COOLDOWN = {
  fast: 24,
  brake: 14,
  turn: 18,
  pothole: 15,
  hot: 48,
  hotOpen: 48,
  acWindow: 45,
  cold: 50,
  acCold: 60,
  relief: 30,
  request: 20,
  openDoor: 18,
  missed: 4,
  pinch: 5,
  waitTraffic: 50,
  waitDoors: 40,
  horn: 22,
  phone: 30,
  thanks: 1.2,
  hello: 6,
  crash: 8,
  reverse: 60
};
const MOODS = {
  fast: 'complain',
  brake: 'shout',
  turn: 'shout',
  pothole: 'complain',
  hot: 'complain',
  hotOpen: 'complain',
  acWindow: 'talk',
  cold: 'complain',
  acCold: 'complain',
  relief: 'thanks',
  request: 'talk',
  openDoor: 'talk',
  missed: 'shout',
  pinch: 'shout',
  waitTraffic: 'complain',
  waitDoors: 'complain',
  horn: 'complain',
  phone: 'phone',
  thanks: 'thanks',
  hello: 'thanks',
  crash: 'shout',
  reverse: 'ask',
  askGo: 'ask',
  askVia: 'ask',
  askNumber: 'ask',
  askNudge: 'ask',
  complainWrongYes: 'complain',
  complainWrongNo: 'complain',
  askNumWrong: 'complain'
};
const GESTURES = {
  fast: 'complain',
  brake: 'hold',
  turn: 'hold',
  pothole: 'complain',
  hot: 'fan',
  hotOpen: 'fan',
  acWindow: 'talk',
  cold: 'complain',
  acCold: 'complain',
  relief: 'talk',
  request: 'talk',
  openDoor: 'talk',
  missed: 'complain',
  pinch: 'complain',
  waitTraffic: 'complain',
  waitDoors: 'complain',
  horn: 'complain',
  phone: 'phone',
  crash: 'hold',
  reverse: 'talk',
  complainWrongYes: 'complain',
  complainWrongNo: 'complain'
};
const HOT_FEELS = 28.5;
const COLD_FEELS = 19.5;
const SEATS = [[-0.75, 1.62, -2.6], [0.72, 1.62, -1.6], [-0.72, 1.62, 0.8], [0.75, 1.62, 1.9], [-0.7, 1.86, 3.4], [0.7, 1.86, 4.6], [0.1, 1.72, -0.4], [-0.1, 1.72, 2.6]];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function el(tag, className, parent) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (parent) {
    parent.appendChild(node);
  }
  return node;
}

export function createDialogue(world, options = {}) {
  const bus = options.bus || null;
  const audio = options.audio || null;
  const rng = typeof options.rng === 'function' ? options.rng : Math.random;
  const cabinOption = options.cabin;
  const doc = typeof document !== 'undefined' ? document : null;
  const host = options.root || (doc ? doc.body : null);
  const camera = world && world.camera ? world.camera : null;
  const anchor = new THREE.Vector3();
  const ndc = new THREE.Vector3();
  const cooldown = Object.create(null);
  const lastVariant = Object.create(null);
  const speakerSeed = new Map();
  let time = 0;
  let nextAmbient = 4;
  let disposed = false;

  const layer = host && doc ? el('div', 'yt-say-layer', host) : null;
  const bubbles = [];
  for (let i = 0; i < BUBBLES; i++) {
    const node = layer ? el('div', 'yt-say', layer) : null;
    const box = node ? el('div', 'yt-say-box', node) : null;
    const label = box ? el('span', 'yt-say-label', box) : null;
    const text = box ? el('span', 'yt-say-text', box) : null;
    if (node) {
      node.hidden = true;
    }
    bubbles.push({ node, box, label, text, active: false, until: 0, born: 0, kind: '', speaker: 'cabin', index: -1, x: 0, y: 0, z: 0, local: -1, sx: -1, sy: -1, px: 0, py: 0, bw: 0, bh: 0, shift: 0, shiftSet: 0, lift: 0, liftNow: 0, vis: false, onScreen: null, opacity: -1, category: '', labelKey: 'say.passenger' });
  }
  const order = bubbles.slice();
  const subtitle = layer ? el('div', 'yt-sub', layer) : null;
  const subLabel = subtitle ? el('b', '', subtitle) : null;
  const subText = subtitle ? el('span', '', subtitle) : null;
  if (subtitle) {
    subtitle.hidden = true;
  }
  let subOwner = null;
  const ask = layer ? el('div', 'yt-ask', layer) : null;
  const askTitle = ask ? el('div', 'yt-ask-title', ask) : null;
  const askQuestion = ask ? el('div', 'yt-ask-q', ask) : null;
  const askOptions = ask ? el('div', 'yt-ask-options', ask) : null;
  const askHint = ask ? el('div', 'yt-ask-hint', ask) : null;
  const askTimer = ask ? el('i', 'yt-ask-timer', ask) : null;
  if (ask) {
    ask.hidden = true;
  }
  let askData = null;

  const watch = {
    brakeT: 0,
    brakePeak: 0,
    brakeDone: false,
    latT: 0,
    latPeak: 0,
    latDone: false,
    over: 0,
    hot: 0,
    cold: 0,
    hotSaidAt: -1e9,
    reliefDone: true,
    hornHeld: 0,
    hornPresses: 0,
    hornWindow: 0,
    hornPrev: false,
    still: 0,
    doorsReady: 0,
    phoneAt: 70 + Math.random() * 60,
    bumps: -1,
    collisions: -1,
    jerkPrev: 0
  };

  const persona = createPersona({ say, seedFor, rng, cabin, world, onTip: options.onTip });

  function cabin() {
    const c = (typeof cabinOption === 'function' ? cabinOption() : cabinOption) || (bus && bus.cabin) || (world && world.cabin) || null;
    return c && typeof c.headWorldPosition === 'function' ? c : NOOP_CABIN;
  }

  function seedFor(key) {
    let seed = speakerSeed.get(key);
    if (seed === undefined) {
      seed = Math.floor(rng() * 1e9);
      speakerSeed.set(key, seed);
      if (speakerSeed.size > 256) {
        speakerSeed.clear();
      }
    }
    return seed;
  }

  function pickVariant(category, params) {
    const n = lineCount(category);
    if (n === 0) {
      return -1;
    }
    let v = Math.floor(rng() * n);
    for (let tries = 0; tries < n * 2; tries++) {
      const text = line(category, v, params);
      if (v !== lastVariant[category] && text.indexOf('{') < 0) {
        break;
      }
      v = (v + 1) % n;
    }
    if (line(category, v, params).indexOf('{') >= 0) {
      for (let k = 0; k < n; k++) {
        if (line(category, k, params).indexOf('{') < 0) {
          v = k;
          break;
        }
      }
    }
    lastVariant[category] = v;
    return v;
  }

  function freeBubble(priority) {
    let pick = null;
    for (const b of bubbles) {
      if (!b.active) {
        return b;
      }
      if (!pick || b.born < pick.born) {
        pick = b;
      }
    }
    return priority >= 2 ? pick : null;
  }

  function localSeat(b) {
    const k = b.local >= 0 ? b.local : 0;
    const seat = SEATS[k % SEATS.length];
    anchor.set(seat[0], seat[1], seat[2]);
    if (bus && bus.object3d) {
      bus.object3d.localToWorld(anchor);
    }
    return anchor;
  }

  function resolveAnchor(b) {
    if (b.speaker === 'point') {
      anchor.set(b.x, b.y, b.z);
      return anchor;
    }
    if (b.speaker === 'driver') {
      const eye = bus && bus.driverEye ? bus.driverEye : null;
      if (eye) {
        eye.getWorldPosition(anchor);
        anchor.y += 0.18;
        return anchor;
      }
      return localSeat(b);
    }
    const c = cabin();
    if (b.index >= 0 && c.headWorldPosition(b.index, anchor)) {
      anchor.y += HEAD_LIFT;
      return anchor;
    }
    return localSeat(b);
  }

  function pickSpeaker(c) {
    let first = -1;
    for (let k = 0; k < 6; k++) {
      const idx = c.randomOccupied(rng);
      if (idx < 0) {
        return first;
      }
      if (first < 0) {
        first = idx;
      }
      if (camera && c.headWorldPosition(idx, anchor)) {
        ndc.copy(anchor).project(camera);
        if (ndc.z > -1 && ndc.z < 1 && Math.abs(ndc.x) < EDGE - 0.06 && ndc.y < 0.8 && ndc.y > -0.5) {
          return idx;
        }
      }
    }
    return first;
  }

  function say(category, opts = {}) {
    if (disposed || !layer) {
      return false;
    }
    const force = opts.force === true;
    const priority = Number.isFinite(opts.priority) ? opts.priority : force ? 2 : 1;
    const cd = COOLDOWN[category] || 0;
    if (!force) {
      if (time < nextAmbient) {
        return false;
      }
    }
    if (cd > 0 && cooldown[category] !== undefined && time - cooldown[category] < cd && opts.ignoreCooldown !== true) {
      return false;
    }
    const params = opts.params || null;
    const textFn = typeof opts.text === 'function' ? opts.text : null;
    const variant = textFn ? 0 : Number.isInteger(opts.variant) ? opts.variant : pickVariant(category, params);
    if (variant < 0) {
      return false;
    }
    const b = freeBubble(priority);
    if (!b) {
      return false;
    }
    if (subOwner === b) {
      subOwner = null;
    }
    const c = cabin();
    b.speaker = opts.speaker || 'cabin';
    b.index = -1;
    b.local = -1;
    if (b.speaker === 'cabin') {
      const idx = Number.isInteger(opts.index) && opts.index >= 0 ? opts.index : pickSpeaker(c);
      b.index = idx;
      b.local = idx >= 0 ? idx % SEATS.length : Math.floor(rng() * SEATS.length);
    } else if (b.speaker === 'point') {
      b.x = opts.x;
      b.y = opts.y;
      b.z = opts.z;
    }
    const text = textFn ? textFn() : line(category, variant, params);
    b.category = category;
    b.variant = variant;
    b.params = params;
    b.labelKey = opts.label || (category === 'phone' ? 'say.phone' : b.speaker === 'driver' ? 'say.driver' : b.speaker === 'point' ? 'say.atStop' : 'say.passenger');
    const who = b.index;
    b.textFn = textFn;
    b.labelFn = typeof opts.labelText === 'function' ? opts.labelText : b.speaker === 'cabin' && who >= 0 && !opts.label && category !== 'phone' ? () => persona.label(who) : null;
    b.text.textContent = text;
    b.label.textContent = b.labelFn ? b.labelFn() : t(b.labelKey);
    b.kind = opts.kind || (b.speaker === 'driver' ? 'driver' : MOODS[category] === 'complain' || MOODS[category] === 'shout' ? 'complain' : 'normal');
    b.node.dataset.kind = b.kind;
    const duration = clamp(SHOW_BASE + text.length * SHOW_PER_CHAR, SHOW_BASE, SHOW_MAX) + (opts.extra || 0);
    b.born = time;
    b.until = time + duration;
    b.active = true;
    b.sx = -1;
    b.sy = -1;
    b.onScreen = null;
    b.opacity = -1;
    cooldown[category] = time;
    if (!force) {
      nextAmbient = time + GAP_MIN + rng() * (GAP_MAX - GAP_MIN);
    } else {
      nextAmbient = Math.max(nextAmbient, time + 4);
    }
    const key = b.speaker === 'cabin' ? `c${b.index >= 0 ? b.index : 100 + b.local}` : b.speaker === 'driver' ? 'driver' : `p${opts.seedKey || 0}`;
    if (audio && typeof audio.voice === 'function') {
      const seed = b.speaker === 'driver' ? 77 : seedFor(key);
      const female = b.speaker !== 'driver' && (seed & 3) < 2;
      const pitch = b.speaker === 'driver' ? 0.92 : female ? 1.6 + (seed % 7) * 0.05 : 0.95 + (seed % 9) * 0.04;
      audio.voice({ seed, pitch, mood: opts.mood || MOODS[category] || 'talk', syllables: clamp(Math.round(text.length / 9), 2, 6), level: b.speaker === 'point' ? 0.8 : 1 });
    }
    const g = opts.gesture || GESTURES[category];
    if (g && b.speaker === 'cabin' && b.index >= 0) {
      c.gesture(b.index, g);
    }
    return true;
  }

  function relabel() {
    for (const b of bubbles) {
      if (b.active) {
        b.text.textContent = b.textFn ? b.textFn() : line(b.category, b.variant, b.params);
        b.label.textContent = b.labelFn ? b.labelFn() : t(b.labelKey);
        b.bw = 0;
      }
    }
    if (askData) {
      renderAsk();
    }
  }

  function renderAsk() {
    if (!ask || !askData) {
      return;
    }
    askTitle.textContent = t('ask.title');
    askQuestion.textContent = askData.question();
    askOptions.textContent = '';
    for (const o of askData.options) {
      const item = el('span', 'yt-ask-option', askOptions);
      const kbd = el('kbd', '', item);
      kbd.textContent = String(o.key);
      const label = el('span', '', item);
      label.textContent = o.label();
      if (askData.chosen === o.key) {
        item.classList.add('yt-chosen');
      }
    }
    askHint.textContent = t(askData.options.length > 2 ? 'ask.hintNumber' : 'ask.hintYesNo');
  }

  function showAsk(data) {
    if (!ask) {
      return;
    }
    askData = { question: data.question, options: data.options, chosen: 0, until: data.timeout || 0, total: data.timeout || 0 };
    renderAsk();
    ask.hidden = false;
    ask.classList.remove('yt-out');
  }

  function markAsk(key) {
    if (!askData) {
      return;
    }
    askData.chosen = key;
    renderAsk();
  }

  function hideAsk() {
    askData = null;
    if (ask) {
      ask.hidden = true;
    }
  }

  function project(b, w, h) {
    const p = resolveAnchor(b);
    if (!camera) {
      return false;
    }
    ndc.copy(p).project(camera);
    if (!(ndc.z > -1 && ndc.z < 1) || Math.abs(ndc.x) > EDGE || ndc.y > 0.86 || ndc.y < -0.55) {
      return false;
    }
    const dx = p.x - camera.position.x;
    const dy = p.y - camera.position.y;
    const dz = p.z - camera.position.z;
    if (dx * dx + dy * dy + dz * dz > 70 * 70) {
      return false;
    }
    b.px = Math.round((ndc.x * 0.5 + 0.5) * w);
    b.py = Math.round((-ndc.y * 0.5 + 0.5) * h);
    return true;
  }

  function separate(step) {
    for (let i = 1; i < order.length; i++) {
      const b = order[i];
      let j = i - 1;
      while (j >= 0 && order[j].born > b.born) {
        order[j + 1] = order[j];
        j--;
      }
      order[j + 1] = b;
    }
    for (let i = 0; i < order.length; i++) {
      const b = order[i];
      b.lift = 0;
      if (!b.active || !b.vis) {
        continue;
      }
      for (let k = 0; k < i; k++) {
        const o = order[k];
        if (!o.active || !o.vis) {
          continue;
        }
        const gapX = Math.abs(b.px + b.shift - o.px - o.shift) - (b.bw + o.bw) * 0.5;
        if (gapX >= 4) {
          continue;
        }
        const oTop = o.py - o.lift - BOX_DROP - o.bh;
        const bBottom = b.py - b.lift - BOX_DROP;
        const bTop = bBottom - b.bh;
        const oBottom = o.py - o.lift - BOX_DROP;
        if (bBottom > oTop - 6 && bTop < oBottom + 6) {
          b.lift += bBottom - (oTop - 6);
        }
      }
      const k = 1 - Math.exp(-step * 14);
      b.liftNow += (b.lift - b.liftNow) * (b.liftNow === 0 && b.opacity < 0 ? 1 : k);
    }
  }

  function update(dt) {
    if (disposed || !layer) {
      return;
    }
    const step = dt > 0 ? Math.min(dt, 0.1) : 0;
    time += step;
    const w = host.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280);
    const h = host.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 720);
    let subCandidate = null;
    for (const b of bubbles) {
      if (!b.active) {
        continue;
      }
      if (time >= b.until + FADE) {
        b.active = false;
        b.node.hidden = true;
        if (subOwner === b) {
          subOwner = null;
        }
        continue;
      }
      const visible = project(b, w, h);
      b.vis = visible;
      if (visible) {
        if (b.onScreen !== true) {
          b.onScreen = true;
          b.node.hidden = false;
          b.bw = 0;
          b.liftNow = 0;
        }
        if (b.bw === 0 && b.box) {
          b.bw = b.box.offsetWidth;
          b.bh = b.box.offsetHeight;
        }
        const half = b.bw * 0.5;
        b.shift = b.px - half < SIDE ? SIDE - (b.px - half) : b.px + half > w - SIDE ? w - SIDE - (b.px + half) : 0;
        b.shift = Math.round(b.shift);
      } else {
        if (b.onScreen !== false) {
          b.onScreen = false;
          b.node.hidden = true;
        }
        if (!subCandidate || b.born > subCandidate.born) {
          subCandidate = b;
        }
      }
    }
    separate(step);
    for (const b of bubbles) {
      if (!b.active || !b.vis) {
        continue;
      }
      const fadeIn = clamp((time - b.born) / 0.18, 0, 1);
      const fadeOut = clamp((b.until + FADE - time) / FADE, 0, 1);
      const alpha = Math.round(Math.min(fadeIn, fadeOut) * 20) / 20;
      const y = Math.round(b.py - b.liftNow);
      if (b.px !== b.sx || y !== b.sy) {
        b.sx = b.px;
        b.sy = y;
        b.node.style.transform = `translate3d(${b.px}px, ${y}px, 0)`;
      }
      if (alpha !== b.opacity) {
        b.opacity = alpha;
        b.node.style.opacity = String(alpha);
      }
      if (b.shift !== b.shiftSet) {
        b.shiftSet = b.shift;
        b.box.style.setProperty('--shift', `${b.shift}px`);
      }
    }
    if (subtitle) {
      if (subCandidate) {
        if (subOwner !== subCandidate || subCandidate.subVersion !== subCandidate.born) {
          subOwner = subCandidate;
          subCandidate.subVersion = subCandidate.born;
          subLabel.textContent = subCandidate.label.textContent;
          subText.textContent = subCandidate.text.textContent;
          subtitle.dataset.kind = subCandidate.kind;
        }
        const fadeOut = clamp((subCandidate.until + FADE - time) / FADE, 0, 1);
        const alpha = String(Math.round(fadeOut * 20) / 20);
        if (subtitle.style.opacity !== alpha) {
          subtitle.style.opacity = alpha;
        }
        if (subtitle.hidden) {
          subtitle.hidden = false;
        }
      } else if (!subtitle.hidden) {
        subtitle.hidden = true;
        subOwner = null;
      }
    }
    if (askData && askTimer && askData.total > 0) {
      askData.until = Math.max(0, askData.until - step);
      const frac = (Math.round((askData.until / askData.total) * 100) / 100).toFixed(2);
      if (askTimer.__v !== frac) {
        askTimer.__v = frac;
        askTimer.style.transform = `scaleX(${frac})`;
      }
    }
  }

  function observe(dt, bs, st) {
    if (disposed || !bs || !st) {
      return;
    }
    const step = dt > 0 ? Math.min(dt, 0.1) : 0;
    const riders = st.onBoard > 0;
    persona.observe(step, bs, st);
    const v = Math.abs(bs.speed || 0);
    if (watch.collisions < 0) {
      watch.collisions = bs.collisionCount || 0;
    }
    if ((bs.collisionCount || 0) > watch.collisions) {
      watch.collisions = bs.collisionCount;
      if (riders) {
        say('crash', { force: true, priority: 2 });
      }
    }
    if (watch.bumps < 0) {
      watch.bumps = bs.bumpHits || 0;
    }
    const hits = bs.bumpHits || 0;
    if (hits > watch.bumps) {
      watch.bumps = hits;
      const level = bs.bumpHitLevel || 0;
      if (riders && v > 5.5 && level > 0.35 && rng() < clamp(0.25 + (v - 5.5) * 0.08 + level * 0.3, 0, 0.95)) {
        say('pothole', { priority: 2, force: v > 9 });
      }
    }
    if (!riders) {
      watch.hot = 0;
      watch.cold = 0;
      watch.over = 0;
      return;
    }
    const accel = bs.accel || 0;
    if (accel < -2.9 && v > 1) {
      watch.brakeT += step;
      watch.brakePeak = Math.max(watch.brakePeak, -accel);
      if (!watch.brakeDone && (watch.brakeT > 0.35 || watch.brakePeak > 4.5)) {
        watch.brakeDone = true;
        if (rng() < clamp((watch.brakePeak - 2.6) / 1.6, 0.35, 1)) {
          say('brake', { priority: 2, force: watch.brakePeak > 4.2 });
        }
      }
    } else if (accel > -1.5) {
      watch.brakeT = 0;
      watch.brakePeak = 0;
      watch.brakeDone = false;
    }
    const lat = Math.abs(bs.latAccel || 0);
    if (lat > 2.5 && v > 4) {
      watch.latT += step;
      watch.latPeak = Math.max(watch.latPeak, lat);
      if (!watch.latDone && (watch.latT > 0.5 || watch.latPeak > 3.6)) {
        watch.latDone = true;
        if (rng() < clamp((watch.latPeak - 2.3) / 1.2, 0.3, 1)) {
          say('turn', { priority: 2, force: watch.latPeak > 3.6 });
        }
      }
    } else if (lat < 1.6) {
      watch.latT = 0;
      watch.latPeak = 0;
      watch.latDone = false;
    }
    const jerk = Math.abs(bs.jerk || 0);
    if (jerk > 7 && watch.jerkPrev <= 7 && v > 1.5 && rng() < 0.35) {
      say('fast');
    }
    watch.jerkPrev = jerk;
    const over = (st.speedKmh || 0) - (st.limit || 60);
    watch.over = over > 7 ? watch.over + step : Math.max(0, watch.over - step * 2);
    if (watch.over > 3) {
      if (say('fast')) {
        watch.over = 0;
      }
    }
    const feels = Number.isFinite(bs.feelsTemp) ? bs.feelsTemp : 25;
    watch.hot = feels > HOT_FEELS ? watch.hot + step : Math.max(0, watch.hot - step * 2);
    if (watch.hot > 8) {
      let category = '';
      if (!bs.ac && !bs.windowsOpen) {
        category = 'hot';
      } else if (!bs.ac && bs.windowsOpen) {
        category = 'hotOpen';
      } else if (bs.ac && bs.windowsOpen) {
        category = 'acWindow';
      }
      if (category && say(category)) {
        watch.hotSaidAt = time;
        watch.reliefDone = false;
      }
    }
    if (!watch.reliefDone && feels < 26.5 && time - watch.hotSaidAt < 150) {
      if (say('relief')) {
        watch.reliefDone = true;
      }
    } else if (!watch.reliefDone && time - watch.hotSaidAt >= 150) {
      watch.reliefDone = true;
    }
    watch.cold = feels < COLD_FEELS ? watch.cold + step : Math.max(0, watch.cold - step * 2);
    if (watch.cold > 10) {
      if (bs.windowsOpen) {
        say('cold');
      } else if (bs.ac && (bs.cabinTemp || 25) < 21.5 && !(bs.outsideTemp < 18)) {
        say('acCold');
      }
    }
    const horn = bs.horn === true;
    if (horn) {
      watch.hornHeld += step;
    } else {
      watch.hornHeld = 0;
    }
    if (horn && !watch.hornPrev) {
      watch.hornPresses++;
    }
    watch.hornPrev = horn;
    watch.hornWindow += step;
    if (watch.hornWindow > 6) {
      watch.hornWindow = 0;
      watch.hornPresses = 0;
    }
    if (watch.hornHeld > 1.2 || watch.hornPresses >= 3) {
      if (say('horn')) {
        watch.hornPresses = 0;
      }
    }
    const doorsOpen = bs.doorProgress > 0.05;
    if (v < 0.3 && !doorsOpen && st.phase === 'drive' && !st.atStop) {
      watch.still += step;
    } else {
      watch.still = 0;
    }
    if (watch.still > 30 && st.signal !== 'red') {
      if (say('waitTraffic')) {
        watch.still = 0;
      }
    } else if (watch.still > 75) {
      if (say('waitTraffic')) {
        watch.still = 0;
      }
    }
    if (doorsOpen && st.phase === 'ready') {
      watch.doorsReady += step;
    } else {
      watch.doorsReady = 0;
    }
    if (watch.doorsReady > 22) {
      if (say('waitDoors')) {
        watch.doorsReady = 0;
      }
    }
    if (bs.gear === 'R' && v > 0.6 && rng() < step * 0.25) {
      say('reverse');
    }
    if (st.onBoard >= 2 && v > 1) {
      watch.phoneAt -= step;
      if (watch.phoneAt <= 0) {
        const rec = st.nextStop >= 0 && st.records ? st.records[st.nextStop] : null;
        const stop = rec ? shortName(getLang() === 'en' ? rec.nameEn : rec.name) : '';
        if (say('phone', { params: stop ? { stop } : null, extra: 1.2 })) {
          watch.phoneAt = 90 + rng() * 90;
        } else {
          watch.phoneAt = 6;
        }
      }
    }
  }

  const offLang = onLangChange(relabel);

  function clear() {
    persona.reset();
    for (const b of bubbles) {
      b.active = false;
      if (b.node) {
        b.node.hidden = true;
      }
    }
    if (subtitle) {
      subtitle.hidden = true;
    }
    subOwner = null;
    hideAsk();
  }

  function dispose() {
    if (disposed) {
      return;
    }
    disposed = true;
    offLang();
    if (layer && layer.parentNode) {
      layer.parentNode.removeChild(layer);
    }
  }

  return {
    say,
    update,
    observe,
    showAsk,
    markAsk,
    hideAsk,
    clear,
    cabin,
    get time() {
      return time;
    },
    get asking() {
      return askData !== null;
    },
    active() {
      let n = 0;
      for (const b of bubbles) {
        if (b.active) {
          n++;
        }
      }
      return n;
    },
    lines() {
      return bubbles.filter((b) => b.active).map((b) => ({ category: b.category, text: b.text.textContent, label: b.label.textContent, onScreen: b.onScreen, speaker: b.speaker, index: b.index }));
    },
    dispose
  };
}

export function shortName(name) {
  if (typeof name !== 'string') {
    return '';
  }
  let n = name;
  const cut = n.indexOf('(');
  if (cut > 0) {
    n = n.slice(0, cut);
  }
  return n.trim();
}
