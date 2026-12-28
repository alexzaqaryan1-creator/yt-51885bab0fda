import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Mesh, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { roadIndex, roadStyle, carriageWidth, polylineOf, ROAD_MASK } from './roads.js';
import { cleanRing } from './polygon.js';
import { hashUnit } from './rng.js';

const ATLAS = 2048;
const NIGHT_REF = 3.2;
const PRINT_GLOW = 0.55;
const LIT_GLOW = 1.35;
const FONT = '"Noto Sans Armenian", "Mshtakan", "Arial Unicode MS", sans-serif';
const MASK = ROAD_MASK.carriageway | ROAD_MASK.asphalt | ROAD_MASK.rail;
const UNIPOLE_CLASSES = new Set(['trunk', 'primary', 'secondary', 'trunk_link', 'primary_link']);
const CITYLIGHT_CLASSES = new Set(['trunk', 'primary', 'secondary', 'tertiary']);
const FACADE_CLASSES = new Set(['trunk', 'primary', 'secondary']);
const UNIPOLE_GAP = 140;
const CITYLIGHT_GAP = 85;
const BANNER_GAP = 650;
const BUILD_CELL = 32;
const PANEL_W = 6;
const PANEL_H = 3;
const POLE_H = 6.2;

const ADS = [
  { brand: 'ՍԱՌՆԱՂԲՅՈՒՐ', line: 'Լեռնային հանքային ջուր', tag: 'Մաքուր ինչպես աղբյուրը', bg: ['#0b4f8a', '#2a9fd8'], fg: '#ffffff', accent: '#bfe9ff', motif: 'bottle' },
  { brand: 'ԱՐԵՎԱԲԱՆԿ', line: 'Ավանդ՝ մինչև 11% տարեկան', tag: 'Ձեր ապագայի համար', bg: ['#0d1b3d', '#1f3c78'], fg: '#ffd35a', accent: '#ffb300', motif: 'sun' },
  { brand: 'ՄԵՂՈՒ ՄՈԲԱՅԼ', line: 'Անսահմանափակ ինտերնետ', tag: '3 900 ֏ / ամիս', bg: ['#ffd400', '#ffb000'], fg: '#1a1a1a', accent: '#1a1a1a', motif: 'phone' },
  { brand: 'ՆՌՆԵՆԻ', line: '100% բնական նռան հյութ', tag: 'Առանց շաքարի', bg: ['#6d0a1a', '#c4162f'], fg: '#fff3e8', accent: '#ff8fa0', motif: 'fruit' },
  { brand: 'ԱՐԱԳ ԱՌԱՔՈՒՄ', line: 'Տաք ուտելիք՝ 30 րոպեում', tag: 'Պատվիրիր հավելվածով', bg: ['#ff6a00', '#ff9a1f'], fg: '#ffffff', accent: '#2b1400', motif: 'scooter' },
  { brand: 'ԿԱԹՆԱՏՈՒՆ', line: 'Թարմ կաթ ամեն առավոտ', tag: 'Լոռվա արոտներից', bg: ['#e9f6ea', '#ffffff'], fg: '#14632d', accent: '#2fa84f', motif: 'bottle' },
  { brand: 'ԹԵՂԻ ՍՐՃԱՐԱՆ', line: 'Սուրճ՝ ճանապարհին', tag: 'Բաց է 07:00-ից', bg: ['#3b2416', '#7a4a2b'], fg: '#f6e7d2', accent: '#e0a96d', motif: 'cup' },
  { brand: 'ՀՅՈՒՍԻՍ ՌԵԶԻԴԵՆՍ', line: 'Բնակարաններ՝ 0% կանխավճար', tag: 'Վաճառքի բաժին՝ տեղում', bg: ['#0f4c4a', '#1f8a84'], fg: '#ffffff', accent: '#9ff0e4', motif: 'house' },
  { brand: 'ՋԱԶԻ ՕՐԵՐ', line: 'Բացօթյա համերգներ', tag: 'Օպերայի այգի · հուլիս', bg: ['#2a0b4a', '#8a1f7a'], fg: '#ffe3f6', accent: '#ff6ad5', motif: 'notes' },
  { brand: 'ԴԱՆԴԱՂ', line: 'Արագությունը սպանում է', tag: 'Պահպանեք արագության սահմանը', bg: ['#111111', '#2b2b2b'], fg: '#ffffff', accent: '#e3261b', motif: 'warning' },
  { brand: 'ՏՈՒՆ ԵՎ ԿԱՀՈՒՅՔ', line: 'Մեծ զեղչեր՝ մինչև -40%', tag: 'Միայն այս ամիս', bg: ['#c8102e', '#ff3b3b'], fg: '#ffffff', accent: '#ffe066', motif: 'sale' },
  { brand: 'ԾԻՐԱՆԻ ԱՎԻԱ', line: 'Երևան - Փարիզ՝ 49 000 ֏-ից', tag: 'Թռիչքներ ամեն օր', bg: ['#0a6ebd', '#7cc8f2'], fg: '#ffffff', accent: '#ffb347', motif: 'plane' }
];
const BANNERS = [
  { brand: 'ԷՐԵԲՈՒՆԻ - ԵՐԵՎԱՆ 2808', line: 'Շնորհավոր տոնդ, սիրելի քաղաք', bg: ['#d22630', '#0033a0'], fg: '#ffffff', accent: '#f2a900', motif: 'flag' },
  { brand: 'ԳՐՔԻ ՏՈՆԱՎԱՃԱՌ', line: 'Հանրապետության հրապարակ · սեպտեմբեր', bg: ['#f4ead5', '#ffffff'], fg: '#7a2e12', accent: '#c4622d', motif: 'none' },
  { brand: 'ԱՐԵՎԱԲԱՆԿ', line: 'Քարտ՝ 0 ֏ սպասարկմամբ', bg: ['#0d1b3d', '#1f3c78'], fg: '#ffd35a', accent: '#ffb300', motif: 'none' },
  { brand: 'ՄԵՂՈՒ ՄՈԲԱՅԼ', line: '5G արդեն քո թաղամասում', bg: ['#ffd400', '#ffb000'], fg: '#1a1a1a', accent: '#1a1a1a', motif: 'none' }
];

function region(x, y, w, h) {
  return { x, y, w, h, u0: x / ATLAS, v0: 1 - (y + h) / ATLAS, du: w / ATLAS, dv: h / ATLAS };
}

function layoutAtlas() {
  const wide = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      wide.push(region(c * 512, r * 256, 512, 256));
    }
  }
  const tall = [];
  for (let c = 0; c < 8; c++) {
    tall.push(region(c * 256, 768, 256, 384));
  }
  const long = [];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      long.push(region(c * 1024, 1152 + r * 170, 1024, 170));
    }
  }
  const wall = [];
  for (let c = 0; c < 5; c++) {
    wall.push(region(c * 408 + 4, 1492, 400, 552));
  }
  return { wide, tall, long, wall };
}

function fitFont(g, text, weight, size, maxWidth) {
  let s = size;
  g.font = `${weight} ${s}px ${FONT}`;
  while (s > 8 && g.measureText(text).width > maxWidth) {
    s -= 2;
    g.font = `${weight} ${s}px ${FONT}`;
  }
  return s;
}

function drawMotif(g, motif, cx, cy, r, ad) {
  g.save();
  g.translate(cx, cy);
  g.fillStyle = ad.accent;
  g.strokeStyle = ad.accent;
  g.lineWidth = r * 0.12;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (motif === 'bottle') {
    g.globalAlpha = 0.92;
    g.beginPath();
    g.moveTo(-r * 0.12, -r * 1.0);
    g.lineTo(r * 0.12, -r * 1.0);
    g.lineTo(r * 0.14, -r * 0.62);
    g.quadraticCurveTo(r * 0.42, -r * 0.45, r * 0.42, -r * 0.1);
    g.lineTo(r * 0.42, r * 0.95);
    g.lineTo(-r * 0.42, r * 0.95);
    g.lineTo(-r * 0.42, -r * 0.1);
    g.quadraticCurveTo(-r * 0.42, -r * 0.45, -r * 0.14, -r * 0.62);
    g.closePath();
    g.fill();
    g.fillStyle = ad.fg;
    g.fillRect(-r * 0.42, r * 0.05, r * 0.84, r * 0.4);
  } else if (motif === 'sun') {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
      g.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
      g.stroke();
    }
    g.beginPath();
    g.arc(0, 0, r * 0.42, 0, Math.PI * 2);
    g.fill();
  } else if (motif === 'phone') {
    g.fillStyle = '#1a1a1a';
    g.beginPath();
    g.roundRect(-r * 0.42, -r * 0.9, r * 0.84, r * 1.8, r * 0.12);
    g.fill();
    g.fillStyle = '#ffd400';
    g.fillRect(-r * 0.34, -r * 0.72, r * 0.68, r * 1.36);
    g.fillStyle = '#1a1a1a';
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      g.arc(0, r * 0.25, r * (0.18 + k * 0.14), -Math.PI * 0.8, -Math.PI * 0.2);
      g.lineWidth = r * 0.06;
      g.strokeStyle = '#1a1a1a';
      g.stroke();
    }
  } else if (motif === 'fruit') {
    g.beginPath();
    g.arc(0, r * 0.1, r * 0.78, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = ad.fg;
    g.beginPath();
    g.moveTo(-r * 0.22, -r * 0.62);
    g.lineTo(-r * 0.12, -r * 0.95);
    g.lineTo(0, -r * 0.7);
    g.lineTo(r * 0.12, -r * 0.95);
    g.lineTo(r * 0.22, -r * 0.62);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath();
    g.arc(-r * 0.3, -r * 0.15, r * 0.18, 0, Math.PI * 2);
    g.fill();
  } else if (motif === 'scooter') {
    g.lineWidth = r * 0.1;
    g.strokeStyle = ad.accent;
    g.beginPath();
    g.arc(-r * 0.6, r * 0.55, r * 0.28, 0, Math.PI * 2);
    g.arc(r * 0.6, r * 0.55, r * 0.28, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(-r * 0.6, r * 0.55);
    g.lineTo(-r * 0.1, r * 0.4);
    g.lineTo(r * 0.45, r * 0.4);
    g.lineTo(r * 0.6, r * 0.55);
    g.moveTo(r * 0.45, r * 0.4);
    g.lineTo(r * 0.3, -r * 0.3);
    g.lineTo(r * 0.55, -r * 0.35);
    g.stroke();
    g.fillStyle = ad.accent;
    g.fillRect(-r * 0.75, -r * 0.45, r * 0.65, r * 0.6);
  } else if (motif === 'cup') {
    g.beginPath();
    g.moveTo(-r * 0.5, -r * 0.4);
    g.lineTo(r * 0.5, -r * 0.4);
    g.lineTo(r * 0.38, r * 0.7);
    g.lineTo(-r * 0.38, r * 0.7);
    g.closePath();
    g.fill();
    g.beginPath();
    g.arc(r * 0.55, r * 0.05, r * 0.22, -Math.PI / 2, Math.PI / 2);
    g.stroke();
    g.strokeStyle = ad.fg;
    g.lineWidth = r * 0.06;
    for (let k = -1; k <= 1; k++) {
      g.beginPath();
      g.moveTo(k * r * 0.2, -r * 0.55);
      g.quadraticCurveTo(k * r * 0.2 + r * 0.12, -r * 0.75, k * r * 0.2, -r * 0.95);
      g.stroke();
    }
  } else if (motif === 'house') {
    g.beginPath();
    g.moveTo(-r * 0.8, -r * 0.1);
    g.lineTo(0, -r * 0.85);
    g.lineTo(r * 0.8, -r * 0.1);
    g.closePath();
    g.fill();
    g.fillRect(-r * 0.6, -r * 0.1, r * 1.2, r * 0.95);
    g.fillStyle = ad.bg[0];
    for (let k = 0; k < 2; k++) {
      for (let m = 0; m < 2; m++) {
        g.fillRect(-r * 0.45 + k * r * 0.55, r * 0.05 + m * r * 0.38, r * 0.35, r * 0.26);
      }
    }
  } else if (motif === 'notes') {
    g.lineWidth = r * 0.09;
    g.beginPath();
    g.ellipse(-r * 0.45, r * 0.55, r * 0.22, r * 0.16, -0.4, 0, Math.PI * 2);
    g.ellipse(r * 0.4, r * 0.35, r * 0.22, r * 0.16, -0.4, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(-r * 0.26, r * 0.5);
    g.lineTo(-r * 0.26, -r * 0.6);
    g.lineTo(r * 0.6, -r * 0.8);
    g.lineTo(r * 0.6, r * 0.3);
    g.stroke();
  } else if (motif === 'warning') {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(0, -r * 0.95);
    g.lineTo(r * 0.95, r * 0.75);
    g.lineTo(-r * 0.95, r * 0.75);
    g.closePath();
    g.fill();
    g.strokeStyle = ad.accent;
    g.lineWidth = r * 0.16;
    g.stroke();
    g.fillStyle = '#111111';
    g.font = `900 ${Math.round(r * 0.9)}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('!', 0, r * 0.2);
  } else if (motif === 'sale') {
    g.beginPath();
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const rr = k % 2 ? r * 0.72 : r * 0.95;
      g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
    g.fillStyle = '#c8102e';
    g.font = `900 ${Math.round(r * 0.55)}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('-40%', 0, r * 0.04);
  } else if (motif === 'plane') {
    g.rotate(-0.35);
    g.beginPath();
    g.ellipse(0, 0, r * 0.95, r * 0.14, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(-r * 0.1, 0);
    g.lineTo(-r * 0.45, -r * 0.75);
    g.lineTo(-r * 0.2, -r * 0.75);
    g.lineTo(r * 0.3, 0);
    g.lineTo(-r * 0.2, r * 0.75);
    g.lineTo(-r * 0.45, r * 0.75);
    g.closePath();
    g.fill();
  } else if (motif === 'flag') {
    const colors = ['#d22630', '#0033a0', '#f2a900'];
    colors.forEach((c, k) => {
      g.fillStyle = c;
      g.fillRect(-r, -r * 0.6 + k * r * 0.4, r * 2, r * 0.4);
    });
  }
  g.restore();
}

function drawAd(g, cell, ad, kind, seed) {
  const { x, y, w, h } = cell;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const grad = g.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, ad.bg[0]);
  grad.addColorStop(1, ad.bg[1]);
  g.fillStyle = grad;
  g.fillRect(x, y, w, h);
  g.globalAlpha = 0.12;
  g.fillStyle = ad.accent;
  for (let k = 0; k < 5; k++) {
    g.beginPath();
    g.arc(x + w * hashUnit(seed, k, 3), y + h * hashUnit(seed, k, 4), Math.max(w, h) * (0.15 + 0.3 * hashUnit(seed, k, 5)), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  if (kind === 'wide') {
    drawMotif(g, ad.motif, x + w * 0.8, y + h * 0.52, h * 0.36, ad);
    const size = fitFont(g, ad.brand, 800, Math.round(h * 0.2), w * 0.6);
    g.fillStyle = ad.fg;
    g.fillText(ad.brand, x + w * 0.06, y + h * 0.3);
    fitFont(g, ad.line, 700, Math.round(h * 0.14), w * 0.62);
    g.fillText(ad.line, x + w * 0.06, y + h * 0.3 + size * 1.25);
    fitFont(g, ad.tag, 500, Math.round(h * 0.09), w * 0.6);
    g.globalAlpha = 0.85;
    g.fillText(ad.tag, x + w * 0.06, y + h * 0.86);
    g.globalAlpha = 1;
    g.fillStyle = ad.accent;
    g.fillRect(x + w * 0.06, y + h * 0.72, w * 0.18, h * 0.025);
  } else if (kind === 'tall' || kind === 'wall') {
    drawMotif(g, ad.motif, x + w * 0.5, y + h * 0.36, w * 0.3, ad);
    g.fillStyle = ad.fg;
    g.textAlign = 'center';
    fitFont(g, ad.brand, 800, Math.round(w * 0.13), w * 0.88);
    g.fillText(ad.brand, x + w * 0.5, y + h * 0.7);
    fitFont(g, ad.line, 600, Math.round(w * 0.075), w * 0.9);
    g.fillText(ad.line, x + w * 0.5, y + h * 0.8);
    g.globalAlpha = 0.85;
    fitFont(g, ad.tag || '', 500, Math.round(w * 0.06), w * 0.86);
    g.fillText(ad.tag || '', x + w * 0.5, y + h * 0.9);
    g.globalAlpha = 1;
  } else {
    if (ad.motif === 'flag') {
      drawMotif(g, 'flag', x + h * 0.7, y + h * 0.5, h * 0.4, ad);
    }
    g.fillStyle = ad.fg;
    g.textAlign = 'center';
    const left = ad.motif === 'flag' ? h * 1.3 : w * 0.04;
    const size = fitFont(g, ad.brand, 800, Math.round(h * 0.42), w * 0.9 - left);
    g.fillText(ad.brand, x + left + (w - left) * 0.5, y + h * 0.48);
    fitFont(g, ad.line, 600, Math.round(h * 0.22), w * 0.9 - left);
    g.fillText(ad.line, x + left + (w - left) * 0.5, y + h * 0.48 + size * 0.85);
  }
  g.restore();
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.lineWidth = 2;
  g.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

function createAtlas(anisotropy) {
  const layout = layoutAtlas();
  if (typeof document === 'undefined') {
    return { layout, texture: null };
  }
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS;
  canvas.height = ATLAS;
  const g = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = anisotropy;
  const paint = () => {
    g.fillStyle = '#202020';
    g.fillRect(0, 0, ATLAS, ATLAS);
    layout.wide.forEach((cell, i) => drawAd(g, cell, ADS[i % ADS.length], 'wide', i + 1));
    layout.tall.forEach((cell, i) => drawAd(g, cell, ADS[(i * 5 + 2) % ADS.length], 'tall', i + 21));
    layout.long.forEach((cell, i) => drawAd(g, cell, BANNERS[i % BANNERS.length], 'long', i + 41));
    layout.wall.forEach((cell, i) => drawAd(g, cell, ADS[(i * 7 + 1) % ADS.length], 'wall', i + 61));
    texture.needsUpdate = true;
  };
  paint();
  if (document.fonts && typeof document.fonts.load === 'function') {
    Promise.all([document.fonts.load(`800 64px ${FONT}`), document.fonts.load(`600 32px ${FONT}`), document.fonts.load(`500 32px ${FONT}`)]).then(paint, () => {});
  }
  return { layout, texture };
}

function buildingIndex(city) {
  const cells = new Map();
  const list = [];
  for (const b of city.buildings || []) {
    const ring = cleanRing(b.rings || []);
    if (ring.length < 3) {
      continue;
    }
    let minX = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxZ = -Infinity;
    for (const p of ring) {
      minX = Math.min(minX, p.x);
      minZ = Math.min(minZ, p.z);
      maxX = Math.max(maxX, p.x);
      maxZ = Math.max(maxZ, p.z);
    }
    const id = list.length;
    list.push({ ring, minX, minZ, maxX, maxZ, b });
    for (let gx = Math.floor(minX / BUILD_CELL); gx <= Math.floor(maxX / BUILD_CELL); gx++) {
      for (let gz = Math.floor(minZ / BUILD_CELL); gz <= Math.floor(maxZ / BUILD_CELL); gz++) {
        const key = (gx + 32768) * 65536 + (gz + 32768);
        const cell = cells.get(key);
        if (cell) {
          cell.push(id);
        } else {
          cells.set(key, [id]);
        }
      }
    }
  }
  function near(x, z, pad) {
    for (let gx = Math.floor((x - pad) / BUILD_CELL); gx <= Math.floor((x + pad) / BUILD_CELL); gx++) {
      for (let gz = Math.floor((z - pad) / BUILD_CELL); gz <= Math.floor((z + pad) / BUILD_CELL); gz++) {
        const cell = cells.get((gx + 32768) * 65536 + (gz + 32768));
        if (!cell) {
          continue;
        }
        for (const id of cell) {
          const e = list[id];
          if (x < e.minX - pad || x > e.maxX + pad || z < e.minZ - pad || z > e.maxZ + pad) {
            continue;
          }
          if (inside(e.ring, x, z) || edgeDistance(e.ring, x, z) < pad) {
            return true;
          }
        }
      }
    }
    return false;
  }
  return { list, near };
}

function inside(ring, x, z) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) {
      c = !c;
    }
  }
  return c;
}

function edgeDistance(ring, x, z) {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    const t = len2 > 1e-9 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2)) : 0;
    best = Math.min(best, Math.hypot(a.x + dx * t - x, a.z + dz * t - z));
  }
  return best;
}

class Builder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.idx = [];
  }

  vertex(x, y, z, nx, ny, nz, u, v) {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.uv.push(u, v);
    return this.pos.length / 3 - 1;
  }

  quad(p, ex, ey, n, rect) {
    const u0 = rect ? rect.u0 : 0;
    const v0 = rect ? rect.v0 : 0;
    const du = rect ? rect.du : 1;
    const dv = rect ? rect.dv : 1;
    const a = this.vertex(p[0] - ex[0] - ey[0], p[1] - ex[1] - ey[1], p[2] - ex[2] - ey[2], n[0], n[1], n[2], u0, v0);
    const b = this.vertex(p[0] + ex[0] - ey[0], p[1] + ex[1] - ey[1], p[2] + ex[2] - ey[2], n[0], n[1], n[2], u0 + du, v0);
    const c = this.vertex(p[0] + ex[0] + ey[0], p[1] + ex[1] + ey[1], p[2] + ex[2] + ey[2], n[0], n[1], n[2], u0 + du, v0 + dv);
    const d = this.vertex(p[0] - ex[0] + ey[0], p[1] - ex[1] + ey[1], p[2] - ex[2] + ey[2], n[0], n[1], n[2], u0, v0 + dv);
    this.idx.push(a, b, c, a, c, d);
  }

  box(cx, cy, cz, hx, hy, hz, yaw) {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const ax = [c * hx, 0, -s * hx];
    const az = [s * hz, 0, c * hz];
    const ay = [0, hy, 0];
    const faces = [
      [ax, ay, az, 1],
      [ax, ay, az, -1],
      [az, ax, ay, 1],
      [az, ax, ay, -1],
      [ay, az, ax, 1],
      [ay, az, ax, -1]
    ];
    for (const [n, e1, e2, sign] of faces) {
      const len = Math.hypot(n[0], n[1], n[2]) || 1;
      const p = [cx + n[0] * sign, cy + n[1] * sign, cz + n[2] * sign];
      const e1s = sign > 0 ? e1 : [-e1[0], -e1[1], -e1[2]];
      this.quad(p, e1s, e2, [(n[0] / len) * sign, (n[1] / len) * sign, (n[2] / len) * sign], null);
    }
  }

  cylinder(cx, cy, cz, r, h, sides) {
    for (let k = 0; k < sides; k++) {
      const a0 = (k / sides) * Math.PI * 2;
      const a1 = ((k + 1) / sides) * Math.PI * 2;
      const am = (a0 + a1) * 0.5;
      const p = [cx + Math.cos(am) * r * Math.cos(Math.PI / sides), cy + h * 0.5, cz + Math.sin(am) * r * Math.cos(Math.PI / sides)];
      const half = r * Math.sin(Math.PI / sides);
      this.quad(p, [Math.sin(am) * half, 0, -Math.cos(am) * half], [0, h * 0.5, 0], [Math.cos(am), 0, Math.sin(am)], null);
    }
  }

  geometry() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setIndex(this.pos.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(this.idx), 1) : new BufferAttribute(new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    return g;
  }
}

function panel(builder, x, y, z, yaw, w, h, rect, lift = 0) {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  builder.quad([x + fx * lift, y, z + fz * lift], [fz * w * 0.5, 0, -fx * w * 0.5], [0, h * 0.5, 0], [fx, 0, fz], rect);
}

function frameAt(pts, s, out) {
  let k = 0;
  while (k < pts.length - 2 && pts[k + 1].s < s) {
    k++;
  }
  const a = pts[k];
  const b = pts[k + 1];
  const len = b.s - a.s || 1;
  const t = Math.max(0, Math.min(1, (s - a.s) / len));
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz) || 1;
  out.x = a.x + dx * t;
  out.z = a.z + dz * t;
  out.ux = dx / d;
  out.uz = dz / d;
  return out;
}

export function addBillboards(city, terrain, surface, scene, materials, atmosphere, anisotropy = 4) {
  const stats = { unipoles: 0, citylights: 0, walls: 0, rooftops: 0, banners: 0, ms: 0 };
  const placements = [];
  const started = performance.now();
  const index = roadIndex(city);
  const builds = buildingIndex(city);
  const atlas = createAtlas(anisotropy);
  const print = new Builder();
  const lit = new Builder();
  const steel = new Builder();
  const ground = (x, z) => (surface ? surface.heightAt(x, z, terrain.height(x, z) + 0.2) : terrain.height(x, z));
  const taken = new Map();
  const spaced = (x, z, gap, kind) => {
    const gx = Math.floor(x / gap);
    const gz = Math.floor(z / gap);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const list = taken.get(`${kind}|${gx + ox}|${gz + oz}`);
        if (list && list.some((p) => Math.hypot(p[0] - x, p[1] - z) < gap)) {
          return false;
        }
      }
    }
    const key = `${kind}|${gx}|${gz}`;
    const list = taken.get(key);
    if (list) {
      list.push([x, z]);
    } else {
      taken.set(key, [[x, z]]);
    }
    return true;
  };
  const f = { x: 0, z: 0, ux: 1, uz: 0 };
  let wideCount = 0;
  let tallCount = 0;
  let longCount = 0;
  city.roads.forEach((way, owner) => {
    const style = roadStyle(way);
    if (!style || style.surface !== 'asphalt') {
      return;
    }
    const drape = surface ? surface.drape(way.id) : null;
    if (drape && (drape.bridge || drape.tunnel)) {
      return;
    }
    const pts = polylineOf(way, 8);
    if (pts.length < 2) {
      return;
    }
    const total = pts[pts.length - 1].s;
    const half = carriageWidth(way, style) * 0.5;
    const walk = style.sidewalk;
    const seed = Number(way.id) % 2147483647;
    if (UNIPOLE_CLASSES.has(way.cls) && total > 80) {
      for (let s = 40 + 60 * hashUnit(seed, 1, 11); s < total - 30; s += 120 + 160 * hashUnit(seed, Math.floor(s), 12)) {
        frameAt(pts, s, f);
        const side = hashUnit(seed, Math.floor(s), 13) < 0.5 ? 1 : -1;
        const off = side * (half + walk + 3.4 + 2 * hashUnit(seed, Math.floor(s), 14));
        const nx = -f.uz;
        const nz = f.ux;
        const x = f.x + nx * off;
        const z = f.z + nz * off;
        if (index.hit(x, z, MASK, 3.6) || builds.near(x, z, 3.8) || !spaced(x, z, UNIPOLE_GAP, 'u')) {
          continue;
        }
        const toward = side > 0 ? -1 : 1;
        const face = Math.atan2(-f.ux * side, -f.uz * side) + toward * side * 0.3;
        const y = ground(x, z);
        steel.cylinder(x, y, z, 0.26, POLE_H + 0.3, 10);
        steel.box(x, y + POLE_H + PANEL_H * 0.5 + 0.1, z, PANEL_W * 0.5 + 0.15, PANEL_H * 0.5 + 0.12, 0.2, face);
        steel.box(x, y + POLE_H - 0.15, z, 3.4, 0.05, 0.55, face);
        for (const k of [-2, 0, 2]) {
          const lx = x + Math.cos(face) * k + Math.sin(face) * 0.75;
          const lz = z - Math.sin(face) * k + Math.cos(face) * 0.75;
          steel.box(lx, y + POLE_H - 0.05, lz, 0.18, 0.08, 0.12, face);
          const bx = x + Math.cos(face) * k - Math.sin(face) * 0.75;
          const bz = z - Math.sin(face) * k - Math.cos(face) * 0.75;
          steel.box(bx, y + POLE_H - 0.05, bz, 0.18, 0.08, 0.12, face);
        }
        const yc = y + POLE_H + PANEL_H * 0.5 + 0.1;
        panel(print, x, yc, z, face, PANEL_W, PANEL_H, atlas.layout.wide[wideCount++ % atlas.layout.wide.length], 0.21);
        panel(print, x, yc, z, face + Math.PI, PANEL_W, PANEL_H, atlas.layout.wide[wideCount++ % atlas.layout.wide.length], 0.21);
        placements.push({ kind: 'unipole', x, z, y, face, wayId: way.id });
        stats.unipoles++;
      }
    }
    if (CITYLIGHT_CLASSES.has(way.cls) && walk > 1.5 && total > 40) {
      for (let s = 20 + 30 * hashUnit(seed, 2, 21); s < total - 15; s += 110 + 140 * hashUnit(seed, Math.floor(s), 22)) {
        frameAt(pts, s, f);
        const side = hashUnit(seed, Math.floor(s), 23) < 0.5 ? 1 : -1;
        const off = side * (half + walk * 0.62);
        const x = f.x - f.uz * off;
        const z = f.z + f.ux * off;
        if (index.hit(x, z, MASK, 0.9) || builds.near(x, z, 1.2) || !spaced(x, z, CITYLIGHT_GAP, 'c')) {
          continue;
        }
        const face = Math.atan2(f.ux, f.uz);
        const y = ground(x, z);
        steel.box(x, y + 1.25, z, 0.7, 1.05, 0.1, face);
        steel.box(x + Math.cos(face) * 0.45, y + 0.12, z - Math.sin(face) * 0.45, 0.05, 0.12, 0.05, face);
        steel.box(x - Math.cos(face) * 0.45, y + 0.12, z + Math.sin(face) * 0.45, 0.05, 0.12, 0.05, face);
        panel(lit, x, y + 1.27, z, face, 1.2, 1.8, atlas.layout.tall[tallCount++ % atlas.layout.tall.length], 0.105);
        panel(lit, x, y + 1.27, z, face + Math.PI, 1.2, 1.8, atlas.layout.tall[tallCount++ % atlas.layout.tall.length], 0.105);
        placements.push({ kind: 'citylight', x, z, y, face, wayId: way.id });
        stats.citylights++;
      }
    }
    if ((way.cls === 'primary' || way.cls === 'trunk') && total > 120) {
      for (let s = 60 + 200 * hashUnit(seed, 3, 31); s < total - 60; s += BANNER_GAP) {
        frameAt(pts, s, f);
        const reach = half + Math.min(walk, 1.2) * 0.5 + 0.6;
        const ax = f.x - f.uz * reach;
        const az = f.z + f.ux * reach;
        const bx = f.x + f.uz * reach;
        const bz = f.z - f.ux * reach;
        if (index.hit(ax, az, MASK, 0.5) || index.hit(bx, bz, MASK, 0.5) || builds.near(ax, az, 0.6) || builds.near(bx, bz, 0.6) || !spaced(f.x, f.z, BANNER_GAP * 0.8, 'b')) {
          continue;
        }
        const ya = ground(ax, az);
        const yb = ground(bx, bz);
        steel.cylinder(ax, ya, az, 0.11, 8.2, 8);
        steel.cylinder(bx, yb, bz, 0.11, 8.2, 8);
        const top = Math.min(ya, yb) + 7.9;
        const face = Math.atan2(f.ux, f.uz);
        const width = Math.min(reach * 2 - 1.2, 14);
        const mx = (ax + bx) * 0.5;
        const mz = (az + bz) * 0.5;
        steel.box(mx, top, mz, reach, 0.015, 0.015, face);
        const cell = atlas.layout.long[longCount++ % atlas.layout.long.length];
        const height = Math.min(1.6, width / (cell.w / cell.h));
        panel(print, mx, top - 0.25 - height * 0.5, mz, face, width, height, cell, 0.01);
        panel(print, mx, top - 0.25 - height * 0.5, mz, face + Math.PI, width, height, cell, 0.01);
        placements.push({ kind: 'banner', x: mx, z: mz, y: top, face, wayId: way.id });
        stats.banners++;
      }
    }
  });
  const nearMajor = (x, z) => {
    const best = index.nearest(x, z, ROAD_MASK.carriageway, 48, (owner) => owner < city.roads.length && FACADE_CLASSES.has(city.roads[owner].cls));
    return best;
  };
  let wallCount = 0;
  for (const e of builds.list) {
    const b = e.b;
    const height = typeof b.h === 'number' ? b.h : 9.6;
    if (height < 15) {
      continue;
    }
    const roll = hashUnit(Number(b.id) % 2147483647, 5, 41);
    const ring = e.ring;
    let area = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const c = ring[(i + 1) % ring.length];
      area += a.x * c.z - c.x * a.z;
    }
    const orient = area > 0 ? 1 : -1;
    let best = null;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const c = ring[(i + 1) % ring.length];
      const len = Math.hypot(c.x - a.x, c.z - a.z);
      if (len < 10) {
        continue;
      }
      const tx = (c.x - a.x) / len;
      const tz = (c.z - a.z) / len;
      const nx = tz * orient;
      const nz = -tx * orient;
      const mx = (a.x + c.x) * 0.5;
      const mz = (a.z + c.z) * 0.5;
      const road = nearMajor(mx + nx * 2, mz + nz * 2);
      if (!road) {
        continue;
      }
      const dx = road.x - mx;
      const dz = road.z - mz;
      const d = Math.hypot(dx, dz) || 1;
      const facing = (dx * nx + dz * nz) / d;
      if (facing < 0.75) {
        continue;
      }
      if (!best || len * facing - d * 0.3 > best.score) {
        best = { score: len * facing - d * 0.3, mx, mz, nx, nz, len };
      }
    }
    if (!best) {
      continue;
    }
    let base = Infinity;
    for (const p of ring) {
      base = Math.min(base, terrain.height(p.x, p.z));
    }
    const face = Math.atan2(best.nx, best.nz);
    if (roll < 0.3) {
      const cell = atlas.layout.wall[wallCount++ % atlas.layout.wall.length];
      const aspect = cell.w / cell.h;
      let h = Math.min(height * 0.6, 18);
      let w = h * aspect;
      if (w > best.len * 0.6) {
        w = best.len * 0.6;
        h = w / aspect;
      }
      if (h < 5) {
        continue;
      }
      const y = base + Math.max(3.8, height * 0.2) + h * 0.5;
      panel(print, best.mx, Math.min(y, base + height - h * 0.5 - 0.6), best.mz, face, w, h, cell, 0.14);
      placements.push({ kind: 'wall', x: best.mx, z: best.mz, y: base, face });
      stats.walls++;
    } else if (roll > 0.82 && height >= 21) {
      const cell = atlas.layout.long[longCount++ % atlas.layout.long.length];
      const w = Math.min(best.len * 0.75, 18);
      const h = w / (cell.w / cell.h);
      const inset = 0.9;
      const x = best.mx - best.nx * inset;
      const z = best.mz - best.nz * inset;
      const yb = base + height;
      const legs = Math.max(2, Math.round(w / 3));
      for (let k = 0; k <= legs; k++) {
        const t = -w * 0.5 + (w * k) / legs;
        const lx = x + Math.cos(face) * t;
        const lz = z - Math.sin(face) * t;
        steel.box(lx, yb + 0.45, lz, 0.05, 0.45, 0.05, face);
        steel.box(lx - best.nx * 0.5, yb + 0.6, lz - best.nz * 0.5, 0.04, 0.6, 0.04, face);
      }
      steel.box(x - best.nx * 0.12, yb + 0.9 + h * 0.5, z - best.nz * 0.12, w * 0.5 + 0.08, h * 0.5 + 0.08, 0.12, face);
      panel(lit, x, yb + 0.9 + h * 0.5, z, face, w, h, cell, 0.005);
      placements.push({ kind: 'rooftop', x, z, y: yb, face });
      stats.rooftops++;
    }
  }
  const apply = (m) => {
    if (atmosphere && typeof atmosphere.applyTo === 'function') {
      atmosphere.applyTo(m);
    }
    return m;
  };
  const printMat = apply(new MeshStandardMaterial({ map: atlas.texture, emissiveMap: atlas.texture, emissive: new Color(1, 0.96, 0.9), emissiveIntensity: 0, roughness: 0.55, metalness: 0 }));
  printMat.name = 'billboardPrint';
  const litMat = apply(new MeshStandardMaterial({ map: atlas.texture, emissiveMap: atlas.texture, emissive: new Color(1, 1, 1), emissiveIntensity: 0, roughness: 0.25, metalness: 0 }));
  litMat.name = 'billboardLit';
  const steelMat = apply(new MeshStandardMaterial({ color: 0x55595e, roughness: 0.48, metalness: 0.65 }));
  steelMat.name = 'billboardSteel';
  const meshes = [];
  const lamp = materials && materials.lamp;
  for (const [builder, material, shadow] of [[print, printMat, false], [lit, litMat, false], [steel, steelMat, true]]) {
    if (builder.idx.length === 0) {
      continue;
    }
    const mesh = new Mesh(builder.geometry(), material);
    mesh.name = material.name;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    if (lamp && material !== steelMat) {
      const glow = material === litMat ? LIT_GLOW : PRINT_GLOW;
      mesh.onBeforeRender = () => {
        material.emissiveIntensity = (lamp.emissiveIntensity / NIGHT_REF) * glow;
      };
    }
    scene.add(mesh);
    meshes.push(mesh);
  }
  stats.ms = Math.round(performance.now() - started);
  stats.vertices = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
  stats.drawCalls = meshes.length;
  Object.defineProperty(stats, 'placements', { value: placements, enumerable: false });
  return stats;
}
