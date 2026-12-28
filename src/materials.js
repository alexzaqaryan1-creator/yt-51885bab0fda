import { AdditiveBlending, Color, DoubleSide, MeshDepthMaterial, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import { createFacadeMaterial } from './facade.js';
import { buildLampGeometry, buildBusStopGeometry } from './vegetation.js';
import { buildTreeGeometry, buildFarTreeGeometry } from './treegeometry.js';

const SHADOW_CASTER = { castShadow: true, receiveShadow: true };
const SHADOW_RECEIVER = { castShadow: false, receiveShadow: true };
const POOL_SIZE = 9.5;
const POOL_REACH = 1.5;
const POOL_LIFT = 0.35;
const TREE_NEAR = 240;
const FOLIAGE_NIGHT = new Color(0.016, 0.017, 0.009);
const GROUND_HEADER = `#include <common>
uniform sampler2D uGroundDetail;`;
const GROUND_DETAIL = `#include <map_fragment>
#ifdef USE_NORMALMAP
float groundFade = 1.0 - smoothstep( 40.0, 320.0, length( vViewPosition ) );
vec3 groundNear = texture2D( uGroundDetail, vNormalMapUv * 4.0 ).rgb * texture2D( uGroundDetail, vNormalMapUv * 0.93 + 0.37 ).rgb * 4.0;
diffuseColor.rgb *= mix( vec3( 0.75 ), groundNear * 0.92, groundFade );
#endif`;
const LOD_HEADER = `#include <common>
uniform vec3 uLodCenter;
uniform float uLodRadius;`;
const NEAR_LOD = `#include <begin_vertex>
#ifdef USE_INSTANCING
transformed *= step( distance( instanceMatrix[3].xyz, uLodCenter ), uLodRadius );
#endif`;
const FAR_LOD = `#include <begin_vertex>
#ifdef USE_INSTANCING
transformed *= step( uLodRadius, distance( instanceMatrix[3].xyz, uLodCenter ) );
#endif`;
const FOLIAGE_NORMAL = `float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
vec3 normal = normalize( vNormal );
vec3 nonPerturbedNormal = normal;`;
const WEAR_NOISE = `
float rwHash(vec2 p) {
  p = mod(p, 4096.0);
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float rwNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(rwHash(i), rwHash(i + vec2(1.0, 0.0)), u.x), mix(rwHash(i + vec2(0.0, 1.0)), rwHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float rwFbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * rwNoise(p);
    p = p * 2.03 + 17.1;
    a *= 0.5;
  }
  return s / 0.9375;
}
float rwLine(float d, float w) {
  float aa = fwidth(d) * 1.5 + 1e-4;
  return 1.0 - smoothstep(w, w + aa, abs(d));
}
float rwEdges(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(rwHash(i + g), rwHash(i + g + 31.7)) * 0.8 + 0.1;
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  return sqrt(d2) - sqrt(d1);
}`;
const ASPHALT_VERTEX_HEADER = `#include <common>
#ifndef USE_UV1
attribute vec2 uv1;
#endif
varying vec4 vRoadUv;
varying vec3 vRoadPos;`;
const ASPHALT_VERTEX = `#include <begin_vertex>
vRoadUv = vec4(uv * 4.0, uv1);
vRoadPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`;
const ASPHALT_FRAGMENT_HEADER = `#include <common>
varying vec4 vRoadUv;
varying vec3 vRoadPos;
float rwCrack;
float rwSeal;
float rwTrack;
float rwDust;
float rwFresh;
${WEAR_NOISE}`;
const ASPHALT_FRAGMENT = `#include <map_fragment>
{
  float wear = vRoadUv.z > 0.0 ? vRoadUv.z : 0.45;
  float lanes = floor(vRoadUv.w / 64.0);
  float hw = vRoadUv.w - lanes * 64.0;
  float s = vRoadUv.x;
  float o = vRoadUv.y;
  vec2 w = vRoadPos.xz;
  float macro = rwFbm(w * 0.045);
  rwFresh = smoothstep(0.6, 0.66, rwFbm(w * 0.012 + 7.3)) * (1.0 - wear * 0.6);
  rwTrack = 0.0;
  rwDust = 0.0;
  float drip = 0.0;
  float joint = 0.0;
  float jointSeal = 0.0;
  if (hw > 1.0 && lanes > 0.5) {
    float lw = hw * 2.0 / lanes;
    float t = (o + hw) / lw;
    float c = (fract(t) - 0.5) * lw;
    float tr = (abs(c) - 0.88) / 0.34;
    rwTrack = exp(-tr * tr) * step(0.0, lw - 2.4);
    drip = exp(-(c * c) / 0.08) * smoothstep(0.5, 0.85, rwNoise(vec2(s * 1.3, t * 5.0)));
    float k = floor(t + 0.5);
    float inner = step(0.5, k) * step(k, lanes - 0.5);
    float wob = (rwNoise(vec2(s * 0.7, k * 3.1)) - 0.5) * 0.14 + (rwNoise(vec2(s * 5.0, k)) - 0.5) * 0.02;
    float jd = (t - k) * lw + wob;
    float run = step(0.62 - 0.45 * wear, rwNoise(vec2(s * 0.06, k * 7.0)));
    float sealed = step(0.55, rwNoise(vec2(s * 0.02 + 3.0, k * 5.0)));
    joint = inner * run * (1.0 - sealed) * rwLine(jd, 0.003 + 0.004 * wear);
    jointSeal = inner * run * sealed * rwLine(jd, 0.03);
    rwDust = smoothstep(hw - 0.9, hw - 0.1, abs(o));
  }
  float cell = floor(s / 7.5);
  float at = (rwHash(vec2(cell, 11.0)) * 0.8 + 0.1) * 7.5;
  float span = smoothstep(0.0, 0.3, hw - abs(o) - 0.2 + rwHash(vec2(cell, 3.0)) * 2.0 * (1.0 - wear));
  float td = s - cell * 7.5 - at + (rwNoise(vec2(o * 1.1, cell)) - 0.5) * 0.3 + (rwNoise(vec2(o * 7.0, cell)) - 0.5) * 0.03;
  float present = step(rwHash(vec2(cell, 5.0)), wear * 0.85) * span;
  float transSealed = step(0.6, rwHash(vec2(cell, 23.0)));
  float trans = present * (1.0 - transSealed) * rwLine(td, 0.003 + 0.004 * wear);
  float transSeal = present * transSealed * rwLine(td, 0.028);
  float fatigue = smoothstep(0.62, 0.74, rwFbm(w * 0.09 + 3.0) + wear * 0.38 - 0.24) * (0.25 + 0.75 * rwTrack);
  float net = rwLine(rwEdges(w * 2.4), 0.035) * fatigue;
  float hair = rwLine(rwEdges(w * 0.55 + 9.0), 0.008) * smoothstep(0.7, 0.86, rwFbm(w * 0.05 + 1.0) + wear * 0.22 - 0.1);
  rwCrack = clamp(max(max(joint, trans), max(net, hair)), 0.0, 1.0) * (1.0 - rwFresh * 0.8);
  rwSeal = max(jointSeal, transSeal) * (1.0 - rwFresh);
  vec3 col = diffuseColor.rgb * mix(0.84, 1.12, macro);
  col *= mix(1.0, 0.72, rwFresh);
  col *= 1.0 - 0.12 * rwTrack * (1.0 - rwFresh);
  col = mix(col, col * 0.55, drip * 0.5);
  col = mix(col, vec3(0.19, 0.17, 0.14), rwDust * (0.2 + 0.25 * rwNoise(w * 0.8)));
  col = mix(col, col * 0.25, rwCrack * 0.9);
  col = mix(col, vec3(0.009), rwSeal * 0.92);
  diffuseColor.rgb = col;
}`;
const ASPHALT_ROUGHNESS = `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor * (1.0 - 0.28 * rwTrack) + 0.1 * rwDust, 0.05, 1.0);
roughnessFactor = mix(roughnessFactor, 0.32, rwSeal * 0.85);
roughnessFactor = mix(roughnessFactor, 1.0, rwCrack * 0.5);`;
const MARKING_VERTEX_HEADER = `#include <common>
varying vec3 vMarkPos;`;
const MARKING_VERTEX = `#include <begin_vertex>
vMarkPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`;
const MARKING_FRAGMENT_HEADER = `#include <common>
uniform vec3 uMarkBase;
varying vec3 vMarkPos;
float rwWorn;
${WEAR_NOISE}`;
const MARKING_FRAGMENT = `#include <color_fragment>
{
  vec2 w = vMarkPos.xz;
  float patchy = rwFbm(w * 0.35);
  float chips = rwNoise(w * 22.0);
  float grain = rwNoise(w * 70.0);
  rwWorn = clamp(smoothstep(0.35, 0.75, patchy) * 0.85 + smoothstep(0.55, 0.85, chips) * 0.5 + grain * 0.18, 0.0, 0.92);
  diffuseColor.rgb = mix(diffuseColor.rgb, uMarkBase, rwWorn);
}`;
const MARKING_ROUGHNESS = `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.95, rwWorn);`;
const DECAL_VERTEX_HEADER = `#include <common>
#ifndef USE_UV1
attribute vec2 uv1;
#endif`;
const DECAL_VERTEX = `#include <project_vertex>
{
  vec3 ray = normalize(mvPosition.xyz);
  vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float bias = 0.04 + 1.2 * uv1.x / max(abs(dot(ray, up)), 0.1);
  mvPosition.xyz -= ray * min(bias, -mvPosition.z * 0.4);
  gl_Position = projectionMatrix * mvPosition;
}`;
const LAMP_HEAD_Y = 7.2;
const LAMP_DEPTH_VERTEX = `#include <begin_vertex>
vLampY = position.y;`;
const POOL_VERTEX = `
varying vec2 vUv;
varying float vDist;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * instanceMatrix * vec4( position, 1.0 );
  vDist = distance( world.xyz, cameraPosition );
  gl_Position = projectionMatrix * viewMatrix * world;
}`;
const POOL_FRAGMENT = `
uniform vec3 uColor;
uniform float uIntensity;
varying vec2 vUv;
varying float vDist;
void main() {
  vec2 d = vUv * 2.0 - 1.0;
  float r2 = dot( d, d );
  float fall = max( 1.0 - r2, 0.0 );
  fall *= fall * ( 0.55 + 0.45 * exp( -4.0 * r2 ) );
  float fade = 1.0 - smoothstep( 450.0, 1400.0, vDist );
  gl_FragColor = vec4( uColor * ( uIntensity * fall * fade ), 1.0 );
}`;

function lampDepthMaterial() {
  const material = new MeshDepthMaterial();
  material.name = 'lampDepth';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLampY;').replace('#include <begin_vertex>', LAMP_DEPTH_VERTEX);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLampY;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif ( vLampY < ${LAMP_HEAD_Y.toFixed(2)} ) discard;`);
  };
  material.customProgramCacheKey = () => 'lamp-depth';
  return material;
}

function groundDetail(material, detail) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGroundDetail = { value: detail };
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', GROUND_HEADER).replace('#include <map_fragment>', GROUND_DETAIL);
  };
  material.customProgramCacheKey = () => 'ground-detail';
  return material;
}

function wornAsphalt(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', ASPHALT_VERTEX_HEADER).replace('#include <begin_vertex>', ASPHALT_VERTEX);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', ASPHALT_FRAGMENT_HEADER).replace('#include <map_fragment>', ASPHALT_FRAGMENT).replace('#include <roughnessmap_fragment>', ASPHALT_ROUGHNESS);
  };
  material.customProgramCacheKey = () => 'worn-asphalt';
  return material;
}

function wornMarking(material, key) {
  const base = { value: new Color(0x4a4b4c) };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMarkBase = base;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', MARKING_VERTEX_HEADER).replace('#include <begin_vertex>', MARKING_VERTEX);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', MARKING_FRAGMENT_HEADER).replace('#include <color_fragment>', MARKING_FRAGMENT).replace('#include <roughnessmap_fragment>', MARKING_ROUGHNESS);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

function roadDecal(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', DECAL_VERTEX_HEADER).replace('#include <project_vertex>', DECAL_VERTEX);
  };
  material.customProgramCacheKey = () => 'road-decal';
  return material;
}

function lodFoliage(material, lod, near) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLodCenter = lod.center;
    shader.uniforms.uLodRadius = lod.radius;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', LOD_HEADER).replace('#include <begin_vertex>', near ? NEAR_LOD : FAR_LOD);
    if (near) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', FOLIAGE_NORMAL);
    }
  };
  material.customProgramCacheKey = () => (near ? 'foliage-near' : 'foliage-far');
  return material;
}

function lampPoolMaterial() {
  const material = new ShaderMaterial({
    uniforms: { uColor: { value: new Color(1.0, 0.72, 0.42) }, uIntensity: { value: 0 } },
    vertexShader: POOL_VERTEX,
    fragmentShader: POOL_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    fog: false
  });
  material.name = 'lampPool';
  material.visible = false;
  return material;
}

function lampPoolGeometry() {
  const geometry = new PlaneGeometry(POOL_SIZE, POOL_SIZE);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(POOL_REACH, POOL_LIFT, 0);
  return geometry;
}

function standard(name, params, flags) {
  const material = new MeshStandardMaterial(params);
  material.name = name;
  material.userData = { ...flags };
  return material;
}

function tiled(set, options) {
  return {
    map: set.map,
    normalMap: set.normalMap,
    roughnessMap: set.roughnessMap,
    roughness: 1,
    metalness: 0,
    normalScale: new Vector2(options.normal || 0.9, options.normal || 0.9),
    polygonOffset: options.polygonOffset === true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
    color: options.color || 0xffffff
  };
}

export function createMaterials(textures, landcover, anisotropy) {
  const ground = textures.ground;
  ground.normalMap.channel = 1;
  ground.roughnessMap.channel = 1;
  const materials = {};
  materials.facade = createFacadeMaterial(textures.facade);
  materials.roof = standard('roof', { ...tiled(textures.roof, { normal: 0.5 }), vertexColors: true }, SHADOW_CASTER);
  materials.asphalt = wornAsphalt(standard('asphalt', tiled(textures.asphalt, { normal: 0.7, polygonOffset: true, color: new Color(1.3, 1.36, 1.44) }), SHADOW_RECEIVER));
  materials.roadwear = roadDecal(standard('roadwear', { ...tiled(textures.roadwear, { normal: 1 }), transparent: true, depthWrite: false }, SHADOW_RECEIVER));
  materials.concrete = standard('concrete', tiled(textures.concrete, { normal: 0.35, polygonOffset: true, color: 0xf0eeea }), SHADOW_RECEIVER);
  materials.ballast = standard('ballast', tiled(textures.ballast, { normal: 0.8, color: 0xffffff, polygonOffset: true }), SHADOW_RECEIVER);
  materials.gravel = standard('gravel', tiled(textures.ballast, { normal: 0.8, color: 0xd9cdbb, polygonOffset: true }), SHADOW_RECEIVER);
  materials.markingsWhite = wornMarking(standard('markingsWhite', { color: 0xd9d6cd, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }, SHADOW_RECEIVER), 'worn-white');
  materials.markingsYellow = wornMarking(standard('markingsYellow', { color: 0xe2b93b, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }, SHADOW_RECEIVER), 'worn-yellow');
  materials.retainWall = standard('retainWall', tiled(textures.concrete, { normal: 0.6, color: 0xb9b4ac }), SHADOW_CASTER);
  materials.tunnelWall = standard('tunnelWall', tiled(textures.concrete, { normal: 0.4, color: 0x8f8b84 }), SHADOW_RECEIVER);
  materials.tunnelLight = standard('tunnelLight', { color: 0x30302c, roughness: 0.4, metalness: 0, emissive: new Color(1, 0.86, 0.62), emissiveIntensity: 3 }, SHADOW_RECEIVER);
  materials.steel = standard('steel', { color: 0x9aa1a8, metalness: 1, roughness: 0.38, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }, SHADOW_RECEIVER);
  materials.water = standard('water', { color: 0x1d4650, roughness: 0.04, metalness: 0, envMapIntensity: 1.4 }, SHADOW_RECEIVER);
  materials.terrainCore = groundDetail(standard('terrainCore', {
    map: landcover,
    normalMap: ground.normalMap,
    roughnessMap: ground.roughnessMap,
    normalScale: new Vector2(0.45, 0.45),
    roughness: 1,
    metalness: 0
  }, SHADOW_RECEIVER), ground.map);
  materials.terrainFar = standard('terrainFar', { vertexColors: true, roughness: 0.95, metalness: 0 }, SHADOW_RECEIVER);
  materials.treeLod = { center: { value: new Vector3() }, radius: { value: TREE_NEAR } };
  materials.foliage = lodFoliage(standard('foliage', { map: textures.leaves, vertexColors: true, roughness: 0.88, metalness: 0, alphaTest: 0.42, alphaToCoverage: true, side: DoubleSide, emissive: FOLIAGE_NIGHT, emissiveIntensity: 0 }, SHADOW_CASTER), materials.treeLod, true);
  materials.foliageFar = lodFoliage(standard('foliageFar', { map: textures.leaves, vertexColors: true, roughness: 0.9, metalness: 0, emissive: FOLIAGE_NIGHT, emissiveIntensity: 0 }, SHADOW_RECEIVER), materials.treeLod, false);
  materials.lamp = standard('lamp', { vertexColors: true, roughness: 0.5, metalness: 0.4, emissive: new Color(1, 0.72, 0.4), emissiveMap: textures.lampMask, emissiveIntensity: 0 }, SHADOW_RECEIVER);
  materials.busStop = standard('busStop', { vertexColors: true, roughness: 0.6, metalness: 0 }, SHADOW_RECEIVER);
  materials.lampPool = lampPoolMaterial();
  materials.lampDepth = lampDepthMaterial();
  materials.lampPoolGeometry = lampPoolGeometry();
  materials.treeGeometry = buildTreeGeometry();
  materials.treeFarGeometry = buildFarTreeGeometry();
  materials.lampGeometry = buildLampGeometry();
  materials.busStopGeometry = buildBusStopGeometry();
  return materials;
}
