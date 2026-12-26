// All drawing: torchlit tiles, creatures, loot, minimap and the HUD.
import { TILE, WALL, LOCKED } from './world.js';

export const VIEW_W = 1280, VIEW_H = 720;

function tileShade(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return (h % 100) / 100;
}

export function drawFloor(ctx, game, cam) {
  const f = game.floor;
  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
  const x1 = Math.min(f.W - 1, x0 + Math.ceil(VIEW_W / TILE) + 2);
  const y1 = Math.min(f.H - 1, y0 + Math.ceil(VIEW_H / TILE) + 2);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!f.explored[ty][tx]) continue;
      const px = tx * TILE - cam.x, py = ty * TILE - cam.y;
      const t = f.grid[ty][tx];
      const s = tileShade(tx, ty, f.depth);
      if (t === WALL) {
        ctx.fillStyle = `rgb(${52 + s * 16},${42 + s * 12},${92 + s * 24})`;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = 'rgba(255,190,120,0.10)';
        ctx.fillRect(px, py, TILE, 5);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(px, py + TILE - 6, TILE, 6);
        ctx.strokeStyle = 'rgba(10,6,20,0.55)';
        ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
        if (s > 0.72) {
          ctx.fillStyle = 'rgba(140,220,170,0.20)';
          ctx.beginPath(); ctx.arc(px + 10 + s * 22, py + 30, 4.5, 0, 7); ctx.fill();
        }
      } else {
        ctx.fillStyle = (tx + ty) % 2
          ? `rgb(${118 + s * 20},${94 + s * 15},${96 + s * 14})`
          : `rgb(${104 + s * 17},${82 + s * 13},${86 + s * 12})`;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = 'rgba(12,8,24,0.4)';
        ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
        if (s > 0.86) {
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.beginPath(); ctx.ellipse(px + 22, py + 24, 11, 5, s * 3, 0, 7); ctx.fill();
        }
      }
      if (t === LOCKED) {
        ctx.fillStyle = '#6a4a26';
        ctx.fillRect(px + 4, py + 2, TILE - 8, TILE - 4);
        ctx.fillStyle = '#c8a03c';
        ctx.fillRect(px + TILE / 2 - 5, py + TILE / 2 - 7, 10, 14);
      }
    }
  }
  // Stairs down.
  const sx = (f.stairs.x + 0.5) * TILE - cam.x, sy = (f.stairs.y + 0.5) * TILE - cam.y;
  if (f.explored[f.stairs.y][f.stairs.x]) {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = `rgb(${30 + i * 16},${24 + i * 12},${48 + i * 18})`;
      ctx.fillRect(sx - 18 + i * 3, sy - 16 + i * 9, 36 - i * 6, 8);
    }
    ctx.fillStyle = '#ffd98a';
    ctx.font = 'bold 15px Georgia';
    ctx.textAlign = 'center';
    ctx.fillText('▼ deeper', sx, sy - 24);
  }
  // Traps, chests, torches.
  for (const trap of f.traps) {
    if (!f.explored[trap.y][trap.x]) continue;
    const px = (trap.x + 0.5) * TILE - cam.x, py = (trap.y + 0.5) * TILE - cam.y;
    ctx.strokeStyle = trap.sprung ? '#7a2a2a' : 'rgba(200,190,170,0.5)';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(px + i * 9 - 4, py + 8);
      ctx.lineTo(px + i * 9, py - (trap.sprung ? 9 : 3));
      ctx.lineTo(px + i * 9 + 4, py + 8);
      ctx.stroke();
    }
  }
  for (const chest of f.chests) {
    if (!f.explored[chest.y][chest.x]) continue;
    const px = (chest.x + 0.5) * TILE - cam.x, py = (chest.y + 0.5) * TILE - cam.y;
    ctx.fillStyle = chest.opened ? '#4a3620' : '#7a5326';
    ctx.fillRect(px - 17, py - 11, 34, 24);
    ctx.fillStyle = chest.opened ? '#5d4429' : '#96682f';
    ctx.fillRect(px - 17, py - 15, 34, 9);
    ctx.fillStyle = chest.locked && !chest.opened ? '#ffd24a' : '#c8a03c';
    ctx.fillRect(px - 4, py - 8, 8, 11);
    if (chest.locked && !chest.opened) {
      ctx.font = '13px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('🔒', px, py - 20);
    }
  }
  for (const torch of f.torches) {
    if (!f.explored[torch.y][torch.x]) continue;
    const px = (torch.x + 0.5) * TILE - cam.x, py = (torch.y + 0.5) * TILE - cam.y;
    ctx.fillStyle = '#5d4429';
    ctx.fillRect(px - 2, py - 2, 4, 12);
    const flick = Math.sin(game.time * 11 + torch.x * 3 + torch.y) * 1.6;
    const grad = ctx.createRadialGradient(px, py - 6, 1, px, py - 6, 15 + flick);
    grad.addColorStop(0, 'rgba(255,230,160,0.95)');
    grad.addColorStop(0.45, 'rgba(255,150,50,0.75)');
    grad.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(px, py - 6, 15 + flick, 0, 7); ctx.fill();
  }
}

export function drawLoot(ctx, game, cam) {
  for (const item of game.floor.loot) {
    const px = item.x - cam.x, py = item.y - cam.y + Math.sin(game.time * 3 + item.bob) * 2.5;
    if (px < -40 || py < -40 || px > VIEW_W + 40 || py > VIEW_H + 40) continue;
    const glow = ctx.createRadialGradient(px, py, 1, px, py, 21);
    const tint = item.type === 'gold' ? '255,210,80' : item.type === 'gear' ? '140,200,255' : '255,150,90';
    glow.addColorStop(0, `rgba(${tint},0.5)`);
    glow.addColorStop(1, `rgba(${tint},0)`);
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(px, py, 21, 0, 7); ctx.fill();
    ctx.font = '19px Georgia';
    ctx.textAlign = 'center';
    const icon = { gold: '🪙', potion: '🧪', key: '🗝️', scroll: '📜', gear: '⚔️' }[item.type] || '✦';
    ctx.fillText(icon, px, py + 7);
    if (item.type === 'gear') {
      ctx.font = 'bold 11px Georgia';
      ctx.fillStyle = '#cfe6ff';
      ctx.fillText(item.name, px, py + 24);
    }
  }
}

export function drawMonster(ctx, m, cam, time) {
  const px = m.x - cam.x, py = m.y - cam.y;
  if (px < -70 || py < -70 || px > VIEW_W + 70 || py > VIEW_H + 70) return;
  const wob = Math.sin(time * 6 + m.seed * 7) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(px, py + m.radius * 0.85, m.radius * 0.9, m.radius * 0.34, 0, 0, 7); ctx.fill();
  ctx.fillStyle = m.flash > 0 ? '#ffffff' : m.color;
  if (m.kind === 'slime') {
    ctx.beginPath();
    ctx.ellipse(px, py + 3, m.radius + wob, m.radius * 0.78 - wob * 0.5, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,220,150,0.85)';
    ctx.beginPath(); ctx.arc(px - 5, py - 2, 3.4, 0, 7); ctx.arc(px + 6, py - 2, 3.4, 0, 7); ctx.fill();
  } else if (m.kind === 'bat') {
    const flap = Math.sin(time * 16 + m.seed * 9) * 9;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - 24, py - 8 - flap); ctx.lineTo(px - 13, py + 4);
    ctx.lineTo(px, py + 9);
    ctx.lineTo(px + 13, py + 4); ctx.lineTo(px + 24, py - 8 - flap);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffdf6b';
    ctx.beginPath(); ctx.arc(px - 4, py - 1, 2.6, 0, 7); ctx.arc(px + 4, py - 1, 2.6, 0, 7); ctx.fill();
  } else {
    // Upright figures: skeleton, cultist, brute, warden.
    const r = m.radius;
    ctx.fillRect(px - r * 0.55, py - r * 0.2 + wob * 0.4, r * 1.1, r * 1.25);
    ctx.beginPath(); ctx.arc(px, py - r * 0.72 + wob * 0.4, r * 0.62, 0, 7); ctx.fill();
    if (m.kind === 'cultist') {
      ctx.fillStyle = m.flash > 0 ? '#fff' : '#6e1f38';
      ctx.beginPath();
      ctx.moveTo(px, py - r * 1.85); ctx.lineTo(px - r * 0.7, py - r * 0.7); ctx.lineTo(px + r * 0.7, py - r * 0.7);
      ctx.closePath(); ctx.fill();
    }
    if (m.kind === 'warden') {
      ctx.fillStyle = '#ffd24a';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(px + i * 13 - 5, py - r * 1.28);
        ctx.lineTo(px + i * 13, py - r * 1.85);
        ctx.lineTo(px + i * 13 + 5, py - r * 1.28);
        ctx.fill();
      }
    }
    ctx.fillStyle = m.kind === 'skeleton' ? '#1a1428' : '#ffe27a';
    ctx.beginPath();
    ctx.arc(px - r * 0.24, py - r * 0.75 + wob * 0.4, 3, 0, 7);
    ctx.arc(px + r * 0.24, py - r * 0.75 + wob * 0.4, 3, 0, 7);
    ctx.fill();
  }
  if (m.hp < m.maxHp) {
    const w = Math.max(34, m.radius * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(px - w / 2, py - m.radius - 17, w, 6);
    ctx.fillStyle = m.boss ? '#ff5a2a' : '#e23b3b';
    ctx.fillRect(px - w / 2 + 1, py - m.radius - 16, (w - 2) * Math.max(0, m.hp / m.maxHp), 4);
  }
  if (m.boss) {
    ctx.font = 'bold 14px Georgia'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffb03c';
    ctx.fillText(m.name, px, py - m.radius - 24);
  }
}

export function drawPlayer(ctx, game, cam) {
  const p = game.player;
  const px = p.x - cam.x, py = p.y - cam.y;
  const bob = p.moving ? Math.abs(Math.sin(game.time * 11)) * 3 : Math.sin(game.time * 2.4) * 1.2;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(px, py + 15, 15, 5.5, 0, 0, 7); ctx.fill();
  // Cloak.
  ctx.fillStyle = p.hurtT > 0 ? '#ff8a7a' : '#2e7f86';
  ctx.beginPath();
  ctx.moveTo(px, py - 20 - bob);
  ctx.quadraticCurveTo(px + 16, py - 6 - bob, px + 13, py + 15);
  ctx.quadraticCurveTo(px, py + 20, px - 13, py + 15);
  ctx.quadraticCurveTo(px - 16, py - 6 - bob, px, py - 20 - bob);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#1f5a61';
  ctx.beginPath(); ctx.arc(px, py - 15 - bob, 11, 0, 7); ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(px + Math.cos(p.aim) * 2.5, py - 13 - bob + Math.sin(p.aim) * 1.5, 7.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#241a30';
  ctx.beginPath();
  ctx.arc(px + Math.cos(p.aim) * 5 - 2.6, py - 14 - bob, 1.5, 0, 7);
  ctx.arc(px + Math.cos(p.aim) * 5 + 2.6, py - 14 - bob, 1.5, 0, 7);
  ctx.fill();
  // Sword arm toward the aim.
  const swing = p.swingT > 0 ? Math.sin((0.22 - p.swingT) / 0.22 * Math.PI) * 1.5 - 0.75 : 0.35;
  const ang = p.aim + swing;
  const hx = px + Math.cos(p.aim) * 10, hy = py - 2 - bob + Math.sin(p.aim) * 6;
  ctx.strokeStyle = '#e8e2d0';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(hx + Math.cos(ang) * 30, hy + Math.sin(ang) * 30);
  ctx.stroke();
  ctx.strokeStyle = '#c8a03c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hx - Math.cos(ang) * 5, hy - Math.sin(ang) * 5);
  ctx.lineTo(hx + Math.cos(ang) * 3, hy + Math.sin(ang) * 3);
  ctx.stroke();
  if (p.swingT > 0) {
    ctx.strokeStyle = 'rgba(255,220,150,0.55)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(px, py - 4, 42, p.aim - 0.95, p.aim + 0.55);
    ctx.stroke();
  }
  // Held torch glow dot.
  const tx = px - Math.cos(p.aim) * 12, ty = py + 2 - bob;
  const grad = ctx.createRadialGradient(tx, ty - 8, 1, tx, ty - 8, 17);
  grad.addColorStop(0, 'rgba(255,235,170,0.95)');
  grad.addColorStop(1, 'rgba(255,120,30,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(tx, ty - 8, 17, 0, 7); ctx.fill();
}

export function drawLighting(ctx, game, cam) {
  const p = game.player;
  const px = p.x - cam.x, py = p.y - cam.y;
  const flicker = Math.sin(game.time * 9.3) * 9 + Math.sin(game.time * 23.7) * 5;
  const radius = 470 + flicker + game.depth * 2;
  const grad = ctx.createRadialGradient(px, py, radius * 0.3, px, py, radius);
  grad.addColorStop(0, 'rgba(6,3,14,0)');
  grad.addColorStop(0.66, 'rgba(6,3,14,0.22)');
  grad.addColorStop(1, 'rgba(4,2,10,0.84)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Warm core.
  const warm = ctx.createRadialGradient(px, py, 8, px, py, radius * 0.75);
  warm.addColorStop(0, 'rgba(255,170,70,0.13)');
  warm.addColorStop(1, 'rgba(255,170,70,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

export function drawMinimap(ctx, game) {
  const f = game.floor;
  const cell = 4.4;
  const w = f.W * cell, h = f.H * cell;
  const ox = VIEW_W - w - 18, oy = 18;
  ctx.fillStyle = 'rgba(10,6,20,0.78)';
  ctx.fillRect(ox - 8, oy - 8, w + 16, h + 34);
  ctx.strokeStyle = '#6a5326';
  ctx.strokeRect(ox - 8.5, oy - 8.5, w + 16, h + 34);
  for (let y = 0; y < f.H; y++) {
    for (let x = 0; x < f.W; x++) {
      if (!f.explored[y][x]) continue;
      ctx.fillStyle = f.grid[y][x] === WALL ? '#3a2c58' : '#8a7a5a';
      ctx.fillRect(ox + x * cell, oy + y * cell, cell - 0.6, cell - 0.6);
    }
  }
  ctx.fillStyle = '#ffd24a';
  ctx.fillRect(ox + f.stairs.x * cell - 1, oy + f.stairs.y * cell - 1, cell + 2, cell + 2);
  for (const m of f.monsters) {
    const mx = Math.floor(m.x / TILE), my = Math.floor(m.y / TILE);
    if (!f.explored[my] || !f.explored[my][mx]) continue;
    ctx.fillStyle = m.boss ? '#ff5a2a' : '#e23b3b';
    ctx.fillRect(ox + mx * cell, oy + my * cell, cell - 0.6, cell - 0.6);
  }
  const p = game.player;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ox + (p.x / TILE) * cell, oy + (p.y / TILE) * cell, 3.4, 0, 7);
  ctx.fill();
  ctx.font = 'bold 13px Georgia';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8d9b0';
  ctx.fillText(`Depth ${game.depth}${f.isBossFloor ? ' · Warden floor' : ''}`, ox - 2, oy + h + 20);
}

function bar(ctx, x, y, w, frac, color, label) {
  ctx.fillStyle = 'rgba(8,5,16,0.8)';
  ctx.fillRect(x - 2, y - 2, w + 4, 19);
  ctx.fillStyle = '#2c213f';
  ctx.fillRect(x, y, w, 15);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), 15);
  ctx.font = 'bold 12px Georgia';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6e0';
  ctx.fillText(label, x + w / 2, y + 12);
}

export function drawHud(ctx, game) {
  const p = game.player;
  bar(ctx, 22, 20, 250, p.hp / p.maxHp, '#c23b4e', `❤ ${Math.ceil(p.hp)} / ${p.maxHp}`);
  bar(ctx, 22, 46, 250, p.mana / p.maxMana, '#3b6fc2', `✦ ${Math.floor(p.mana)} / ${p.maxMana}`);
  bar(ctx, 22, 72, 250, p.xp / p.xpNext, '#7fb23b', `Level ${p.level} · ${p.xp} / ${p.xpNext} xp`);
  ctx.font = 'bold 16px Georgia';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd24a';
  ctx.fillText(`🪙 ${p.gold}`, 24, 122);
  ctx.fillStyle = '#e8d9b0';
  ctx.fillText(`🗝️ ${p.keys}   🧪 ${p.potions} (Q)   📜 ${p.scrolls} (R)`, 104, 122);
  ctx.font = '14px Georgia';
  ctx.fillStyle = 'rgba(232,217,176,0.85)';
  ctx.fillText('WASD move · mouse aim · click swing · right-click fireball · Shift dash · E loot / chest / stairs · Tab pack', 22, VIEW_H - 18);
  if (game.messageT > 0) {
    ctx.font = 'bold 21px Georgia';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const tw = ctx.measureText(game.message).width;
    ctx.fillRect(VIEW_W / 2 - tw / 2 - 16, 96, tw + 32, 34);
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(game.message, VIEW_W / 2, 120);
  }
  drawInventory(ctx, game);
}

export function drawInventory(ctx, game) {
  const p = game.player;
  const slots = [
    ['Weapon', p.gear.weapon], ['Armor', p.gear.armor],
    ['Charm', p.gear.charm], ['Boots', p.gear.boots],
  ];
  const w = 252, rowH = 34;
  const x = 18, y = VIEW_H - 64 - slots.length * rowH;
  ctx.fillStyle = 'rgba(10,6,20,0.72)';
  ctx.fillRect(x, y - 30, w, slots.length * rowH + 40);
  ctx.strokeStyle = '#6a5326';
  ctx.strokeRect(x + 0.5, y - 29.5, w - 1, slots.length * rowH + 39);
  ctx.font = 'bold 14px Georgia';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8d9b0';
  ctx.fillText('🎒 Pack & gear', x + 12, y - 10);
  slots.forEach(([label, item], i) => {
    const sy = y + i * rowH;
    ctx.fillStyle = 'rgba(255,240,200,0.07)';
    ctx.fillRect(x + 8, sy, w - 16, rowH - 5);
    ctx.font = '12px Georgia';
    ctx.fillStyle = '#b8a888';
    ctx.fillText(label.toUpperCase(), x + 14, sy + 13);
    ctx.font = 'bold 13.5px Georgia';
    ctx.fillStyle = item ? item.color : '#6a6078';
    const stat = item
      ? (item.dmg ? ` · ${item.dmg} dmg` : item.armor ? ` · ${item.armor} armor` : item.magic ? ` · +${item.magic} magic` : ` · +${item.speed} speed`)
      : '';
    ctx.fillText(item ? item.name + stat : '— empty —', x + 14, sy + 27);
  });
}
