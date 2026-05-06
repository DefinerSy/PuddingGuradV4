import { useCallback, useEffect, useRef, useState } from "react";
import { ENEMIES, PUDDINGS, type EnemyKind, type PuddingKind } from "./gameData";
import VueCodexHost from "./components/VueCodexHost";

const WIDTH = 960;
const HEIGHT = 540;
const GROUND_Y = 438;
const GRAVITY = 820;
const SHOT_GRAVITY = 620;
const KING = { x: 74, y: 350, width: 132, height: 94, maxHp: 120 };
const CANNON = { x: 152, y: 312 };

interface Projectile {
  id: number;
  kind: PuddingKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  power: number;
}

interface Tower {
  id: number;
  kind: PuddingKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  timer: number;
  shield: number;
}

interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  radius: number;
  attackTimer: number;
}

interface TowerBullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  targetId: number;
}

interface EnemyShot {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
}

interface SlowZone {
  id: number;
  x: number;
  y: number;
  radius: number;
  ttl: number;
}

interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  ttl: number;
}

interface GameModel {
  gold: number;
  kingHp: number;
  wave: number;
  score: number;
  selected: PuddingKind;
  time: number;
  spawnTimer: number;
  projectiles: Projectile[];
  towers: Tower[];
  enemies: Enemy[];
  towerBullets: TowerBullet[];
  enemyShots: EnemyShot[];
  slowZones: SlowZone[];
  floatingTexts: FloatingText[];
  nextId: number;
  isGameOver: boolean;
}

interface ChargeState {
  active: boolean;
  startedAt: number;
}

interface GameSnapshot {
  gold: number;
  kingHp: number;
  wave: number;
  score: number;
  selected: PuddingKind;
  isCharging: boolean;
  chargeRatio: number;
  isGameOver: boolean;
  towerCount: number;
  enemyCount: number;
}

const towerTimers: Record<PuddingKind, number> = {
  caramel: 1.35,
  cream: 3,
  chocolate: 4,
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const distance = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

const createGame = (): GameModel => ({
  gold: 88,
  kingHp: KING.maxHp,
  wave: 1,
  score: 0,
  selected: "caramel",
  time: 0,
  spawnTimer: 1.2,
  projectiles: [],
  towers: [],
  enemies: [],
  towerBullets: [],
  enemyShots: [],
  slowZones: [],
  floatingTexts: [],
  nextId: 1,
  isGameOver: false,
});

const addText = (game: GameModel, x: number, y: number, text: string, color = "#fff3d7") => {
  game.floatingTexts.push({
    id: game.nextId++,
    x,
    y,
    text,
    color,
    ttl: 1.15,
  });
};

const makeSnapshot = (game: GameModel, charge: ChargeState): GameSnapshot => ({
  gold: Math.floor(game.gold),
  kingHp: Math.max(0, Math.ceil(game.kingHp)),
  wave: game.wave,
  score: game.score,
  selected: game.selected,
  isCharging: charge.active,
  chargeRatio: getChargeRatio(charge),
  isGameOver: game.isGameOver,
  towerCount: game.towers.length,
  enemyCount: game.enemies.length,
});

const getChargeRatio = (charge: ChargeState) => {
  if (!charge.active) {
    return 0;
  }

  return clamp((performance.now() - charge.startedAt) / 1350, 0, 1);
};

const spawnEnemy = (game: GameModel) => {
  const eliteChance = Math.min(0.12 + game.wave * 0.025, 0.34);
  const rangedChance = 0.24;
  const roll = Math.random();
  const kind: EnemyKind = roll < eliteChance ? "elite" : roll < eliteChance + rangedChance ? "ranged" : "normal";
  const template = ENEMIES[kind];
  const hpScale = 1 + (game.wave - 1) * 0.12;
  const hp = Math.round(template.hp * hpScale);

  game.enemies.push({
    id: game.nextId++,
    kind,
    x: WIDTH + 42,
    y: GROUND_Y - 30,
    hp,
    maxHp: hp,
    speed: template.speed + game.wave * 1.5,
    damage: kind === "elite" ? 26 : kind === "ranged" ? 14 : 16,
    radius: kind === "elite" ? 30 : 24,
    attackTimer: 0.6 + Math.random() * 1.5,
  });
};

const damageEnemy = (game: GameModel, enemy: Enemy, amount: number) => {
  enemy.hp -= amount;
  addText(game, enemy.x, enemy.y - 26, `-${Math.round(amount)}`, "#ffef9f");
};

const damageKing = (game: GameModel, amount: number, x = KING.x + KING.width / 2, y = KING.y) => {
  game.kingHp -= amount;
  addText(game, x, y, `国王 -${Math.round(amount)}`, "#ff8fab");

  if (game.kingHp <= 0) {
    game.kingHp = 0;
    game.isGameOver = true;
    addText(game, KING.x + 60, KING.y - 32, "国王布丁被幽灵吃掉了", "#ff5d73");
  }
};

const damageTower = (game: GameModel, tower: Tower, amount: number) => {
  if (tower.shield > 0) {
    tower.shield -= 1;
    addText(game, tower.x, tower.y - 40, "护盾抵挡", "#8de9ff");
    return;
  }

  tower.hp -= amount;
  addText(game, tower.x, tower.y - 34, `-${Math.round(amount)}`, "#ff8fab");
};

const addTower = (game: GameModel, projectile: Projectile) => {
  const x = clamp(projectile.x, KING.x + KING.width + 42, WIDTH - 70);
  const kind = projectile.kind;
  const hp = kind === "chocolate" ? 86 : 62;

  game.towers.push({
    id: game.nextId++,
    kind,
    x,
    y: GROUND_Y - 23,
    hp,
    maxHp: hp,
    timer: 0.45,
    shield: kind === "chocolate" ? 1 : 0,
  });
  addText(game, x, GROUND_Y - 60, `${PUDDINGS[kind].shortName}落地!`, PUDDINGS[kind].color);
};

const applyProjectileSkill = (game: GameModel, projectile: Projectile, hitEnemy: Enemy) => {
  if (projectile.kind === "caramel") {
    const radius = 108;
    const damage = 42 + projectile.power * 24;
    game.enemies.forEach((enemy) => {
      if (distance(projectile.x, projectile.y, enemy.x, enemy.y) <= radius + enemy.radius) {
        damageEnemy(game, enemy, damage);
        enemy.x += 38 + projectile.power * 58;
      }
    });
    addText(game, projectile.x, projectile.y - 18, "焦糖震荡!", "#ffd166");
    return;
  }

  if (projectile.kind === "cream") {
    const radius = 112;
    const damage = 16 + projectile.power * 11;
    game.enemies.forEach((enemy) => {
      if (distance(projectile.x, projectile.y, enemy.x, enemy.y) <= radius + enemy.radius) {
        damageEnemy(game, enemy, damage);
      }
    });
    game.gold += 14;
    addText(game, projectile.x, projectile.y - 18, "+14 金币", "#ffe6a7");
    return;
  }

  game.slowZones.push({
    id: game.nextId++,
    x: hitEnemy.x,
    y: GROUND_Y - 8,
    radius: 128,
    ttl: 5.4,
  });
  game.enemies.forEach((enemy) => {
    if (distance(hitEnemy.x, GROUND_Y - 8, enemy.x, enemy.y) <= 128 + enemy.radius) {
      damageEnemy(game, enemy, 10);
    }
  });
  addText(game, hitEnemy.x, GROUND_Y - 46, "巧克力泥潭!", "#c08457");
};

const getEnemySlowFactor = (game: GameModel, enemy: Enemy) => {
  const inSlowZone = game.slowZones.some((zone) => distance(zone.x, zone.y, enemy.x, enemy.y) <= zone.radius);
  return inSlowZone ? 0.42 : 1;
};

const findNearestTower = (game: GameModel, x: number, maxDistance: number) => {
  let target: Tower | undefined;
  let best = maxDistance;

  game.towers.forEach((tower) => {
    const current = Math.abs(tower.x - x);
    if (current < best) {
      target = tower;
      best = current;
    }
  });

  return target;
};

const spitAtTarget = (game: GameModel, enemy: Enemy) => {
  const towerTarget = findNearestTower(game, enemy.x, 360);
  const targetX = towerTarget?.x ?? KING.x + KING.width * 0.62;
  const targetY = towerTarget?.y ?? KING.y + 18;
  const flight = clamp(Math.abs(enemy.x - targetX) / 245, 0.85, 1.45);
  const vx = (targetX - enemy.x) / flight;
  const vy = (targetY - enemy.y - 0.5 * SHOT_GRAVITY * flight * flight) / flight;

  game.enemyShots.push({
    id: game.nextId++,
    x: enemy.x - 8,
    y: enemy.y - 16,
    vx,
    vy,
    damage: enemy.damage,
  });
};

const updateGame = (game: GameModel, charge: ChargeState, dt: number) => {
  if (game.isGameOver) {
    game.floatingTexts.forEach((text) => {
      text.ttl -= dt;
      text.y -= 18 * dt;
    });
    game.floatingTexts = game.floatingTexts.filter((text) => text.ttl > 0);
    return;
  }

  game.time += dt;
  game.wave = Math.floor(game.time / 24) + 1;
  game.spawnTimer -= dt;

  if (game.spawnTimer <= 0) {
    spawnEnemy(game);
    game.spawnTimer = Math.max(0.75, 2.2 - game.wave * 0.11) + Math.random() * 0.75;
  }

  game.projectiles.forEach((projectile) => {
    projectile.vy += GRAVITY * dt;
    projectile.x += projectile.vx * dt;
    projectile.y += projectile.vy * dt;
  });

  const remainingProjectiles: Projectile[] = [];
  game.projectiles.forEach((projectile) => {
    const hitEnemy = game.enemies.find(
      (enemy) => distance(projectile.x, projectile.y, enemy.x, enemy.y) <= projectile.radius + enemy.radius,
    );

    if (hitEnemy) {
      applyProjectileSkill(game, projectile, hitEnemy);
      return;
    }

    if (projectile.y >= GROUND_Y - 16 && projectile.vy > 0) {
      if (projectile.x > KING.x + KING.width + 26 && projectile.x < WIDTH - 36) {
        addTower(game, projectile);
      } else {
        addText(game, projectile.x, GROUND_Y - 44, "这里放不下布丁", "#ffc2d1");
      }
      return;
    }

    if (projectile.x < WIDTH + 120 && projectile.y < HEIGHT + 120) {
      remainingProjectiles.push(projectile);
    }
  });
  game.projectiles = remainingProjectiles;

  game.slowZones.forEach((zone) => {
    zone.ttl -= dt;
  });
  game.slowZones = game.slowZones.filter((zone) => zone.ttl > 0);

  game.towers.forEach((tower) => {
    tower.timer -= dt;

    if (tower.kind === "caramel" && tower.timer <= 0) {
      const target = game.enemies
        .filter((enemy) => distance(tower.x, tower.y, enemy.x, enemy.y) <= 285)
        .sort((a, b) => a.x - b.x)[0];

      if (target) {
        const dx = target.x - tower.x;
        const dy = target.y - tower.y;
        const length = Math.max(1, Math.hypot(dx, dy));
        game.towerBullets.push({
          id: game.nextId++,
          x: tower.x,
          y: tower.y - 18,
          vx: (dx / length) * 430,
          vy: (dy / length) * 430,
          damage: 18,
          targetId: target.id,
        });
        tower.timer = towerTimers.caramel;
      } else {
        tower.timer = 0.18;
      }
    }

    if (tower.kind === "cream" && tower.timer <= 0) {
      game.gold += 12;
      addText(game, tower.x, tower.y - 34, "+12 金币", "#ffe6a7");
      tower.timer = towerTimers.cream;
    }

    if (tower.kind === "chocolate" && tower.timer <= 0) {
      if (tower.shield < 3) {
        tower.shield += 1;
        addText(game, tower.x, tower.y - 38, `护盾 ${tower.shield}/3`, "#8de9ff");
      }
      tower.timer = towerTimers.chocolate;
    }
  });

  game.towerBullets.forEach((bullet) => {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
  });

  const remainingBullets: TowerBullet[] = [];
  game.towerBullets.forEach((bullet) => {
    const target = game.enemies.find((enemy) => enemy.id === bullet.targetId);

    if (!target) {
      return;
    }

    if (distance(bullet.x, bullet.y, target.x, target.y) <= target.radius + 8) {
      damageEnemy(game, target, bullet.damage);
      return;
    }

    if (bullet.x > -30 && bullet.x < WIDTH + 30 && bullet.y > -30 && bullet.y < HEIGHT + 30) {
      remainingBullets.push(bullet);
    }
  });
  game.towerBullets = remainingBullets;

  game.enemies.forEach((enemy) => {
    enemy.attackTimer -= dt;

    if (enemy.kind === "ranged" && enemy.x < WIDTH - 135 && enemy.attackTimer <= 0) {
      spitAtTarget(game, enemy);
      enemy.attackTimer = 2.75;
    }

    if (enemy.kind !== "ranged") {
      const towerTarget = findNearestTower(game, enemy.x, 30);
      if (towerTarget && enemy.attackTimer <= 0) {
        damageTower(game, towerTarget, enemy.damage);
        enemy.attackTimer = enemy.kind === "elite" ? 0.9 : 1.15;
      }
    }

    enemy.x -= enemy.speed * getEnemySlowFactor(game, enemy) * dt;
  });

  const enemiesAfterCombat: Enemy[] = [];
  game.enemies.forEach((enemy) => {
    if (enemy.hp <= 0) {
      const gold = enemy.kind === "elite" ? 18 : enemy.kind === "ranged" ? 10 : 8;
      game.gold += gold;
      game.score += enemy.kind === "elite" ? 60 : enemy.kind === "ranged" ? 35 : 25;
      addText(game, enemy.x, enemy.y - 30, `击退 +${gold}`, "#b8f7d4");
      return;
    }

    if (enemy.x - enemy.radius <= KING.x + KING.width - 4) {
      damageKing(game, enemy.damage, KING.x + KING.width - 8, enemy.y - 20);
      return;
    }

    enemiesAfterCombat.push(enemy);
  });
  game.enemies = enemiesAfterCombat;

  game.enemyShots.forEach((shot) => {
    shot.vy += SHOT_GRAVITY * dt;
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
  });

  const remainingShots: EnemyShot[] = [];
  game.enemyShots.forEach((shot) => {
    const tower = game.towers.find((candidate) => distance(shot.x, shot.y, candidate.x, candidate.y - 12) <= 24);
    if (tower) {
      damageTower(game, tower, shot.damage);
      return;
    }

    const hitKing =
      shot.x >= KING.x + 12 &&
      shot.x <= KING.x + KING.width - 8 &&
      shot.y >= KING.y + 4 &&
      shot.y <= KING.y + KING.height;
    if (hitKing) {
      damageKing(game, shot.damage, shot.x, shot.y - 18);
      return;
    }

    if (shot.x > -60 && shot.x < WIDTH + 80 && shot.y < HEIGHT + 80) {
      remainingShots.push(shot);
    }
  });
  game.enemyShots = remainingShots;

  game.towers = game.towers.filter((tower) => {
    if (tower.hp > 0) {
      return true;
    }

    addText(game, tower.x, tower.y - 28, "布丁被吃掉了", "#ff8fab");
    return false;
  });

  game.floatingTexts.forEach((text) => {
    text.ttl -= dt;
    text.y -= 24 * dt;
  });
  game.floatingTexts = game.floatingTexts.filter((text) => text.ttl > 0);

  if (charge.active) {
    getChargeRatio(charge);
  }
};

const firePudding = (game: GameModel, ratio: number) => {
  if (game.isGameOver) {
    return;
  }

  const selected = PUDDINGS[game.selected];
  if (game.gold < selected.cost) {
    addText(game, CANNON.x + 16, CANNON.y - 58, "金币不足", "#ff8fab");
    return;
  }

  const power = clamp(ratio, 0.18, 1);
  game.gold -= selected.cost;
  game.projectiles.push({
    id: game.nextId++,
    kind: game.selected,
    x: CANNON.x + 38,
    y: CANNON.y - 16,
    vx: 300 + power * 470,
    vy: -255 - power * 430,
    radius: 16,
    power,
  });
  addText(game, CANNON.x + 38, CANNON.y - 48, `${selected.shortName}发射!`, selected.color);
};

const drawBackground = (ctx: CanvasRenderingContext2D) => {
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, "#160d2f");
  sky.addColorStop(0.5, "#2d1748");
  sky.addColorStop(1, "#120a1d");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = "rgba(255, 220, 140, 0.86)";
  ctx.beginPath();
  ctx.arc(800, 88, 42, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(22, 13, 47, 0.9)";
  ctx.beginPath();
  ctx.arc(782, 76, 41, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  [88, 256, 402, 622, 884].forEach((x, index) => {
    ctx.beginPath();
    ctx.arc(x, 58 + (index % 3) * 38, 1.6 + (index % 2), 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = "#21102f";
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(120, 318);
  ctx.lineTo(230, GROUND_Y);
  ctx.lineTo(0, GROUND_Y);
  ctx.fill();

  ctx.fillStyle = "#2f1642";
  ctx.beginPath();
  ctx.moveTo(190, GROUND_Y);
  ctx.lineTo(360, 282);
  ctx.lineTo(560, GROUND_Y);
  ctx.fill();

  ctx.fillStyle = "#3b2149";
  ctx.fillRect(0, GROUND_Y, WIDTH, HEIGHT - GROUND_Y);

  const ground = ctx.createLinearGradient(0, GROUND_Y, 0, HEIGHT);
  ground.addColorStop(0, "#6f3a32");
  ground.addColorStop(1, "#2f1a26");
  ctx.fillStyle = ground;
  ctx.fillRect(0, GROUND_Y, WIDTH, HEIGHT - GROUND_Y);

  ctx.strokeStyle = "rgba(255, 182, 90, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(KING.x + KING.width + 24, GROUND_Y + 2);
  ctx.lineTo(WIDTH - 34, GROUND_Y + 2);
  ctx.stroke();

  ctx.fillStyle = "#ff8f3d";
  drawPumpkin(ctx, 540, GROUND_Y - 6, 30);
  drawPumpkin(ctx, 880, GROUND_Y - 7, 24);
};

const drawPumpkin = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number) => {
  ctx.save();
  ctx.fillStyle = "#e66b2e";
  ctx.beginPath();
  ctx.ellipse(x - size * 0.25, y, size * 0.32, size * 0.42, 0, 0, Math.PI * 2);
  ctx.ellipse(x + size * 0.25, y, size * 0.32, size * 0.42, 0, 0, Math.PI * 2);
  ctx.ellipse(x, y, size * 0.38, size * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1b1028";
  ctx.beginPath();
  ctx.moveTo(x - 10, y - 4);
  ctx.lineTo(x - 2, y - 4);
  ctx.lineTo(x - 6, y + 3);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 10, y - 4);
  ctx.lineTo(x + 2, y - 4);
  ctx.lineTo(x + 6, y + 3);
  ctx.fill();
  ctx.restore();
};

const drawPuddingBlob = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
  accent: string,
) => {
  ctx.save();
  const gradient = ctx.createLinearGradient(x, y - height, x, y + height);
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.18, color);
  gradient.addColorStop(1, accent);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.ellipse(x, y, width / 2, height / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.beginPath();
  ctx.ellipse(x - width * 0.14, y - height * 0.18, width * 0.12, height * 0.08, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

const drawKing = (ctx: CanvasRenderingContext2D, hp: number) => {
  drawPuddingBlob(ctx, KING.x + KING.width / 2, KING.y + 50, 118, 88, "#ffd166", "#c7802f");
  ctx.fillStyle = "#f8c34a";
  ctx.beginPath();
  ctx.moveTo(KING.x + 35, KING.y + 2);
  ctx.lineTo(KING.x + 52, KING.y + 30);
  ctx.lineTo(KING.x + 69, KING.y + 2);
  ctx.lineTo(KING.x + 86, KING.y + 30);
  ctx.lineTo(KING.x + 104, KING.y + 2);
  ctx.lineTo(KING.x + 110, KING.y + 38);
  ctx.lineTo(KING.x + 30, KING.y + 38);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#40230e";
  ctx.beginPath();
  ctx.arc(KING.x + 58, KING.y + 50, 5, 0, Math.PI * 2);
  ctx.arc(KING.x + 91, KING.y + 50, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#40230e";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(KING.x + 75, KING.y + 67, 18, 0.15, Math.PI - 0.15);
  ctx.stroke();

  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillRect(KING.x + 6, KING.y - 20, KING.width - 12, 11);
  ctx.fillStyle = hp > 40 ? "#8df7a4" : "#ff6b6b";
  ctx.fillRect(KING.x + 6, KING.y - 20, (KING.width - 12) * (hp / KING.maxHp), 11);
};

const drawPlayer = (ctx: CanvasRenderingContext2D, selected: PuddingKind) => {
  ctx.save();
  ctx.fillStyle = "#ffe6a7";
  ctx.beginPath();
  ctx.arc(CANNON.x - 28, CANNON.y + 8, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3f263f";
  ctx.fillRect(CANNON.x - 43, CANNON.y + 28, 30, 48);
  ctx.fillStyle = "#ffc2d1";
  ctx.beginPath();
  ctx.arc(CANNON.x - 35, CANNON.y + 4, 3, 0, Math.PI * 2);
  ctx.arc(CANNON.x - 22, CANNON.y + 4, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(CANNON.x, CANNON.y);
  ctx.rotate(-0.2);
  ctx.fillStyle = "#55405f";
  ctx.fillRect(0, -18, 86, 32);
  ctx.fillStyle = PUDDINGS[selected].color;
  ctx.beginPath();
  ctx.arc(14, -2, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2c183a";
  ctx.fillRect(72, -12, 28, 20);
  ctx.restore();
};

const drawTrajectory = (ctx: CanvasRenderingContext2D, charge: ChargeState) => {
  if (!charge.active) {
    return;
  }

  const power = clamp(getChargeRatio(charge), 0.18, 1);
  let x = CANNON.x + 38;
  let y = CANNON.y - 16;
  let vx = 300 + power * 470;
  let vy = -255 - power * 430;

  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.68)";
  for (let i = 0; i < 26; i += 1) {
    x += vx * 0.07;
    vy += GRAVITY * 0.07;
    y += vy * 0.07;
    if (y > GROUND_Y + 12 || x > WIDTH) {
      break;
    }
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, 5 - i * 0.12), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};

const drawEnemy = (ctx: CanvasRenderingContext2D, enemy: Enemy, slowed: boolean) => {
  ctx.save();
  const info = ENEMIES[enemy.kind];
  ctx.fillStyle = slowed ? "#8de9ff" : info.color;
  ctx.beginPath();
  ctx.arc(enemy.x, enemy.y - 8, enemy.radius, Math.PI, 0);
  ctx.lineTo(enemy.x + enemy.radius, enemy.y + 18);
  for (let i = 0; i < 3; i += 1) {
    ctx.quadraticCurveTo(
      enemy.x + enemy.radius - i * enemy.radius * 0.65,
      enemy.y + 30,
      enemy.x + enemy.radius - (i + 0.5) * enemy.radius * 0.65,
      enemy.y + 18,
    );
  }
  ctx.lineTo(enemy.x - enemy.radius, enemy.y + 18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#251634";
  ctx.beginPath();
  ctx.arc(enemy.x - 8, enemy.y - 9, 3.5, 0, Math.PI * 2);
  ctx.arc(enemy.x + 8, enemy.y - 9, 3.5, 0, Math.PI * 2);
  ctx.fill();
  if (enemy.kind === "elite") {
    ctx.strokeStyle = "#ff8fab";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(enemy.x - 12, enemy.y - 24);
    ctx.lineTo(enemy.x - 24, enemy.y - 38);
    ctx.moveTo(enemy.x + 12, enemy.y - 24);
    ctx.lineTo(enemy.x + 24, enemy.y - 38);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.fillRect(enemy.x - 24, enemy.y - enemy.radius - 18, 48, 6);
  ctx.fillStyle = "#ff6b6b";
  ctx.fillRect(enemy.x - 24, enemy.y - enemy.radius - 18, 48 * (enemy.hp / enemy.maxHp), 6);
  ctx.restore();
};

const drawTower = (ctx: CanvasRenderingContext2D, tower: Tower) => {
  const info = PUDDINGS[tower.kind];
  drawPuddingBlob(ctx, tower.x, tower.y, 48, 42, info.color, info.accent);
  ctx.fillStyle = "#251634";
  ctx.beginPath();
  ctx.arc(tower.x - 9, tower.y - 4, 3, 0, Math.PI * 2);
  ctx.arc(tower.x + 9, tower.y - 4, 3, 0, Math.PI * 2);
  ctx.fill();

  if (tower.kind === "caramel") {
    ctx.strokeStyle = "rgba(255, 209, 102, 0.2)";
    ctx.beginPath();
    ctx.arc(tower.x, tower.y, 285, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (tower.shield > 0) {
    ctx.strokeStyle = "rgba(141, 233, 255, 0.72)";
    ctx.lineWidth = 2 + tower.shield;
    ctx.beginPath();
    ctx.arc(tower.x, tower.y, 30 + tower.shield * 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillRect(tower.x - 24, tower.y + 25, 48, 5);
  ctx.fillStyle = "#8df7a4";
  ctx.fillRect(tower.x - 24, tower.y + 25, 48 * (tower.hp / tower.maxHp), 5);
};

const drawGame = (canvas: HTMLCanvasElement, game: GameModel, charge: ChargeState) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return;
  }

  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  drawBackground(ctx);

  game.slowZones.forEach((zone) => {
    ctx.fillStyle = `rgba(96, 55, 42, ${0.22 + zone.ttl * 0.03})`;
    ctx.beginPath();
    ctx.ellipse(zone.x, zone.y + 8, zone.radius, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(192, 132, 87, 0.7)";
    ctx.stroke();
  });

  drawKing(ctx, game.kingHp);
  drawPlayer(ctx, game.selected);
  drawTrajectory(ctx, charge);

  game.towers.forEach((tower) => drawTower(ctx, tower));

  game.projectiles.forEach((projectile) => {
    const info = PUDDINGS[projectile.kind];
    drawPuddingBlob(ctx, projectile.x, projectile.y, projectile.radius * 2, projectile.radius * 1.7, info.color, info.accent);
  });

  game.towerBullets.forEach((bullet) => {
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, 6, 0, Math.PI * 2);
    ctx.fill();
  });

  game.enemyShots.forEach((shot) => {
    ctx.fillStyle = "#b8f7d4";
    ctx.beginPath();
    ctx.ellipse(shot.x, shot.y, 9, 6, 0.2, 0, Math.PI * 2);
    ctx.fill();
  });

  game.enemies.forEach((enemy) => drawEnemy(ctx, enemy, getEnemySlowFactor(game, enemy) < 1));

  game.floatingTexts.forEach((text) => {
    ctx.globalAlpha = clamp(text.ttl, 0, 1);
    ctx.fillStyle = text.color;
    ctx.font = "700 17px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(text.text, text.x, text.y);
    ctx.globalAlpha = 1;
  });

  if (game.isGameOver) {
    ctx.fillStyle = "rgba(13, 7, 24, 0.72)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = "#fff3d7";
    ctx.font = "800 42px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("万圣幽灵吃掉了国王布丁", WIDTH / 2, HEIGHT / 2 - 20);
    ctx.font = "600 20px sans-serif";
    ctx.fillText("点击右侧重新开始，再守护一次甜点王国", WIDTH / 2, HEIGHT / 2 + 24);
  }
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<GameModel>(createGame());
  const chargeRef = useRef<ChargeState>({ active: false, startedAt: 0 });
  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => makeSnapshot(gameRef.current, chargeRef.current));

  useEffect(() => {
    let animationFrame = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.034, (now - last) / 1000);
      last = now;
      updateGame(gameRef.current, chargeRef.current, dt);

      if (canvasRef.current) {
        drawGame(canvasRef.current, gameRef.current, chargeRef.current);
      }

      setSnapshot(makeSnapshot(gameRef.current, chargeRef.current));
      animationFrame = requestAnimationFrame(tick);
    };

    animationFrame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationFrame);
  }, []);

  const selectPudding = useCallback((kind: PuddingKind) => {
    gameRef.current.selected = kind;
    setSnapshot(makeSnapshot(gameRef.current, chargeRef.current));
  }, []);

  const beginCharge = useCallback((event: React.PointerEvent<HTMLElement>) => {
    event.preventDefault();
    const game = gameRef.current;
    const selected = PUDDINGS[game.selected];

    if (game.isGameOver) {
      return;
    }

    if (game.gold < selected.cost) {
      addText(game, CANNON.x + 12, CANNON.y - 56, "金币不足，等奶油布丁产钱", "#ff8fab");
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    chargeRef.current.active = true;
    chargeRef.current.startedAt = performance.now();
  }, []);

  const finishCharge = useCallback((event: React.PointerEvent<HTMLElement>) => {
    event.preventDefault();
    if (!chargeRef.current.active) {
      return;
    }

    const ratio = getChargeRatio(chargeRef.current);
    chargeRef.current.active = false;
    firePudding(gameRef.current, ratio);

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  const cancelCharge = useCallback(() => {
    chargeRef.current.active = false;
  }, []);

  const restart = useCallback(() => {
    gameRef.current = createGame();
    chargeRef.current = { active: false, startedAt: 0 };
    setSnapshot(makeSnapshot(gameRef.current, chargeRef.current));
  }, []);

  const selected = PUDDINGS[snapshot.selected];
  const selectedIsAffordable = snapshot.gold >= selected.cost;

  return (
    <div className="app">
      <header className="hero">
        <div>
          <p className="eyebrow">Halloween Pudding Defense</p>
          <h1>布丁守卫战</h1>
          <p className="tagline">幽灵们万圣节讨不到糖，决定来吃国王布丁。装填布丁炮台，守住甜点王国!</p>
        </div>
        <div className="hero-badge">React 主游戏 + Vue 图鉴</div>
      </header>

      <main className="layout">
        <section className="arena-card">
          <div className="canvas-frame">
            <canvas
              ref={canvasRef}
              className="battlefield"
              width={WIDTH}
              height={HEIGHT}
              onPointerDown={beginCharge}
              onPointerUp={finishCharge}
              onPointerCancel={cancelCharge}
              onPointerLeave={cancelCharge}
              aria-label="布丁守卫战战场"
            />
          </div>
          <div className="quick-tip">
            <strong>玩法:</strong> 先选择布丁，按住战场或发射按钮蓄力，松开后抛射。砸中幽灵触发子弹技能，落在国王右侧地面会部署为防御布丁。
          </div>
        </section>

        <aside className="control-card">
          <section className="stats-grid" aria-label="游戏状态">
            <div>
              <span>金币</span>
              <strong>{snapshot.gold}</strong>
            </div>
            <div>
              <span>国王生命</span>
              <strong>
                {snapshot.kingHp}/{KING.maxHp}
              </strong>
            </div>
            <div>
              <span>波次</span>
              <strong>{snapshot.wave}</strong>
            </div>
            <div>
              <span>得分</span>
              <strong>{snapshot.score}</strong>
            </div>
          </section>

          <section className="loadout">
            <div className="section-title">
              <h2>布丁炮台</h2>
              <span>{snapshot.towerCount} 个地面布丁</span>
            </div>
            <div className="pudding-cards">
              {Object.values(PUDDINGS).map((pudding) => (
                <button
                  key={pudding.kind}
                  type="button"
                  className={`pudding-card ${snapshot.selected === pudding.kind ? "selected" : ""}`}
                  onClick={() => selectPudding(pudding.kind)}
                  style={{ "--pudding-color": pudding.color, "--pudding-accent": pudding.accent } as React.CSSProperties}
                >
                  <span className="pudding-orb" />
                  <span>
                    <strong>{pudding.name}</strong>
                    <small>{pudding.cost} 金币</small>
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="fire-panel">
            <div className="selected-line">
              <span>当前装填</span>
              <strong>{selected.name}</strong>
            </div>
            <div className="charge-meter" aria-label="蓄力条">
              <span style={{ width: `${snapshot.chargeRatio * 100}%` }} />
            </div>
            <button
              type="button"
              className="fire-button"
              disabled={!selectedIsAffordable || snapshot.isGameOver}
              onPointerDown={beginCharge}
              onPointerUp={finishCharge}
              onPointerCancel={cancelCharge}
              onPointerLeave={cancelCharge}
            >
              {snapshot.isCharging ? "松开发射!" : selectedIsAffordable ? "按住蓄力发射" : "金币不足"}
            </button>
            <p>
              长按越久，布丁飞得越远、弧线越高。焦糖适合清怪，奶油适合补经济，巧克力适合拖慢精英幽灵。
            </p>
            <button type="button" className="restart-button" onClick={restart}>
              {snapshot.isGameOver ? "重新开始" : "重置本局"}
            </button>
          </section>

          <VueCodexHost />
        </aside>
      </main>
    </div>
  );
}
