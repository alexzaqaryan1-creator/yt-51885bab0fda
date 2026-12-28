import { TRAITS, personalityFor, personaLines, personaLabel, rideVerdict } from './personalities.js';
import { getLang } from './i18n.js';

const CHAT_MIN = 26;
const CHAT_MAX = 52;
const GREET_CHANCE = 0.32;
const PARTING_CHANCE = 0.4;
const CROWDED = 0.85;
const SITUATION_MOOD = {
  greet: 'thanks',
  thanks: 'thanks',
  rough: 'complain',
  late: 'complain',
  smalltalk: 'talk',
  rain: 'talk',
  snow: 'talk',
  fog: 'talk',
  night: 'talk',
  crowded: 'complain',
  question: 'ask',
  tip: 'thanks'
};

export function createPersona(hooks) {
  const say = hooks.say;
  const seedFor = hooks.seedFor;
  const rng = hooks.rng || Math.random;
  const cabin = hooks.cabin;
  const world = hooks.world || null;
  const onTip = typeof hooks.onTip === 'function' ? hooks.onTip : null;
  let lastOnBoard = -1;
  let chatIn = 14;
  let atStopBefore = false;
  let tipsThisStop = 0;

  function typeOf(index) {
    return personalityFor(seedFor(`c${index}`));
  }

  function traitsOf(index) {
    return TRAITS[typeOf(index)] || TRAITS.cheerful;
  }

  function label(index) {
    return personaLabel(typeOf(index), getLang());
  }

  function speak(index, situation, opts = {}) {
    const type = index >= 0 ? typeOf(index) : 'cheerful';
    const pool = personaLines(type, situation, getLang());
    if (!pool.length) {
      return false;
    }
    const pick = Math.floor(rng() * pool.length);
    const text = () => {
      const list = personaLines(type, situation, getLang());
      return list[Math.min(pick, list.length - 1)] || '';
    };
    const mood = SITUATION_MOOD[situation] || 'talk';
    return say(`persona.${situation}`, {
      text,
      labelText: () => personaLabel(type, getLang()),
      index,
      mood,
      kind: mood === 'complain' ? 'complain' : 'normal',
      gesture: mood === 'complain' ? 'complain' : 'talk',
      force: opts.force === true,
      priority: opts.priority || 1
    });
  }

  function weatherSituation() {
    const w = world && world.weather && typeof world.weather.get === 'function' ? world.weather.get() : null;
    if (w) {
      if (w.snow > 0.3) {
        return 'snow';
      }
      if (w.rain > 0.3) {
        return 'rain';
      }
      if (w.fogDensity > 4e-3) {
        return 'fog';
      }
    }
    const atm = world && world.atmosphere;
    if (atm && atm.dayFactor < 0.2) {
      return 'night';
    }
    return '';
  }

  function chatter(st) {
    const c = cabin();
    const idx = c.randomOccupied(rng);
    if (idx < 0) {
      return false;
    }
    const traits = traitsOf(idx);
    if (rng() > Math.min(1, 0.6 * traits.chatty)) {
      return false;
    }
    const cap = st.capacity > 0 ? st.capacity : 105;
    let situation = 'smalltalk';
    const roll = rng();
    const wx = weatherSituation();
    if (st.onBoard / cap > CROWDED && roll < 0.6) {
      situation = 'crowded';
    } else if (wx && roll < 0.55) {
      situation = wx;
    } else if (roll > 0.85) {
      situation = 'question';
    }
    return speak(idx, situation);
  }

  function greet() {
    const c = cabin();
    const idx = c.count > 0 ? c.count - 1 : c.randomOccupied(rng);
    if (idx < 0) {
      return;
    }
    if (rng() < GREET_CHANCE * traitsOf(idx).chatty) {
      speak(idx, 'greet', { force: true });
    }
  }

  function parting(st) {
    const c = cabin();
    const idx = c.randomOccupied(rng);
    const verdict = rideVerdict({ comfort: (Number.isFinite(st.comfort) ? st.comfort : 100) / 100, lateSeconds: Number.isFinite(st.scheduleDelta) ? st.scheduleDelta : 0 });
    const speaker = idx >= 0 ? idx : 0;
    const traits = traitsOf(speaker);
    if (verdict === 'thanks' && tipsThisStop === 0 && (st.comfort || 0) >= 90 && rng() < traits.tip) {
      tipsThisStop++;
      if (speak(speaker, 'tip', { force: true, priority: 2 }) && onTip) {
        onTip({ type: typeOf(speaker), index: speaker });
      }
      return;
    }
    const chance = verdict === 'thanks' ? PARTING_CHANCE : Math.min(0.9, PARTING_CHANCE * traits.sensitivity * 1.4);
    if (rng() < chance) {
      speak(speaker, verdict, { force: true, priority: verdict === 'thanks' ? 1 : 2 });
    }
  }

  function observe(dt, bs, st) {
    if (!bs || !st) {
      return;
    }
    const onBoard = st.onBoard || 0;
    const atStop = st.atStop === true || st.phase === 'ready' || (bs.doorProgress || 0) > 0.05;
    if (atStop && !atStopBefore) {
      tipsThisStop = 0;
    }
    atStopBefore = atStop;
    if (lastOnBoard < 0) {
      lastOnBoard = onBoard;
    }
    if (onBoard > lastOnBoard) {
      greet();
    } else if (onBoard < lastOnBoard) {
      parting(st);
    }
    lastOnBoard = onBoard;
    if (onBoard <= 0 || Math.abs(bs.speed || 0) < 1) {
      return;
    }
    chatIn -= dt;
    if (chatIn <= 0) {
      chatter(st);
      chatIn = CHAT_MIN + rng() * (CHAT_MAX - CHAT_MIN);
    }
  }

  function reset() {
    lastOnBoard = -1;
    chatIn = 14;
    atStopBefore = false;
    tipsThisStop = 0;
  }

  return { observe, typeOf, label, speak, reset };
}
