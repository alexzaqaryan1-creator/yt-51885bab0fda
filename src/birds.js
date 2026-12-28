import { BufferAttribute, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';

const FLOCKS = [
  { x: 0, z: 0, height: 28, radius: 55, count: 34, speed: 9, span: 0.66 },
  { x: 220, z: -966, height: 34, radius: 70, count: 28, speed: 9.5, span: 0.66 },
  { x: 246, z: -1576, height: 46, radius: 90, count: 26, speed: 10, span: 0.62 },
  { x: 450, z: 610, height: 52, radius: 60, count: 22, speed: 8.5, span: 0.68 },
  { x: -620, z: -380, height: 60, radius: 140, count: 30, speed: 13, span: 0.42 }
];

const VERTEX = `attribute vec4 aBird;
attribute vec4 aFlock;
uniform float uTime;
uniform float uVisible;
varying float vShade;
void main() {
  vShade = 0.0;
  gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 );
  if ( uVisible <= 0.0 ) return;
  float phase = aBird.x;
  float lane = aBird.y;
  float speed = aBird.z;
  float span = aBird.w;
  float r = aFlock.w * ( 0.55 + 0.45 * lane ) * ( 1.0 + 0.18 * sin( uTime * 0.21 + phase * 3.0 ) );
  float ang = phase * 6.2831853 + uTime * speed / r * ( mod( floor( phase * 7.0 ), 2.0 ) > 0.5 ? 1.0 : -1.0 );
  vec3 c = aFlock.xyz;
  vec3 p = c + vec3( cos( ang ) * r, 6.0 * sin( uTime * 0.37 + phase * 11.0 ) + lane * 9.0, sin( ang ) * r );
  float dir = mod( floor( phase * 7.0 ), 2.0 ) > 0.5 ? 1.0 : -1.0;
  vec3 fwd = vec3( -sin( ang ), 0.0, cos( ang ) ) * dir;
  vec3 side = normalize( cross( vec3( 0.0, 1.0, 0.0 ), fwd ) );
  float glide = smoothstep( 0.2, 0.6, sin( uTime * 0.45 + phase * 17.0 ) );
  float flap = sin( uTime * ( 9.0 + 4.0 * fract( phase * 5.3 ) ) + phase * 40.0 ) * ( 1.0 - glide );
  float tip = position.x;
  float wing = abs( tip );
  vec3 local = side * tip * span * 0.5 + fwd * position.z * span * 0.5;
  local.y += wing * span * 0.5 * ( 0.45 * flap + 0.08 * glide );
  local.y += tip * span * 0.1 * dir;
  vShade = 0.75 + 0.25 * flap * wing;
  gl_Position = projectionMatrix * viewMatrix * vec4( p + local, 1.0 );
}`;

const FRAGMENT = `uniform vec3 uColor;
varying float vShade;
void main() {
  gl_FragColor = vec4( uColor * vShade, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function birdShape() {
  const positions = new Float32Array([
    0, 0, -0.55, -0.12, 0, 0.2, 0.12, 0, 0.2,
    0, 0, -0.1, -1, 0, 0.12, -0.08, 0, 0.32,
    0, 0, -0.1, 0.08, 0, 0.32, 1, 0, 0.12
  ]);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  return geometry;
}

export function createBirds(world, options = {}) {
  const heightAt = world.heightAt || (() => 0);
  const flocks = options.flocks || FLOCKS;
  const total = flocks.reduce((sum, f) => sum + f.count, 0);
  const geometry = birdShape();
  const bird = new Float32Array(total * 4);
  const flock = new Float32Array(total * 4);
  let i = 0;
  let s = 4242;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (const f of flocks) {
    const y = heightAt(f.x, f.z) + f.height;
    for (let k = 0; k < f.count; k++, i++) {
      bird[i * 4] = rand();
      bird[i * 4 + 1] = rand();
      bird[i * 4 + 2] = f.speed * (0.85 + 0.3 * rand());
      bird[i * 4 + 3] = f.span * (0.9 + 0.2 * rand());
      flock[i * 4] = f.x;
      flock[i * 4 + 1] = y;
      flock[i * 4 + 2] = f.z;
      flock[i * 4 + 3] = f.radius;
    }
  }
  geometry.setAttribute('aBird', new InstancedBufferAttribute(bird, 4));
  geometry.setAttribute('aFlock', new InstancedBufferAttribute(flock, 4));
  geometry.instanceCount = total;
  const uniforms = { uTime: { value: 0 }, uVisible: { value: 1 }, uColor: { value: new Color(0.05, 0.05, 0.055) } };
  const material = new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: DoubleSide });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.name = 'birds';
  world.scene.add(mesh);
  let time = 0;
  let visible = 1;

  function update(dt, env = {}) {
    time += dt;
    uniforms.uTime.value = time;
    const day = typeof env.day === 'number' ? env.day : 1;
    const bad = Math.max(env.rain || 0, env.snow || 0, env.fog || 0);
    const want = day > 0.35 && bad < 0.35 ? 1 : 0;
    visible += (want - visible) * Math.min(1, dt * 0.5);
    uniforms.uVisible.value = visible > 0.5 ? 1 : 0;
    mesh.visible = visible > 0.5;
    const light = typeof env.light === 'number' ? env.light : 0.05;
    uniforms.uColor.value.setRGB(light, light, light * 1.08);
  }

  function dispose() {
    world.scene.remove(mesh);
    geometry.dispose();
    material.dispose();
  }

  return { update, dispose, mesh };
}
