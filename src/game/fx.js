import { AdditiveBlending, BufferAttribute, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NormalBlending, ShaderMaterial, Vector3 } from 'three';

const GLOW_POOL = 1536;
const SMOKE_POOL = 1024;
const SHAPE_GLOW = 0;
const SHAPE_STAR = 1;
const SHAPE_CONFETTI = 2;
const SHAPE_SMOKE = 3;
const GOLD = new Color(1.0, 0.74, 0.28).multiplyScalar(5);
const WHITE_HOT = new Color(1.0, 0.96, 0.86).multiplyScalar(6);
const GREEN = new Color(0.35, 1.0, 0.55).multiplyScalar(3);
const FLAG = [new Color(0.85, 0.0, 0.07), new Color(0.0, 0.2, 0.63), new Color(0.95, 0.66, 0.0)];
const SMOKE = new Color(0.32, 0.32, 0.33);
const SPRAY = new Color(0.78, 0.8, 0.83);
const DUST = new Color(0.62, 0.53, 0.42);
const SNOWPUFF = new Color(0.92, 0.94, 0.97);

const VERTEX = `attribute vec4 aStart;
attribute vec4 aVel;
attribute vec4 aLook;
attribute vec4 aColor;
uniform float uTime;
varying vec2 vQ;
varying vec4 vColor;
varying float vShape;
varying float vSeed;
void main() {
  vQ = position.xy;
  vColor = vec4( 0.0 );
  vShape = aLook.w;
  vSeed = aStart.w;
  gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 );
  float t = uTime - aStart.w;
  float life = aVel.w;
  if ( t < 0.0 || t > life || life <= 0.0 ) return;
  float u = t / life;
  float drag = aLook.z;
  float dt = drag > 0.0 ? ( 1.0 - exp( -drag * t ) ) / drag : t;
  vec3 p = aStart.xyz + aVel.xyz * dt;
  float g = aLook.y;
  p.y += 0.5 * g * t * t;
  float size = mix( aLook.x, aLook.x * ( vShape > 2.5 ? 4.5 : ( vShape > 1.5 ? 1.0 : 0.35 ) ), u );
  vec3 right = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] );
  vec3 up = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] );
  vec2 q = position.xy;
  if ( vShape > 1.5 && vShape < 2.5 ) {
    float a = aStart.w * 91.0 + t * ( 6.0 + 4.0 * fract( aStart.w * 13.7 ) );
    float c = cos( a );
    float s = sin( a );
    q = vec2( q.x * c - q.y * s, ( q.x * s + q.y * c ) * ( 0.35 + 0.65 * abs( sin( a * 0.7 ) ) ) );
    q.x *= 0.55;
  }
  p += ( right * q.x + up * q.y ) * size;
  float fadeIn = smoothstep( 0.0, vShape > 2.5 ? 0.12 : 0.04, u );
  float fadeOut = 1.0 - smoothstep( vShape > 1.5 ? 0.7 : 0.45, 1.0, u );
  float twinkle = vShape > 0.5 && vShape < 1.5 ? 0.55 + 0.45 * sin( t * 28.0 + aStart.w * 50.0 ) : 1.0;
  vColor = vec4( aColor.rgb, aColor.w * fadeIn * fadeOut * twinkle );
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`;

const FRAGMENT = `varying vec2 vQ;
varying vec4 vColor;
varying float vShape;
varying float vSeed;
void main() {
  vec2 d = vQ * 2.0;
  float r = length( d );
  float a;
  if ( vShape < 0.5 ) {
    a = exp( -r * r * 3.5 );
  } else if ( vShape < 1.5 ) {
    float cross = max( exp( -abs( d.x ) * 14.0 ) * exp( -abs( d.y ) * 1.8 ), exp( -abs( d.y ) * 14.0 ) * exp( -abs( d.x ) * 1.8 ) );
    a = max( exp( -r * r * 9.0 ), cross * 0.9 );
  } else if ( vShape < 2.5 ) {
    a = step( abs( d.x ), 1.0 ) * step( abs( d.y ), 1.0 );
  } else {
    float lump = 0.82 + 0.18 * sin( d.x * 5.0 + vSeed * 31.0 ) * sin( d.y * 4.0 + vSeed * 17.0 );
    a = smoothstep( 1.0, 0.15, r * lump );
  }
  a *= vColor.a;
  if ( a < 0.003 ) discard;
  gl_FragColor = vec4( vColor.rgb, a );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function pool(size) {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const attributes = {};
  for (const name of ['aStart', 'aVel', 'aLook', 'aColor']) {
    const attribute = new InstancedBufferAttribute(new Float32Array(size * 4), 4);
    attribute.setUsage(DynamicDrawUsage);
    geometry.setAttribute(name, attribute);
    attributes[name] = attribute;
  }
  geometry.instanceCount = size;
  return { geometry, attributes, size, next: 0, dirtyMin: Infinity, dirtyMax: -1 };
}

function material(blending, uniforms) {
  return new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending
  });
}

export function createFx(world) {
  const scene = world.scene;
  const uniforms = { uTime: { value: 0 } };
  const glow = pool(GLOW_POOL);
  const smoke = pool(SMOKE_POOL);
  const glowMesh = new Mesh(glow.geometry, material(AdditiveBlending, uniforms));
  const smokeMesh = new Mesh(smoke.geometry, material(NormalBlending, uniforms));
  glowMesh.frustumCulled = false;
  smokeMesh.frustumCulled = false;
  glowMesh.renderOrder = 920;
  smokeMesh.renderOrder = 910;
  glowMesh.name = 'fx-glow';
  smokeMesh.name = 'fx-smoke';
  scene.add(smokeMesh, glowMesh);
  const emitters = [];
  const tmp = new Vector3();
  let time = 0;
  let seed = 0x9e3779b9;
  let budget = 1;

  function rand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function spawn(target, x, y, z, vx, vy, vz, life, size, gravity, drag, shape, color, alpha, delay = 0) {
    const i = target.next;
    target.next = (i + 1) % target.size;
    const a = target.attributes;
    const o = i * 4;
    a.aStart.array[o] = x;
    a.aStart.array[o + 1] = y;
    a.aStart.array[o + 2] = z;
    a.aStart.array[o + 3] = time + delay;
    a.aVel.array[o] = vx;
    a.aVel.array[o + 1] = vy;
    a.aVel.array[o + 2] = vz;
    a.aVel.array[o + 3] = life;
    a.aLook.array[o] = size;
    a.aLook.array[o + 1] = gravity;
    a.aLook.array[o + 2] = drag;
    a.aLook.array[o + 3] = shape;
    a.aColor.array[o] = color.r;
    a.aColor.array[o + 1] = color.g;
    a.aColor.array[o + 2] = color.b;
    a.aColor.array[o + 3] = alpha;
    if (i < target.dirtyMin) {
      target.dirtyMin = i;
    }
    if (i > target.dirtyMax) {
      target.dirtyMax = i;
    }
  }

  function flush(target) {
    if (target.dirtyMax < 0) {
      return;
    }
    const start = target.dirtyMin * 4;
    const count = (target.dirtyMax - target.dirtyMin + 1) * 4;
    for (const attribute of Object.values(target.attributes)) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(start, count);
      attribute.needsUpdate = true;
    }
    target.dirtyMin = Infinity;
    target.dirtyMax = -1;
  }

  function cone(speed, spread, out) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * spread;
    out.set(Math.cos(a) * r, 1, Math.sin(a) * r).normalize().multiplyScalar(speed * (0.7 + 0.6 * rand()));
    return out;
  }

  function count(n) {
    return Math.max(1, Math.round(n * budget));
  }

  function burst(kind, pos) {
    if (!pos) {
      return;
    }
    const x = pos.x;
    const y = pos.y;
    const z = pos.z;
    if (kind === 'coin') {
      for (let i = 0, n = count(10); i < n; i++) {
        cone(2.4, 0.55, tmp);
        spawn(glow, x, y, z, tmp.x, tmp.y, tmp.z, 0.7 + 0.4 * rand(), 0.11, -5.5, 1.2, SHAPE_STAR, GOLD, 1, rand() * 0.06);
      }
      spawn(glow, x, y + 0.1, z, 0, 0.6, 0, 0.45, 0.5, 0, 2, SHAPE_GLOW, GOLD, 0.35);
      return;
    }
    if (kind === 'stop') {
      for (let i = 0, n = count(28); i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand() * 0.2;
        const s = 2.2 + rand() * 0.6;
        spawn(glow, x + Math.cos(a) * 0.4, y + 0.15, z + Math.sin(a) * 0.4, Math.cos(a) * s, 1.1 + rand() * 0.8, Math.sin(a) * s, 0.9 + 0.3 * rand(), 0.12, -1.2, 2.2, SHAPE_GLOW, GREEN, 0.9);
      }
      return;
    }
    if (kind === 'perfect') {
      for (let i = 0, n = count(36); i < n; i++) {
        cone(4.2, 0.8, tmp);
        spawn(glow, x, y, z, tmp.x, tmp.y, tmp.z, 1.1 + 0.5 * rand(), 0.16, -4, 1.4, SHAPE_STAR, i % 3 === 0 ? WHITE_HOT : GOLD, 1, rand() * 0.15);
      }
      for (let i = 0, n = count(20); i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        spawn(glow, x, y + 0.1, z, Math.cos(a) * 3, 0.4, Math.sin(a) * 3, 0.8, 0.14, 0, 2.5, SHAPE_GLOW, GOLD, 0.8);
      }
      return;
    }
    if (kind === 'levelup') {
      for (let i = 0, n = count(90); i < n; i++) {
        cone(6 + 2 * rand(), 0.9, tmp);
        const color = FLAG[i % 3];
        spawn(smoke, x + (rand() - 0.5) * 2, y + 1, z + (rand() - 0.5) * 2, tmp.x, tmp.y, tmp.z, 2.6 + rand(), 0.16, -3.2, 1.6, SHAPE_CONFETTI, color, 1, rand() * 0.3);
      }
      for (let i = 0, n = count(40); i < n; i++) {
        cone(5, 0.7, tmp);
        spawn(glow, x, y + 1.5, z, tmp.x, tmp.y, tmp.z, 1.4 + 0.6 * rand(), 0.2, -3, 1.2, SHAPE_STAR, i % 2 ? GOLD : WHITE_HOT, 1, rand() * 0.25);
      }
      return;
    }
    if (kind === 'unlock' || kind === 'achievement') {
      for (let i = 0, n = count(48); i < n; i++) {
        cone(4.5, 0.85, tmp);
        spawn(glow, x, y + 1, z, tmp.x, tmp.y, tmp.z, 1.3 + 0.5 * rand(), 0.17, -3.5, 1.3, SHAPE_STAR, i % 2 ? GOLD : WHITE_HOT, 1, rand() * 0.2);
      }
    }
  }

  function puff(kind, pos, vel) {
    if (!pos) {
      return;
    }
    const vx = vel ? vel.x : 0;
    const vy = vel ? vel.y : 0;
    const vz = vel ? vel.z : 0;
    if (kind === 'exhaust') {
      spawn(smoke, pos.x, pos.y, pos.z, vx + (rand() - 0.5) * 0.5, vy + 0.25 + rand() * 0.3, vz + (rand() - 0.5) * 0.5, 1.8 + rand() * 0.8, 0.28, 0.35, 1.1, SHAPE_SMOKE, SMOKE, 0.22);
    } else if (kind === 'spray') {
      spawn(smoke, pos.x, pos.y, pos.z, vx + (rand() - 0.5) * 1.2, vy + 0.8 + rand() * 0.8, vz + (rand() - 0.5) * 1.2, 0.5 + rand() * 0.3, 0.18, -4, 2.4, SHAPE_SMOKE, SPRAY, 0.16);
    } else if (kind === 'slush') {
      spawn(smoke, pos.x, pos.y, pos.z, vx + (rand() - 0.5), vy + 0.6 + rand() * 0.5, vz + (rand() - 0.5), 0.5 + rand() * 0.3, 0.14, -5, 2.4, SHAPE_SMOKE, SNOWPUFF, 0.2);
    } else if (kind === 'dust') {
      spawn(smoke, pos.x, pos.y, pos.z, vx + (rand() - 0.5) * 0.8, vy + 0.4 + rand() * 0.4, vz + (rand() - 0.5) * 0.8, 1.6 + rand() * 0.8, 0.3, 0.1, 1.4, SHAPE_SMOKE, DUST, 0.12);
    }
  }

  function addEmitter(kind, rate) {
    const emitter = { kind, rate, position: new Vector3(), velocity: new Vector3(), active: false, carry: 0 };
    emitters.push(emitter);
    return emitter;
  }

  function removeEmitter(emitter) {
    const i = emitters.indexOf(emitter);
    if (i >= 0) {
      emitters.splice(i, 1);
    }
  }

  function setQuality(q) {
    budget = q === 'low' ? 0.5 : q === 'high' ? 1.25 : 1;
  }

  function update(dt) {
    if (!(dt > 0)) {
      return;
    }
    time += dt;
    uniforms.uTime.value = time;
    for (let i = 0; i < emitters.length; i++) {
      const e = emitters[i];
      if (!e.active || e.rate <= 0) {
        e.carry = 0;
        continue;
      }
      e.carry += e.rate * budget * dt;
      while (e.carry >= 1) {
        e.carry -= 1;
        puff(e.kind, e.position, e.velocity);
      }
    }
    flush(glow);
    flush(smoke);
  }

  function dispose() {
    scene.remove(glowMesh, smokeMesh);
    glow.geometry.dispose();
    smoke.geometry.dispose();
    glowMesh.material.dispose();
    smokeMesh.material.dispose();
  }

  return { burst, puff, addEmitter, removeEmitter, setQuality, update, dispose };
}
