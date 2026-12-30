import * as THREE from 'three';
import { LITE } from '../lite.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const HUMAN_DIR = 'assets/people/';
export const BASE_CLIPS = ['walk', 'walk_slow', 'walk_fast', 'idle', 'idle2', 'look', 'talk', 'listen', 'phone_talk', 'phone_text', 'sit', 'sit_look', 'sit_down', 'stand_up', 'wave', 'hold', 'angry', 'touch_face', 'sit_talk', 'sit_phone', 'sit_angry', 'walk_phone'];
export const CLIP_NAMES = [...BASE_CLIPS, 'hold_rail', 'hold_pole', 'sit_fan'];
export const CLIP = Object.freeze(Object.fromEntries(CLIP_NAMES.map((name, i) => [name, i])));
export const CLIP_COUNT = CLIP_NAMES.length;
export const GENDERS = ['m', 'f'];
export const FADE_TIME = 0.3;
export const SEAT_DROP = 0.47;
export const RAIL_HEIGHT = 1.8;
export const TEXTURE_WIDTH = 4096;

const MIRROR = new THREE.Matrix4().makeScale(-1, 1, 1);
const PART_ORDER = ['body', 'head', 'opacity', 'glasses', 'far'];

function partOf(name) {
  const lower = String(name || '').toLowerCase();
  for (const part of PART_ORDER) {
    if (lower.endsWith(`_${part}`)) {
      return part;
    }
  }
  return 'body';
}

function sideIndex(bones, name) {
  const i = bones.indexOf(name);
  if (i < 0) {
    throw new Error(`missing bone ${name}`);
  }
  return i;
}

function buildGender(manifest, g, blob) {
  const names = manifest.bones;
  const parents = manifest.parents;
  const n = names.length;
  const sk = manifest.skeletons[g];
  const offsets = new Float32Array(n * 3);
  const restWorld = [];
  const restInv = [];
  const restQuat = [];
  const restPos = [];
  for (let b = 0; b < n; b++) {
    const src = sk.bones[b];
    offsets[b * 3] = src.offset[0];
    offsets[b * 3 + 1] = src.offset[1];
    offsets[b * 3 + 2] = src.offset[2];
    const r = src.worldRot;
    const q = new THREE.Quaternion(r[1], r[2], r[3], r[0]).normalize();
    const p = new THREE.Vector3(src.worldPos[0], src.worldPos[1], src.worldPos[2]);
    const m = new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1));
    restWorld.push(m);
    restInv.push(m.clone().invert());
    restQuat.push(q);
    restPos.push(p);
  }
  const clips = manifest.clips[g].map((info) => {
    const count = info.frames * n * 4;
    const raw = new Int16Array(blob, info.quatOffset, count);
    const q = new Float32Array(count);
    for (let k = 0; k < count; k += 4) {
      const w = raw[k] / 32767;
      const x = raw[k + 1] / 32767;
      const y = raw[k + 2] / 32767;
      const z = raw[k + 3] / 32767;
      const len = Math.sqrt(w * w + x * x + y * y + z * z) || 1;
      q[k] = x / len;
      q[k + 1] = y / len;
      q[k + 2] = z / len;
      q[k + 3] = w / len;
    }
    const p = new Float32Array(blob.slice(info.posOffset, info.posOffset + info.frames * 12));
    return {
      name: info.name,
      frames: info.frames,
      fps: info.fps,
      duration: info.frames / info.fps,
      loop: !!info.loop,
      speed: info.speed || 0,
      rootStart: info.rootStart || null,
      rootEnd: info.rootEnd || null,
      q,
      p
    };
  });
  const mirror = [];
  for (let b = 0; b < n; b++) {
    const name = names[b];
    let other = b;
    if (name.startsWith('L ')) {
      other = names.indexOf(`R ${name.slice(2)}`);
    } else if (name.startsWith('R ')) {
      other = names.indexOf(`L ${name.slice(2)}`);
    }
    mirror.push(other);
  }
  const flip = [];
  for (let b = 0; b < n; b++) {
    const o = mirror[b];
    const d = new THREE.Matrix4().copy(restInv[o]).multiply(MIRROR).multiply(restWorld[b]);
    d.setPosition(0, 0, 0);
    flip.push(d);
  }
  const hands = {};
  for (const s of ['L', 'R']) {
    const hand = sideIndex(names, `${s} Hand`);
    const mid = sideIndex(names, `${s} Finger2`);
    const thumb = sideIndex(names, `${s} Finger0`);
    const long = restPos[mid].clone().sub(restPos[hand]).normalize();
    const side = restPos[thumb].clone().sub(restPos[hand]);
    side.addScaledVector(long, -side.dot(long)).normalize();
    const basis = new THREE.Matrix4().makeBasis(long, side, new THREE.Vector3().crossVectors(long, side));
    const palm = new THREE.Vector3().crossVectors(long, side).multiplyScalar(s === 'R' ? -1 : 1).normalize();
    const chains = [];
    for (let f = 0; f < 5; f++) {
      chains.push([sideIndex(names, `${s} Finger${f}`), sideIndex(names, `${s} Finger${f}1`), sideIndex(names, `${s} Finger${f}2`)]);
    }
    hands[s] = {
      palm,
      chains,
      restQuatInv: restQuat[hand].clone().invert(),
      hand,
      upper: sideIndex(names, `${s} UpperArm`),
      fore: sideIndex(names, `${s} Forearm`),
      clavicle: sideIndex(names, `${s} Clavicle`),
      thigh: sideIndex(names, `${s} Thigh`),
      calf: sideIndex(names, `${s} Calf`),
      foot: sideIndex(names, `${s} Foot`),
      fingers: names.map((nm, i) => (nm.startsWith(`${s} Finger`) ? i : -1)).filter((i) => i >= 0),
      restBasisInv: basis.clone().invert(),
      restQuat: restQuat[hand]
    };
  }
  const restLocal = new Float32Array(n * 4);
  for (let b = 0; b < n; b++) {
    const parent = parents[b];
    const q = parent < 0 ? restQuat[b].clone() : restQuat[parent].clone().invert().multiply(restQuat[b]).normalize();
    restLocal[b * 4] = q.x;
    restLocal[b * 4 + 1] = q.y;
    restLocal[b * 4 + 2] = q.z;
    restLocal[b * 4 + 3] = q.w;
  }
  return { id: g, n, names, parents, offsets, restWorld, restInv, restQuat, restPos, restLocal, clips, mirror, flip, hands, leg: sk.leg };
}

export function createPose(n) {
  const world = [];
  for (let b = 0; b < n; b++) {
    world.push(new THREE.Matrix4());
  }
  return { q: new Float32Array(n * 4), p: new Float32Array(3), world };
}

const tq0 = new THREE.Quaternion();
const tq1 = new THREE.Quaternion();
const tq2 = new THREE.Quaternion();
const tv0 = new THREE.Vector3();
const tv1 = new THREE.Vector3();
const tv2 = new THREE.Vector3();
const tv3 = new THREE.Vector3();
const tv4 = new THREE.Vector3();
const tv5 = new THREE.Vector3();
const tv6 = new THREE.Vector3();
const tm0 = new THREE.Matrix4();
const tm1 = new THREE.Matrix4();
const tm2 = new THREE.Matrix4();
const ONE = new THREE.Vector3(1, 1, 1);
const fkv = new THREE.Vector3();
const fkq = new THREE.Quaternion();
const fkm = new THREE.Matrix4();

export function copyFrame(gd, clipIndex, frame, pose) {
  const clip = gd.clips[clipIndex];
  const f = Math.max(0, Math.min(clip.frames - 1, frame | 0));
  const n = gd.n;
  pose.q.set(clip.q.subarray(f * n * 4, (f + 1) * n * 4));
  pose.p[0] = clip.p[f * 3];
  pose.p[1] = clip.p[f * 3 + 1];
  pose.p[2] = clip.p[f * 3 + 2];
}

export function sampleClip(gd, clipIndex, t, pose, loop) {
  const clip = gd.clips[clipIndex];
  const n = gd.n;
  const looping = loop === undefined ? clip.loop : loop;
  let f = t * clip.fps;
  if (looping) {
    f %= clip.frames;
    if (f < 0) {
      f += clip.frames;
    }
  } else {
    f = Math.max(0, Math.min(clip.frames - 1, f));
  }
  const f0 = Math.floor(f);
  const k = f - f0;
  const f1 = looping ? (f0 + 1) % clip.frames : Math.min(clip.frames - 1, f0 + 1);
  const a = f0 * n * 4;
  const b = f1 * n * 4;
  const q = pose.q;
  const src = clip.q;
  for (let i = 0; i < n * 4; i += 4) {
    let x1 = src[b + i];
    let y1 = src[b + i + 1];
    let z1 = src[b + i + 2];
    let w1 = src[b + i + 3];
    const x0 = src[a + i];
    const y0 = src[a + i + 1];
    const z0 = src[a + i + 2];
    const w0 = src[a + i + 3];
    if (x0 * x1 + y0 * y1 + z0 * z1 + w0 * w1 < 0) {
      x1 = -x1;
      y1 = -y1;
      z1 = -z1;
      w1 = -w1;
    }
    const x = x0 + (x1 - x0) * k;
    const y = y0 + (y1 - y0) * k;
    const z = z0 + (z1 - z0) * k;
    const w = w0 + (w1 - w0) * k;
    const len = Math.sqrt(x * x + y * y + z * z + w * w) || 1;
    q[i] = x / len;
    q[i + 1] = y / len;
    q[i + 2] = z / len;
    q[i + 3] = w / len;
  }
  const pa = f0 * 3;
  const pb = f1 * 3;
  pose.p[0] = clip.p[pa] + (clip.p[pb] - clip.p[pa]) * k;
  pose.p[1] = clip.p[pa + 1] + (clip.p[pb + 1] - clip.p[pa + 1]) * k;
  pose.p[2] = clip.p[pa + 2] + (clip.p[pb + 2] - clip.p[pa + 2]) * k;
}

export function forwardKinematics(gd, pose) {
  const n = gd.n;
  const q = pose.q;
  for (let b = 0; b < n; b++) {
    fkq.set(q[b * 4], q[b * 4 + 1], q[b * 4 + 2], q[b * 4 + 3]);
    const parent = gd.parents[b];
    if (parent < 0) {
      fkv.set(pose.p[0], pose.p[1], pose.p[2]);
      pose.world[b].compose(fkv, fkq, ONE);
    } else {
      fkv.set(gd.offsets[b * 3], gd.offsets[b * 3 + 1], gd.offsets[b * 3 + 2]);
      fkm.compose(fkv, fkq, ONE);
      pose.world[b].multiplyMatrices(pose.world[parent], fkm);
    }
  }
}

export function writeSkin(gd, pose, out, offset) {
  const n = gd.n;
  let o = offset;
  for (let b = 0; b < n; b++) {
    tm0.multiplyMatrices(pose.world[b], gd.restInv[b]);
    const e = tm0.elements;
    out[o] = e[0];
    out[o + 1] = e[4];
    out[o + 2] = e[8];
    out[o + 3] = e[12];
    out[o + 4] = e[1];
    out[o + 5] = e[5];
    out[o + 6] = e[9];
    out[o + 7] = e[13];
    out[o + 8] = e[2];
    out[o + 9] = e[6];
    out[o + 10] = e[10];
    out[o + 11] = e[14];
    o += 12;
  }
}

export function collapseBone(gd, pose, out, offset, bone, pivotBone) {
  const o = offset + bone * 12;
  const e = pose.world[pivotBone].elements;
  for (let k = 0; k < 12; k++) {
    out[o + k] = 0;
  }
  out[o + 3] = e[12];
  out[o + 7] = e[13] - 0.12;
  out[o + 11] = e[14];
}

function worldQuat(pose, b, out) {
  pose.world[b].decompose(tv6, out, tv5);
  return out;
}

export function setWorldRotation(gd, pose, b, rotation) {
  const parent = gd.parents[b];
  if (parent < 0) {
    pose.q[b * 4] = rotation.x;
    pose.q[b * 4 + 1] = rotation.y;
    pose.q[b * 4 + 2] = rotation.z;
    pose.q[b * 4 + 3] = rotation.w;
    return;
  }
  worldQuat(pose, parent, tq2).invert().multiply(rotation).normalize();
  pose.q[b * 4] = tq2.x;
  pose.q[b * 4 + 1] = tq2.y;
  pose.q[b * 4 + 2] = tq2.z;
  pose.q[b * 4 + 3] = tq2.w;
}

export function rotateBoneWorld(gd, pose, b, rotation) {
  worldQuat(pose, b, tq1);
  tq1.premultiply(rotation);
  setWorldRotation(gd, pose, b, tq1);
}

export function bonePosition(pose, b, out) {
  const e = pose.world[b].elements;
  return out.set(e[12], e[13], e[14]);
}

export function solveTwoBone(gd, pose, a, b, c, target, pole) {
  forwardKinematics(gd, pose);
  const A = bonePosition(pose, a, tv0);
  const B = bonePosition(pose, b, tv1);
  const C = bonePosition(pose, c, tv2);
  const la = B.distanceTo(A);
  const lb = C.distanceTo(B);
  const dir = tv3.subVectors(target, A);
  let d = dir.length();
  if (d < 1e-5) {
    return;
  }
  dir.multiplyScalar(1 / d);
  d = Math.min(Math.max(d, Math.abs(la - lb) + 1e-3), la + lb - 1e-3);
  const cosA = Math.max(-1, Math.min(1, (la * la + d * d - lb * lb) / (2 * la * d)));
  const sinA = Math.sqrt(1 - cosA * cosA);
  const bend = tv4.subVectors(pole, A);
  bend.addScaledVector(dir, -bend.dot(dir));
  if (bend.lengthSq() < 1e-8) {
    bend.subVectors(B, A).addScaledVector(dir, -tv5.subVectors(B, A).dot(dir));
  }
  bend.normalize();
  const elbow = tv5.copy(A).addScaledVector(dir, la * cosA).addScaledVector(bend, la * sinA);
  const from = tv6.subVectors(B, A).normalize();
  const to = tv4.subVectors(elbow, A).normalize();
  tq0.setFromUnitVectors(from, to);
  rotateBoneWorld(gd, pose, a, tq0);
  forwardKinematics(gd, pose);
  const B2 = bonePosition(pose, b, tv1);
  const C2 = bonePosition(pose, c, tv2);
  const from2 = tv6.subVectors(C2, B2).normalize();
  const reach = tv4.copy(A).addScaledVector(dir, d);
  const to2 = tv5.subVectors(reach, B2).normalize();
  tq0.setFromUnitVectors(from2, to2);
  rotateBoneWorld(gd, pose, b, tq0);
  forwardKinematics(gd, pose);
}

export function aimHand(gd, pose, side, long, thumb) {
  const h = gd.hands[side];
  tv0.copy(long).normalize();
  tv1.copy(thumb);
  tv1.addScaledVector(tv0, -tv1.dot(tv0)).normalize();
  tv2.crossVectors(tv0, tv1);
  tm1.makeBasis(tv0, tv1, tv2).multiply(h.restBasisInv);
  tq1.setFromRotationMatrix(tm1).multiply(h.restQuat).normalize();
  setWorldRotation(gd, pose, h.hand, tq1);
}

export function mirrorBones(gd, srcPose, dstPose, bones) {
  for (let i = 0; i < bones.length; i++) {
    const b = bones[i];
    const o = gd.mirror[b];
    const p = gd.parents[b];
    const pi = p >= 0 ? p : b;
    tq0.set(srcPose.q[o * 4], srcPose.q[o * 4 + 1], srcPose.q[o * 4 + 2], srcPose.q[o * 4 + 3]);
    tm0.makeRotationFromQuaternion(tq0);
    tm1.copy(gd.flip[pi]).invert();
    tm2.multiplyMatrices(tm1, tm0).multiply(gd.flip[b]);
    tq1.setFromRotationMatrix(tm2).normalize();
    dstPose.q[b * 4] = tq1.x;
    dstPose.q[b * 4 + 1] = tq1.y;
    dstPose.q[b * 4 + 2] = tq1.z;
    dstPose.q[b * 4 + 3] = tq1.w;
  }
}

const cq = new THREE.Quaternion();
const cv0 = new THREE.Vector3();
const cv1 = new THREE.Vector3();
const cv2 = new THREE.Vector3();
const CURL = [0.95, 1.2, 0.8];
const THUMB = [0.25, 0.45, 0.35];

export function restFingers(gd, pose, side) {
  const fingers = gd.hands[side].fingers;
  for (let i = 0; i < fingers.length; i++) {
    const o = fingers[i] * 4;
    pose.q[o] = gd.restLocal[o];
    pose.q[o + 1] = gd.restLocal[o + 1];
    pose.q[o + 2] = gd.restLocal[o + 2];
    pose.q[o + 3] = gd.restLocal[o + 3];
  }
}

export function curlFingers(gd, pose, side, amount, thumbAmount) {
  const h = gd.hands[side];
  for (let f = 0; f < 5; f++) {
    const chain = h.chains[f];
    const amt = f === 0 ? thumbAmount : amount;
    const table = f === 0 ? THUMB : CURL;
    for (let j = 0; j < 3; j++) {
      forwardKinematics(gd, pose);
      pose.world[h.hand].decompose(cv0, cq, cv1);
      cq.multiply(h.restQuatInv);
      cv2.copy(h.palm).applyQuaternion(cq);
      if (j < 2) {
        bonePosition(pose, chain[j + 1], cv0).sub(bonePosition(pose, chain[j], cv1));
      } else {
        bonePosition(pose, chain[2], cv0).sub(bonePosition(pose, chain[1], cv1));
      }
      cv1.crossVectors(cv0, cv2);
      if (cv1.lengthSq() < 1e-10) {
        continue;
      }
      cv1.normalize();
      cq.setFromAxisAngle(cv1, table[j] * amt);
      rotateBoneWorld(gd, pose, chain[j], cq);
    }
  }
  forwardKinematics(gd, pose);
}

export function copyBones(srcPose, dstPose, bones) {
  for (let i = 0; i < bones.length; i++) {
    const o = bones[i] * 4;
    dstPose.q[o] = srcPose.q[o];
    dstPose.q[o + 1] = srcPose.q[o + 1];
    dstPose.q[o + 2] = srcPose.q[o + 2];
    dstPose.q[o + 3] = srcPose.q[o + 3];
  }
}

function synthHold(gd, pose, kind) {
  const h = gd.hands.R;
  const shoulder = bonePosition(pose, h.upper, new THREE.Vector3());
  if (kind === 'rail') {
    const target = new THREE.Vector3(shoulder.x + 0.02, RAIL_HEIGHT - 0.07, shoulder.z - 0.05);
    const pole = new THREE.Vector3(shoulder.x + 0.5, shoulder.y - 0.1, shoulder.z + 0.35);
    solveTwoBone(gd, pose, h.upper, h.fore, h.hand, target, pole);
    aimHand(gd, pose, 'R', new THREE.Vector3(-0.25, 1, 0), new THREE.Vector3(0, 0, -1));
    restFingers(gd, pose, 'R');
    curlFingers(gd, pose, 'R', 1, 0.8);
  } else {
    const target = new THREE.Vector3(shoulder.x + 0.18, shoulder.y - 0.12, shoulder.z - 0.32);
    const pole = new THREE.Vector3(shoulder.x + 0.45, shoulder.y - 0.5, shoulder.z + 0.2);
    solveTwoBone(gd, pose, h.upper, h.fore, h.hand, target, pole);
    aimHand(gd, pose, 'R', new THREE.Vector3(0, 0.2, -1), new THREE.Vector3(0, 1, 0));
    restFingers(gd, pose, 'R');
    curlFingers(gd, pose, 'R', 1, 0.8);
  }
  forwardKinematics(gd, pose);
}

function synthFan(gd, pose, t) {
  const h = gd.hands.R;
  const shoulder = bonePosition(pose, h.upper, new THREE.Vector3());
  const head = bonePosition(pose, gd.names.indexOf('Head'), new THREE.Vector3());
  const swing = Math.sin(t * Math.PI * 2 * 2.2);
  const target = new THREE.Vector3(head.x + 0.08 + swing * 0.07, head.y - 0.02, head.z - 0.24);
  const pole = new THREE.Vector3(shoulder.x + 0.45, shoulder.y - 0.45, shoulder.z + 0.1);
  solveTwoBone(gd, pose, h.upper, h.fore, h.hand, target, pole);
  aimHand(gd, pose, 'R', new THREE.Vector3(-0.25 + swing * 0.35, 1, 0), new THREE.Vector3(0, 0, -1));
  forwardKinematics(gd, pose);
}

function synthClips(gd) {
  const holdIndex = BASE_CLIPS.indexOf('hold');
  const sitIndex = BASE_CLIPS.indexOf('sit');
  const hold = gd.clips[holdIndex];
  const n = gd.n;
  const pose = createPose(n);
  const out = [];
  for (const kind of ['rail', 'pole']) {
    const q = new Float32Array(hold.q.length);
    const p = new Float32Array(hold.p);
    for (let f = 0; f < hold.frames; f++) {
      copyFrame(gd, holdIndex, f, pose);
      forwardKinematics(gd, pose);
      synthHold(gd, pose, kind);
      q.set(pose.q, f * n * 4);
    }
    out.push({ name: kind === 'rail' ? 'hold_rail' : 'hold_pole', frames: hold.frames, fps: hold.fps, duration: hold.duration, loop: true, speed: 0, rootStart: null, rootEnd: null, q, p });
  }
  const sit = gd.clips[sitIndex];
  const frames = Math.min(sit.frames, 60);
  const fq = new Float32Array(frames * n * 4);
  const fp = new Float32Array(frames * 3);
  for (let f = 0; f < frames; f++) {
    copyFrame(gd, sitIndex, f, pose);
    forwardKinematics(gd, pose);
    synthFan(gd, pose, f / frames);
    fq.set(pose.q, f * n * 4);
    fp.set(pose.p, f * 3);
  }
  out.push({ name: 'sit_fan', frames, fps: sit.fps, duration: frames / sit.fps, loop: true, speed: 0, rootStart: null, rootEnd: null, q: fq, p: fp });
  return out;
}

function bakeTexture(genders) {
  const n = genders.m.n;
  const texelsPerFrame = n * 3;
  let totalFrames = 0;
  for (const g of GENDERS) {
    for (const clip of genders[g].clips) {
      totalFrames += clip.frames;
    }
  }
  const width = TEXTURE_WIDTH;
  const height = Math.max(1, Math.ceil((totalFrames * texelsPerFrame) / width));
  const data = new Float32Array(width * height * 4);
  const table = new Float32Array(GENDERS.length * CLIP_COUNT * 4);
  let frame = 0;
  for (let gi = 0; gi < GENDERS.length; gi++) {
    const gd = genders[GENDERS[gi]];
    const pose = createPose(n);
    for (let c = 0; c < gd.clips.length; c++) {
      const clip = gd.clips[c];
      clip.start = frame;
      const o = (gi * CLIP_COUNT + c) * 4;
      table[o] = frame;
      table[o + 1] = clip.frames;
      table[o + 2] = clip.fps;
      table[o + 3] = clip.loop ? 1 : 0;
      for (let f = 0; f < clip.frames; f++) {
        copyFrame(gd, c, f, pose);
        forwardKinematics(gd, pose);
        writeSkin(gd, pose, data, frame * texelsPerFrame * 4);
        frame++;
      }
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.needsUpdate = true;
  texture.name = 'humanBones';
  return { texture, data, width, height, table, frames: totalFrames, bytes: data.byteLength };
}

function prepareGeometry(source) {
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(source.index);
  geometry.setAttribute('position', source.attributes.position);
  geometry.setAttribute('normal', source.attributes.normal);
  geometry.setAttribute('uv', source.attributes.uv);
  geometry.setAttribute('aBoneIdx', source.attributes.skinIndex);
  geometry.setAttribute('aBoneW', source.attributes.skinWeight);
  return geometry;
}

function prepareAvatar(entry, gltf, index) {
  const lods = { near: [], far: [] };
  for (const lod of ['near', 'far']) {
    const node = gltf.scene.getObjectByName(lod);
    if (!node) {
      continue;
    }
    node.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.skinIndex) {
        return;
      }
      const material = Array.isArray(o.material) ? o.material[0] : o.material;
      const part = partOf(material && material.name);
      const map = material && material.map ? material.map : null;
      if (map) {
        map.anisotropy = part === 'body' || part === 'far' ? 4 : 2;
      }
      lods[lod].push({
        part,
        geometry: prepareGeometry(o.geometry),
        map,
        alpha: material ? material.alphaTest > 0 || material.transparent || part === 'opacity' || part === 'glasses' : false,
        doubleSided: material ? material.side === THREE.DoubleSide : false,
        roughness: material && typeof material.roughness === 'number' ? material.roughness : 0.8
      });
    });
    lods[lod].sort((a, b) => PART_ORDER.indexOf(a.part) - PART_ORDER.indexOf(b.part));
  }
  return {
    index,
    id: entry.id,
    gender: entry.gender,
    genderIndex: GENDERS.indexOf(entry.gender),
    tags: entry.tags || [],
    height: entry.height,
    near: lods.near,
    far: lods.far.length ? lods.far : lods.near
  };
}

async function fetchRetry(url) {
  let failure = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    }
    try {
      const response = await fetch(url);
      if (response.ok || response.status < 500) {
        const body = await response.arrayBuffer();
        return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
      }
      failure = new Error(`${url} HTTP ${response.status}`);
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}

export async function loadHumans(options = {}) {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const base = options.base || HUMAN_DIR;
  const fetcher = typeof options.fetch === 'function' ? options.fetch : fetchRetry;
  const manifestResponse = await fetcher(`${base}people.json`);
  if (!manifestResponse.ok) {
    throw new Error(`people.json HTTP ${manifestResponse.status}`);
  }
  const manifest = await manifestResponse.json();
  for (let i = 0; i < BASE_CLIPS.length; i++) {
    if (manifest.clipNames[i] !== BASE_CLIPS[i]) {
      throw new Error(`clip order mismatch at ${i}: ${manifest.clipNames[i]}`);
    }
  }
  const blobResponse = await fetcher(`${base}clips.bin`);
  if (!blobResponse.ok) {
    throw new Error(`clips.bin HTTP ${blobResponse.status}`);
  }
  const blob = await blobResponse.arrayBuffer();
  const loader = new GLTFLoader();
  const loadAvatar = async (entry) => {
    const response = await fetcher(`${base}${entry.file}`);
    if (!response.ok) {
      throw new Error(`${entry.file} HTTP ${response.status}`);
    }
    return loader.parseAsync(await response.arrayBuffer(), base);
  };
  const gltfs = [];
  const batch = LITE ? 3 : manifest.avatars.length;
  for (let i = 0; i < manifest.avatars.length; i += batch) {
    gltfs.push(...await Promise.all(manifest.avatars.slice(i, i + batch).map(loadAvatar)));
  }
  const genders = {};
  for (const g of GENDERS) {
    genders[g] = buildGender(manifest, g, blob);
    genders[g].clips.push(...synthClips(genders[g]));
    for (let c = 0; c < CLIP_COUNT; c++) {
      if (genders[g].clips[c].name !== CLIP_NAMES[c]) {
        throw new Error(`clip ${CLIP_NAMES[c]} missing for ${g}`);
      }
    }
  }
  const bake = bakeTexture(genders);
  const avatars = manifest.avatars.map((entry, i) => prepareAvatar(entry, gltfs[i], i));
  const byId = new Map(avatars.map((a) => [a.id, a]));
  const crowdPool = avatars.filter((a) => !a.tags.includes('driver'));
  const finished = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const textures = new Set();
  for (const a of avatars) {
    for (const part of [...a.near, ...a.far]) {
      if (part.map) {
        textures.add(part.map);
      }
    }
  }

  function pick(rng, filter) {
    const pool = filter ? crowdPool.filter(filter) : crowdPool;
    const list = pool.length ? pool : crowdPool;
    return list[Math.floor(rng() * list.length) % list.length].index;
  }

  function clipSpeed(avatarIndex, clip) {
    const gd = genders[avatars[avatarIndex].gender];
    return gd.clips[clip].speed || 1;
  }

  function clipDuration(avatarIndex, clip) {
    const gd = genders[avatars[avatarIndex].gender];
    return gd.clips[clip].duration;
  }

  return {
    manifest,
    avatars,
    byId,
    genders,
    bake,
    boneCount: genders.m.n,
    clipNames: CLIP_NAMES,
    pick,
    clipSpeed,
    clipDuration,
    stats: {
      avatars: avatars.length,
      clips: CLIP_COUNT,
      frames: bake.frames,
      textureBytes: bake.bytes,
      textureSize: [bake.width, bake.height],
      loadMs: Math.round(finished - started)
    },
    dispose() {
      bake.texture.dispose();
      for (const a of avatars) {
        for (const part of [...a.near, ...a.far]) {
          part.geometry.dispose();
        }
      }
      for (const t of textures) {
        t.dispose();
      }
    }
  };
}
