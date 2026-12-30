import { ACESFilmicToneMapping, InstancedMesh, Matrix4, PCFShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from 'three';
import { loadWorldData, setDataFetcher } from './data.js';
import { createTerrain, createCoreField, buildCoreTerrain, buildFarTerrain, CHUNK_SIZE, FAR_CHUNK_SIZE } from './terrain.js';
import { createDriveSurface } from './surface.js';
import { createTextureSet } from './textures.js';
import { createLandcover } from './landcover.js';
import { createMaterials } from './materials.js';
import { GeometryBucket } from './buckets.js';
import { ChunkRegistry } from './chunks.js';
import { addBuildings } from './buildings.js';
import { addRoads } from './roads.js';
import { addBillboards } from './billboards.js';
import { addWaterways, addWaterAreas } from './water.js';
import { addVegetation } from './vegetation.js';
import { Atmosphere } from './sky.js';
import { setSkyCloudsEnabled } from './clouds.js';
import { PostPipeline } from './post.js';
import { Controls, buildCruiseRoute } from './controls.js';
import { buildRoadGraph } from './graph.js';
import { addOuterCity } from './outer.js';
import { createRng } from './rng.js';
import { createProgress, loadGameData, formatBytes } from './game/loader.js';
import { createGame } from './game/game.js';
import { createLife } from './game/life.js';
import { LITE, shrinkBitmaps } from './lite.js';

const CITY_DRAW_DISTANCE = LITE ? 1600 : 4200;
const CITY_CHUNK_SIZE = 800;
const MENU_FRAME = 0.5;
const HUD_PERIOD = 0.5;
const WINDOW_GLOW = 0.8;
const LAMP_GLOW = 3.2;
const POOL_GLOW = 0.1;
const DEFAULT_PIXEL_CAP = 1.25;
const DYN_MIN = 0.6;
const DYN_STEP = 0.05;
const DYN_SLOW_MS = 18;
const DYN_FAST_MS = 14;
const DYN_VSYNC_MS = 17.6;
const DYN_WINDOW = 1;
const DYN_PROBE = 5;
const DYN_CEILING_HOLD = 30;
const DYN_WARMUP = 3;
const statusEl = document.getElementById('status');
const statusText = document.getElementById('status-text');
const statusBar = document.getElementById('status-bar');
const statusBytes = document.getElementById('status-bytes');
const hudEl = document.getElementById('hud');
const viewProjection = new Matrix4();
const inverseViewProjection = new Matrix4();
const previousViewProjection = new Matrix4();

const loadState = { fraction: 0 };

function setStatus(text) {
  statusText.textContent = text;
  statusEl.classList.remove('error');
  statusEl.style.display = 'flex';
}

function setProgress(loaded, total) {
  const fraction = total > 0 ? Math.min(1, loaded / total) : 0;
  loadState.fraction = Math.max(loadState.fraction, fraction);
  statusBar.style.width = `${(loadState.fraction * 100).toFixed(1)}%`;
  statusBytes.textContent = total > 0 ? `${formatBytes(loaded)} / ${formatBytes(total)}` : '';
}

function hideStatus() {
  statusEl.style.display = 'none';
}

function reportError(error) {
  const message = error && error.message ? error.message : String(error);
  console.error(error);
  if (window.__ready === true) {
    if (bootState.game && typeof bootState.game.notify === 'function') {
      bootState.game.notify(`Սխալ՝ ${message}`);
    }
    return;
  }
  statusText.textContent = `Սխալ՝ ${message}\nError: ${message}`;
  statusEl.classList.add('error');
  statusEl.style.display = 'flex';
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function createRenderer() {
  const renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DEFAULT_PIXEL_CAP));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.info.autoReset = false;
  document.body.appendChild(renderer.domElement);
  return renderer;
}

function layerConfig(core) {
  return {
    core: { originX: core.minX, originZ: core.minZ, size: CHUNK_SIZE, limit: Infinity },
    far: { originX: core.minX, originZ: core.minZ, size: FAR_CHUNK_SIZE, limit: Infinity },
    city: { originX: core.minX, originZ: core.minZ, size: CITY_CHUNK_SIZE, limit: CITY_DRAW_DISTANCE }
  };
}

async function buildWorld(renderer, scene, data) {
  setStatus('Կառուցվում է ռելիեֆը…\nBuilding terrain');
  await nextFrame();
  const rawCore = createCoreField({ ...data.coreRaw, values: Float32Array.from(data.coreRaw.values) });
  const terrain = createTerrain(data.city, data.coreRaw, data.farRaw);
  const surface = createDriveSurface({
    city: data.city,
    groundHeight: (x, z) => terrain.height(x, z),
    rawHeight: (x, z) => (rawCore.contains(x, z) ? rawCore.height(x, z) : terrain.height(x, z))
  });
  surface.carveTerrain(terrain);
  const registry = new ChunkRegistry(scene, layerConfig(terrain.core));
  setStatus('Պատրաստվում են մակերևույթները…\nPreparing surfaces');
  await nextFrame();
  const textures = createTextureSet(renderer);
  const landcover = createLandcover(data.city, terrain.core, renderer);
  const materials = createMaterials(textures, landcover, renderer.capabilities.getMaxAnisotropy());
  const atmosphere = new Atmosphere(renderer, scene);
  for (const value of Object.values(materials)) {
    if (value.isMaterial && !value.isShaderMaterial) {
      atmosphere.applyTo(value);
    }
  }
  setStatus('Կառուցվում է տեղանքը…\nBuilding terrain meshes');
  await nextFrame();
  const coreStats = buildCoreTerrain(terrain, registry, materials.terrainCore);
  const farStats = buildFarTerrain(terrain, registry, materials);
  farStats.outer = addOuterCity(scene, data.outer, data.city, terrain, atmosphere, renderer, { coreLimit: CITY_DRAW_DISTANCE });
  setStatus('Կառուցվում են շենքերն ու փողոցները…\nBuilding the city');
  await nextFrame();
  const bucket = new GeometryBucket({ chunkSize: CITY_CHUNK_SIZE, originX: terrain.core.minX, originZ: terrain.core.minZ, layouts: { facade: { color: true }, roof: { color: true } } });
  const buildingStats = addBuildings(data.city, terrain, bucket);
  const roadStats = addRoads(data.city, terrain, bucket, surface);
  roadStats.billboards = addBillboards(data.city, terrain, surface, scene, materials, atmosphere, renderer.capabilities.getMaxAnisotropy());
  const waterwayCount = addWaterways(terrain, bucket);
  const waterAreaCount = addWaterAreas(terrain, bucket);
  const flushStats = bucket.flush(registry, 'city', materials);
  const { treeLod, ...vegetationStats } = addVegetation(data.city, terrain, bucket, registry, materials);
  scene.add(treeLod.mesh);
  vegetationStats.lampPools = addLampPools(scene, materials);
  const graph = LITE ? null : buildRoadGraph(data.city.roads, { contains: (x, z) => terrain.core.contains(x, z) });
  const route = buildCruiseRoute(data.city.roads);
  return {
    terrain,
    surface,
    registry,
    materials,
    atmosphere,
    treeLod,
    graph,
    route,
    stats: { coreStats, farStats, buildingStats, roadStats, waterwayCount, waterAreaCount, flushStats, vegetationStats }
  };
}

function addLampPools(scene, materials) {
  const lamps = [];
  scene.traverse((object) => {
    if (object.isInstancedMesh && object.material === materials.lamp) {
      lamps.push(object);
    }
  });
  for (const lamp of lamps) {
    lamp.castShadow = true;
    lamp.customDepthMaterial = materials.lampDepth;
    const pool = new InstancedMesh(materials.lampPoolGeometry, materials.lampPool, lamp.count);
    pool.instanceMatrix = lamp.instanceMatrix;
    pool.computeBoundingSphere();
    pool.matrixAutoUpdate = false;
    lamp.parent.add(pool);
    pool.updateMatrixWorld(true);
  }
  return lamps.length;
}

function applyNight(app) {
  const night = 1 - app.atmosphere.dayFactor;
  app.materials.facade.emissiveIntensity = WINDOW_GLOW * night;
  app.materials.lamp.emissiveIntensity = LAMP_GLOW * night;
  app.materials.foliage.emissiveIntensity = night;
  app.materials.foliageFar.emissiveIntensity = night;
  app.materials.lampPool.uniforms.uIntensity.value = POOL_GLOW * night;
  app.materials.lampPool.visible = night > 0.02;
  app.post.setNight(night);
}

function renderFrame(app, time) {
  const rawDt = app.lastTime === null ? 0 : Math.max(0, (time - app.lastTime) / 1000);
  const dt = Math.min(0.05, rawDt);
  app.lastTime = time;
  const view = app.game ? app.game.frame(dt) : 'free';
  if (view !== app.lastView) {
    app.lastView = view;
    app.dyn.enabled = view !== 'idle';
    app.dyn.warmup = DYN_WARMUP;
    app.dyn.sum = 0;
    app.dyn.n = 0;
  }
  if (view !== 'idle') {
    updateDynamicResolution(app, rawDt);
  }
  if (view === 'idle' && app.ready && app.world && app.world.showroom && app.world.showroom.active) {
    app.world.showroom.frame(dt);
    countFrame(app, rawDt);
    updateHud(app);
    return;
  }
  if (view === 'free') {
    app.controls.update(dt);
  } else if (view === 'idle' && app.ready) {
    app.idleTime += dt;
    countFrame(app, rawDt);
    updateHud(app);
    if (app.idleTime < MENU_FRAME) {
      return;
    }
    app.idleTime = 0;
  }
  app.camera.updateMatrixWorld();
  if (app.life) {
    app.life.update(dt);
  }
  app.atmosphere.update(app.camera, time / 1000);
  app.registry.update(app.camera.position.x, app.camera.position.z);
  app.treeLod.update(app.camera.position);
  viewProjection.multiplyMatrices(app.camera.projectionMatrix, app.camera.matrixWorldInverse);
  inverseViewProjection.copy(viewProjection).invert();
  if (app.lastViewProjectionValid !== true) {
    previousViewProjection.copy(viewProjection);
  }
  app.renderer.info.reset();
  app.post.render({ invViewProj: inverseViewProjection, prevViewProj: previousViewProjection, time: time / 1000 }, dt);
  previousViewProjection.copy(viewProjection);
  app.lastViewProjectionValid = true;
  countFrame(app, rawDt);
  updateHud(app);
  if (!app.ready) {
    app.ready = true;
    window.__ready = true;
    hideStatus();
  }
}

function applyPixelRatio(app) {
  const base = Math.min(window.devicePixelRatio || 1, app.pixelCap);
  const ratio = Math.max(0.5, Math.round(base * app.dyn.scale * 20) / 20);
  if (Math.abs(app.renderer.getPixelRatio() - ratio) > 1e-3) {
    app.renderer.setPixelRatio(ratio);
    app.renderer.setSize(window.innerWidth, window.innerHeight);
    app.post.setSize(window.innerWidth, window.innerHeight);
  }
}

function setPixelCap(app, cap) {
  const next = Number.isFinite(cap) && cap > 0 ? cap : DEFAULT_PIXEL_CAP;
  const d = app.dyn;
  if (next !== app.pixelCap) {
    d.scale = 1;
    d.ceiling = 1;
  }
  app.pixelCap = next;
  d.warmup = DYN_WARMUP;
  d.sum = 0;
  d.n = 0;
  applyPixelRatio(app);
}

function updateDynamicResolution(app, rawDt) {
  const d = app.dyn;
  if (!d.enabled) {
    return;
  }
  if (d.warmup > 0) {
    d.warmup -= Math.min(rawDt, 0.1);
    return;
  }
  if (!(rawDt > 0) || rawDt > 0.25) {
    return;
  }
  d.sum += rawDt;
  d.n++;
  d.sinceChange += rawDt;
  d.sinceDrop += rawDt;
  if (d.sum < DYN_WINDOW) {
    return;
  }
  const avg = (d.sum / d.n) * 1000;
  d.avg = avg;
  d.sum = 0;
  d.n = 0;
  let scale = d.scale;
  if (avg > DYN_SLOW_MS) {
    d.ceiling = Math.max(DYN_MIN, scale - DYN_STEP);
    scale = Math.max(DYN_MIN, scale - (avg > 25 ? DYN_STEP * 3 : DYN_STEP * 2));
    d.sinceDrop = 0;
  } else if (avg < DYN_FAST_MS) {
    scale = Math.min(1, scale + DYN_STEP);
  } else if (avg < DYN_VSYNC_MS && d.sinceChange > DYN_PROBE && scale < 1 && (scale + DYN_STEP <= d.ceiling + 1e-6 || d.sinceDrop > DYN_CEILING_HOLD)) {
    scale = Math.min(1, scale + DYN_STEP);
  }
  if (Math.abs(scale - d.scale) > 1e-6) {
    d.scale = scale;
    d.sinceChange = 0;
    applyPixelRatio(app);
  }
}

function countFrame(app, dt) {
  app.frames++;
  app.elapsed += dt;
}

function onOff(flag) {
  return flag ? 'on' : 'off';
}

function updateHud(app) {
  if (app.elapsed < HUD_PERIOD) {
    return;
  }
  app.fps = Math.round(app.frames / app.elapsed);
  app.frames = 0;
  app.elapsed = 0;
  if (!app.hudVisible) {
    return;
  }
  const { renderer, post, atmosphere, controls } = app;
  const info = renderer.info.memory;
  const alt = (atmosphere.altitude * 180 / Math.PI).toFixed(1);
  hudEl.textContent = [
    `FPS ${app.fps}`,
    `Draw calls ${post.stats.drawCalls}`,
    `Triangles ${post.stats.triangles.toLocaleString('en-US')}`,
    `Textures ${info.textures}  Geometries ${info.geometries}`,
    `Time ${atmosphere.label()}  sun ${alt} deg`,
    `Mode ${controls.stateLabel()}`,
    `Motion blur ${onOff(post.toggles.motionBlur)}  Bloom ${onOff(post.toggles.bloom)}  Grade ${onOff(post.toggles.grade)}`,
    'WASD move  Q/E height  Shift sprint  drag look',
    'C cruise  X 40/60 km/h  M blur  B bloom  G grade  [ ] time  P stats'
  ].join('\n');
}

function setHour(app, hours) {
  app.atmosphere.setTime(hours);
  applyNight(app);
  applyDebug(app);
}

const POST_FLAGS = ['bloom', 'grade', 'motionBlur'];

function applyDebug(app) {
  const flags = app.debug;
  for (const name of POST_FLAGS) {
    if (typeof flags[name] === 'boolean') {
      app.post.setToggle(name, flags[name]);
    }
  }
  if (typeof flags.clouds === 'boolean') {
    setSkyCloudsEnabled(app.atmosphere.sky, flags.clouds);
  }
  if (typeof flags.exposure === 'number') {
    app.renderer.toneMappingExposure = flags.exposure;
  }
  if (typeof flags.env === 'number') {
    app.scene.environmentIntensity = flags.env;
  }
  if (typeof flags.fog === 'boolean') {
    app.atmosphere.setFogEnabled(flags.fog);
  }
  if (typeof flags.sky === 'boolean') {
    app.atmosphere.sky.visible = flags.sky;
  }
  if (typeof flags.sun === 'number') {
    app.atmosphere.sun.intensity = flags.sun;
  }
}

function setDebug(app, flags) {
  Object.assign(app.debug, flags);
  applyDebug(app);
  const atmosphere = app.atmosphere;
  return {
    ...app.debug,
    ...app.post.toggles,
    exposure: app.renderer.toneMappingExposure,
    env: app.scene.environmentIntensity,
    skyGain: atmosphere.sky.material.uniforms.uSkyGain.value,
    fogColor: atmosphere.fog.color.value.toArray(),
    sunIntensity: atmosphere.sun.intensity
  };
}

function bindKeys(app) {
  window.addEventListener('keydown', (event) => {
    const stepping = event.code === 'BracketLeft' || event.code === 'BracketRight';
    if (event.repeat && !stepping) {
      return;
    }
    if (event.code === 'KeyM') {
      app.post.toggle('motionBlur');
    } else if (event.code === 'KeyB') {
      app.post.toggle('bloom');
    } else if (event.code === 'KeyG') {
      app.post.toggle('grade');
    } else if (event.code === 'KeyP') {
      app.hudVisible = !app.hudVisible;
      hudEl.style.display = app.hudVisible ? 'block' : 'none';
    } else if (event.code === 'BracketLeft') {
      setHour(app, app.atmosphere.hours - 0.5);
    } else if (event.code === 'BracketRight') {
      setHour(app, app.atmosphere.hours + 0.5);
    }
  });
}

function bindResize(app) {
  window.addEventListener('resize', () => {
    app.renderer.setSize(window.innerWidth, window.innerHeight);
    app.camera.aspect = window.innerWidth / window.innerHeight;
    app.camera.updateProjectionMatrix();
    app.post.setSize(window.innerWidth, window.innerHeight);
  });
}

function installHooks(app) {
  window.__yerevan = {
    renderer: app.renderer,
    scene: app.scene,
    camera: app.camera,
    setCamera(x, y, z, yaw, pitch) {
      app.controls.setPose(x, y, z, yaw, pitch);
    },
    setTime(hours) {
      setHour(app, hours);
      return app.atmosphere.hours;
    },
    setCruise(on, kmh) {
      app.controls.setCruise(on, kmh);
    },
    debug(flags) {
      return setDebug(app, flags || {});
    },
    stats() {
      const info = app.renderer.info.memory;
      return {
        fps: app.fps,
        drawCalls: app.post.stats.drawCalls,
        triangles: app.post.stats.triangles,
        textures: info.textures,
        geometries: info.geometries,
        visibleChunks: app.registry.update(app.camera.position.x, app.camera.position.z),
        chunks: app.registry.count(),
        timeHours: app.atmosphere.hours,
        motionBlur: app.post.toggles.motionBlur,
        bloom: app.post.toggles.bloom,
        grade: app.post.toggles.grade
      };
    }
  };
}

function startLoop(app) {
  const frame = (time) => {
    requestAnimationFrame(frame);
    renderFrame(app, time);
  };
  requestAnimationFrame(frame);
}

function gameWorld(app, data, gameData) {
  return {
    scene: app.scene,
    renderer: app.renderer,
    camera: app.camera,
    city: data.city,
    routes: gameData.routes,
    signalsData: gameData.signalsData,
    assets: gameData.assets,
    assetsManifest: gameData.assetsManifest,
    heightAt: (x, z) => app.terrain.height(x, z),
    surface: app.surface,
    rng: (seed) => createRng(seed),
    quality: 'medium',
    clock: { hours: app.atmosphere.hours },
    atmosphere: app.atmosphere
  };
}

function releaseArray() {
  this.array = null;
}

function releaseCityArrays(scene) {
  scene.traverse((node) => {
    const parent = node.parent;
    if (!node.isMesh || node.isInstancedMesh || !parent || !/^(city|core|far)\|/.test(parent.name)) {
      return;
    }
    const geometry = node.geometry;
    if (!geometry.boundingSphere) {
      geometry.computeBoundingSphere();
    }
    [geometry.index, ...Object.values(geometry.attributes)].forEach((attribute) => {
      const buffer = attribute && attribute.isInterleavedBufferAttribute ? attribute.data : attribute;
      if (buffer) {
        buffer.onUpload(releaseArray);
      }
    });
  });
}

async function main(saved) {
  setStatus('Բեռնվում են քարտեզի և ռելիեֆի տվյալները…\nLoading map and elevation data');
  const progress = createProgress(setProgress);
  setDataFetcher(progress.fetch);
  if (LITE) {
    shrinkBitmaps();
  }
  const renderer = createRenderer();
  const scene = new Scene();
  const camera = new PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.5, 200000);
  const [data, gameData] = await Promise.all([loadWorldData(), loadGameData(progress)]);
  const totals = progress.totals();
  setProgress(totals.loaded, totals.total);
  const world = await buildWorld(renderer, scene, data);
  if (LITE) {
    releaseCityArrays(scene);
  }
  setStatus('Գործարկվում է…\nStarting renderer');
  const controls = new Controls(camera, world.terrain, world.route, renderer.domElement);
  controls.surface = world.surface;
  controls.setEnabled(false);
  const post = new PostPipeline(renderer, scene, camera);
  post.setSize(window.innerWidth, window.innerHeight);
  const app = {
    renderer,
    scene,
    camera,
    controls,
    post,
    ...world,
    debug: {},
    lastTime: null,
    lastViewProjectionValid: false,
    ready: false,
    hudVisible: false,
    frames: 0,
    elapsed: 0,
    idleTime: 0,
    fps: 0,
    game: null,
    pixelCap: DEFAULT_PIXEL_CAP,
    lastView: null,
    dyn: { enabled: false, scale: 1, ceiling: 1, sum: 0, n: 0, avg: 0, warmup: DYN_WARMUP, sinceChange: 0, sinceDrop: 0 }
  };
  app.setPixelCap = (cap) => setPixelCap(app, cap);
  app.setShadowQuality = (quality) => app.atmosphere.setShadowQuality(quality);
  app.world = gameWorld(app, data, gameData);
  app.cameraCut = () => {
    app.lastViewProjectionValid = false;
  };
  applyNight(app);
  bindKeys(app);
  bindResize(app);
  installHooks(app);
  app.life = createLife(app);
  app.world.life = app.life;
  app.game = createGame(app, {
    uiRoot: document.getElementById('ui'),
    saved,
    setHour: (hours) => setHour(app, hours),
    status: {
      show(text) {
        setStatus(text);
        statusBytes.textContent = '';
      },
      hide: hideStatus
    }
  });
  window.__game = app.game.hooks;
  bootState.game = app.game;
  startLoop(app);
  await nextFrame();
  await nextFrame();
  await app.game.restore(saved);
}

const bootState = { data: {}, game: null };

function start(data) {
  bootState.data = data && typeof data === 'object' ? data : {};
  const hot = window.claude && window.claude.hot;
  if (hot && typeof hot.snapshot === 'function') {
    try {
      hot.snapshot(() => (bootState.game ? bootState.game.snapshot() : bootState.data));
    } catch (error) {
      console.warn('Hot snapshot unavailable', error);
    }
  }
  main(bootState.data).catch(reportError);
}

window.addEventListener('error', (event) => reportError(event.error || event.message));
window.addEventListener('unhandledrejection', (event) => reportError(event.reason));
if (window.claude?.hot?.ready) {
  window.claude.hot.ready(start);
} else {
  start(window.claude?.hot?.data ?? {});
}
