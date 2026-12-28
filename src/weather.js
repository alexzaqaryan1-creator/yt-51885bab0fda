import { BufferAttribute, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, MathUtils, Matrix4, Mesh, NormalBlending, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import { DEFAULT_DATE, solarPosition } from './sky.js';

export const WEATHER_KINDS = ['clear', 'cloudy', 'rain', 'snow', 'fog'];

const PROFILES = {
  clear: { overcast: 0, flat: 0, grey: 1.3, rain: 0, snow: 0, logFog: Math.log(1.0e-4), fogStart: 1500, sun: 1, fill: 1, env: 1, exposure: 1, sat: 1, wind: 1, speed: 1, gap: 1, people: 1 },
  cloudy: { overcast: 0.62, flat: 0.2, grey: 1.3, rain: 0, snow: 0, logFog: Math.log(1.6e-4), fogStart: 1200, sun: 0.55, fill: 1.12, env: 0.92, exposure: 1.25, sat: 0.95, wind: 1.6, speed: 1, gap: 1, people: 1 },
  rain: { overcast: 1, flat: 0.45, grey: 0.85, rain: 1, snow: 0, logFog: Math.log(9.0e-4), fogStart: 300, sun: 0.1, fill: 1.5, env: 1.0, exposure: 2.1, sat: 0.84, wind: 3, speed: 0.85, gap: 1.35, people: 0.55 },
  snow: { overcast: 0.96, flat: 0.6, grey: 1.0, rain: 0, snow: 1, logFog: Math.log(2.9e-3), fogStart: 100, sun: 0.18, fill: 1.6, env: 1.05, exposure: 1.8, sat: 0.8, wind: 1.2, speed: 0.65, gap: 1.8, people: 0.6 },
  fog: { overcast: 1, flat: 1, grey: 1.05, rain: 0, snow: 0, logFog: Math.log(1.65e-2), fogStart: 15, sun: 0.22, fill: 1.4, env: 1.0, exposure: 1.9, sat: 0.78, wind: 0.3, speed: 0.75, gap: 1.45, people: 0.85 }
};
const KEYS = Object.keys(PROFILES.clear);
const SUMMER = { month: 7, day: 15 };
const SEASONS = { clear: SUMMER, cloudy: SUMMER, rain: { month: 4, day: 18 }, snow: { month: 1, day: 22 }, fog: { month: 12, day: 8 } };
const AUTO_CHAINS = {
  summer: [['clear', 0.8, 300, 520], ['cloudy', 0.7, 200, 360], ['rain', 0.85, 160, 300], ['cloudy', 0.5, 160, 260]],
  spring: [['cloudy', 0.7, 150, 260], ['rain', 0.9, 220, 380], ['cloudy', 0.6, 160, 260], ['rain', 0.6, 160, 300]],
  winter: [['cloudy', 0.8, 160, 260], ['snow', 0.9, 260, 420], ['cloudy', 0.7, 140, 220], ['snow', 0.6, 220, 360]],
  foggy: [['fog', 1, 300, 480], ['fog', 0.6, 200, 320], ['cloudy', 0.8, 200, 300]]
};
const SEASON_CHAIN = { clear: 'summer', cloudy: 'summer', rain: 'spring', snow: 'winter', fog: 'foggy' };
const SEASON_TEMP = { summer: 0, spring: -13, winter: -33, foggy: -27 };
const TRANSITION = 24;
const WET_UP = 1 / 40;
const WET_DOWN = 1 / 280;
const PUDDLE_TAU = 70;
const SNOW_UP = 1 / 140;
const SNOW_DOWN = 1 / 900;
const REFRESH_STEP = 0.04;
const REFRESH_INTERVAL = 2.5;
const COUNTS = { low: 6000, medium: 12000, high: 20000 };
const OVERCAST_TINT = new Color(0.93, 0.96, 1.0);
const SNOW_TINT = new Color(0.97, 0.98, 1.0);
const CITY_GLOW = new Color(0.034, 0.022, 0.013);
const RAIN_BOX = new Vector3(36, 22, 36);
const SNOW_BOX = new Vector3(30, 18, 30);
const SHUTTER = 0.06;

const MATERIAL_KINDS = {
  road: { dark: 0.5, rough: 0.08, puddle: 1, snow: 0.55, slush: 1 },
  marking: { dark: 0.75, rough: 0.15, puddle: 0.8, snow: 0.55, slush: 1 },
  pavement: { dark: 0.58, rough: 0.18, puddle: 0.7, snow: 0.95, slush: 0 },
  ground: { dark: 0.62, rough: 0.35, puddle: 0.45, snow: 1, slush: 0 },
  roof: { dark: 0.7, rough: 0.25, puddle: 0, snow: 1, slush: 0 },
  wall: { dark: 0.82, rough: 0.5, puddle: 0, snow: 0.9, slush: 0 },
  foliage: { dark: 0.8, rough: 0.45, puddle: 0, snow: 0.85, slush: 0 },
  vehicle: { dark: 0.96, rough: 0.28, puddle: 0, snow: 0.8, slush: 0 },
  metal: { dark: 1, rough: 0.5, puddle: 0, snow: 0.6, slush: 0 }
};

const NOISE_GLSL = `float wxHash( vec2 p ) {
  vec3 q = fract( vec3( p.xyx ) * 0.1031 );
  q += dot( q, q.yzx + 33.33 );
  return fract( ( q.x + q.y ) * q.z );
}
float wxNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( wxHash( i ), wxHash( i + vec2( 1.0, 0.0 ) ), u.x ), mix( wxHash( i + vec2( 0.0, 1.0 ) ), wxHash( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}`;

const SKY_HEADER = `uniform float uWxOvercast;
uniform vec3 uWxColor;
uniform vec3 uWxGlow;
uniform float uWxFlat;
${NOISE_GLSL}
vec3 wxOvercast( vec3 c, vec3 dir ) {
  if ( uWxOvercast <= 0.0 ) return c;
  float h = max( dir.y, 0.0 );
  vec2 q = dir.xz / ( h + 0.08 ) * 1.6 + vec2( time * 0.004, time * 0.0017 );
  float n = wxNoise( q ) * 0.55 + wxNoise( q * 2.3 + 7.1 ) * 0.3 + wxNoise( q * 5.1 + 3.7 ) * 0.15;
  float broken = smoothstep( 1.0 - uWxOvercast - 0.12, 1.0 - uWxOvercast + 0.12, n );
  float cover = mix( uWxOvercast, broken, smoothstep( 0.02, 0.35, h ) * ( 1.0 - step( 0.97, uWxOvercast ) ) );
  vec3 deck = uWxColor * mix( ( 1.0 + 2.0 * h ) * 0.5, 1.0, uWxFlat ) * mix( 0.82 + 0.36 * n, 1.0, uWxFlat * 0.7 ) + uWxGlow * ( 1.0 - 0.6 * h );
  return mix( c, deck, clamp( cover, 0.0, 1.0 ) );
}
void main() {`;

const PRECIP_VERTEX = `attribute vec4 aSeed;
uniform vec3 uCam;
uniform vec3 uCamVel;
uniform float uTime;
uniform vec3 uBox;
uniform vec3 uFall;
uniform float uDensity;
uniform float uSnow;
uniform float uWidth;
uniform float uShutter;
uniform float uPix;
uniform mat4 uExMat[2];
uniform vec3 uExHalf[2];
varying vec2 vQ;
varying float vA;
bool wxInside( vec3 p, mat4 m, vec3 hb ) {
  vec3 l = ( m * vec4( p, 1.0 ) ).xyz;
  return all( lessThan( abs( l ), hb ) );
}
void main() {
  vQ = position.xy;
  vA = 0.0;
  gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 );
  if ( aSeed.w > uDensity ) return;
  vec3 vel = uFall * ( 0.8 + 0.4 * fract( aSeed.w * 37.17 ) );
  vec3 p = aSeed.xyz * uBox + vel * uTime;
  if ( uSnow > 0.5 ) {
    float ph = aSeed.w * 61.0 + uTime * ( 0.7 + 0.6 * aSeed.x );
    p.x += sin( ph ) * 0.45;
    p.z += cos( ph * 0.83 ) * 0.45;
  }
  vec3 origin = uCam - uBox * vec3( 0.5, 0.45, 0.5 );
  p = mod( p - origin, uBox ) + origin;
  vec3 rel = ( p - uCam ) / ( uBox * 0.5 );
  float edge = 1.0 - smoothstep( 0.7, 1.0, max( max( abs( rel.x ), abs( rel.y ) ), abs( rel.z ) ) );
  if ( wxInside( p, uExMat[0], uExHalf[0] ) || wxInside( p, uExMat[1], uExHalf[1] ) ) return;
  vec3 toCam = uCam - p;
  float dist = length( toCam );
  if ( dist < 0.35 ) return;
  toCam /= dist;
  float w = max( uWidth, dist * uPix );
  float cover = sqrt( uWidth / w );
  vec3 right = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] );
  vec3 up = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] );
  vec3 wp;
  if ( uSnow > 0.5 ) {
    wp = p + ( right * position.x + up * ( position.y - 0.5 ) ) * w;
  } else {
    vec3 rv = vel - uCamVel;
    float sp = length( rv );
    vec3 axis = sp > 0.01 ? rv / sp : vec3( 0.0, -1.0, 0.0 );
    float len = clamp( sp * uShutter, 0.12, 1.6 );
    vec3 side = cross( toCam, axis );
    float sl = length( side );
    side = sl > 1e-3 ? side / sl : right;
    wp = p + side * position.x * w - axis * ( position.y - 0.5 ) * len;
  }
  vA = edge * cover * smoothstep( 0.35, 1.2, dist );
  gl_Position = projectionMatrix * viewMatrix * vec4( wp, 1.0 );
}`;

const PRECIP_FRAGMENT = `uniform vec3 uColor;
uniform float uAlpha;
uniform float uSnow;
varying vec2 vQ;
varying float vA;
void main() {
  float a;
  if ( uSnow > 0.5 ) {
    vec2 d = vec2( vQ.x * 2.0, vQ.y * 2.0 - 1.0 );
    a = smoothstep( 1.0, 0.2, dot( d, d ) );
  } else {
    float x = vQ.x * 2.0;
    a = ( 1.0 - x * x ) * smoothstep( 0.0, 0.3, vQ.y ) * smoothstep( 1.0, 0.55, vQ.y );
  }
  a *= vA * uAlpha;
  if ( a < 0.004 ) discard;
  gl_FragColor = vec4( uColor, a );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SCREEN_VERTEX = `varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`;

const SCREEN_FRAGMENT = `uniform float uTime;
uniform float uRain;
uniform float uSnow;
uniform vec2 uSize;
uniform float uWiperStart;
uniform float uWiperStop;
uniform float uWiperPeriod;
uniform float uWiperReach;
uniform vec3 uLight;
varying vec2 vUv;
${NOISE_GLSL}
float wxLastWipe( vec2 m, vec2 pivot ) {
  vec2 d = m - pivot;
  float r = length( d );
  if ( r > uWiperReach || r < 0.04 || d.y < 0.0 ) return -1e5;
  float x = ( atan( d.y, d.x ) - 1.5707963 ) / 1.2;
  if ( abs( x ) > 1.0 ) return -1e5;
  float te = min( uTime, uWiperStop );
  if ( te < uWiperStart ) return -1e5;
  float phi0 = acos( clamp( -x, -1.0, 1.0 ) );
  float pe = 6.2831853 * ( te - uWiperStart ) / uWiperPeriod;
  float base = floor( pe / 6.2831853 ) * 6.2831853;
  float c1 = base + phi0;
  float c2 = base + 6.2831853 - phi0;
  float c = c2 <= pe ? c2 : ( c1 <= pe ? c1 : c2 - 6.2831853 );
  if ( c < 0.0 ) return -1e5;
  return uWiperStart + c * uWiperPeriod / 6.2831853;
}
float wxWiped( vec2 m ) {
  return max( wxLastWipe( m, vec2( uSize.x * 0.27, 0.0 ) ), wxLastWipe( m, vec2( uSize.x * 0.73, 0.0 ) ) );
}
vec4 wxLayer( vec2 m, float cells, float salt, float amount, float snow ) {
  vec2 g = m * cells;
  vec2 c = floor( g );
  vec2 f = fract( g );
  float period = 3.0 + 6.0 * wxHash( c + salt );
  float offset = wxHash( c + salt + 1.7 ) * period;
  float k = floor( ( uTime + offset ) / period );
  float spawn = k * period - offset;
  float seed = wxHash( c + k * 0.37 + salt );
  if ( seed > amount ) return vec4( 0.0 );
  vec2 centre = 0.2 + 0.6 * vec2( wxHash( c + k + 0.1 + salt ), wxHash( c + k + 0.7 + salt ) );
  float radius = 0.12 + 0.2 * wxHash( c + k + 2.3 + salt );
  vec2 dv = ( f - centre ) / radius;
  float d = length( dv );
  if ( d >= 1.0 ) return vec4( 0.0 );
  if ( spawn <= wxWiped( ( c + centre ) / cells ) ) return vec4( 0.0 );
  float age = uTime - spawn;
  if ( snow > 0.5 ) {
    float melt = 1.0 - smoothstep( 2.0, 7.0, age );
    float lump = 0.75 + 0.5 * wxNoise( dv * 3.0 + seed * 40.0 );
    float a = smoothstep( 1.0, 0.55, d * lump ) * melt * 0.75;
    return vec4( uLight * 1.3, a );
  }
  float rim = smoothstep( 0.62, 0.97, d );
  float spec = smoothstep( 0.26, 0.0, length( dv - vec2( -0.3, 0.36 ) ) );
  float under = smoothstep( 0.5, 0.0, length( dv - vec2( 0.2, -0.45 ) ) );
  vec3 col = mix( uLight * 1.1, uLight * 0.25, rim ) + uLight * 1.6 * under + vec3( spec ) * 3.0 * dot( uLight, vec3( 0.33 ) );
  float a = smoothstep( 1.0, 0.9, d ) * ( 0.08 + 0.4 * rim + 0.25 * under + 0.6 * spec );
  return vec4( col, a );
}
void main() {
  vec2 m = vUv * uSize;
  float amount = max( uRain, uSnow ) * 0.8;
  if ( amount < 0.01 ) discard;
  float snow = uSnow > uRain ? 1.0 : 0.0;
  vec4 acc = wxLayer( m, 52.0, 0.0, amount, snow );
  vec4 l2 = wxLayer( m, 34.0, 13.0, amount * 0.75, snow );
  if ( l2.a > acc.a ) acc = l2;
  vec4 l3 = wxLayer( m, 20.0, 29.0, amount * 0.45, snow );
  if ( l3.a > acc.a ) acc = l3;
  if ( acc.a < 0.01 ) discard;
  gl_FragColor = acc;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const MATERIAL_FRAGMENT = `if ( uWxWet + uWxSnow > 0.002 ) {
  vec3 wxUpV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  float wxUp = dot( normal, wxUpV );
  vec2 wxP = vWxWorld.xz;
  float wxDist = length( vWxWorld - cameraPosition );
  float wxN = wxNoise( wxP * 0.31 ) * 0.62 + wxNoise( wxP * 1.37 + 5.3 ) * 0.38;
  float wxFlat = smoothstep( 0.86, 0.97, wxUp );
  float wxWet = uWxWet * ( 0.55 + 0.45 * smoothstep( 0.2, 0.8, wxUp ) );
  float wxPud = WX_PUDDLE * wxFlat * uWxPuddle * smoothstep( 0.8 - 0.18 * uWxPuddle, 0.86 - 0.18 * uWxPuddle, wxN );
  diffuseColor.rgb *= mix( 1.0, WX_DARK, wxWet ) * ( 1.0 - 0.3 * wxPud );
  roughnessFactor = mix( roughnessFactor, WX_ROUGH, wxWet * 0.85 );
  roughnessFactor = mix( roughnessFactor, 0.03, wxPud );
  vec3 wxTarget = normalize( mix( normal, wxUpV, wxPud ) );
  float wxNear = 1.0 - smoothstep( 9.0, 26.0, wxDist );
  if ( wxPud > 0.01 && uWxRain > 0.01 && wxNear > 0.0 ) {
    vec2 rc = wxP * 3.0;
    vec2 ri = floor( rc );
    float rph = fract( uWxTime * 0.8 + wxHash( ri ) );
    vec2 rd = fract( rc ) - ( vec2( wxHash( ri + 3.1 ), wxHash( ri + 7.7 ) ) * 0.6 + 0.2 );
    float rr = length( rd );
    float ring = sin( ( rr - rph * 0.45 ) * 70.0 ) * ( 1.0 - rph ) * smoothstep( 0.06, 0.0, abs( rr - rph * 0.45 ) ) * uWxRain * wxNear;
    vec3 wxT = ( viewMatrix * vec4( rd.x, 0.0, rd.y, 0.0 ) ).xyz / max( rr, 1e-3 );
    wxTarget = normalize( wxTarget + wxT * ring * 0.35 * wxPud );
  }
  normal = wxTarget;
  float wxS = uWxSnow * WX_SNOW * smoothstep( 0.25, 0.75, wxUp ) * ( 0.7 + 0.6 * wxN );
  float wxSl = wxNoise( wxP * 0.9 + 2.1 ) * 0.5 + wxNoise( wxP * 3.7 + 8.4 ) * 0.3 + wxNoise( wxP * 0.17 ) * 0.2;
  wxSl = mix( wxSl, 0.5, smoothstep( 30.0, 110.0, wxDist ) );
  wxS *= mix( 1.0, mix( 0.3, 0.72, smoothstep( 0.32, 0.68, wxSl ) ), WX_SLUSH );
  wxS = clamp( wxS, 0.0, 1.0 );
  diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( 0.9, 0.92, 0.95 ), vec3( 0.6, 0.6, 0.59 ), WX_SLUSH ), wxS );
  roughnessFactor = mix( roughnessFactor, 0.62, wxS );
  normal = normalize( mix( normal, wxUpV, wxS * 0.6 ) );
}`;

function fixed(value) {
  return Number.isInteger(value) ? `${value}.0` : String(value);
}

function quad() {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

function seeds(count, seed) {
  const data = new Float32Array(count * 4);
  let s = seed >>> 0;
  for (let i = 0; i < data.length; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    data[i] = s / 4294967296;
  }
  return data;
}

function smoothFactor(dt, tau) {
  return tau <= 0 ? 1 : 1 - Math.exp(-dt / tau);
}

export function createWeather(world, options = {}) {
  const renderer = world.renderer;
  const scene = world.scene;
  const camera = world.camera;
  const atmosphere = world.atmosphere;
  const state = { kind: 'clear', intensity: 1, auto: false, season: 'summer' };
  const target = {};
  const current = {};
  for (const key of KEYS) {
    target[key] = PROFILES.clear[key];
    current[key] = PROFILES.clear[key];
  }
  const accum = { wet: 0, puddle: 0, snow: 0 };
  const shared = {
    uWxWet: { value: 0 },
    uWxSnow: { value: 0 },
    uWxPuddle: { value: 0 },
    uWxRain: { value: 0 },
    uWxTime: { value: 0 }
  };
  const base = { sun: 0, fill: 0, env: 1, exposure: 1, clearLevel: 1 };
  const grade = { saturation: 1.04 };
  const camVel = new Vector3();
  const lastCam = new Vector3();
  const temp = new Vector3();
  let haveLastCam = false;
  let time = 0;
  let refreshClock = 0;
  let audioMuted = false;
  let refreshedAt = 0;
  let autoIndex = 0;
  let autoLeft = 0;
  let autoSeed = 12345;
  let quality = options.quality || 'medium';
  let wiperStart = -1e5;
  let wiperStop = -1e5;
  let wiperPeriod = 1.4;
  let wipersOn = false;
  let audio = null;
  let inside = false;

  const skies = atmosphere ? [atmosphere.sky, atmosphere.envSky] : [];
  const skyUniforms = { uWxOvercast: { value: 0 }, uWxFlat: { value: 0 }, uWxColor: { value: new Color() }, uWxGlow: { value: new Color() } };
  for (const sky of skies) {
    const material = sky.material;
    if (material.userData.wxPatched) {
      continue;
    }
    material.userData.wxPatched = true;
    Object.assign(material.uniforms, skyUniforms);
    material.fragmentShader = material.fragmentShader
      .replace('void main() {', SKY_HEADER)
      .replace('min( texColor * uSkyGain,', 'min( wxOvercast( texColor * uSkyGain, direction ),');
    material.needsUpdate = true;
  }

  const geometry = quad();
  const seedAttribute = new InstancedBufferAttribute(seeds(COUNTS.high, 777), 4);
  geometry.setAttribute('aSeed', seedAttribute);
  geometry.instanceCount = COUNTS[quality] || COUNTS.medium;
  const exMat = [new Matrix4(), new Matrix4()];
  const exHalf = [new Vector3(), new Vector3()];
  const exclusions = [null, null];

  function precipMaterial(snow) {
    return new ShaderMaterial({
      uniforms: {
        uCam: { value: new Vector3() },
        uCamVel: { value: camVel },
        uTime: { value: 0 },
        uBox: { value: (snow ? SNOW_BOX : RAIN_BOX).clone() },
        uFall: { value: new Vector3(0, snow ? -1.1 : -9, 0) },
        uDensity: { value: 0 },
        uSnow: { value: snow ? 1 : 0 },
        uWidth: { value: snow ? 0.035 : 0.006 },
        uShutter: { value: SHUTTER },
        uPix: { value: 0.001 },
        uExMat: { value: exMat },
        uExHalf: { value: exHalf },
        uColor: { value: new Color() },
        uAlpha: { value: snow ? 0.95 : 0.72 }
      },
      vertexShader: PRECIP_VERTEX,
      fragmentShader: PRECIP_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: NormalBlending
    });
  }

  const rainMesh = new Mesh(geometry, precipMaterial(false));
  const snowMesh = new Mesh(geometry, precipMaterial(true));
  for (const mesh of [rainMesh, snowMesh]) {
    mesh.frustumCulled = false;
    mesh.renderOrder = 900;
    mesh.visible = false;
    mesh.name = 'weather-precip';
    scene.add(mesh);
  }

  const screenUniforms = {
    uTime: { value: 0 },
    uRain: { value: 0 },
    uSnow: { value: 0 },
    uSize: { value: new Vector2(2.4, 1.6) },
    uWiperStart: { value: -1e5 },
    uWiperStop: { value: -1e5 },
    uWiperPeriod: { value: wiperPeriod },
    uWiperReach: { value: 1.05 },
    uLight: { value: new Color(0.5, 0.5, 0.5) }
  };
  const screens = [];

  if (atmosphere) {
    const originalSetTime = atmosphere.setTime.bind(atmosphere);
    atmosphere.setTime = (hours) => {
      skyUniforms.uWxOvercast.value = 0;
      const label = originalSetTime(hours);
      base.sun = atmosphere.sun.intensity;
      base.fill = atmosphere.fill.intensity;
      base.env = scene.environmentIntensity;
      base.exposure = renderer.toneMappingExposure;
      base.clearLevel = Math.max(1e-5, atmosphere.skyLevel);
      applyLight();
      applySky();
      if (current.overcast > 0.01) {
        refreshAtmosphere();
      }
      applyLight();
      return label;
    };
    base.sun = atmosphere.sun.intensity;
    base.fill = atmosphere.fill.intensity;
    base.env = scene.environmentIntensity;
    base.exposure = renderer.toneMappingExposure;
    base.clearLevel = Math.max(1e-5, atmosphere.skyLevel || 1);
  }

  function applySky() {
    skyUniforms.uWxOvercast.value = current.overcast;
    skyUniforms.uWxFlat.value = current.flat;
    const tint = current.snow > 0.5 ? SNOW_TINT : OVERCAST_TINT;
    let level = base.clearLevel * current.grey;
    if (atmosphere) {
      const fill = atmosphere.fill;
      const lum = 0.2126 * fill.color.r + 0.7152 * fill.color.g + 0.0722 * fill.color.b;
      const lit = (fill.intensity * lum + atmosphere.sun.intensity * Math.max(0, atmosphere.keyDir.y)) / Math.PI;
      level = MathUtils.lerp(level, lit * 1.35 * current.grey * (0.55 + 0.45 * atmosphere.dayFactor), current.overcast);
    }
    skyUniforms.uWxColor.value.copy(tint).multiplyScalar(level);
    const night = atmosphere ? 1 - atmosphere.dayFactor : 0;
    skyUniforms.uWxGlow.value.copy(CITY_GLOW).multiplyScalar(night * current.overcast);
  }

  function refreshAtmosphere() {
    if (!atmosphere) {
      return;
    }
    applyLight();
    applySky();
    atmosphere.applyFog();
    atmosphere.regenerateEnvironment();
    refreshedAt = current.overcast;
    refreshClock = 0;
  }

  function applyLight() {
    if (!atmosphere) {
      return;
    }
    atmosphere.sun.intensity = base.sun * current.sun;
    atmosphere.fill.intensity = base.fill * current.fill;
    scene.environmentIntensity = base.env * current.env;
    renderer.toneMappingExposure = base.exposure * current.exposure;
    if (atmosphere.fogEnabled) {
      atmosphere.fog.density.value = Math.exp(current.logFog);
      atmosphere.fog.start.value = current.fogStart;
    }
    grade.saturation = 1.04 * current.sat;
  }

  function setTargets(kind, intensity) {
    const profile = PROFILES[kind] || PROFILES.clear;
    const k = MathUtils.clamp(intensity, 0, 1);
    for (const key of KEYS) {
      target[key] = MathUtils.lerp(PROFILES.clear[key], profile[key], k);
    }
  }

  function setSeason(kind) {
    const season = SEASONS[kind] || SUMMER;
    DEFAULT_DATE.month = season.month;
    DEFAULT_DATE.day = season.day;
  }

  function snapAll() {
    for (const key of KEYS) {
      current[key] = target[key];
    }
    accum.wet = Math.max(current.rain, current.snow * 0.45);
    accum.puddle = current.rain > 0.3 ? accum.wet : accum.wet * 0.3;
    accum.snow = current.snow;
  }

  function set(spec = {}, opts = {}) {
    const kind = WEATHER_KINDS.includes(spec.kind) ? spec.kind : 'clear';
    const intensity = typeof spec.intensity === 'number' ? spec.intensity : 1;
    state.kind = kind;
    state.intensity = intensity;
    setTargets(kind, intensity);
    if (opts.instant) {
      state.season = SEASON_CHAIN[kind];
      setSeason(kind);
      snapAll();
      autoIndex = 0;
      autoLeft = AUTO_CHAINS[state.season][0][2];
      if (atmosphere) {
        const hours = typeof opts.hours === 'number' ? opts.hours : opts.slot ? hoursFor(opts.slot) : atmosphere.hours;
        atmosphere.setTime(hours);
      }
      applyLight();
    }
    return get();
  }

  const snap = { kind: 'clear', rain: 0, snow: 0, overcast: 0, fogDensity: 0, wet: 0, puddle: 0, snowCover: 0 };

  function snapshot() {
    snap.kind = state.kind;
    snap.rain = current.rain;
    snap.snow = current.snow;
    snap.overcast = current.overcast;
    snap.fogDensity = Math.exp(current.logFog);
    snap.wet = accum.wet;
    snap.puddle = accum.puddle;
    snap.snowCover = accum.snow;
    return snap;
  }

  function get() {
    return {
      kind: state.kind,
      intensity: state.intensity,
      auto: state.auto,
      season: state.season,
      rain: current.rain,
      snow: current.snow,
      overcast: current.overcast,
      fogDensity: Math.exp(current.logFog),
      wet: accum.wet,
      puddle: accum.puddle,
      snowCover: accum.snow,
      date: { month: DEFAULT_DATE.month, day: DEFAULT_DATE.day }
    };
  }

  function nextRandom() {
    autoSeed = (autoSeed * 1664525 + 1013904223) >>> 0;
    return autoSeed / 4294967296;
  }

  function setAuto(on, seed) {
    state.auto = on === true;
    if (typeof seed === 'number') {
      autoSeed = seed >>> 0;
    }
    state.season = SEASON_CHAIN[state.kind];
    const chain = AUTO_CHAINS[state.season];
    autoIndex = Math.max(0, chain.findIndex((step) => step[0] === state.kind));
    autoLeft = MathUtils.lerp(chain[autoIndex][2], chain[autoIndex][3], nextRandom());
  }

  function stepAuto(dt) {
    autoLeft -= dt;
    if (autoLeft > 0) {
      return;
    }
    const chain = AUTO_CHAINS[state.season] || AUTO_CHAINS.summer;
    autoIndex = (autoIndex + 1) % chain.length;
    const step = chain[autoIndex];
    autoLeft = MathUtils.lerp(step[2], step[3], nextRandom());
    state.kind = step[0];
    state.intensity = MathUtils.clamp(step[1] * (0.8 + 0.4 * nextRandom()), 0.2, 1);
    setTargets(state.kind, state.intensity);
  }

  function sunEvents() {
    const { year, month, day } = DEFAULT_DATE;
    let rise = 6;
    let fall = 19;
    let previous = solarPosition(year, month, day, 3).altitude;
    for (let h = 3.05; h < 23.95; h += 0.05) {
      const altitude = solarPosition(year, month, day, h).altitude;
      if (previous <= 0 && altitude > 0) {
        rise = h;
      }
      if (previous > 0 && altitude <= 0) {
        fall = h;
      }
      previous = altitude;
    }
    return { rise, fall };
  }

  function hoursFor(slot) {
    const { rise, fall } = sunEvents();
    if (slot === 'morning') {
      return rise + 1.6;
    }
    if (slot === 'evening') {
      return fall - 0.55;
    }
    if (slot === 'night') {
      return Math.min(23.5, fall + 2.2);
    }
    return 13.5;
  }

  function patchMaterial(material, kind = 'ground') {
    if (!material || !material.isMeshStandardMaterial || material.userData.wxKind) {
      return material;
    }
    const spec = MATERIAL_KINDS[kind] || MATERIAL_KINDS.ground;
    material.userData.wxKind = kind;
    const previous = material.onBeforeCompile;
    const previousKey = material.customProgramCacheKey;
    material.onBeforeCompile = (shader, r) => {
      previous.call(material, shader, r);
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWxWorld;')
        .replace('#include <project_vertex>', `#include <project_vertex>
vec4 wxLocal = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
wxLocal = batchingMatrix * wxLocal;
#endif
#ifdef USE_INSTANCING
wxLocal = instanceMatrix * wxLocal;
#endif
vWxWorld = ( modelMatrix * wxLocal ).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vWxWorld;
uniform float uWxWet;
uniform float uWxSnow;
uniform float uWxPuddle;
uniform float uWxRain;
uniform float uWxTime;
#define WX_DARK ${fixed(spec.dark)}
#define WX_ROUGH ${fixed(spec.rough)}
#define WX_PUDDLE ${fixed(spec.puddle)}
#define WX_SNOW ${fixed(spec.snow)}
#define WX_SLUSH ${fixed(spec.slush)}
${NOISE_GLSL}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${MATERIAL_FRAGMENT}`);
    };
    material.customProgramCacheKey = () => `wx-${kind}|${previousKey.call(material)}`;
    material.needsUpdate = true;
    return material;
  }

  function patchMaterials(map) {
    for (const [kind, list] of Object.entries(map)) {
      for (const material of list) {
        patchMaterial(material, kind);
      }
    }
  }

  function setExclusion(index, object, box) {
    if (index < 0 || index > 1) {
      return;
    }
    exclusions[index] = object && box ? { object, center: box.getCenter(new Vector3()), half: box.getSize(new Vector3()).multiplyScalar(0.5) } : null;
    if (!exclusions[index]) {
      exHalf[index].set(0, 0, 0);
    }
  }

  function updateExclusions() {
    for (let i = 0; i < 2; i++) {
      const ex = exclusions[i];
      if (!ex) {
        continue;
      }
      ex.object.updateWorldMatrix(true, false);
      exMat[i].copy(ex.object.matrixWorld).invert();
      exMat[i].elements[12] -= ex.center.x;
      exMat[i].elements[13] -= ex.center.y;
      exMat[i].elements[14] -= ex.center.z;
      exHalf[i].copy(ex.half);
    }
  }

  function createWindshield(width, height) {
    const material = new ShaderMaterial({
      uniforms: screenUniforms,
      vertexShader: SCREEN_VERTEX,
      fragmentShader: SCREEN_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: DoubleSide
    });
    const mesh = new Mesh(new PlaneGeometry(width, height), material);
    mesh.name = 'weather-windshield';
    mesh.renderOrder = 950;
    mesh.frustumCulled = false;
    mesh.visible = false;
    screenUniforms.uSize.value.set(width, height);
    screenUniforms.uWiperReach.value = Math.min(height * 0.95, width * 0.42);
    screens.push(mesh);
    return mesh;
  }

  function setWipers(on, period) {
    if (typeof period === 'number' && period > 0.3) {
      wiperPeriod = period;
    }
    if (on && !wipersOn) {
      wiperStart = time;
      wiperStop = 1e9;
    } else if (!on && wipersOn) {
      const cycles = Math.ceil((time - wiperStart) / wiperPeriod);
      wiperStop = wiperStart + cycles * wiperPeriod;
    }
    wipersOn = on === true;
    screenUniforms.uWiperStart.value = wiperStart;
    screenUniforms.uWiperStop.value = wiperStop;
    screenUniforms.uWiperPeriod.value = wiperPeriod;
  }

  function wantsWipers() {
    return current.rain > 0.15 || current.snow > 0.3;
  }

  function attachAudio(context, destination) {
    if (!context || audio) {
      return;
    }
    const length = Math.floor(context.sampleRate * 2);
    const buffer = context.createBuffer(2, length, context.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let s = 99991 + ch * 7919;
      for (let i = 0; i < length; i++) {
        s = (s * 1664525 + 1013904223) >>> 0;
        const white = s / 2147483648 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
      }
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const high = context.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 500;
    const low = context.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 7000;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(high);
    high.connect(low);
    low.connect(gain);
    gain.connect(destination || context.destination);
    source.start();
    audio = { context, source, low, gain, level: 0, cutoff: 7000 };
  }

  function updateAudio() {
    if (!audio) {
      return;
    }
    const level = audioMuted ? 0 : 0.22 * current.rain + 0.04 * current.snow + 0.03 * Math.max(0, current.wind - 1.5);
    const cutoff = inside ? 1400 : 7000;
    const t = audio.context.currentTime;
    if (Math.abs(level - audio.level) > 0.005) {
      audio.gain.gain.setTargetAtTime(level, t, 0.6);
      audio.level = level;
    }
    if (cutoff !== audio.cutoff) {
      audio.low.frequency.setTargetAtTime(cutoff, t, 0.25);
      audio.cutoff = cutoff;
    }
  }

  function setInside(on) {
    inside = on === true;
  }

  function setMuted(on) {
    audioMuted = on === true;
    updateAudio();
  }

  function setQuality(q) {
    quality = COUNTS[q] ? q : 'medium';
    geometry.instanceCount = COUNTS[quality];
  }

  function updatePrecip(mesh, amount, box) {
    const u = mesh.material.uniforms;
    mesh.visible = amount > 0.01;
    if (!mesh.visible) {
      return;
    }
    u.uCam.value.copy(camera.position);
    u.uTime.value = time;
    u.uDensity.value = amount;
    u.uBox.value.copy(box);
    const height = renderer.domElement.height || 900;
    u.uPix.value = 2 * Math.tan(MathUtils.degToRad(camera.fov) * 0.5) / Math.max(1, height) * 1.2;
    const wind = current.wind;
    const isSnow = u.uSnow.value > 0.5;
    u.uFall.value.set(wind * (isSnow ? 0.5 : 0.6), isSnow ? -1.1 : -9, wind * (isSnow ? 0.25 : 0.3));
    const night = atmosphere ? 1 - atmosphere.dayFactor : 0;
    u.uColor.value.copy(skyUniforms.uWxColor.value).multiplyScalar(isSnow ? 1.1 : 1.25).add(skyUniforms.uWxGlow.value).addScalar(0.012 * night);
  }

  function update(dt) {
    if (!(dt > 0)) {
      return;
    }
    time += dt;
    if (state.auto) {
      stepAuto(dt);
    }
    const k = smoothFactor(dt, TRANSITION / 3);
    for (const key of KEYS) {
      current[key] += (target[key] - current[key]) * k;
    }
    const wetTarget = Math.max(current.rain, current.snow * 0.45);
    if (accum.wet < wetTarget) {
      accum.wet = Math.min(wetTarget, accum.wet + dt * WET_UP * Math.max(0.3, wetTarget));
    } else {
      accum.wet = Math.max(wetTarget, accum.wet - dt * WET_DOWN);
    }
    const puddleTarget = current.rain > 0.3 ? accum.wet : accum.wet * 0.3;
    accum.puddle += (puddleTarget - accum.puddle) * smoothFactor(dt, PUDDLE_TAU);
    if (accum.snow < current.snow) {
      accum.snow = Math.min(current.snow, accum.snow + dt * SNOW_UP);
    } else {
      accum.snow = Math.max(current.snow, accum.snow - dt * SNOW_DOWN);
    }
    shared.uWxWet.value = accum.wet;
    shared.uWxSnow.value = accum.snow;
    shared.uWxPuddle.value = accum.puddle;
    shared.uWxRain.value = current.rain;
    shared.uWxTime.value = time;
    if (haveLastCam) {
      temp.copy(camera.position).sub(lastCam).multiplyScalar(1 / dt);
      if (temp.lengthSq() > 2500) {
        temp.set(0, 0, 0);
      }
      camVel.lerp(temp, smoothFactor(dt, 0.12));
    }
    lastCam.copy(camera.position);
    haveLastCam = true;
    updateExclusions();
    updatePrecip(rainMesh, current.rain, RAIN_BOX);
    updatePrecip(snowMesh, current.snow, SNOW_BOX);
    screenUniforms.uTime.value = time;
    screenUniforms.uRain.value = current.rain;
    screenUniforms.uSnow.value = current.snow;
    if (atmosphere) {
      screenUniforms.uLight.value.copy(skyUniforms.uWxColor.value).add(skyUniforms.uWxGlow.value).addScalar(0.01 * (1 - atmosphere.dayFactor));
    }
    const screensOn = current.rain > 0.02 || current.snow > 0.02 || accum.wet > 0.3;
    for (const screen of screens) {
      screen.visible = screensOn;
    }
    applyLight();
    applySky();
    refreshClock += dt;
    if (Math.abs(current.overcast - refreshedAt) > REFRESH_STEP && refreshClock > REFRESH_INTERVAL) {
      refreshAtmosphere();
      applyLight();
    }
    updateAudio();
  }

  const trafficFactors = { speed: 1, gap: 1 };

  function temperature(base) {
    const cool = 4.5 * current.rain + 2 * current.overcast + 2 * current.snow;
    const t = base + (SEASON_TEMP[state.season] || 0) - cool;
    return state.season === 'summer' ? Math.max(t, Math.min(base, 20)) : t;
  }

  function traffic() {
    trafficFactors.speed = current.speed;
    trafficFactors.gap = current.gap;
    return trafficFactors;
  }

  function peopleFactor() {
    return current.people;
  }

  function dispose() {
    for (const mesh of [rainMesh, snowMesh]) {
      scene.remove(mesh);
      mesh.material.dispose();
    }
    geometry.dispose();
    for (const screen of screens) {
      screen.parent?.remove(screen);
      screen.geometry.dispose();
      screen.material.dispose();
    }
    if (audio) {
      audio.source.stop();
      audio.gain.disconnect();
      audio = null;
    }
  }

  return {
    set,
    get,
    snapshot,
    setAuto,
    temperature,
    update,
    hoursFor,
    patchMaterial,
    patchMaterials,
    setExclusion,
    createWindshield,
    setWipers,
    wantsWipers,
    attachAudio,
    setInside,
    setMuted,
    setQuality,
    traffic,
    peopleFactor,
    grade,
    uniforms: shared,
    dispose
  };
}
