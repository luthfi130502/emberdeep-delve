// Procedural dungeon floors: rooms joined by corridors, a locked vault,
// chests, torches, traps, loot and a stair down. Deeper floors are meaner.
import { makeRng } from './random.js';

export const TILE = 44;
export const WALL = 1, FLOOR = 0, DOOR = 2, LOCKED = 3;

const MONSTER_KINDS = [
  { kind: 'slime', name: 'Ember Slime', hp: 22, speed: 52, dmg: 6, xp: 8, radius: 15, color: '#e2703a', minDepth: 1 },
  { kind: 'bat', name: 'Cinder Bat', hp: 14, speed: 118, dmg: 5, xp: 10, radius: 12, color: '#8a6fd8', minDepth: 1 },
  { kind: 'skeleton', name: 'Hollow Guard', hp: 40, speed: 66, dmg: 11, xp: 18, radius: 15, color: '#d8d2c0', minDepth: 2 },
  { kind: 'cultist', name: 'Ash Cultist', hp: 30, speed: 58, dmg: 9, xp: 24, radius: 14, color: '#b03a5b', minDepth: 3, ranged: true },
  { kind: 'brute', name: 'Vault Brute', hp: 95, speed: 44, dmg: 18, xp: 40, radius: 21, color: '#5f7a4a', minDepth: 4 },
];

export const GEAR = [
  { slot: 'weapon', name: 'Rusty Shortsword', dmg: 8, color: '#b8b0a0' },
  { slot: 'weapon', name: 'Emberbrand Blade', dmg: 14, color: '#ff9a3c' },
  { slot: 'weapon', name: 'Gloamfang Dagger', dmg: 11, color: '#9a7fe0', fast: true },
  { slot: 'weapon', name: 'Sunken Warhammer', dmg: 20, color: '#7fb2d8', slow: true },
  { slot: 'armor', name: 'Patchwork Leathers', armor: 2, color: '#a8763e' },
  { slot: 'armor', name: 'Chain of the Deep', armor: 5, color: '#9aa4b0' },
  { slot: 'armor', name: 'Dragonscale Coat', armor: 8, color: '#c8503c' },
  { slot: 'charm', name: 'Cinder Charm', magic: 6, color: '#ffb03c' },
  { slot: 'charm', name: 'Moonwell Amulet', magic: 10, color: '#6fd8c8' },
  { slot: 'boots', name: 'Softstep Boots', speed: 26, color: '#8a6a4a' },
  { slot: 'boots', name: 'Windrunner Greaves', speed: 48, color: '#6fd87f' },
];

export function generateFloor(depth, seed) {
  const rng = makeRng(seed);
  const W = 46, H = 34;
  const grid = Array.from({ length: H }, () => new Array(W).fill(WALL));
  const rooms = [];
  const roomTarget = 11 + Math.min(4, depth);
  for (let tries = 0; tries < 300 && rooms.length < roomTarget; tries++) {
    const w = rng.int(5, 10), h = rng.int(4, 8);
    const x = rng.int(1, W - w - 2), y = rng.int(1, H - h - 2);
    if (rooms.some(r => x < r.x + r.w + 1 && x + w + 1 > r.x && y < r.y + r.h + 1 && y + h + 1 > r.y)) continue;
    rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
  }
  for (const r of rooms)
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) grid[y][x] = FLOOR;

  const carveCorridor = (a, b) => {
    let x = a.cx, y = a.cy;
    const step = () => { if (grid[y][x] === WALL) grid[y][x] = FLOOR; };
    while (x !== b.cx) { x += Math.sign(b.cx - x); step(); }
    while (y !== b.cy) { y += Math.sign(b.cy - y); step(); }
  };
  // Connect each room to its nearest earlier neighbour, plus a few loops.
  for (let i = 1; i < rooms.length; i++) {
    let best = rooms[0], bestD = 1e9;
    for (let j = 0; j < i; j++) {
      const d = Math.abs(rooms[j].cx - rooms[i].cx) + Math.abs(rooms[j].cy - rooms[i].cy);
      if (d < bestD) { bestD = d; best = rooms[j]; }
    }
    carveCorridor(rooms[i], best);
  }
  for (let i = 0; i < 3; i++) carveCorridor(rng.pick(rooms), rng.pick(rooms));

  const start = rooms[0];
  let far = rooms[0], farD = -1;
  for (const r of rooms) {
    const d = Math.abs(r.cx - start.cx) + Math.abs(r.cy - start.cy);
    if (d > farD) { farD = d; far = r; }
  }
  const stairs = { x: far.cx, y: far.cy };
  const isBossFloor = depth % 5 === 0;

  const floorTiles = [];
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++)
      if (grid[y][x] === FLOOR) floorTiles.push({ x, y });
  const farFromStart = floorTiles.filter(t =>
    Math.abs(t.x - start.cx) + Math.abs(t.y - start.cy) > 6 &&
    !(t.x === stairs.x && t.y === stairs.y));
  rng.shuffle(farFromStart);

  const torches = [];
  for (const r of rooms) {
    torches.push({ x: r.x, y: r.y });
    if (r.w > 7) torches.push({ x: r.x + r.w - 1, y: r.y + r.h - 1 });
  }

  const chests = [];
  for (let i = 0; i < 3 && farFromStart.length; i++) {
    const t = farFromStart.pop();
    chests.push({ x: t.x, y: t.y, opened: false, locked: i === 0 });
  }
  const traps = [];
  for (let i = 0; i < 4 + depth && farFromStart.length; i++) {
    const t = farFromStart.pop();
    traps.push({ x: t.x, y: t.y, sprung: false });
  }

  const monsters = [];
  const scale = 1 + (depth - 1) * 0.28;
  const pool = MONSTER_KINDS.filter(m => depth >= m.minDepth);
  const count = 9 + depth * 3;
  for (let i = 0; i < count && farFromStart.length; i++) {
    const t = farFromStart.pop();
    const base = rng.pick(pool);
    monsters.push({
      ...base,
      x: (t.x + 0.5) * TILE, y: (t.y + 0.5) * TILE,
      hp: Math.round(base.hp * scale), maxHp: Math.round(base.hp * scale),
      dmg: Math.round(base.dmg * (1 + (depth - 1) * 0.18)),
      vx: 0, vy: 0, state: 'idle', wanderT: rng.range(0, 2), attackT: 0,
      flash: 0, knockX: 0, knockY: 0, seed: rng.range(0, 9),
    });
  }
  if (isBossFloor) {
    monsters.push({
      kind: 'warden', name: 'The Ember Warden', hp: 420 * (depth / 5), maxHp: 420 * (depth / 5),
      speed: 62, dmg: 22, xp: 300, radius: 30, color: '#ff5a2a',
      x: (stairs.x + 0.5) * TILE, y: (stairs.y - 1.5) * TILE,
      vx: 0, vy: 0, state: 'idle', wanderT: 0, attackT: 0, flash: 0,
      knockX: 0, knockY: 0, seed: 3, boss: true,
    });
  }

  const loot = [];
  const dropLoot = (tx, ty, forced) => {
    const roll = forced || rng.next();
    let item;
    if (roll < 0.34) item = { type: 'gold', amount: rng.int(4, 14 + depth * 4), name: 'Gold coins' };
    else if (roll < 0.52) item = { type: 'potion', name: 'Ember Tonic' };
    else if (roll < 0.62) item = { type: 'key', name: 'Brass Key' };
    else if (roll < 0.72) item = { type: 'scroll', name: 'Scroll of Nova' };
    else {
      const g = { ...rng.pick(GEAR) };
      const tier = Math.min(3, 1 + Math.floor(depth / 3));
      if (g.dmg) g.dmg += (tier - 1) * 4;
      if (g.armor) g.armor += tier - 1;
      item = { type: 'gear', gear: g, name: g.name };
    }
    loot.push({ ...item, x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE, bob: rng.range(0, 6) });
  };
  for (let i = 0; i < 7 && farFromStart.length; i++) {
    const t = farFromStart.pop();
    dropLoot(t.x, t.y);
  }
  dropLoot(start.cx + 1, start.cy, 0.4); // a tonic near the entrance

  return {
    depth, seed, W, H, grid, rooms, start, stairs, torches, chests, traps,
    monsters, loot, isBossFloor,
    explored: Array.from({ length: H }, () => new Array(W).fill(false)),
    dropLoot,
  };
}

export function tileAt(floor, px, py) {
  const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
  if (tx < 0 || ty < 0 || tx >= floor.W || ty >= floor.H) return WALL;
  return floor.grid[ty][tx];
}

export function isSolid(floor, px, py) {
  const t = tileAt(floor, px, py);
  return t === WALL || t === LOCKED;
}

// Circle vs tile-grid collision, resolved per axis.
export function moveCircle(floor, body, dx, dy) {
  const r = body.radius;
  let nx = body.x + dx;
  if (!isSolid(floor, nx + Math.sign(dx) * r, body.y - r * 0.7) &&
      !isSolid(floor, nx + Math.sign(dx) * r, body.y + r * 0.7)) body.x = nx;
  let ny = body.y + dy;
  if (!isSolid(floor, body.x - r * 0.7, ny + Math.sign(dy) * r) &&
      !isSolid(floor, body.x + r * 0.7, ny + Math.sign(dy) * r)) body.y = ny;
}

export function lineOfSight(floor, x0, y0, x1, y1) {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 14);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (tileAt(floor, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t) === WALL) return false;
  }
  return true;
}
