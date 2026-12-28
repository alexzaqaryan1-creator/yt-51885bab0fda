import * as THREE from 'three';
import { patchShader } from '../shaderpatch.js';
import { CLIP, CLIP_COUNT, GENDERS, FADE_TIME } from './humans.js';

export const CLIP_IDLE = CLIP.idle;
export const CLIP_WALK = CLIP.walk;
export const CLIP_BOARD = CLIP.walk_slow;
export const MAX_CLIP_SLOTS = 64;

const HUMAN_HEADER = `
uniform highp sampler2D uHumBones;
uniform int uHumWidth;
uniform int uHumBonesPerFrame;
uniform int uHumClipBase;
uniform float uHumTime;
uniform float uHumFade;
uniform vec4 uHumClips[${MAX_CLIP_SLOTS}];
attribute vec4 aBoneIdx;
attribute vec4 aBoneW;
attribute vec4 aAnimA;
attribute vec4 aAnimB;
vec4 humTexel(int index) {
  return texelFetch(uHumBones, ivec2(index % uHumWidth, index / uHumWidth), 0);
}
void humFrame(vec4 anim, out int f0, out int f1, out float k) {
  vec4 clip = uHumClips[uHumClipBase + int(anim.x + 0.5)];
  float duration = clip.y / clip.z;
  float t = clip.w > 0.5 ? mod(uHumTime * anim.z + anim.y, duration) : clamp((uHumTime - anim.y) * anim.z, 0.0, duration);
  float f = t * clip.z;
  float fl = floor(f);
  k = f - fl;
  int count = max(int(clip.y + 0.5), 1);
  int i0 = int(fl);
  int i1 = i0 + 1;
  if (clip.w > 0.5) {
    i0 = i0 % count;
    i1 = i1 % count;
  } else {
    i0 = min(i0, count - 1);
    i1 = min(i1, count - 1);
  }
  int start = int(clip.x + 0.5);
  f0 = (start + i0) * uHumBonesPerFrame * 3;
  f1 = (start + i1) * uHumBonesPerFrame * 3;
}
void humBone(int f0, int f1, float k, float bone, float w, inout vec4 r0, inout vec4 r1, inout vec4 r2) {
  if (w <= 0.0) {
    return;
  }
  int o = int(bone + 0.5) * 3;
  r0 += w * mix(humTexel(f0 + o), humTexel(f1 + o), k);
  r1 += w * mix(humTexel(f0 + o + 1), humTexel(f1 + o + 1), k);
  r2 += w * mix(humTexel(f0 + o + 2), humTexel(f1 + o + 2), k);
}
void humSkin(out vec4 r0, out vec4 r1, out vec4 r2) {
  r0 = vec4(0.0);
  r1 = vec4(0.0);
  r2 = vec4(0.0);
  int f0;
  int f1;
  float k;
  float fade = aAnimB.x < 0.0 ? 1.0 : clamp((uHumTime - aAnimA.w) / uHumFade, 0.0, 1.0);
  humFrame(aAnimA, f0, f1, k);
  humBone(f0, f1, k, aBoneIdx.x, aBoneW.x * fade, r0, r1, r2);
  humBone(f0, f1, k, aBoneIdx.y, aBoneW.y * fade, r0, r1, r2);
  humBone(f0, f1, k, aBoneIdx.z, aBoneW.z * fade, r0, r1, r2);
  humBone(f0, f1, k, aBoneIdx.w, aBoneW.w * fade, r0, r1, r2);
  if (fade < 1.0) {
    float rest = 1.0 - fade;
    humFrame(aAnimB, f0, f1, k);
    humBone(f0, f1, k, aBoneIdx.x, aBoneW.x * rest, r0, r1, r2);
    humBone(f0, f1, k, aBoneIdx.y, aBoneW.y * rest, r0, r1, r2);
    humBone(f0, f1, k, aBoneIdx.z, aBoneW.z * rest, r0, r1, r2);
    humBone(f0, f1, k, aBoneIdx.w, aBoneW.w * rest, r0, r1, r2);
  }
}
`;

const NORMAL_PATCH = `vec4 humR0;
vec4 humR1;
vec4 humR2;
humSkin(humR0, humR1, humR2);
vec3 objectNormal = normalize(vec3(dot(humR0.xyz, normal), dot(humR1.xyz, normal), dot(humR2.xyz, normal)));
#ifdef USE_TANGENT
vec3 objectTangent = vec3(1.0, 0.0, 0.0);
#endif`;
const POSITION_PATCH = 'vec3 transformed = vec3(dot(humR0, vec4(position, 1.0)), dot(humR1, vec4(position, 1.0)), dot(humR2, vec4(position, 1.0)));';
const DEPTH_PATCH = `vec4 humR0;
vec4 humR1;
vec4 humR2;
humSkin(humR0, humR1, humR2);
${POSITION_PATCH}`;

function patchHuman(material, shared, clipBase, depth) {
  const base = { value: clipBase };
  const key = depth ? 'yerevan-human-depth' : 'yerevan-human-standard';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHumBones = shared.uHumBones;
    shader.uniforms.uHumWidth = shared.uHumWidth;
    shader.uniforms.uHumBonesPerFrame = shared.uHumBonesPerFrame;
    shader.uniforms.uHumTime = shared.uHumTime;
    shader.uniforms.uHumFade = shared.uHumFade;
    shader.uniforms.uHumClips = shared.uHumClips;
    shader.uniforms.uHumClipBase = base;
    const patches = [['#include <common>', `#include <common>\n${HUMAN_HEADER}`]];
    if (depth) {
      patches.push(['#include <begin_vertex>', DEPTH_PATCH]);
    } else {
      patches.push(['#include <beginnormal_vertex>', NORMAL_PATCH]);
      patches.push(['#include <begin_vertex>', POSITION_PATCH]);
    }
    shader.vertexShader = patchShader(shader.vertexShader, patches, key);
  };
  material.customProgramCacheKey = () => key;
  return base;
}

function ownRange(attribute, count) {
  const ranges = attribute.updateRanges;
  if (ranges.length !== 1) {
    ranges.length = 0;
    ranges.push({ start: 0, count: 0 });
  }
  ranges[0].start = 0;
  ranges[0].count = count;
  attribute.needsUpdate = true;
}

export function liveBoneSource(boneCount) {
  const width = boneCount * 3;
  const data = new Float32Array(width * 4);
  const texture = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.needsUpdate = true;
  const table = new Float32Array(GENDERS.length * CLIP_COUNT * 4);
  for (let i = 0; i < GENDERS.length * CLIP_COUNT; i++) {
    table[i * 4] = 0;
    table[i * 4 + 1] = 1;
    table[i * 4 + 2] = 1;
    table[i * 4 + 3] = 1;
  }
  return { texture, data, width, height: 1, table, bytes: data.byteLength };
}

export function createHumanInstances(humans, options = {}) {
  const capacity = Math.max(1, options.capacity || 256);
  const lods = options.lods || ['near', 'far'];
  const castShadow = options.castShadow !== false;
  const source = options.bones || humans.bake;
  const avatarFilter = options.avatars || null;
  const group = new THREE.Group();
  group.name = options.name || 'humans';
  const clips = [];
  for (let i = 0; i < MAX_CLIP_SLOTS; i++) {
    const o = i * 4;
    clips.push(o + 3 < source.table.length ? new THREE.Vector4(source.table[o], source.table[o + 1], source.table[o + 2], source.table[o + 3]) : new THREE.Vector4(0, 1, 1, 1));
  }
  const shared = {
    uHumBones: { value: source.texture },
    uHumWidth: { value: source.width },
    uHumBonesPerFrame: { value: humans.boneCount },
    uHumTime: { value: 0 },
    uHumFade: { value: FADE_TIME },
    uHumClips: { value: clips }
  };
  const materials = [];
  const geometries = [];
  const buckets = [];
  const bucketOf = [];
  const active = [];
  let activeCount = 0;
  let drawCount = 0;
  for (const avatar of humans.avatars) {
    const row = [];
    bucketOf.push(row);
    if (avatarFilter && !avatarFilter.includes(avatar.index)) {
      for (let l = 0; l < lods.length; l++) {
        row.push(null);
      }
      continue;
    }
    const clipBase = avatar.genderIndex * CLIP_COUNT;
    for (let l = 0; l < lods.length; l++) {
      const lod = lods[l];
      const parts = avatar[lod];
      const matrix = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 16), 16);
      matrix.setUsage(THREE.DynamicDrawUsage);
      const animA = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
      animA.setUsage(THREE.DynamicDrawUsage);
      const animB = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
      animB.setUsage(THREE.DynamicDrawUsage);
      const bucket = { avatar: avatar.index, lod, matrix, animA, animB, count: 0, shadowCount: 0, shown: 0, meshes: [] };
      const cast = castShadow && (lod === 'near' || options.farShadows === true);
      const beforeShadow = (renderer, object) => {
        object.count = bucket.shadowCount;
      };
      const afterShadow = (renderer, object) => {
        object.count = bucket.count;
      };
      for (const part of parts) {
        const geometry = new THREE.BufferGeometry();
        geometry.setIndex(part.geometry.index);
        for (const name of Object.keys(part.geometry.attributes)) {
          geometry.setAttribute(name, part.geometry.attributes[name]);
        }
        geometry.setAttribute('aAnimA', animA);
        geometry.setAttribute('aAnimB', animB);
        geometries.push(geometry);
        const material = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: part.map,
          roughness: part.roughness,
          metalness: 0,
          side: part.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
          alphaTest: part.alpha ? 0.45 : 0
        });
        material.name = `human_${avatar.id}_${part.part}`;
        patchHuman(material, shared, clipBase, false);
        if (options.atmosphere && typeof options.atmosphere.applyTo === 'function') {
          options.atmosphere.applyTo(material);
        }
        materials.push(material);
        const mesh = new THREE.InstancedMesh(geometry, material, capacity);
        mesh.instanceMatrix = matrix;
        mesh.frustumCulled = false;
        mesh.count = 0;
        mesh.visible = false;
        mesh.castShadow = cast;
        mesh.receiveShadow = options.receiveShadow !== false;
        mesh.name = `${group.name}-${avatar.id}-${lod}-${part.part}`;
        if (cast) {
          const depth = new THREE.MeshDepthMaterial();
          if (part.alpha && part.map) {
            depth.map = part.map;
            depth.alphaTest = 0.45;
          }
          depth.name = `humanDepth_${avatar.id}_${part.part}`;
          patchHuman(depth, shared, clipBase, true);
          materials.push(depth);
          mesh.customDepthMaterial = depth;
          mesh.onBeforeShadow = beforeShadow;
          mesh.onAfterShadow = afterShadow;
        }
        if (options.renderOrder !== undefined) {
          mesh.renderOrder = options.renderOrder;
        }
        group.add(mesh);
        bucket.meshes.push(mesh);
      }
      buckets.push(bucket);
      row.push(bucket);
    }
  }
  const lodIndex = Object.fromEntries(lods.map((l, i) => [l, i]));
  const matrixScratch = new Float32Array(16);
  const animScratch = new Float32Array(8);

  function begin() {
    for (let i = 0; i < activeCount; i++) {
      const b = active[i];
      b.count = 0;
      b.shadowCount = 0;
    }
    activeCount = 0;
    drawCount = 0;
  }

  function push(avatar, lod, cast) {
    const row = bucketOf[avatar];
    const bucket = row ? row[typeof lod === 'number' ? lod : lodIndex[lod] ?? 0] : null;
    if (!bucket || bucket.count >= capacity) {
      return -1;
    }
    if (bucket.count === 0) {
      active[activeCount++] = bucket;
    }
    let slot = bucket.count++;
    const m = bucket.matrix.array;
    const a = bucket.animA.array;
    const b = bucket.animB.array;
    if (cast && bucket.shadowCount < slot) {
      const s = bucket.shadowCount;
      m.copyWithin(slot * 16, s * 16, s * 16 + 16);
      a.copyWithin(slot * 4, s * 4, s * 4 + 4);
      b.copyWithin(slot * 4, s * 4, s * 4 + 4);
      slot = s;
    }
    if (cast) {
      bucket.shadowCount++;
    }
    m.set(matrixScratch, slot * 16);
    a[slot * 4] = animScratch[0];
    a[slot * 4 + 1] = animScratch[1];
    a[slot * 4 + 2] = animScratch[2];
    a[slot * 4 + 3] = animScratch[3];
    b[slot * 4] = animScratch[4];
    b[slot * 4 + 1] = animScratch[5];
    b[slot * 4 + 2] = animScratch[6];
    b[slot * 4 + 3] = animScratch[7];
    drawCount++;
    return slot;
  }

  function end() {
    for (let i = 0; i < buckets.length; i++) {
      const bucket = buckets[i];
      const n = bucket.count;
      if (n > 0) {
        ownRange(bucket.matrix, n * 16);
        ownRange(bucket.animA, n * 4);
        ownRange(bucket.animB, n * 4);
      }
      if (bucket.shown !== n) {
        bucket.shown = n;
        for (let k = 0; k < bucket.meshes.length; k++) {
          const mesh = bucket.meshes[k];
          mesh.count = n;
          mesh.visible = n > 0;
        }
      }
    }
  }

  function setShadows(on) {
    for (const bucket of buckets) {
      for (const mesh of bucket.meshes) {
        mesh.castShadow = !!on && castShadow && !!mesh.customDepthMaterial;
      }
    }
  }

  return {
    group,
    capacity,
    lods,
    matrix: matrixScratch,
    anim: animScratch,
    uniforms: shared,
    begin,
    push,
    end,
    setShadows,
    setTime(seconds) {
      shared.uHumTime.value = seconds;
    },
    get time() {
      return shared.uHumTime.value;
    },
    get drawCount() {
      return drawCount;
    },
    stats() {
      let calls = 0;
      let tris = 0;
      for (const bucket of buckets) {
        if (bucket.count > 0) {
          for (const mesh of bucket.meshes) {
            calls++;
            tris += (mesh.geometry.index ? mesh.geometry.index.count / 3 : 0) * bucket.count;
          }
        }
      }
      return { instances: drawCount, calls, tris };
    },
    dispose() {
      if (group.parent) {
        group.parent.remove(group);
      }
      for (const geometry of geometries) {
        geometry.dispose();
      }
      for (const material of materials) {
        material.dispose();
      }
      for (const bucket of buckets) {
        for (const mesh of bucket.meshes) {
          mesh.dispose();
        }
      }
    }
  };
}

export function writeYawMatrix(out, x, y, z, heading, scale) {
  const c = Math.cos(heading) * scale;
  const s = Math.sin(heading) * scale;
  out[0] = c;
  out[1] = 0;
  out[2] = s;
  out[3] = 0;
  out[4] = 0;
  out[5] = scale;
  out[6] = 0;
  out[7] = 0;
  out[8] = -s;
  out[9] = 0;
  out[10] = c;
  out[11] = 0;
  out[12] = x;
  out[13] = y;
  out[14] = z;
  out[15] = 1;
  return out;
}
