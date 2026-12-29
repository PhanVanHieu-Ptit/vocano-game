export const WORLD_SCALE = 0.32;
export const ROUTES = { full: { length: 3600, label: 'The full descent' }, rush: { length: 1100, label: 'The rush' } };
export const ZONES = ['CRATER RIM', 'BOMB FIELDS', 'LAVA RIVER', 'WHITE FOREST', 'THE LAVA TUBE', 'GHOST VILLAGE', 'THE LAST LEAP'];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export function hash(a, b = 0) { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); }
export function zoneAt(distance, length) { return Math.min(6, Math.floor(clamp(distance / length, 0, .9999) * 7)); }
export function groundHeight(x, z, length) {
  const end = length * WORLD_SCALE, p = z / end;
  const base = 18 + (end - z) * .245;
  const ridge = Math.pow(Math.abs(x) / 70, 2) * (7 + 4 * Math.sin(z * .012));
  const bumps = Math.sin(z * .045 + x * .018) * 1.4 + Math.sin(z * .108 - x * .09) * .48 + Math.sin(x * .15 + z * .027) * .65;
  return base + ridge + bumps * (.5 + Math.sin(clamp(p, 0, 1) * Math.PI) * .5);
}
export function lavaLine(z, lane = 0) { return lane === 0 ? -27 + Math.sin(z * .021) * 7 + Math.sin(z * .07) * 2 : 26 + Math.sin(z * .028 + 2) * 8; }
export function lavaWidth(z, length, lane = 0) { const zone = zoneAt(z / WORLD_SCALE, length); return zone === 2 ? (lane === 0 ? 8 : 4) : zone === 4 ? .85 : lane === 0 ? 2.3 : 1.15; }
export function isLava(x, z, length) { return [0, 1].some(l => Math.abs(x - lavaLine(z, l)) < lavaWidth(z, length, l)); }
export function formatDistance(n) { return Math.floor(n).toLocaleString('en-US'); }
export function formatTime(seconds) { return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`; }
export const BOARDS = [{ name: 'The Original', color: '#be8d5d', unlock: 0 },{ name: 'Cinder', color: '#30343c', unlock: 1500 },{ name: 'Drifter', color: '#668e91', unlock: 5000 },{ name: 'Hotline', color: '#e96e42', unlock: 10000 },{ name: 'Afterglow', color: '#e7d9b6', unlock: 20000 }];
export const SUITS = [{ name: 'Rescue orange', color: '#ed7135', unlock: 0 },{ name: 'Glacier', color: '#b9d5d6', unlock: 2500 },{ name: 'Ash black', color: '#434a50', unlock: 8000 },{ name: 'Sulphur', color: '#d6b74b', unlock: 15000 }];
export const TIMES = [{ name: 'Golden hour', unlock: 0 },{ name: 'Blue hour', unlock: 6000 },{ name: 'Nightfall', unlock: 12000 }];
export const defaultSave = () => ({ totalDistance: 0, best: { full: 0, rush: 0 }, board: 0, suit: 0, time: 0, sound: false });
export function sanitizeSave(data) {
  const save = defaultSave(); if (!data || typeof data !== 'object') return save;
  if (Number.isFinite(data.totalDistance)) save.totalDistance = Math.max(0, data.totalDistance);
  for (const r of ['full','rush']) if (Number.isFinite(data.best?.[r])) save.best[r] = Math.max(0, data.best[r]);
  for (const [key, choices] of [['board',BOARDS],['suit',SUITS],['time',TIMES]]) if (Number.isInteger(data[key]) && choices[data[key]]?.unlock <= save.totalDistance) save[key] = data[key];
  save.sound = data.sound === true; return save;
}
export function loadSave() { try { return sanitizeSave(JSON.parse(localStorage.getItem('ashfall-v1'))); } catch { return defaultSave(); } }
export function writeSave(save) { try { localStorage.setItem('ashfall-v1', JSON.stringify(save)); } catch { /* Storage may be disabled. The ride still works. */ } }
