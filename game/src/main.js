// Emberdeep Delve — descend a torchlit dungeon, fight what lives there,
// haul the loot out alive. WASD + mouse, endless procedurally-built floors.
import { generateFloor, moveCircle, lineOfSight, tileAt, TILE, WALL } from './world.js';
import { initInput, keys, mouse, wasPressed, moveVector } from './input.js';
import { sfx, startDrone } from './audio.js';
import {
  VIEW_W, VIEW_H, drawFloor, drawLoot, drawMonster, drawPlayer,
  drawLighting, drawMinimap, drawHud,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
initInput(canvas);

function fitStage() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
window.addEventListener('resize', fitStage);
fitStage();

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

const game = {
  state: 'title', // title | play | dead
  time: 0,
  depth: 1,
  floor: null,
  projectiles: [],
  particles: [],
  floaters: [],
  message: '',
  messageT: 0,
  shake: 0,
  kills: 0,
  player: null,
};

function newPlayer() {
  return {
    x: 0, y: 0, radius: 15, aim: 0, moving: false,
    hp: 100, maxHp: 100, mana: 50, maxMana: 50,
    level: 1, xp: 0, xpNext: 60,
    gold: 0, keys: 1, potions: 2, scrolls: 1,
    gear: {
      weapon: { slot: 'weapon', name: 'Rusty Shortsword', dmg: 9, color: '#b8b0a0' },
      armor: { slot: 'armor', name: 'Patchwork Leathers', armor: 2, color: '#a8763e' },
      charm: null, boots: null,
    },
    swingT: 0, swingCd: 0, castCd: 0, dashCd: 0, dashT: 0, hurtT: 0, regenT: 0,
  };
}

function say(text, seconds = 2.6) {
  game.message = text;
  game.messageT = seconds;
}

function enterFloor(depth, seed) {
  game.depth = depth;
  game.floor = generateFloor(depth, seed ?? (Date.now() % 100000000) + depth * 7919);
  game.projectiles = [];
  const s = game.floor.start;
  game.player.x = (s.cx + 0.5) * TILE;
  game.player.y = (s.cy + 0.5) * TILE;
  revealAround();
  if (game.floor.isBossFloor) say('⚠ The Ember Warden guards the stairs…', 4);
  else say(`Depth ${depth} — find the stairs, mind the dark.`);
}

function startRun() {
  game.player = newPlayer();
  game.kills = 0;
  game.state = 'play';
  enterFloor(1, SHOT ? 424242 : undefined);
  startDrone();
}

function revealAround() {
  const f = game.floor, p = game.player;
  const cx = Math.floor(p.x / TILE), cy = Math.floor(p.y / TILE);
  for (let y = cy - 7; y <= cy + 7; y++) {
    for (let x = cx - 9; x <= cx + 9; x++) {
      if (x < 0 || y < 0 || x >= f.W || y >= f.H) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d <= 8.5 && lineOfSight(f, p.x, p.y, (x + 0.5) * TILE, (y + 0.5) * TILE)) {
        f.explored[y][x] = true;
      }
    }
  }
}

function burst(x, y, color, n, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    game.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      life: 0.45 + Math.random() * 0.4, maxLife: 0.85, color, size: 2 + Math.random() * 3.4,
    });
  }
}

function floater(x, y, text, color = '#ffe9b0') {
  game.floaters.push({ x, y, text, color, life: 1.15 });
}

function gainXp(amount) {
  const p = game.player;
  p.xp += amount;
  while (p.xp >= p.xpNext) {
    p.xp -= p.xpNext;
    p.level += 1;
    p.xpNext = Math.round(p.xpNext * 1.55);
    p.maxHp += 14;
    p.maxMana += 8;
    p.hp = Math.min(p.maxHp, p.hp + 40);
    p.mana = p.maxMana;
    burst(p.x, p.y - 10, '#ffe27a', 42, 170);
    floater(p.x, p.y - 44, `LEVEL ${p.level}!`, '#ffe27a');
    say(`Level ${p.level}! The deep notices you.`);
    sfx.levelUp();
  }
}

function hurtPlayer(amount) {
  const p = game.player;
  if (p.dashT > 0 || game.state !== 'play') return;
  const armor = p.gear.armor ? p.gear.armor.armor : 0;
  const dealt = Math.max(1, Math.round(amount - armor * 0.8));
  p.hp -= dealt;
  p.hurtT = 0.28;
  game.shake = Math.max(game.shake, 5);
  floater(p.x, p.y - 34, `-${dealt}`, '#ff8a7a');
  burst(p.x, p.y, '#c23b4e', 10, 110);
  sfx.hurt();
  if (p.hp <= 0) {
    p.hp = 0;
    game.state = 'dead';
    burst(p.x, p.y, '#ffd24a', 70, 220);
    sfx.die();
  }
}

function killMonster(m) {
  const f = game.floor;
  game.kills += 1;
  burst(m.x, m.y, m.color, m.boss ? 90 : 26, m.boss ? 240 : 150);
  floater(m.x, m.y - 30, `+${m.xp} xp`, '#b8e986');
  gainXp(m.xp);
  sfx.die();
  const tx = Math.floor(m.x / TILE), ty = Math.floor(m.y / TILE);
  if (m.boss) {
    f.dropLoot(tx, ty, 0.95);
    f.dropLoot(tx, ty, 0.2);
    f.dropLoot(tx, ty, 0.45);
    say('🏆 The Ember Warden falls! The stairs are yours.', 4.5);
    game.shake = 10;
  } else if (Math.random() < 0.42) {
    f.dropLoot(tx, ty);
  }
}

function damageMonster(m, amount, fromAngle) {
  m.hp -= amount;
  m.flash = 0.12;
  m.state = 'chase';
  m.knockX += Math.cos(fromAngle) * 190;
  m.knockY += Math.sin(fromAngle) * 190;
  floater(m.x, m.y - m.radius - 8, `${Math.round(amount)}`, '#fff2cf');
  burst(m.x, m.y, '#e2703a', 7, 120);
  sfx.hit();
  if (m.hp <= 0) m.dead = true;
}

function swingSword() {
  const p = game.player;
  const weapon = p.gear.weapon;
  const cd = weapon && weapon.fast ? 0.26 : weapon && weapon.slow ? 0.52 : 0.36;
  if (p.swingCd > 0) return;
  p.swingCd = cd;
  p.swingT = 0.22;
  sfx.swing();
  const reach = 74;
  for (const m of game.floor.monsters) {
    const dx = m.x - p.x, dy = m.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > reach + m.radius) continue;
    let diff = Math.atan2(dy, dx) - p.aim;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) < 1.15) {
      const base = weapon ? weapon.dmg : 6;
      damageMonster(m, base * (0.85 + Math.random() * 0.4) + p.level * 0.7, p.aim);
    }
  }
}

function castFireball() {
  const p = game.player;
  if (p.castCd > 0 || p.mana < 9) return;
  p.castCd = 0.42;
  p.mana -= 9;
  const magic = p.gear.charm ? p.gear.charm.magic : 0;
  game.projectiles.push({
    x: p.x + Math.cos(p.aim) * 20, y: p.y - 6 + Math.sin(p.aim) * 20,
    vx: Math.cos(p.aim) * 520, vy: Math.sin(p.aim) * 520,
    dmg: 17 + magic + p.level, friendly: true, life: 1.4, radius: 8, color: '#ff9a3c',
  });
  sfx.fireball();
}

function castNova() {
  const p = game.player;
  if (p.scrolls <= 0) { say('No scrolls left.'); return; }
  p.scrolls -= 1;
  game.shake = 9;
  burst(p.x, p.y, '#ffd24a', 80, 330);
  sfx.explosion();
  for (const m of game.floor.monsters) {
    const d = Math.hypot(m.x - p.x, m.y - p.y);
    if (d < 235) damageMonster(m, 46 + p.level * 3, Math.atan2(m.y - p.y, m.x - p.x));
  }
  say('📜 Scroll of Nova!');
}

function drinkPotion() {
  const p = game.player;
  if (p.potions <= 0) { say('No tonics left — find loot.'); return; }
  if (p.hp >= p.maxHp) { say('Already at full health.'); return; }
  p.potions -= 1;
  const healed = Math.min(p.maxHp - p.hp, 46);
  p.hp += healed;
  floater(p.x, p.y - 40, `+${Math.round(healed)} ❤`, '#8fe388');
  burst(p.x, p.y - 8, '#8fe388', 18, 90);
  sfx.potion();
}

function pickup(item) {
  const p = game.player;
  if (item.type === 'gold') {
    p.gold += item.amount;
    floater(item.x, item.y - 18, `+${item.amount} 🪙`, '#ffd24a');
    sfx.coin();
  } else if (item.type === 'potion') {
    p.potions += 1; say('🧪 Ember Tonic added to your pack (Q to drink).'); sfx.potion();
  } else if (item.type === 'key') {
    p.keys += 1; say('🗝️ Brass Key — locked chests await.'); sfx.unlock();
  } else if (item.type === 'scroll') {
    p.scrolls += 1; say('📜 Scroll of Nova (R to unleash).'); sfx.chest();
  } else if (item.type === 'gear') {
    const g = item.gear;
    const current = p.gear[g.slot];
    const power = (it) => it ? (it.dmg || 0) + (it.armor || 0) * 2.4 + (it.magic || 0) + (it.speed || 0) * 0.22 : -1;
    if (power(g) >= power(current)) {
      p.gear[g.slot] = g;
      say(`⚔️ Equipped ${g.name}!`);
      burst(p.x, p.y - 10, '#9fd8ff', 24, 140);
    } else {
      const sold = 12 + game.depth * 3;
      p.gold += sold;
      say(`${g.name} is weaker — sold for ${sold} 🪙.`);
    }
    sfx.chest();
  }
}

function interact() {
  const p = game.player, f = game.floor;
  // Chest first.
  for (const chest of f.chests) {
    const cx = (chest.x + 0.5) * TILE, cy = (chest.y + 0.5) * TILE;
    if (!chest.opened && Math.hypot(cx - p.x, cy - p.y) < 62) {
      if (chest.locked && p.keys <= 0) { say('🔒 Locked. A brass key would open this.'); return; }
      if (chest.locked) { p.keys -= 1; sfx.unlock(); }
      chest.opened = true;
      sfx.chest();
      burst(cx, cy - 8, '#ffd24a', 30, 150);
      f.dropLoot(chest.x, chest.y, 0.9);
      f.dropLoot(chest.x, chest.y, 0.15);
      f.dropLoot(chest.x, chest.y, 0.45);
      say('Chest opened — loot spills out!');
      return;
    }
  }
  // Stairs.
  const sx = (f.stairs.x + 0.5) * TILE, sy = (f.stairs.y + 0.5) * TILE;
  if (Math.hypot(sx - p.x, sy - p.y) < 52) {
    if (f.isBossFloor && f.monsters.some(m => m.boss)) {
      say('The Warden bars the way down!');
      return;
    }
    sfx.stairs();
    enterFloor(game.depth + 1);
    return;
  }
  say('Nothing here. Loot is picked up by walking over it.');
}

function update(dt) {
  game.time += dt;
  if (game.messageT > 0) game.messageT -= dt;
  game.shake = Math.max(0, game.shake - dt * 26);
  for (const part of game.particles) {
    part.x += part.vx * dt; part.y += part.vy * dt;
    part.vx *= 0.92; part.vy = part.vy * 0.92 + 160 * dt;
    part.life -= dt;
  }
  game.particles = game.particles.filter(pt => pt.life > 0);
  for (const fl of game.floaters) { fl.y -= 34 * dt; fl.life -= dt; }
  game.floaters = game.floaters.filter(fl => fl.life > 0);

  if (game.state === 'title') {
    if (wasPressed('enter') || wasPressed(' ') || mouse.down) startRun();
    return;
  }
  if (game.state === 'dead') {
    if (wasPressed('enter') || wasPressed('r')) { game.state = 'title'; }
    return;
  }

  const p = game.player, f = game.floor;
  p.swingCd -= dt; p.swingT -= dt; p.castCd -= dt;
  p.dashCd -= dt; p.dashT -= dt; p.hurtT -= dt;
  p.mana = Math.min(p.maxMana, p.mana + dt * 4.2);
  p.regenT += dt;
  if (p.regenT > 4) { p.regenT = 0; p.hp = Math.min(p.maxHp, p.hp + 1); }

  const cam = camera();
  p.aim = Math.atan2(mouse.y - (p.y - cam.y), mouse.x - (p.x - cam.x));

  const mv = moveVector();
  p.moving = mv.x !== 0 || mv.y !== 0;
  const boots = p.gear.boots ? p.gear.boots.speed : 0;
  let speed = 218 + boots;
  if ((keys.has('shift')) && p.dashCd <= 0 && p.moving) {
    p.dashT = 0.17; p.dashCd = 1.15;
    burst(p.x, p.y, '#9fd8ff', 12, 90);
  }
  if (p.dashT > 0) speed *= 2.9;
  moveCircle(f, p, mv.x * speed * dt, mv.y * speed * dt);
  revealAround();

  if (mouse.down) swingSword();
  if (mouse.rightDown || keys.has('f')) castFireball();
  if (wasPressed('q')) drinkPotion();
  if (wasPressed('r')) castNova();
  if (wasPressed('e')) interact();

  // Traps.
  const ptx = Math.floor(p.x / TILE), pty = Math.floor(p.y / TILE);
  for (const trap of f.traps) {
    if (!trap.sprung && trap.x === ptx && trap.y === pty) {
      trap.sprung = true;
      say('⚠ Spike trap!');
      hurtPlayer(10 + game.depth * 2);
    }
  }
  // Loot pickup by touch.
  f.loot = f.loot.filter(item => {
    if (Math.hypot(item.x - p.x, item.y - p.y) < 34) { pickup(item); return false; }
    return true;
  });

  // Monsters.
  for (const m of f.monsters) {
    m.flash -= dt;
    m.attackT -= dt;
    const dx = p.x - m.x, dy = p.y - m.y;
    const dist = Math.hypot(dx, dy);
    const sees = dist < (m.boss ? 430 : 330) && lineOfSight(f, m.x, m.y, p.x, p.y);
    if (sees) m.state = 'chase';
    let vx = m.knockX, vy = m.knockY;
    m.knockX *= 0.82; m.knockY *= 0.82;
    if (m.state === 'chase' && dist > 4) {
      const want = m.ranged ? 215 : m.radius + p.radius + 2;
      if (dist > want + 8) { vx += dx / dist * m.speed; vy += dy / dist * m.speed; }
      else if (m.ranged && dist < want - 55) { vx -= dx / dist * m.speed * 0.8; vy -= dy / dist * m.speed * 0.8; }
      if (m.kind === 'bat') {
        vx += Math.sin(game.time * 5 + m.seed * 8) * 65;
        vy += Math.cos(game.time * 4.2 + m.seed * 6) * 65;
      }
      if (dist < m.radius + p.radius + 7 && m.attackT <= 0 && !m.ranged) {
        m.attackT = m.boss ? 0.85 : 1.05;
        hurtPlayer(m.dmg);
        burst(p.x, p.y, '#e23b3b', 8, 110);
      }
      if (m.ranged && sees && m.attackT <= 0 && dist < 360) {
        m.attackT = 1.7;
        game.projectiles.push({
          x: m.x, y: m.y - 8, vx: dx / dist * 300, vy: dy / dist * 300,
          dmg: m.dmg, friendly: false, life: 1.8, radius: 7, color: '#c86fe0',
        });
      }
      if (m.boss && m.attackT <= -2.6 && dist < 420 && dist > 130) {
        // Warden charge.
        m.knockX += dx / dist * 560;
        m.knockY += dy / dist * 560;
        m.attackT = 0.4;
        say('The Warden charges!');
      }
    } else {
      m.wanderT -= dt;
      if (m.wanderT <= 0) {
        m.wanderT = 1.4 + Math.random() * 2;
        m.wanderA = Math.random() * Math.PI * 2;
      }
      vx += Math.cos(m.wanderA || 0) * m.speed * 0.32;
      vy += Math.sin(m.wanderA || 0) * m.speed * 0.32;
    }
    moveCircle(f, m, vx * dt, vy * dt);
  }
  const dead = f.monsters.filter(m => m.dead);
  for (const m of dead) killMonster(m);
  f.monsters = f.monsters.filter(m => !m.dead);

  // Projectiles.
  for (const proj of game.projectiles) {
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    proj.life -= dt;
    if (tileAt(f, proj.x, proj.y) === WALL) {
      proj.life = 0;
      burst(proj.x, proj.y, proj.color, 12, 110);
      continue;
    }
    if (proj.friendly) {
      for (const m of f.monsters) {
        if (Math.hypot(m.x - proj.x, m.y - proj.y) < m.radius + proj.radius) {
          damageMonster(m, proj.dmg, Math.atan2(proj.vy, proj.vx));
          burst(proj.x, proj.y, '#ffb03c', 18, 150);
          proj.life = 0;
          break;
        }
      }
    } else if (Math.hypot(p.x - proj.x, p.y - proj.y) < p.radius + proj.radius) {
      hurtPlayer(proj.dmg);
      proj.life = 0;
    }
    if (Math.random() < 0.65) {
      game.particles.push({
        x: proj.x, y: proj.y, vx: -proj.vx * 0.08, vy: -proj.vy * 0.08 - 24,
        life: 0.3, maxLife: 0.3, color: proj.color, size: 3.2,
      });
    }
  }
  game.projectiles = game.projectiles.filter(pr => pr.life > 0);
  const dead2 = f.monsters.filter(m => m.dead);
  for (const m of dead2) killMonster(m);
  f.monsters = f.monsters.filter(m => !m.dead);
}

function camera() {
  const p = game.player;
  const f = game.floor;
  const maxX = Math.max(0, f.W * TILE - VIEW_W);
  const maxY = Math.max(0, f.H * TILE - VIEW_H);
  let x = Math.min(maxX, Math.max(0, p.x - VIEW_W / 2));
  let y = Math.min(maxY, Math.max(0, p.y - VIEW_H / 2));
  if (game.shake > 0) {
    x += (Math.random() - 0.5) * game.shake;
    y += (Math.random() - 0.5) * game.shake;
  }
  return { x, y };
}

function drawTitle() {
  const grad = ctx.createRadialGradient(640, 330, 60, 640, 360, 720);
  grad.addColorStop(0, '#2c1a44');
  grad.addColorStop(1, '#0b0714');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '64px Georgia';
  ctx.fillText('🔥', 640, 168);
  ctx.font = 'bold 76px Georgia';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('EMBERDEEP DELVE', 640, 262);
  ctx.font = 'italic 23px Georgia';
  ctx.fillStyle = '#cbb8e8';
  ctx.fillText('A torchlit dungeon crawler — every floor deeper, darker, richer.', 640, 306);
  ctx.font = '20px Georgia';
  ctx.fillStyle = '#e8d9b0';
  const lines = [
    'WASD / arrows — move        Mouse — aim',
    'Left click — sword swing      Right click / F — fireball',
    'Shift — dash (briefly untouchable)      Q — drink tonic',
    'R — Scroll of Nova      E — open chest / take the stairs',
    'Loot gear to grow stronger. Every 5th floor, the Ember Warden waits.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 640, 386 + i * 36));
  const pulse = 0.65 + Math.sin(game.time * 3.4) * 0.35;
  ctx.font = 'bold 27px Georgia';
  ctx.fillStyle = `rgba(255,210,110,${pulse})`;
  ctx.fillText('Click or press Enter to descend', 640, 612);
}

function drawDead() {
  ctx.fillStyle = 'rgba(20,4,10,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = 'bold 72px Georgia';
  ctx.fillStyle = '#ff7a6b';
  ctx.fillText('THE DEEP KEEPS YOU', 640, 300);
  ctx.font = '24px Georgia';
  ctx.fillStyle = '#e8d9b0';
  ctx.fillText(`You reached depth ${game.depth}, level ${game.player.level}, slaying ${game.kills} creatures for ${game.player.gold} gold.`, 640, 356);
  ctx.font = 'bold 25px Georgia';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('Press Enter to return to the surface', 640, 430);
}

function draw() {
  if (game.state === 'title' || !game.floor) { drawTitle(); return; }
  const cam = camera();
  ctx.fillStyle = '#0b0714';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawFloor(ctx, game, cam);
  drawLoot(ctx, game, cam);
  const sorted = [...game.floor.monsters].sort((a, b) => a.y - b.y);
  for (const m of sorted) if (m.y <= game.player.y) drawMonster(ctx, m, cam, game.time);
  drawPlayer(ctx, game, cam);
  for (const m of sorted) if (m.y > game.player.y) drawMonster(ctx, m, cam, game.time);
  for (const proj of game.projectiles) {
    const px = proj.x - cam.x, py = proj.y - cam.y;
    const grad = ctx.createRadialGradient(px, py, 1, px, py, 20);
    grad.addColorStop(0, '#fff3cf');
    grad.addColorStop(0.4, proj.color);
    grad.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(px, py, 20, 0, 7); ctx.fill();
  }
  for (const part of game.particles) {
    ctx.globalAlpha = Math.max(0, part.life / part.maxLife);
    ctx.fillStyle = part.color;
    ctx.beginPath(); ctx.arc(part.x - cam.x, part.y - cam.y, part.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawLighting(ctx, game, cam);
  for (const fl of game.floaters) {
    ctx.font = 'bold 16px Georgia';
    ctx.textAlign = 'center';
    ctx.globalAlpha = Math.min(1, fl.life);
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, fl.x - cam.x, fl.y - cam.y);
  }
  ctx.globalAlpha = 1;
  if (game.player.hurtT > 0) {
    ctx.fillStyle = `rgba(190,30,40,${game.player.hurtT * 0.55})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  drawMinimap(ctx, game);
  drawHud(ctx, game);
  if (game.state === 'dead') drawDead();
}

// Screenshot staging: ?shot=1..4 builds a representative scene, frozen mid-action.
function stageShot(n) {
  startRun();
  const p = game.player;
  if (n === 1) {
    // Opening room, monsters closing in, loot on the floor, swing mid-arc.
    enterFloor(1, 424242);
    p.level = 3; p.xp = 42; p.xpNext = 140; p.gold = 87; p.hp = 82;
    p.gear.weapon = { slot: 'weapon', name: 'Emberbrand Blade', dmg: 14, color: '#ff9a3c' };
    p.gear.charm = { slot: 'charm', name: 'Cinder Charm', magic: 6, color: '#ffb03c' };
    const f = game.floor;
    const kinds = ['slime', 'bat', 'skeleton', 'slime', 'bat'];
    kinds.forEach((kind, i) => {
      const m = f.monsters.find(mm => mm.kind === kind) || f.monsters[i];
      if (!m) return;
      const a = -0.7 + i * 0.55;
      m.x = p.x + Math.cos(a) * (120 + i * 26);
      m.y = p.y + Math.sin(a) * (95 + i * 18);
      m.state = 'chase';
      if (i === 0) m.hp = Math.round(m.maxHp * 0.45);
    });
    f.dropLoot(Math.floor(p.x / TILE) + 2, Math.floor(p.y / TILE) + 1, 0.9);
    f.dropLoot(Math.floor(p.x / TILE) - 2, Math.floor(p.y / TILE) + 2, 0.15);
    f.dropLoot(Math.floor(p.x / TILE) + 3, Math.floor(p.y / TILE) - 1, 0.4);
    p.aim = -0.35;
    p.swingT = 0.13;
    mouse.x = VIEW_W / 2 + 220; mouse.y = VIEW_H / 2 - 80;
    say('Depth 1 — the dark is already moving…', 99);
  } else if (n === 2) {
    // Deeper floor, fireball in flight, explored minimap, chest + cultists.
    enterFloor(3, 777001);
    p.level = 6; p.xp = 210; p.xpNext = 340; p.gold = 264; p.hp = 96; p.maxHp = 156;
    p.mana = 38; p.maxMana = 82; p.keys = 2; p.potions = 3; p.scrolls = 2;
    p.gear.weapon = { slot: 'weapon', name: 'Gloamfang Dagger', dmg: 19, color: '#9a7fe0', fast: true };
    p.gear.armor = { slot: 'armor', name: 'Chain of the Deep', armor: 6, color: '#9aa4b0' };
    p.gear.charm = { slot: 'charm', name: 'Moonwell Amulet', magic: 10, color: '#6fd8c8' };
    p.gear.boots = { slot: 'boots', name: 'Softstep Boots', speed: 26, color: '#8a6a4a' };
    const f = game.floor;
    // Pretend half the floor is explored.
    for (const room of f.rooms.slice(0, 7))
      for (let y = room.y; y < room.y + room.h; y++)
        for (let x = room.x; x < room.x + room.w; x++) f.explored[y][x] = true;
    f.monsters.slice(0, 6).forEach((m, i) => {
      const a = -1.1 + i * 0.5;
      m.x = p.x + Math.cos(a) * (150 + (i % 3) * 55);
      m.y = p.y + Math.sin(a) * (110 + (i % 2) * 60);
      m.state = 'chase';
    });
    if (f.chests[0]) { f.chests[0].x = Math.floor(p.x / TILE) + 3; f.chests[0].y = Math.floor(p.y / TILE) + 2; }
    f.dropLoot(Math.floor(p.x / TILE) - 3, Math.floor(p.y / TILE) + 1, 0.9);
    f.dropLoot(Math.floor(p.x / TILE) + 2, Math.floor(p.y / TILE) - 2, 0.2);
    p.aim = -0.5;
    game.projectiles.push({
      x: p.x + 130, y: p.y - 72, vx: 520, vy: -260, dmg: 30,
      friendly: true, life: 1, radius: 8, color: '#ff9a3c',
    });
    burst(p.x + 130, p.y - 72, '#ffb03c', 16, 90);
    mouse.x = VIEW_W / 2 + 260; mouse.y = VIEW_H / 2 - 130;
    say('Depth 3 — Ash Cultists guard the vault chest', 99);
  } else if (n === 3) {
    // Boss floor: the Ember Warden at the stairs.
    enterFloor(5, 515151);
    p.level = 9; p.xp = 480; p.xpNext = 820; p.gold = 612; p.hp = 141; p.maxHp = 198;
    p.mana = 64; p.maxMana = 106; p.keys = 3; p.potions = 4; p.scrolls = 2;
    p.gear.weapon = { slot: 'weapon', name: 'Sunken Warhammer', dmg: 28, color: '#7fb2d8', slow: true };
    p.gear.armor = { slot: 'armor', name: 'Dragonscale Coat', armor: 9, color: '#c8503c' };
    p.gear.charm = { slot: 'charm', name: 'Moonwell Amulet', magic: 10, color: '#6fd8c8' };
    p.gear.boots = { slot: 'boots', name: 'Windrunner Greaves', speed: 48, color: '#6fd87f' };
    const f = game.floor;
    const boss = f.monsters.find(m => m.boss);
    p.x = (f.stairs.x + 0.5) * TILE - 330;
    p.y = (f.stairs.y + 0.5) * TILE + 90;
    if (boss) {
      boss.x = (f.stairs.x + 0.5) * TILE - 150;
      boss.y = (f.stairs.y + 0.5) * TILE - 10;
      boss.hp = Math.round(boss.maxHp * 0.62);
      boss.state = 'chase';
    }
    f.monsters.filter(m => !m.boss).slice(0, 4).forEach((m, i) => {
      m.x = p.x + 90 + i * 70;
      m.y = p.y - 120 + (i % 2) * 190;
      m.state = 'chase';
    });
    for (const room of f.rooms)
      for (let y = room.y; y < room.y + room.h; y++)
        for (let x = room.x; x < room.x + room.w; x++) f.explored[y][x] = true;
    f.dropLoot(Math.floor(p.x / TILE) + 1, Math.floor(p.y / TILE) + 2, 0.15);
    f.dropLoot(Math.floor(p.x / TILE) - 1, Math.floor(p.y / TILE) - 2, 0.45);
    p.aim = -0.28;
    p.swingT = 0.15;
    mouse.x = VIEW_W / 2 + 240; mouse.y = VIEW_H / 2 - 70;
    say('⚠ Depth 5 — The Ember Warden bars the stairs!', 99);
  } else {
    // Title screen.
    game.state = 'title';
    game.time = 1.2;
  }
  revealAround();
  draw();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!SHOT) update(dt);
  draw();
  requestAnimationFrame(frame);
}

if (SHOT) stageShot(Number(SHOT));
requestAnimationFrame(frame);
