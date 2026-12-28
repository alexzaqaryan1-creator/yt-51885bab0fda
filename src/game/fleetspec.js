const LIVERIES = [
  { id: 'city', nameHy: 'Քաղաքային սպիտակ-փիրուզագույն', nameEn: 'City white and turquoise', colors: { paint: '#eef0f2', accent: '#1fc0a0', stripe: '#1fc0a0' } },
  { id: 'tuff', nameHy: 'Երևանյան տուֆ', nameEn: 'Yerevan tuff orange', colors: { paint: '#d9845e', accent: '#6b3526', stripe: '#f3d2b8' } },
  { id: 'apricot', nameHy: 'Ծիրանագույն', nameEn: 'Apricot', colors: { paint: '#f3a53c', accent: '#a8471b', stripe: '#fff1d6' } },
  { id: 'ararat', nameHy: 'Արարատյան կապույտ', nameEn: 'Ararat blue', colors: { paint: '#2d64a6', accent: '#eef2f7', stripe: '#eef2f7' } },
  { id: 'pomegranate', nameHy: 'Նռնագույն', nameEn: 'Pomegranate', colors: { paint: '#a3182e', accent: '#f0d59e', stripe: '#f0d59e' } },
  { id: 'classic', nameHy: 'Դասական սպիտակ-կանաչ', nameEn: 'Classic white and green', colors: { paint: '#f1f1ea', accent: '#1d8a4e', stripe: '#1d8a4e' } },
  { id: 'night', nameHy: 'Գիշերային սև-ոսկեգույն', nameEn: 'Night black and gold', colors: { paint: '#17181c', accent: '#c9a13d', stripe: '#c9a13d' } }
];

const INTERIORS = [
  { id: 'blue', nameHy: 'Դասական կապույտ', nameEn: 'Classic blue', colors: { seat: '#2b4f93', floor: '#30343a', pole: '#e2a90f' } },
  { id: 'velvet', nameHy: 'Նռնագույն թավիշ', nameEn: 'Pomegranate velvet', colors: { seat: '#7c1b2b', floor: '#4b3b30', pole: '#c9a13d' } },
  { id: 'modern', nameHy: 'Ժամանակակից մոխրագույն', nameEn: 'Modern grey', colors: { seat: '#596069', floor: '#1e2126', pole: '#1fa58c' } }
];

const DECORATIONS = [
  { id: 'charm', nameHy: 'Նռնաձև թալիսման', nameEn: 'Pomegranate charm' },
  { id: 'beads', nameHy: 'Համրիչ հայելուց', nameEn: 'Prayer beads on the mirror' },
  { id: 'flag', nameHy: 'Հայկական դրոշակ', nameEn: 'Small Armenian flag' },
  { id: 'curtains', nameHy: 'Վարագույրներ', nameEn: 'Window curtains' }
];

function pack(base) {
  return Object.freeze({
    ...base,
    liveries: LIVERIES.map((l) => ({ ...l, colors: { ...l.colors } })),
    interiors: INTERIORS.map((l) => ({ ...l, colors: { ...l.colors } })),
    decorations: DECORATIONS.map((d) => ({ ...d }))
  });
}

export const FLEET = Object.freeze([
  pack({
    id: 'minibus',
    nameHy: 'Միկրոավտոբուս',
    nameEn: 'Minibus',
    lengthM: 6.7,
    widthM: 2.0,
    seats: 18,
    standing: 6,
    doors: 1,
    maxSpeedKmh: 95,
    accel: 1.7,
    brake: 7.2,
    turnRadiusM: 7.3,
    electric: false,
    needsWires: false,
    asset: 'fleet/minibus.glb',
    kind: 'minibus',
    engine: 'diesel_small'
  }),
  pack({
    id: 'midibus',
    nameHy: 'Միջին ավտոբուս',
    nameEn: 'Midibus',
    lengthM: 9.35,
    widthM: 2.55,
    seats: 29,
    standing: 36,
    doors: 2,
    maxSpeedKmh: 85,
    accel: 1.4,
    brake: 6.8,
    turnRadiusM: 8.4,
    electric: false,
    needsWires: false,
    asset: 'fleet/midibus.glb',
    kind: 'midibus',
    engine: 'diesel_mid'
  }),
  pack({
    id: 'bus12',
    nameHy: 'Քաղաքային ավտոբուս',
    nameEn: 'City bus 12 m',
    lengthM: 12.0,
    widthM: 2.55,
    seats: 39,
    standing: 66,
    doors: 3,
    maxSpeedKmh: 80,
    accel: 1.25,
    brake: 6.5,
    turnRadiusM: 10.1,
    electric: false,
    needsWires: false,
    asset: 'bus.glb',
    kind: 'bus',
    engine: 'diesel'
  }),
  pack({
    id: 'trolleybus',
    nameHy: 'Տրոլեյբուս',
    nameEn: 'Trolleybus',
    lengthM: 12.0,
    widthM: 2.55,
    seats: 39,
    standing: 66,
    doors: 3,
    maxSpeedKmh: 65,
    accel: 1.45,
    brake: 6.8,
    turnRadiusM: 10.4,
    electric: true,
    needsWires: true,
    asset: 'trolleybus.glb',
    kind: 'trolleybus',
    engine: 'electric'
  }),
  pack({
    id: 'artic18',
    nameHy: 'Հոդակապավոր ավտոբուս',
    nameEn: 'Articulated bus 18 m',
    lengthM: 18.3,
    widthM: 2.55,
    seats: 51,
    standing: 104,
    doors: 4,
    maxSpeedKmh: 75,
    accel: 1.0,
    brake: 6.2,
    turnRadiusM: 11.8,
    electric: false,
    needsWires: false,
    asset: 'fleet/artic18.glb',
    kind: 'artic18',
    engine: 'diesel_low'
  })
]);

const BY_ID = new Map(FLEET.map((s) => [s.id, s]));
const ALIASES = { bus: 'bus12', trolley: 'trolleybus', artic: 'artic18', articulated: 'artic18' };

export function getSpec(id) {
  const key = typeof id === 'string' ? (BY_ID.has(id) ? id : ALIASES[id]) : null;
  return (key && BY_ID.get(key)) || null;
}

export function resolveVehicleId(id, route) {
  const spec = getSpec(id);
  if (spec && (!spec.needsWires || !route || canDrive(spec.id, route))) {
    return spec.id;
  }
  if (route && (route.mode === 'trolleybus' || route.vehicle === 'trolleybus')) {
    return 'trolleybus';
  }
  return 'bus12';
}

export function canDrive(vehicleId, route) {
  const spec = getSpec(vehicleId);
  if (!spec) {
    return false;
  }
  if (!spec.needsWires) {
    return true;
  }
  return !!route && (route.mode === 'trolleybus' || route.vehicle === 'trolleybus');
}

export function pickLivery(spec, id) {
  const list = spec ? spec.liveries : LIVERIES;
  return list.find((l) => l.id === id) || list[0];
}

export function pickInterior(spec, id) {
  const list = spec ? spec.interiors : INTERIORS;
  return list.find((l) => l.id === id) || list[0];
}

export function pickDecorations(spec, ids) {
  const list = spec ? spec.decorations : DECORATIONS;
  const want = Array.isArray(ids) ? ids : typeof ids === 'string' && ids ? ids.split(',') : [];
  return list.filter((d) => want.includes(d.id)).map((d) => d.id);
}
