const CYLINDERS = 6;
const HARMONICS = 64;
const SFX_LEVEL = 0.9;
const PROFILES = {
  diesel: { cylinders: 6, idle: 600, span: 1700, body: 260, bodyRpm: 900, bodyLoad: 1400, level: 1, sub: 1, roar: 1, turbo: 1, clatter: 1, electric: false, door: 'pneumatic' },
  diesel_small: { cylinders: 4, idle: 750, span: 3000, body: 420, bodyRpm: 1300, bodyLoad: 1600, level: 0.72, sub: 0.55, roar: 0.7, turbo: 1.25, clatter: 1.35, electric: false, door: 'slide' },
  diesel_mid: { cylinders: 6, idle: 600, span: 1900, body: 320, bodyRpm: 1000, bodyLoad: 1450, level: 0.88, sub: 0.85, roar: 0.9, turbo: 1.1, clatter: 1.1, electric: false, door: 'pneumatic' },
  diesel_low: { cylinders: 6, idle: 560, span: 1650, body: 200, bodyRpm: 700, bodyLoad: 1100, level: 1.12, sub: 1.35, roar: 1.25, turbo: 0.85, clatter: 0.85, electric: false, door: 'pneumatic' },
  electric: { cylinders: 6, idle: 0, span: 4000, body: 300, bodyRpm: 600, bodyLoad: 800, level: 0, sub: 0, roar: 0, turbo: 0, clatter: 0, electric: true, door: 'pneumatic' }
};
const SFX_NAMES = ['coin', 'cash_tick', 'cash_total', 'levelup', 'unlock', 'perfect_stop', 'mission_done', 'achievement', 'purchase', 'warning', 'ui_click', 'ui_hover', 'door_open', 'door_close', 'kneel', 'ticket_beep', 'dewire', 'rewire', 'contactor'];
const MASTER_LEVEL = 0.8;
const SMOOTH = 0.05;
const HISS_GAP = 2.5;
const BEEP_PERIOD = 0.9;
const VOWELS = [[800, 1250], [520, 1800], [340, 2250], [520, 950], [370, 820], [640, 1500]];
const MOOD_CONTOUR = { talk: [1, 1.04, 0.96], complain: [1.12, 1, 0.84], ask: [0.96, 0.98, 1.22], thanks: [1.05, 1, 0.92], phone: [1, 1.08, 0.98], shout: [1.25, 1.18, 1.05] };

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function engineWave(ctx, harsh, cylinders = CYLINDERS) {
  const real = new Float32Array(HARMONICS + 1);
  const imag = new Float32Array(HARMONICS + 1);
  for (let n = 1; n <= HARMONICS; n++) {
    const order = n / cylinders;
    const main = n % cylinders === 0 ? 1 / Math.pow(order, harsh ? 0.55 : 0.95) : 0;
    const half = n % (cylinders / 2) === 0 ? (harsh ? 0.25 : 0.15) / order : 0;
    const uneven = (harsh ? 0.16 : 0.09) / Math.pow(n, harsh ? 0.5 : 0.8);
    const formant = harsh ? 0.3 * Math.exp(-Math.pow((n - 30) / 9, 2)) : 0.1 * Math.exp(-Math.pow((n - 16) / 6, 2));
    const amp = main + half + uneven + formant;
    const phase = (n * 2.399) % (Math.PI * 2);
    real[n] = amp * Math.cos(phase);
    imag[n] = amp * Math.sin(phase);
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

function noiseBuffer(ctx, seconds, brown) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 0x2f6b1d;
  let last = 0;
  for (let i = 0; i < length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    if (brown) {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else {
      data[i] = white;
    }
  }
  return buffer;
}

function shaperCurve(amount) {
  const n = 1024;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return curve;
}

export function createAudio(options = {}) {
  let ctx = null;
  let nodes = null;
  let muted = !!options.muted;
  let view = 'chase';
  let disposed = false;
  let profileName = 'diesel';
  let profile = PROFILES.diesel;
  let engineOn = false;
  const last = {
    door: null,
    doorAt: -10,
    lamp: false,
    tickAt: -10,
    horn: false,
    pressure: 0,
    hissAt: -10,
    parking: null,
    stop: false,
    collisions: 0,
    gear: 'N',
    beep: 0,
    boost: 0,
    throttle: 0,
    bumps: 0,
    ac: null,
    windows: null,
    voiceAt: -10,
    started: false,
    kneel: 0,
    passengers: -1,
    beepAt: -10,
    drive: 0,
    dewired: null,
    wavesFor: 6,
    sfxAt: {}
  };

  function now() {
    return ctx ? ctx.currentTime : 0;
  }

  function set(param, value, tau) {
    param.setTargetAtTime(value, ctx.currentTime, tau === undefined ? SMOOTH : tau);
  }

  function loopNoise(buffer) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = 0;
    src.loopEnd = buffer.duration;
    src.start(0, Math.random() * buffer.duration);
    return src;
  }

  function filter(type, frequency, q) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q === undefined ? 0.7 : q;
    return f;
  }

  function gain(value) {
    const g = ctx.createGain();
    g.gain.value = value;
    return g;
  }

  function build() {
    const master = gain(muted ? 0 : MASTER_LEVEL);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.2;
    master.connect(comp);
    comp.connect(ctx.destination);
    const white = noiseBuffer(ctx, 2.5, false);
    const brown = noiseBuffer(ctx, 4, true);

    const engineOut = gain(0.0);
    const engineBody = filter('lowpass', 900, 0.9);
    const cabMuffle = filter('lowpass', 8000, 0.5);
    engineOut.connect(engineBody);
    engineBody.connect(cabMuffle);
    cabMuffle.connect(master);
    const shaper = ctx.createWaveShaper();
    shaper.curve = shaperCurve(1.6);
    shaper.oversample = '2x';
    shaper.connect(engineOut);
    const idleOsc = ctx.createOscillator();
    idleOsc.setPeriodicWave(engineWave(ctx, false));
    const loadOsc = ctx.createOscillator();
    loadOsc.setPeriodicWave(engineWave(ctx, true));
    const idleGain = gain(0.6);
    const loadGain = gain(0.0);
    idleOsc.connect(idleGain);
    loadOsc.connect(loadGain);
    idleGain.connect(shaper);
    loadGain.connect(shaper);
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    const subGain = gain(0.25);
    sub.connect(subGain);
    subGain.connect(engineOut);

    const clatterSrc = loopNoise(white);
    const clatterBand = filter('bandpass', 2200, 0.9);
    const clatterGain = gain(0);
    const clatterLfo = ctx.createOscillator();
    clatterLfo.type = 'sawtooth';
    const clatterDepth = gain(0.0);
    clatterLfo.connect(clatterDepth);
    clatterDepth.connect(clatterGain.gain);
    clatterSrc.connect(clatterBand);
    clatterBand.connect(clatterGain);
    clatterGain.connect(cabMuffle);

    const roarSrc = loopNoise(brown);
    const roarFilter = filter('lowpass', 400, 0.8);
    const roarGain = gain(0);
    roarSrc.connect(roarFilter);
    roarFilter.connect(roarGain);
    roarGain.connect(cabMuffle);

    const turbo = ctx.createOscillator();
    turbo.type = 'sine';
    turbo.frequency.value = 2500;
    const turboGain = gain(0);
    turbo.connect(turboGain);
    turboGain.connect(cabMuffle);

    const rollSrc = loopNoise(brown);
    const rollFilter = filter('lowpass', 250, 0.6);
    const rollGain = gain(0);
    rollSrc.connect(rollFilter);
    rollFilter.connect(rollGain);
    rollGain.connect(master);
    const windSrc = loopNoise(white);
    const windFilter = filter('bandpass', 700, 0.5);
    const windGain = gain(0);
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);

    const retarderSrc = loopNoise(white);
    const retarderFilter = filter('bandpass', 400, 2.5);
    const retarderGain = gain(0);
    retarderSrc.connect(retarderFilter);
    retarderFilter.connect(retarderGain);
    retarderGain.connect(cabMuffle);

    const ambSrc = loopNoise(brown);
    const ambFilter = filter('lowpass', 380, 0.5);
    const ambGain = gain(0);
    ambSrc.connect(ambFilter);
    ambFilter.connect(ambGain);
    ambGain.connect(master);
    const hum = loopNoise(white);
    const humFilter = filter('bandpass', 1400, 0.4);
    const humGain = gain(0);
    hum.connect(humFilter);
    humFilter.connect(humGain);
    humGain.connect(master);

    const hornA = ctx.createOscillator();
    const hornB = ctx.createOscillator();
    hornA.type = 'sawtooth';
    hornB.type = 'sawtooth';
    hornA.frequency.value = 311;
    hornB.frequency.value = 392;
    const hornMix = gain(0.5);
    const hornShape = ctx.createWaveShaper();
    hornShape.curve = shaperCurve(2.5);
    const hornBand = filter('bandpass', 900, 0.8);
    const hornGain = gain(0);
    hornA.connect(hornMix);
    hornB.connect(hornMix);
    hornMix.connect(hornShape);
    hornShape.connect(hornBand);
    hornBand.connect(hornGain);
    hornGain.connect(master);

    const beeper = ctx.createOscillator();
    beeper.type = 'square';
    beeper.frequency.value = 1150;
    const beeperFilter = filter('bandpass', 1150, 3);
    const beeperGain = gain(0);
    beeper.connect(beeperFilter);
    beeperFilter.connect(beeperGain);
    beeperGain.connect(master);

    const rumbleSrc = loopNoise(brown);
    const rumbleFilter = filter('lowpass', 95, 0.9);
    const rumbleGain = gain(0);
    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(master);

    const rattleSrc = loopNoise(white);
    const rattleBand = filter('bandpass', 2900, 2.6);
    const rattleGain = gain(0);
    const rattleLfo = ctx.createOscillator();
    rattleLfo.type = 'square';
    rattleLfo.frequency.value = 13;
    const rattleDepth = gain(0);
    rattleLfo.connect(rattleDepth);
    rattleDepth.connect(rattleGain.gain);
    rattleSrc.connect(rattleBand);
    rattleBand.connect(rattleGain);
    rattleGain.connect(master);

    const acSrc = loopNoise(white);
    const acBand = filter('bandpass', 540, 0.55);
    const acGain = gain(0);
    acSrc.connect(acBand);
    acBand.connect(acGain);
    acGain.connect(master);
    const acHissSrc = loopNoise(white);
    const acHiss = filter('highpass', 3800, 0.5);
    const acHissGain = gain(0);
    acHissSrc.connect(acHiss);
    acHiss.connect(acHissGain);
    acHissGain.connect(master);
    const acDrone = ctx.createOscillator();
    acDrone.type = 'triangle';
    acDrone.frequency.value = 98;
    const acDroneGain = gain(0);
    acDrone.connect(acDroneGain);
    acDroneGain.connect(master);

    const streetSrc = loopNoise(white);
    const streetBand = filter('bandpass', 1100, 0.45);
    const streetGain = gain(0);
    streetSrc.connect(streetBand);
    streetBand.connect(streetGain);
    streetGain.connect(master);

    const voiceBus = gain(1);
    const voiceTone = filter('lowpass', 3600, 0.6);
    voiceBus.connect(voiceTone);
    voiceTone.connect(master);

    const whineA = ctx.createOscillator();
    whineA.type = 'sine';
    const whineB = ctx.createOscillator();
    whineB.type = 'triangle';
    const whineMix = gain(0);
    const whineBGain = gain(0.35);
    const whineTone = filter('bandpass', 900, 0.7);
    whineA.connect(whineMix);
    whineB.connect(whineBGain);
    whineBGain.connect(whineMix);
    whineMix.connect(whineTone);
    whineTone.connect(cabMuffle);
    const inverterSrc = loopNoise(white);
    const inverterBand = filter('bandpass', 4200, 3);
    const inverterGain = gain(0);
    inverterSrc.connect(inverterBand);
    inverterBand.connect(inverterGain);
    inverterGain.connect(cabMuffle);

    const sfxBus = gain(SFX_LEVEL);
    const sfxTone = filter('lowpass', 7000, 0.5);
    sfxBus.connect(sfxTone);
    sfxTone.connect(comp);

    const oscillators = [idleOsc, loadOsc, sub, clatterLfo, turbo, hornA, hornB, beeper, rattleLfo, acDrone, whineA, whineB];
    for (const o of oscillators) {
      o.start();
    }
    return {
      master,
      comp,
      white,
      brown,
      engineOut,
      engineBody,
      cabMuffle,
      idleOsc,
      loadOsc,
      idleGain,
      loadGain,
      sub,
      subGain,
      clatterBand,
      clatterGain,
      clatterLfo,
      clatterDepth,
      roarFilter,
      roarGain,
      turbo,
      turboGain,
      rollFilter,
      rollGain,
      windGain,
      retarderFilter,
      retarderGain,
      ambGain,
      humGain,
      hornGain,
      beeperGain,
      rumbleFilter,
      rumbleGain,
      rattleGain,
      rattleDepth,
      rattleLfo,
      acGain,
      acBand,
      acHissGain,
      acDrone,
      acDroneGain,
      streetGain,
      streetBand,
      voiceBus,
      whineA,
      whineB,
      whineMix,
      whineTone,
      inverterGain,
      inverterBand,
      sfxBus,
      sources: [clatterSrc, roarSrc, rollSrc, windSrc, retarderSrc, ambSrc, hum, rumbleSrc, rattleSrc, acSrc, acHissSrc, streetSrc, inverterSrc, ...oscillators]
    };
  }

  function start() {
    if (disposed) {
      return Promise.resolve(false);
    }
    try {
      if (!ctx) {
        const Ctor = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
        if (!Ctor) {
          return Promise.resolve(false);
        }
        ctx = new Ctor({ latencyHint: 'interactive' });
        nodes = build();
        last.started = true;
      }
      if (ctx.state === 'suspended') {
        return ctx.resume().then(() => true, () => false);
      }
      return Promise.resolve(true);
    } catch (error) {
      console.warn('Audio could not start', error);
      return Promise.resolve(false);
    }
  }

  function ready() {
    return !!(ctx && nodes && !disposed);
  }

  function burst(options) {
    const t0 = now() + (options.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = options.brown ? nodes.brown : nodes.white;
    src.loop = true;
    const f = filter(options.type || 'bandpass', options.frequency || 2000, options.q === undefined ? 0.7 : options.q);
    const g = gain(0);
    src.connect(f);
    f.connect(g);
    g.connect(options.out || (options.muffled ? nodes.cabMuffle : nodes.master));
    const peak = options.level || 0.2;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + (options.attack || 0.005));
    g.gain.setTargetAtTime(0, t0 + (options.attack || 0.005) + (options.hold || 0), (options.decay || 0.2) / 3);
    if (options.sweepTo) {
      f.frequency.setValueAtTime(options.frequency, t0);
      f.frequency.exponentialRampToValueAtTime(options.sweepTo, t0 + (options.hold || 0) + (options.decay || 0.2));
    }
    const length = (options.attack || 0.005) + (options.hold || 0) + (options.decay || 0.2) * 1.5 + 0.05;
    src.start(t0, Math.random() * 1.5, length);
    src.onended = () => {
      src.disconnect();
      f.disconnect();
      g.disconnect();
    };
  }

  function tone(options) {
    const t0 = now() + (options.delay || 0);
    const o = ctx.createOscillator();
    o.type = options.wave || 'sine';
    o.frequency.setValueAtTime(options.frequency, t0);
    if (options.sweepTo) {
      o.frequency.exponentialRampToValueAtTime(options.sweepTo, t0 + (options.duration || 0.2));
    }
    const g = gain(0);
    o.connect(g);
    g.connect(options.out || nodes.master);
    const peak = options.level || 0.1;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + (options.attack || 0.004));
    if (options.hold) {
      g.gain.setValueAtTime(peak, t0 + (options.attack || 0.004) + options.hold);
    }
    g.gain.setTargetAtTime(0, t0 + (options.attack || 0.004) + (options.hold || 0), (options.decay || 0.3) / 4);
    const stop = t0 + (options.attack || 0.004) + (options.hold || 0) + (options.decay || 0.3) * 1.5 + 0.05;
    o.start(t0);
    o.stop(stop);
    o.onended = () => {
      o.disconnect();
      g.disconnect();
    };
  }

  function hiss(seconds = 0.7, level = 0.16) {
    if (!ready()) {
      return;
    }
    last.hissAt = now();
    burst({ type: 'highpass', frequency: 2600, q: 0.5, level, attack: 0.01, hold: seconds * 0.25, decay: seconds, muffled: false });
    burst({ type: 'bandpass', frequency: 5200, q: 0.8, level: level * 0.5, attack: 0.01, hold: seconds * 0.2, decay: seconds * 0.8 });
  }

  function thunk(delay) {
    tone({ frequency: 120, sweepTo: 45, level: 0.25, attack: 0.003, decay: 0.18, duration: 0.15, delay });
    burst({ type: 'lowpass', frequency: 600, level: 0.12, attack: 0.002, decay: 0.08, delay, brown: true });
  }

  function door(open) {
    if (!ready()) {
      return;
    }
    const t = now();
    if (last.door === !!open && t - last.doorAt < 1.0) {
      return;
    }
    last.door = !!open;
    last.doorAt = t;
    if (profile.door === 'slide') {
      slideDoor(open, null);
      return;
    }
    if (open) {
      tone({ frequency: 1318, level: 0.08, decay: 0.9 });
      tone({ frequency: 1046, level: 0.08, decay: 1.1, delay: 0.32 });
      burst({ type: 'bandpass', frequency: 1700, q: 0.6, level: 0.14, attack: 0.02, hold: 0.5, decay: 0.9, delay: 0.1 });
      thunk(2.3);
    } else {
      for (let i = 0; i < 3; i++) {
        tone({ frequency: 2200, wave: 'square', level: 0.035, attack: 0.002, hold: 0.1, decay: 0.03, delay: i * 0.28 });
      }
      burst({ type: 'bandpass', frequency: 1500, q: 0.6, level: 0.14, attack: 0.02, hold: 0.6, decay: 0.9, delay: 0.5 });
      thunk(2.4);
    }
  }

  function slideDoor(open, out) {
    burst({ type: 'bandpass', frequency: open ? 420 : 520, sweepTo: open ? 260 : 700, q: 0.9, level: 0.09, attack: 0.03, hold: 0.55, decay: 0.25, brown: true, out });
    burst({ type: 'bandpass', frequency: 1900, q: 2.5, level: 0.025, attack: 0.05, hold: 0.45, decay: 0.2, out });
    if (open) {
      burst({ type: 'bandpass', frequency: 2600, q: 3, level: 0.07, attack: 0.001, decay: 0.04, out });
      tone({ frequency: 160, sweepTo: 80, level: 0.12, attack: 0.002, decay: 0.12, duration: 0.1, delay: 0.75, out });
    } else {
      tone({ frequency: 140, sweepTo: 55, level: 0.2, attack: 0.002, decay: 0.16, duration: 0.12, delay: 0.72, out });
      burst({ type: 'lowpass', frequency: 700, level: 0.1, attack: 0.002, decay: 0.08, delay: 0.72, brown: true, out });
      burst({ type: 'bandpass', frequency: 3000, q: 3, level: 0.05, attack: 0.001, decay: 0.03, delay: 0.76, out });
    }
  }

  function pneumatic(open, out) {
    burst({ type: 'highpass', frequency: 2400, q: 0.5, level: 0.11, attack: 0.008, hold: 0.12, decay: 0.45, out });
    burst({ type: 'bandpass', frequency: open ? 1500 : 1300, q: 0.6, level: 0.09, attack: 0.02, hold: 0.35, decay: 0.6, delay: 0.05, out });
    tone({ frequency: open ? 110 : 130, sweepTo: 42, level: open ? 0.16 : 0.22, attack: 0.003, decay: 0.2, duration: 0.15, delay: open ? 0.75 : 0.9, out });
    burst({ type: 'lowpass', frequency: 500, level: 0.08, attack: 0.002, decay: 0.09, delay: open ? 0.75 : 0.9, brown: true, out });
  }

  function kneelSound(down, out) {
    if (down) {
      burst({ type: 'lowpass', frequency: 2600, sweepTo: 700, q: 0.6, level: 0.08, attack: 0.05, hold: 0.6, decay: 0.9, out });
      burst({ type: 'highpass', frequency: 3500, q: 0.5, level: 0.03, attack: 0.05, hold: 0.4, decay: 0.6, out });
    } else {
      burst({ type: 'bandpass', frequency: 300, sweepTo: 520, q: 1.2, level: 0.05, attack: 0.15, hold: 0.7, decay: 0.4, brown: true, out });
      tone({ frequency: 95, level: 0.03, attack: 0.1, hold: 0.6, decay: 0.3, out });
    }
  }

  function validatorBeep(out) {
    tone({ frequency: 1760, wave: 'triangle', level: 0.05, attack: 0.004, hold: 0.07, decay: 0.05, out });
    tone({ frequency: 2349, wave: 'sine', level: 0.03, attack: 0.004, hold: 0.06, decay: 0.05, delay: 0.11, out });
  }

  function contactor(level, out) {
    burst({ type: 'bandpass', frequency: 2100, q: 1.8, level: 0.06 * level, attack: 0.001, decay: 0.025, out });
    tone({ frequency: 190, sweepTo: 90, level: 0.05 * level, attack: 0.001, decay: 0.06, duration: 0.05, out });
    burst({ type: 'bandpass', frequency: 4300, q: 2.5, level: 0.03 * level, attack: 0.001, decay: 0.02, delay: 0.035, out });
  }

  function chord(freqs, opts, out) {
    for (let i = 0; i < freqs.length; i++) {
      tone({ frequency: freqs[i], wave: opts.wave || 'sine', level: opts.level, attack: opts.attack || 0.006, hold: opts.hold || 0, decay: opts.decay || 0.5, delay: (opts.delay || 0) + i * (opts.spread || 0), out });
    }
  }

  function sfx(name) {
    if (disposed || !SFX_NAMES.includes(name)) {
      return false;
    }
    if (!ctx || !nodes) {
      start();
      if (!ready()) {
        return false;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const t = now();
    const gap = name === 'ui_hover' ? 0.06 : name === 'cash_tick' ? 0.045 : 0.03;
    if (t - (last.sfxAt[name] || -10) < gap) {
      return false;
    }
    last.sfxAt[name] = t;
    const out = nodes.sfxBus;
    switch (name) {
      case 'coin':
        tone({ frequency: 1318.5, wave: 'triangle', level: 0.06, attack: 0.003, decay: 0.12, out });
        tone({ frequency: 1975.5, wave: 'sine', level: 0.07, attack: 0.003, decay: 0.35, delay: 0.07, out });
        tone({ frequency: 3951, wave: 'sine', level: 0.012, attack: 0.003, decay: 0.25, delay: 0.07, out });
        break;
      case 'cash_tick':
        tone({ frequency: 2093, wave: 'triangle', level: 0.03, attack: 0.002, decay: 0.05, out });
        break;
      case 'cash_total':
        chord([523.25, 659.25, 783.99, 1046.5], { wave: 'triangle', level: 0.05, decay: 0.3, spread: 0.07 }, out);
        chord([1046.5, 1318.5, 1568], { level: 0.03, delay: 0.3, hold: 0.15, decay: 0.9 }, out);
        break;
      case 'levelup':
        chord([392, 523.25, 659.25, 783.99, 1046.5], { wave: 'triangle', level: 0.05, decay: 0.35, spread: 0.085 }, out);
        chord([1046.5, 1318.5, 1568, 2093], { level: 0.028, delay: 0.43, hold: 0.25, decay: 1.2 }, out);
        burst({ type: 'highpass', frequency: 6000, level: 0.012, attack: 0.08, hold: 0.2, decay: 0.8, delay: 0.43, out });
        break;
      case 'unlock':
        tone({ frequency: 783.99, wave: 'triangle', level: 0.06, decay: 0.25, out });
        tone({ frequency: 1174.7, wave: 'triangle', level: 0.06, hold: 0.12, decay: 0.7, delay: 0.12, out });
        tone({ frequency: 2349.3, level: 0.018, hold: 0.1, decay: 0.6, delay: 0.12, out });
        burst({ type: 'highpass', frequency: 7000, level: 0.012, attack: 0.03, hold: 0.1, decay: 0.5, delay: 0.12, out });
        break;
      case 'perfect_stop':
        tone({ frequency: 1568, level: 0.06, attack: 0.002, decay: 1.1, out });
        tone({ frequency: 3136, level: 0.018, attack: 0.002, decay: 0.6, out });
        tone({ frequency: 2093, level: 0.04, attack: 0.002, decay: 1.0, delay: 0.14, out });
        break;
      case 'mission_done':
        chord([659.25, 830.61, 987.77], { wave: 'triangle', level: 0.05, decay: 0.3, spread: 0.1 }, out);
        tone({ frequency: 1318.5, level: 0.05, hold: 0.2, decay: 0.9, delay: 0.32, out });
        tone({ frequency: 1975.5, level: 0.02, hold: 0.2, decay: 0.7, delay: 0.32, out });
        break;
      case 'achievement':
        chord([523.25, 659.25, 783.99], { wave: 'triangle', level: 0.045, hold: 0.1, decay: 0.5 }, out);
        chord([1046.5, 1318.5, 1568], { level: 0.035, delay: 0.22, hold: 0.3, decay: 1.3, spread: 0.05 }, out);
        burst({ type: 'highpass', frequency: 6500, level: 0.01, attack: 0.1, hold: 0.3, decay: 0.9, delay: 0.22, out });
        break;
      case 'purchase':
        burst({ type: 'bandpass', frequency: 3200, q: 1.5, level: 0.05, attack: 0.001, decay: 0.06, out });
        tone({ frequency: 1568, wave: 'triangle', level: 0.05, decay: 0.25, delay: 0.04, out });
        tone({ frequency: 2093, level: 0.055, hold: 0.05, decay: 0.6, delay: 0.12, out });
        tone({ frequency: 2637, level: 0.02, hold: 0.05, decay: 0.5, delay: 0.12, out });
        break;
      case 'warning':
        tone({ frequency: 523.25, wave: 'triangle', level: 0.055, hold: 0.08, decay: 0.25, out });
        tone({ frequency: 392, wave: 'triangle', level: 0.055, hold: 0.1, decay: 0.4, delay: 0.2, out });
        break;
      case 'ui_click':
        tone({ frequency: 1200, level: 0.03, attack: 0.001, decay: 0.035, out });
        tone({ frequency: 2400, level: 0.008, attack: 0.001, decay: 0.02, out });
        break;
      case 'ui_hover':
        tone({ frequency: 1760, level: 0.01, attack: 0.002, decay: 0.03, out });
        break;
      case 'door_open':
        if (profile.door === 'slide') {
          slideDoor(true, out);
        } else {
          pneumatic(true, out);
        }
        break;
      case 'door_close':
        if (profile.door === 'slide') {
          slideDoor(false, out);
        } else {
          pneumatic(false, out);
        }
        break;
      case 'kneel':
        kneelSound(true, out);
        break;
      case 'ticket_beep':
        validatorBeep(out);
        break;
      case 'dewire':
        burst({ type: 'bandpass', frequency: 2800, q: 0.8, level: 0.06, attack: 0.001, decay: 0.12, out });
        burst({ type: 'highpass', frequency: 5000, level: 0.03, attack: 0.001, hold: 0.05, decay: 0.2, delay: 0.02, out });
        tone({ frequency: 220, sweepTo: 110, wave: 'triangle', level: 0.06, attack: 0.002, decay: 0.3, duration: 0.25, delay: 0.1, out });
        tone({ frequency: 90, sweepTo: 45, level: 0.12, attack: 0.002, decay: 0.2, duration: 0.15, delay: 0.55, out });
        break;
      case 'rewire':
        burst({ type: 'bandpass', frequency: 600, sweepTo: 1200, q: 1, level: 0.04, attack: 0.1, hold: 0.6, decay: 0.3, brown: true, out });
        contactor(1, out);
        break;
      case 'contactor':
        contactor(1, out);
        break;
      default:
        return false;
    }
    return true;
  }

  function setVehicle(engineName) {
    profileName = PROFILES[engineName] ? engineName : 'diesel';
    profile = PROFILES[profileName];
    engineOn = false;
    if (ready() && last.wavesFor !== profile.cylinders) {
      nodes.idleOsc.setPeriodicWave(engineWave(ctx, false, profile.cylinders));
      nodes.loadOsc.setPeriodicWave(engineWave(ctx, true, profile.cylinders));
      last.wavesFor = profile.cylinders;
    }
    if (ready()) {
      set(nodes.engineOut.gain, 0, 0.05);
      set(nodes.whineMix.gain, 0, 0.05);
      set(nodes.inverterGain.gain, 0, 0.05);
    }
    return profileName;
  }

  function tick(on = true) {
    if (!ready()) {
      return;
    }
    const t = now();
    if (t - last.tickAt < 0.05) {
      return;
    }
    last.tickAt = t;
    burst({ type: 'bandpass', frequency: on ? 3200 : 2400, q: 2.5, level: 0.22, attack: 0.001, decay: 0.012 });
    tone({ frequency: on ? 900 : 700, level: 0.05, attack: 0.001, decay: 0.02 });
  }

  function horn(on) {
    if (!ready()) {
      return;
    }
    const flag = !!on;
    if (flag === last.horn) {
      return;
    }
    last.horn = flag;
    set(nodes.hornGain.gain, flag ? 0.22 : 0, flag ? 0.015 : 0.04);
  }

  function bell() {
    if (!ready()) {
      return;
    }
    tone({ frequency: 1567, level: 0.09, attack: 0.002, decay: 1.4 });
    tone({ frequency: 3134, level: 0.03, attack: 0.002, decay: 0.7 });
    tone({ frequency: 4700, level: 0.012, attack: 0.002, decay: 0.4 });
  }

  function crash(speed) {
    if (!ready()) {
      return;
    }
    const level = clamp(0.15 + speed * 0.05, 0.15, 0.6);
    burst({ type: 'lowpass', frequency: 900, level, attack: 0.002, decay: 0.5, brown: true });
    burst({ type: 'bandpass', frequency: 2500, q: 0.4, level: level * 0.6, attack: 0.002, decay: 0.35 });
    tone({ frequency: 80, sweepTo: 35, level: level * 0.8, attack: 0.002, decay: 0.3, duration: 0.25 });
  }

  function bump(level, rear) {
    if (!ready()) {
      return;
    }
    const cab = view === 'cab';
    const l = clamp(level, 0, 1.5);
    const near = cab ? (rear ? 0.7 : 1) : 0.55;
    tone({ frequency: 72, sweepTo: 36, level: (0.1 + 0.26 * l) * near, attack: 0.003, decay: 0.22, duration: 0.16 });
    burst({ type: 'lowpass', frequency: 320, level: (0.06 + 0.16 * l) * near, attack: 0.002, decay: 0.12, brown: true });
    if (l > 0.25) {
      const clank = (0.02 + 0.05 * l) * (cab ? 1 : 0.4);
      burst({ type: 'bandpass', frequency: 2400 + Math.random() * 1400, q: 4, level: clank, attack: 0.001, decay: 0.05, delay: 0.03 });
      burst({ type: 'bandpass', frequency: 3600 + Math.random() * 1600, q: 5, level: clank * 0.7, attack: 0.001, decay: 0.04, delay: 0.07 + Math.random() * 0.05 });
      burst({ type: 'bandpass', frequency: 700, q: 0.8, level: 0.03 * l * near, attack: 0.01, hold: 0.04, decay: 0.2, delay: 0.05 });
    }
  }

  function voice(options = {}) {
    if (!ready()) {
      return;
    }
    const t = now();
    if (t - last.voiceAt < 0.15) {
      return;
    }
    last.voiceAt = t;
    const pitch = clamp(options.pitch || 1, 0.5, 2.2);
    const contour = MOOD_CONTOUR[options.mood] || MOOD_CONTOUR.talk;
    const syllables = clamp(Math.round(options.syllables || 3), 1, 6);
    const base = 118 * pitch;
    const loud = clamp(options.level === undefined ? 1 : options.level, 0, 2) * (view === 'cab' ? 1 : 0.55);
    const seed = (options.seed | 0) >>> 0;
    let at = t + 0.02;
    for (let k = 0; k < syllables; k++) {
      const p = syllables > 1 ? k / (syllables - 1) : 0;
      const shape = p < 0.5 ? contour[0] + (contour[1] - contour[0]) * p * 2 : contour[1] + (contour[2] - contour[1]) * (p - 0.5) * 2;
      const dur = 0.085 + ((seed >>> (k * 3)) & 7) * 0.011;
      const vowel = VOWELS[(seed + k * 5 + Math.floor(Math.random() * 3)) % VOWELS.length];
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      const f = base * shape * (0.97 + Math.random() * 0.06);
      o.frequency.setValueAtTime(f, at);
      o.frequency.linearRampToValueAtTime(f * (p > 0.8 ? contour[2] / contour[1] : 0.985), at + dur);
      const f1 = filter('bandpass', vowel[0] * (pitch > 1.3 ? 1.12 : 1), 4.5);
      const f2 = filter('bandpass', vowel[1] * (pitch > 1.3 ? 1.1 : 1), 6);
      const g = gain(0);
      const g2 = gain(0.55);
      o.connect(f1);
      o.connect(f2);
      f1.connect(g);
      f2.connect(g2);
      g2.connect(g);
      g.connect(nodes.voiceBus);
      const peak = 0.11 * loud;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(peak, at + 0.018);
      g.gain.setValueAtTime(peak * 0.85, at + dur * 0.7);
      g.gain.linearRampToValueAtTime(0, at + dur);
      o.start(at);
      o.stop(at + dur + 0.02);
      o.onended = () => {
        o.disconnect();
        f1.disconnect();
        f2.disconnect();
        g2.disconnect();
        g.disconnect();
      };
      at += dur + 0.025 + Math.random() * 0.03;
    }
  }

  function climateClick(on) {
    if (!ready()) {
      return;
    }
    tick(on);
    burst({ type: 'bandpass', frequency: on ? 500 : 420, q: 0.6, level: 0.05, attack: on ? 0.4 : 0.02, hold: 0.1, decay: on ? 0.3 : 0.6 });
  }

  function windowSlide(open) {
    if (!ready()) {
      return;
    }
    burst({ type: 'bandpass', frequency: open ? 900 : 1300, sweepTo: open ? 1500 : 800, q: 1.2, level: 0.05, attack: 0.05, hold: 0.25, decay: 0.2 });
    tone({ frequency: 180, level: 0.03, attack: 0.002, decay: 0.08, delay: 0.42 });
  }

  function setMuted(m) {
    muted = !!m;
    if (ready()) {
      set(nodes.master.gain, muted ? 0 : MASTER_LEVEL, 0.03);
    }
  }

  function setView(mode) {
    view = mode;
  }

  function electricMotor(dt, s) {
    const cab = view === 'cab';
    const rpm = clamp(s.rpm || 0, 0, 4500);
    const load = clamp(s.load === undefined ? s.throttle || 0 : s.load, 0, 1);
    const regen = clamp(s.regen || 0, 0, 1);
    const spin = clamp(rpm / 600, 0, 1);
    const drive = Math.max(load, regen * 0.8);
    const fA = 140 + rpm * 0.3;
    set(nodes.whineA.frequency, fA, 0.04);
    set(nodes.whineB.frequency, fA * 2.02, 0.04);
    set(nodes.whineTone.frequency, 500 + rpm * 0.35, 0.1);
    set(nodes.whineMix.gain, spin * (0.012 + 0.05 * drive) * (cab ? 0.8 : 1), 0.06);
    set(nodes.inverterBand.frequency, 3600 + rpm * 0.25, 0.1);
    set(nodes.inverterGain.gain, (drive > 0.02 ? 0.006 + 0.012 * drive : 0) * (cab ? 1 : 0.6), 0.05);
    set(nodes.engineOut.gain, 0, 0.1);
    set(nodes.clatterGain.gain, 0, 0.1);
    set(nodes.roarGain.gain, 0, 0.1);
    set(nodes.turboGain.gain, 0, 0.1);
    const active = (s.throttle || 0) > 0.03 || regen > 0.05;
    if (active !== (last.drive > 0)) {
      contactor(cab ? 0.9 : 0.5, null);
      last.drive = active ? 1 : 0;
    }
    last.throttle = s.throttle || 0;
  }

  function engine(dt, s) {
    if (profile.electric) {
      electricMotor(dt, s);
      return;
    }
    if (last.wavesFor !== profile.cylinders) {
      nodes.idleOsc.setPeriodicWave(engineWave(ctx, false, profile.cylinders));
      nodes.loadOsc.setPeriodicWave(engineWave(ctx, true, profile.cylinders));
      last.wavesFor = profile.cylinders;
    }
    if (!engineOn) {
      engineOn = true;
      set(nodes.whineMix.gain, 0, 0.05);
      set(nodes.inverterGain.gain, 0, 0.05);
    }
    const P = profile;
    const rpm = clamp(s.rpm || P.idle, 200, P.idle + P.span + 400);
    const load = clamp(s.load === undefined ? s.throttle || 0 : s.load, 0, 1);
    const cycle = rpm / 120;
    const firing = rpm * P.cylinders / 120;
    nodes.idleOsc.frequency.setTargetAtTime(cycle, ctx.currentTime, 0.03);
    nodes.loadOsc.frequency.setTargetAtTime(cycle, ctx.currentTime, 0.03);
    nodes.sub.frequency.setTargetAtTime(firing, ctx.currentTime, 0.03);
    nodes.clatterLfo.frequency.setTargetAtTime(firing, ctx.currentTime, 0.03);
    const rpmN = clamp((rpm - P.idle) / P.span, 0, 1);
    const cab = view === 'cab';
    set(nodes.idleGain.gain, 0.55 * (1 - load * 0.6));
    set(nodes.loadGain.gain, 0.12 + 0.55 * load);
    set(nodes.subGain.gain, (0.18 + 0.12 * load) * P.sub);
    set(nodes.engineBody.frequency, P.body + rpmN * P.bodyRpm + load * P.bodyLoad);
    set(nodes.engineOut.gain, (0.16 + 0.1 * rpmN + 0.16 * load) * (cab ? 0.75 : 1) * P.level);
    set(nodes.clatterGain.gain, (0.012 + 0.02 * (1 - rpmN) + 0.015 * load) * P.clatter);
    set(nodes.clatterDepth.gain, (0.02 + 0.02 * load) * P.clatter);
    set(nodes.clatterBand.frequency, 1700 + rpmN * 1200);
    set(nodes.roarFilter.frequency, 220 + rpmN * 500 + load * 400);
    set(nodes.roarGain.gain, (0.04 + 0.22 * load * (0.4 + rpmN)) * P.roar);
    const boostTarget = load * clamp((rpm - P.idle - 300) / (P.span * 0.65), 0, 1);
    last.boost += (boostTarget - last.boost) * (1 - Math.exp(-dt / (boostTarget > last.boost ? 0.7 : 0.35)));
    set(nodes.turbo.frequency, (1800 + last.boost * 5200) * (P.turbo > 1 ? 1.15 : 1), 0.1);
    set(nodes.turboGain.gain, (0.004 + last.boost * last.boost * 0.022) * P.turbo);
    if (last.throttle > 0.6 && (s.throttle || 0) < 0.1 && last.boost > 0.45 && P.turbo > 0) {
      burst({ type: 'bandpass', frequency: 3500, q: 0.7, level: 0.06 * last.boost * Math.min(1, P.turbo), attack: 0.01, hold: 0.05, decay: 0.35, muffled: true });
    }
    last.throttle = s.throttle || 0;
  }

  function road(s) {
    const v = Math.abs(s.speed || 0);
    const cab = view === 'cab';
    const open = s.windowsOpen === true;
    const inside = cab && !open;
    set(nodes.cabMuffle.frequency, cab ? (open ? 2600 : 1100) : 9000, 0.1);
    set(nodes.rollFilter.frequency, 180 + v * 22 + (open ? 120 : 0));
    set(nodes.rollGain.gain, clamp(v / 16, 0, 1.4) * (cab ? (open ? 0.26 : 0.18) : 0.24));
    set(nodes.windGain.gain, clamp((v - 8) / 20, 0, 1) * 0.05 + (cab && open ? clamp(v / 14, 0, 1.2) * 0.05 : 0));
    const ret = clamp(s.retarder || 0, 0, 1) * clamp(v / 8, 0, 1);
    set(nodes.retarderFilter.frequency, 250 + v * 18);
    set(nodes.retarderGain.gain, ret * 0.05);
    set(nodes.ambGain.gain, inside ? 0.03 : cab ? 0.065 : 0.055, 0.3);
    set(nodes.humGain.gain, inside ? 0.003 : cab ? 0.009 : 0.007, 0.3);
    set(nodes.streetGain.gain, cab && open ? 0.012 : 0, 0.4);
    const rough = clamp(s.roadRough || 0, 0, 1);
    const heaveV = Math.abs(s.heaveVel || 0);
    const motion = clamp(v / 12, 0, 1.4);
    set(nodes.rumbleGain.gain, (rough * motion * 0.16 + clamp(heaveV * 2.2, 0, 0.25)) * (cab ? 1 : 0.6), 0.04);
    set(nodes.rumbleFilter.frequency, 70 + v * 3);
    const rattle = clamp(rough * motion * 0.5 + clamp((s.bumpAccel || 0) / 6, 0, 1) * 0.6, 0, 1);
    set(nodes.rattleGain.gain, rattle * (cab ? 0.016 : 0.004), 0.03);
    set(nodes.rattleDepth.gain, rattle * (cab ? 0.014 : 0.004), 0.03);
    set(nodes.rattleLfo.frequency, 9 + v * 0.9 + Math.random() * 4, 0.05);
  }

  function climate(s) {
    const cab = view === 'cab';
    const ac = s.ac === true;
    const load = clamp(s.acLoad || 0, 0, 1);
    set(nodes.acGain.gain, ac ? (cab ? 0.05 + 0.03 * load : 0.012) : 0, 0.5);
    set(nodes.acHissGain.gain, ac ? (cab ? 0.006 + 0.005 * load : 0.001) : 0, 0.5);
    set(nodes.acDroneGain.gain, ac ? (cab ? 0.012 : 0.02) * load : 0, 0.8);
    set(nodes.acDrone.frequency, 92 + load * 14, 0.5);
    set(nodes.acBand.frequency, 480 + load * 160, 0.5);
    if (last.ac !== null && ac !== last.ac) {
      climateClick(ac);
    }
    last.ac = ac;
    const open = s.windowsOpen === true;
    if (last.windows !== null && open !== last.windows && cab) {
      windowSlide(open);
    }
    last.windows = open;
  }

  function events(dt, s) {
    const t = now();
    if (typeof s.doorTarget === 'boolean' && s.doorTarget !== last.door) {
      if (last.door !== null || s.doorTarget) {
        door(s.doorTarget);
      } else {
        last.door = s.doorTarget;
      }
    }
    const lamp = !!s.indicatorLamp;
    if (lamp !== last.lamp) {
      last.lamp = lamp;
      tick(lamp);
    }
    horn(!!s.horn);
    const pressure = s.brakePressure || 0;
    if (last.pressure > 0.3 && pressure < 0.12 && Math.abs(s.speed || 0) < 1.5 && t - last.hissAt > HISS_GAP) {
      hiss(0.55, 0.12);
    }
    last.pressure = pressure;
    if (typeof s.parkingBrake === 'boolean') {
      if (last.parking !== null && s.parkingBrake !== last.parking) {
        hiss(s.parkingBrake ? 1.1 : 0.5, s.parkingBrake ? 0.2 : 0.12);
      }
      last.parking = s.parkingBrake;
    }
    if (s.stopRequest && !last.stop) {
      bell();
    }
    last.stop = !!s.stopRequest;
    const hits = s.collisionCount || 0;
    if (hits > last.collisions) {
      crash(s.lastImpactSpeed || 2);
    }
    last.collisions = hits;
    if (s.gear !== last.gear) {
      if (s.gear === 'D' || s.gear === 'R') {
        thunk(0);
      }
      last.gear = s.gear;
      last.beep = 0;
    }
    if (s.gear === 'R') {
      last.beep -= dt;
      if (last.beep <= 0) {
        last.beep += BEEP_PERIOD;
        const g = nodes.beeperGain.gain;
        const peak = view === 'cab' ? (s.windowsOpen ? 0.03 : 0.016) : 0.05;
        g.cancelScheduledValues(t);
        g.setValueAtTime(0, t);
        g.linearRampToValueAtTime(peak, t + 0.01);
        g.setValueAtTime(peak, t + 0.42);
        g.linearRampToValueAtTime(0, t + 0.45);
      }
    }
    const bumps = s.bumpHits || 0;
    if (bumps > last.bumps && Math.abs(s.speed || 0) > 0.8) {
      bump(s.bumpHitLevel || 0.3, s.bumpHitWheel >= 2);
    }
    last.bumps = bumps;
    const kneel = s.kneel || 0;
    if (kneel > 0.02 && last.kneel <= 0.02) {
      kneelSound(true, null);
    } else if (kneel < 0.98 && last.kneel >= 0.98) {
      kneelSound(false, null);
    }
    last.kneel = kneel;
    const pax = Number.isFinite(s.passengers) ? s.passengers : -1;
    if (pax > last.passengers && last.passengers >= 0 && (s.doorProgress || 0) > 0.5 && t - last.beepAt > 0.3) {
      last.beepAt = t;
      validatorBeep(null);
    }
    last.passengers = pax;
    if (typeof s.dewired === 'boolean' && profile.electric) {
      if (last.dewired !== null && s.dewired !== last.dewired) {
        sfx(s.dewired ? 'dewire' : 'rewire');
      }
      last.dewired = s.dewired;
    }
  }

  function update(dt, busState) {
    if (!ready() || !busState) {
      return;
    }
    const step = clamp(dt || 0, 0, 0.1);
    engine(step, busState);
    road(busState);
    climate(busState);
    events(step, busState);
  }

  function dispose() {
    if (disposed) {
      return;
    }
    disposed = true;
    if (nodes) {
      for (const src of nodes.sources) {
        try {
          src.stop();
        } catch (error) {
          continue;
        }
      }
    }
    if (ctx && typeof ctx.close === 'function') {
      ctx.close().catch(() => {});
    }
    ctx = null;
    nodes = null;
  }

  return {
    start,
    update,
    door,
    horn,
    tick,
    hiss,
    bell,
    crash,
    bump,
    voice,
    setMuted,
    setView,
    setVehicle,
    sfx,
    sfxNames: SFX_NAMES.slice(),
    get profile() {
      return profileName;
    },
    get muted() {
      return muted;
    },
    get context() {
      return ctx;
    },
    dispose
  };
}
