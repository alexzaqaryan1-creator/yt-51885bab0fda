export const TROLLEY_ROUTE_COUNT = 7;

export const ACHIEVEMENTS = [
  { id: 'firstRoute', icon: 'flag', stat: 'routes', target: 1, money: 1500, xp: 100 },
  { id: 'pax100', icon: 'people', stat: 'passengers', target: 100, money: 3500, xp: 150 },
  { id: 'pax1000', icon: 'people', stat: 'passengers', target: 1000, money: 13500, xp: 500 },
  { id: 'routes10', icon: 'route', stat: 'routes', target: 10, money: 8500, xp: 300 },
  { id: 'routes50', icon: 'route', stat: 'routes', target: 50, money: 26500, xp: 900 },
  { id: 'firstTrolley', icon: 'trolley', stat: 'trolleyRuns', target: 1, money: 5000, xp: 200 },
  { id: 'allTrolley', icon: 'trolley', stat: 'trolleyRoutes', target: TROLLEY_ROUTE_COUNT, money: 20000, xp: 700 },
  { id: 'perfectDriver', icon: 'star', stat: 'perfectRuns', target: 1, money: 10000, xp: 400 },
  { id: 'nightOwl', icon: 'moon', stat: 'nightRoutes', target: 5, money: 8500, xp: 300 },
  { id: 'millionaire', icon: 'coin', stat: 'earned', target: 1000000, money: 16500, xp: 500 },
  { id: 'perfect50', icon: 'target', stat: 'perfectStops', target: 50, money: 10000, xp: 350 },
  { id: 'fleetOwner', icon: 'garage', stat: 'vehicles', target: 5, money: 33500, xp: 1000 },
  { id: 'stylist', icon: 'brush', stat: 'customs', target: 1, money: 1500, xp: 100 },
  { id: 'explorer', icon: 'map', stat: 'discovered', target: 20, money: 16500, xp: 600 },
  { id: 'allWeather', icon: 'cloud', stat: 'weatherKinds', target: 3, money: 10000, xp: 350 },
  { id: 'onTime', icon: 'clock', stat: 'punctual100', target: 5, money: 8500, xp: 300 },
  { id: 'level10', icon: 'badge', stat: 'level', target: 10, money: 13500, xp: 0 },
  { id: 'dailyAll', icon: 'calendar', stat: 'dailyAllDays', target: 1, money: 5000, xp: 200 },
  { id: 'longHaul', icon: 'road', stat: 'longHaul', target: 1, money: 6500, xp: 250 },
  { id: 'articTrunk', icon: 'artic', stat: 'articTrunk', target: 1, money: 10000, xp: 350 },
  { id: 'smooth', icon: 'cup', stat: 'comfort100', target: 1, money: 6500, xp: 250 },
  { id: 'cleanStreak', icon: 'shield', stat: 'cleanRoutes', target: 10, money: 10000, xp: 350 }
];

function size(v) {
  if (Array.isArray(v)) {
    return v.length;
  }
  if (v && typeof v === 'object') {
    return Object.keys(v).length;
  }
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

export function statValue(profile, stat) {
  const p = profile || {};
  const s = p.stats || {};
  switch (stat) {
    case 'vehicles':
      return size(p.owned);
    case 'level':
      return p.level || 1;
    case 'discovered':
      return size(p.routes ? Object.keys(p.routes).filter((k) => p.routes[k] && p.routes[k].completed > 0) : []);
    case 'trolleyRoutes':
      return size(s.trolleyRoutes);
    case 'weatherKinds':
      return size(s.weatherKinds);
    default:
      return size(s[stat]);
  }
}

export function achievementProgress(profile, def) {
  const value = statValue(profile, def.stat);
  return { value: Math.min(value, def.target), target: def.target, frac: Math.max(0, Math.min(1, value / def.target)), done: value >= def.target };
}

export function checkAchievements(profile) {
  const got = profile && profile.achievements ? profile.achievements : {};
  const fresh = [];
  for (const def of ACHIEVEMENTS) {
    if (got[def.id]) {
      continue;
    }
    if (achievementProgress(profile, def).done) {
      fresh.push(def);
    }
  }
  return fresh;
}

export function achievementById(id) {
  return ACHIEVEMENTS.find((a) => a.id === id) || null;
}
