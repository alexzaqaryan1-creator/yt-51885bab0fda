import { Box3, Matrix4, Raycaster, Vector3 } from 'three';
import { createWeather } from '../weather.js';
import { createBirds } from '../birds.js';
import { createFx } from './fx.js';
import { createVehicleFx } from './vehiclefx.js';

const MATERIAL_KINDS = {
  asphalt: 'road',
  roadwear: 'road',
  markingsWhite: 'marking',
  markingsYellow: 'marking',
  concrete: 'pavement',
  ballast: 'ground',
  gravel: 'ground',
  terrainCore: 'ground',
  terrainFar: 'ground',
  roof: 'roof',
  facade: 'wall',
  retainWall: 'wall',
  foliage: 'foliage',
  foliageFar: 'foliage',
  steel: 'metal',
  lamp: 'metal',
  busStop: 'metal'
};
const RESCAN = 2;
const FOG_LOW = Math.log(1e-4);
const FOG_HIGH = Math.log(1.2e-2);
const CAB_REACH = 4;

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function forEachMaterial(object, fn) {
  object.traverse((node) => {
    const m = node.material;
    if (!m) {
      return;
    }
    if (Array.isArray(m)) {
      for (const one of m) {
        fn(one, node);
      }
    } else {
      fn(m, node);
    }
  });
}

function localBounds(object) {
  const saved = object.matrix.clone();
  const savedAuto = object.matrixAutoUpdate;
  const parent = object.parent;
  object.matrixAutoUpdate = false;
  object.matrix.identity();
  object.matrixWorld.identity();
  if (parent) {
    parent.remove(object);
  }
  object.updateMatrixWorld(true);
  const box = new Box3();
  object.traverse((node) => {
    if (node.isMesh && node.visible && !node.isSkinnedMesh && node.name !== 'weather-windshield') {
      box.expandByObject(node, false);
    }
  });
  if (parent) {
    parent.add(object);
  }
  object.matrix.copy(saved);
  object.matrixAutoUpdate = savedAuto;
  object.updateMatrixWorld(true);
  return box;
}

export function createLife(app, options = {}) {
  const world = app.world;
  const materials = app.materials || {};
  let quality = world.quality || 'medium';
  const weather = createWeather({ renderer: app.renderer, scene: app.scene, camera: app.camera, atmosphere: app.atmosphere }, { quality });
  if (options.autoWeather !== false) {
    weather.setAuto(true, (Math.random() * 4294967296) >>> 0);
  }
  const fx = createFx(world);
  const birds = createBirds(world, options.flocks ? { flocks: options.flocks } : {});
  let busRef = null;
  const vfx = createVehicleFx(world, fx, {
    traffic: () => world.traffic,
    bus: () => busRef,
    electric: () => Boolean(busRef && busRef.spec && busRef.spec.electric),
    length: () => (busRef && busRef.spec ? busRef.spec.length : 12)
  });
  world.weather = weather;
  world.fx = fx;

  for (const [key, kind] of Object.entries(MATERIAL_KINDS)) {
    const m = materials[key];
    if (m) {
      weather.patchMaterial(m, kind);
    }
  }

  const ray = new Raycaster();
  const eye = new Vector3();
  const dir = new Vector3();
  const inv = new Matrix4();
  let shield = null;
  let wiperMode = 'auto';
  let wipersRunning = false;
  let wantedBefore = false;
  let trafficRef = null;
  let crowdRef = null;
  let scanClock = RESCAN;
  let view = null;
  let audioBound = false;
  let mutedNow = null;
  let crowdFactor = -1;

  function patchVehicle(object) {
    forEachMaterial(object, (m) => {
      if (m.isMeshStandardMaterial && !m.transparent && !m.userData.wxKind) {
        weather.patchMaterial(m, 'vehicle');
      }
    });
  }

  function windshieldPose(bus, box) {
    const object = bus.object3d;
    object.updateWorldMatrix(true, true);
    inv.copy(object.matrixWorld).invert();
    const eyeNode = bus.driverEye;
    const local = new Vector3(0, box.min.y + (box.max.y - box.min.y) * 0.62, box.min.z + 1.2);
    if (eyeNode) {
      eyeNode.updateWorldMatrix(true, false);
      eyeNode.getWorldPosition(eye);
      local.copy(eye).applyMatrix4(inv);
    }
    let front = box.min.z + 0.12;
    if (eyeNode) {
      dir.set(0, 0, -1).transformDirection(object.matrixWorld);
      ray.set(eye, dir);
      ray.near = 0.35;
      ray.far = CAB_REACH;
      const hits = ray.intersectObject(object, true);
      for (const hit of hits) {
        if (hit.object.isSkinnedMesh || hit.object.name === 'weather-windshield') {
          continue;
        }
        const p = hit.point.clone().applyMatrix4(inv);
        front = p.z + 0.05;
        break;
      }
    }
    const width = Math.min(2.45, Math.max(1.6, (box.max.x - box.min.x) - 0.16));
    const bottom = local.y - 0.8;
    const top = Math.min(box.max.y - 0.22, local.y + 0.85);
    return { width, height: Math.max(0.9, top - bottom), x: 0, y: (top + bottom) / 2, z: front };
  }

  function attachBus(bus) {
    if (bus === busRef) {
      return;
    }
    detachBus();
    busRef = bus || null;
    if (!busRef || !busRef.object3d) {
      return;
    }
    if (Array.isArray(busRef.materials)) {
      for (const m of busRef.materials) {
        if (m && m.isMeshStandardMaterial && !m.transparent) {
          weather.patchMaterial(m, 'vehicle');
        }
      }
    }
    patchVehicle(busRef.object3d);
    const box = localBounds(busRef.object3d);
    if (box.isEmpty()) {
      return;
    }
    weather.setExclusion(0, busRef.object3d, box);
    const pose = windshieldPose(busRef, box);
    shield = weather.createWindshield(pose.width, pose.height);
    shield.position.set(pose.x, pose.y, pose.z);
    shield.rotation.x = 0.06;
    busRef.object3d.add(shield);
    wantedBefore = false;
  }

  function detachBus() {
    if (shield) {
      shield.parent?.remove(shield);
      shield.geometry.dispose();
      shield.material.dispose();
      shield = null;
    }
    weather.setExclusion(0, null, null);
    if (wipersRunning) {
      weather.setWipers(false);
      wipersRunning = false;
    }
    busRef = null;
  }

  function setWipers(mode) {
    wiperMode = mode === 'on' || mode === 'off' ? mode : 'auto';
    return wiperMode;
  }

  function attachAudio(context, destination) {
    if (!context || audioBound) {
      return;
    }
    weather.attachAudio(context, destination);
    audioBound = true;
  }

  function setMuted(on) {
    weather.setMuted(on);
  }

  function currentView() {
    const hooks = app.game && app.game.hooks;
    if (hooks && typeof hooks.camera === 'function') {
      try {
        return hooks.camera();
      } catch (error) {
        return null;
      }
    }
    return null;
  }

  function rescan() {
    const traffic = world.traffic;
    if (traffic !== trafficRef) {
      trafficRef = traffic || null;
    }
    if (trafficRef && trafficRef.root) {
      patchVehicle(trafficRef.root);
    }
    if (world.crowd !== crowdRef) {
      crowdRef = world.crowd || null;
      crowdFactor = -1;
    }
    const q = world.quality || 'medium';
    if (q !== quality) {
      quality = q;
      weather.setQuality(q);
      fx.setQuality(q);
    }
  }

  function applyWorldFactors() {
    const factors = weather.traffic();
    if (trafficRef && typeof trafficRef.setWeather === 'function') {
      trafficRef.setWeather(factors);
    }
    if (crowdRef) {
      const k = Math.round(weather.peopleFactor() * 20) / 20;
      if (k !== crowdFactor) {
        crowdFactor = k;
        if (typeof crowdRef.setWeather === 'function') {
          crowdRef.setWeather(k);
        } else if (typeof crowdRef.setDensity === 'function') {
          crowdRef.setDensity(k);
        }
      }
    }
    const grade = app.post && app.post.gradePass && app.post.gradePass.uniforms && app.post.gradePass.uniforms.uSaturation;
    if (grade) {
      grade.value = weather.grade.saturation;
    }
  }

  function updateWipers() {
    const wanted = weather.wantsWipers();
    const owned = typeof busRef.setWipers === 'function' && busRef.state && typeof busRef.state.wipers === 'boolean';
    if (wiperMode === 'auto' && wanted !== wantedBefore && typeof busRef.setWipers === 'function') {
      busRef.setWipers(wanted);
    }
    wantedBefore = wanted;
    let on;
    if (wiperMode !== 'auto') {
      on = wiperMode === 'on';
    } else if (owned) {
      on = busRef.state.wipers;
    } else {
      on = wanted;
    }
    if (on !== wipersRunning) {
      weather.setWipers(on);
      wipersRunning = on;
    }
  }

  function update(dt) {
    if (world.bus !== busRef) {
      attachBus(world.bus);
    }
    scanClock += dt;
    if (scanClock >= RESCAN) {
      scanClock = 0;
      rescan();
    }
    weather.update(dt);
    const game = app.game;
    const mute = !game || game.paused === true || (game.mode !== 'drive' && game.mode !== 'explore');
    if (audioBound && mute !== mutedNow) {
      weather.setMuted(mute);
      mutedNow = mute;
    }
    const g = weather.get();
    view = currentView();
    const cab = view === 'cab';
    weather.setInside(cab);
    if (shield) {
      shield.visible = shield.visible && cab;
    }
    if (busRef) {
      updateWipers();
    }
    applyWorldFactors();
    const atm = app.atmosphere;
    const fog = clamp01((Math.log(Math.max(1e-6, g.fogDensity)) - FOG_LOW) / (FOG_HIGH - FOG_LOW));
    const day = atm ? atm.dayFactor : 1;
    birds.update(dt, { day, rain: g.rain, snow: g.snow, fog, light: 0.02 + 0.03 * day * (1 - g.overcast * 0.5) });
    vfx.update(dt, { wet: g.wet, snow: g.snowCover });
    fx.update(dt);
  }

  function setWeather(spec, opts) {
    const s = typeof spec === 'string' ? { kind: spec } : spec || {};
    return weather.set(s, opts || {});
  }

  function dispose() {
    detachBus();
    vfx.setEnabled(false);
    birds.dispose();
    fx.dispose();
    weather.dispose();
    if (world.weather === weather) {
      world.weather = null;
    }
    if (world.fx === fx) {
      world.fx = null;
    }
  }

  if (typeof window !== 'undefined' && window.__yerevan) {
    window.__yerevan.weather = (spec, opts) => (spec === undefined ? weather.get() : setWeather(spec, opts));
    window.__yerevan.life = () => ({ view, bus: Boolean(busRef), shield: Boolean(shield && shield.visible), wipers: wipersRunning, mode: wiperMode, weather: weather.get() });
  }

  return {
    weather,
    fx,
    birds,
    update,
    attachBus,
    detachBus,
    attachAudio,
    setMuted,
    setWeather,
    setWipers,
    get view() {
      return view;
    },
    dispose
  };
}
