import { useCallback, useEffect, useRef, useState } from "react";
import {
  ENEMIES,
  PUDDINGS,
  getFusionRecipe,
  type EnemyKind,
  type PuddingKind,
} from "./gameData";
import VueCodexHost from "./components/VueCodexHost";

const WIDTH = 1024;
const HEIGHT = 600;
const NUM_LANES = 2;
const LANE_HEIGHT = 200;
const LANE_TOP = 100;
const GRAVITY = 820;
const SHOT_GRAVITY = 620;
const KING_X = 60;
const KING_WIDTH = 100;
const KING_HEIGHT = 80;
const KING_MAX_HP = 120;
const MAX_FUSION_LEVEL = 3;
const FUSION_DISTANCE = 58;
const LANE_Y = (lane: number) => LANE_TOP + lane * LANE_HEIGHT + LANE_HEIGHT / 2;
const LANE_GROUND = (lane: number) => LANE_TOP + lane * LANE_HEIGHT + LANE_HEIGHT - 30;
const CANNON_X = KING_X + KING_WIDTH + 30;

interface Projectile {
  id: number;
  kind: PuddingKind;
  lane: number;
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
  ingredients: PuddingKind[];
  lane: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  attackTimer: number;
  economyTimer: number;
  shieldTimer: number;
  shield: number;
}

interface Enemy {
  id: number;
  kind: EnemyKind;
  lane: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  speed: number;
  damage: number;
  radius: number;
  attackTimer: number;
}

interface TowerBullet {
  id: number;
  lane: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  targetId: number;
  splashRadius: number;
  slowSeconds: number;
  knockback: number;
  goldOnHit: number;
  shieldBreak: number;
}

interface EnemyShot {
  id: number;
  lane: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
}

interface SlowZone {
  id: number;
  lane: number;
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
  maxWave: number;
  score: number;
  selected: PuddingKind;
  puddingCooldowns: Record<PuddingKind, number>;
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
  nextBossWave: number;
  isGameOver: boolean;
  speed: number;
  paused: boolean;
}

interface GameSnapshot {
  gold: number;
  kingHp: number;
  wave: number;
  maxWave: number;
  score: number;
  selected: PuddingKind;
  isGameOver: boolean;
  towerCount: number;
  enemyCount: number;
  cooldowns: Record<PuddingKind, number>;
  speed: number;
  paused: boolean;
}

interface IngredientCounts {
  caramel: number;
  cream: number;
  chocolate: number;
}

interface TowerStats {
  maxHp: number;
  blockRadius: number;
  attackRange: number;
  attackCooldown: number;
  bulletDamage: number;
  splashRadius: number;
  slowSeconds: number;
  knockback: number;
  goldOnHit: number;
  goldInterval: number;
  goldAmount: number;
  shieldInterval: number;
  shieldCap: number;
  auraSlowRadius: number;
  auraSlowFactor: number;
  antiAir: boolean;
  shieldBreak: number;
  demolitionGuard: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const distance = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

const createPuddingCooldowns = (): Record<PuddingKind, number> => ({
  caramel: 0,
  cream: 0,
  chocolate: 0,
});

const countIngredients = (ingredients: PuddingKind[]): IngredientCounts =>
  ingredients.reduce<IngredientCounts>(
    (counts, kind) => ({
      ...counts,
      [kind]: counts[kind] + 1,
    }),
    { caramel: 0, cream: 0, chocolate: 0 },
  );

const getTowerStats = (ingredients: PuddingKind[]): TowerStats => {
  const counts = countIngredients(ingredients);
  const level = ingredients.length;

  if (level === 1) {
    if (ingredients[0] === "caramel") {
      return {
        maxHp: 62,
        blockRadius: 28,
        attackRange: 285,
        attackCooldown: 1.35,
        bulletDamage: 18,
        splashRadius: 0,
        slowSeconds: 0,
        knockback: 0,
        goldOnHit: 0,
        goldInterval: 0,
        goldAmount: 0,
        shieldInterval: 0,
        shieldCap: 0,
        auraSlowRadius: 0,
        auraSlowFactor: 1,
        antiAir: false,
        shieldBreak: 1,
        demolitionGuard: 0,
      };
    }

    if (ingredients[0] === "cream") {
      return {
        maxHp: 62,
        blockRadius: 28,
        attackRange: 0,
        attackCooldown: 0,
        bulletDamage: 0,
        splashRadius: 0,
        slowSeconds: 0,
        knockback: 0,
        goldOnHit: 0,
        goldInterval: 3,
        goldAmount: 12,
        shieldInterval: 0,
        shieldCap: 0,
        auraSlowRadius: 0,
        auraSlowFactor: 1,
        antiAir: false,
        shieldBreak: 1,
        demolitionGuard: 0,
      };
    }

    return {
      maxHp: 86,
      blockRadius: 34,
      attackRange: 0,
      attackCooldown: 0,
      bulletDamage: 0,
      splashRadius: 0,
      slowSeconds: 0,
      knockback: 0,
      goldOnHit: 0,
      goldInterval: 0,
      goldAmount: 0,
      shieldInterval: 4,
      shieldCap: 3,
      auraSlowRadius: 0,
      auraSlowFactor: 1,
      antiAir: false,
      shieldBreak: 1,
      demolitionGuard: 0.16,
    };
  }

  const hasCaramel = counts.caramel > 0;
  const hasCream = counts.cream > 0;
  const hasChocolate = counts.chocolate > 0;
  const hasAirRecipe = hasCaramel && hasCream;
  const hasBreakerRecipe = hasCaramel && hasChocolate;

  return {
    maxHp:
      54 +
      level * 18 +
      counts.caramel * 8 +
      counts.cream * 4 +
      counts.chocolate * 34 +
      (counts.chocolate === level ? 25 : 0),
    blockRadius: 28 + level * 7 + counts.chocolate * 6,
    attackRange: hasCaramel ? 260 + counts.caramel * 40 + level * 15 : 0,
    attackCooldown: hasCaramel ? clamp(1.52 - counts.caramel * 0.25 - counts.cream * 0.1, 0.68, 1.5) : 0,
    bulletDamage: hasCaramel ? 12 + counts.caramel * 12 + counts.chocolate * 5 + level * 3 : 0,
    splashRadius: counts.caramel >= 2 ? 46 + level * 18 : hasCaramel && hasChocolate ? 36 + level * 12 : 0,
    slowSeconds: hasCaramel && hasChocolate ? 1.8 + counts.chocolate * 0.8 : 0,
    knockback: counts.caramel >= 2 ? 18 + counts.caramel * 12 : 0,
    goldOnHit: hasCaramel && hasCream ? 2 + counts.cream * 3 : 0,
    goldInterval: hasCream ? clamp(3.15 - counts.cream * 0.48 - level * 0.12, 1.35, 3.2) : 0,
    goldAmount: hasCream ? 7 + counts.cream * 6 + level * 2 : 0,
    shieldInterval: hasChocolate ? clamp(4.05 - counts.chocolate * 0.55 - level * 0.12, 1.8, 4.05) : 0,
    shieldCap: hasChocolate ? 2 + counts.chocolate + Math.floor(level / 2) : 0,
    auraSlowRadius: counts.chocolate >= 2 && !hasCaramel ? 96 + level * 20 : 0,
    auraSlowFactor: counts.chocolate >= 2 && !hasCaramel ? clamp(0.72 - level * 0.05, 0.55, 0.72) : 1,
    antiAir: hasAirRecipe || counts.caramel >= 3,
    shieldBreak: hasBreakerRecipe ? 1.85 + counts.chocolate * 0.35 + (level === 3 ? 0.25 : 0) : 1,
    demolitionGuard: hasChocolate ? clamp(0.08 + counts.chocolate * 0.12 + (counts.chocolate === level ? 0.12 : 0), 0, 0.48) : 0,
  };
};

const getTowerRecipe = (tower: Tower) => getFusionRecipe(tower.ingredients);

const getTowerLabel = (tower: Tower) => getTowerRecipe(tower)?.shortName ?? PUDDINGS[tower.ingredients[0]].shortName;

const getTowerColors = (tower: Tower) => {
  const recipe = getTowerRecipe(tower);
  return {
    color: recipe?.color ?? PUDDINGS[tower.ingredients[0]].color,
    accent: recipe?.accent ?? PUDDINGS[tower.ingredients[0]].accent,
  };
};

const createGame = (): GameModel => ({
  gold: 88,
  kingHp: KING_MAX_HP,
  wave: 1,
  maxWave: 20,
  score: 0,
  selected: "caramel",
  puddingCooldowns: createPuddingCooldowns(),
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
  nextBossWave: 5,
  isGameOver: false,
  speed: 1,
  paused: false,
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

const makeSnapshot = (game: GameModel): GameSnapshot => ({
  gold: Math.floor(game.gold),
  kingHp: Math.max(0, Math.ceil(game.kingHp)),
  wave: game.wave,
  maxWave: game.maxWave,
  score: game.score,
  selected: game.selected,
  isGameOver: game.isGameOver,
  towerCount: game.towers.length,
  enemyCount: game.enemies.length,
  cooldowns: { ...game.puddingCooldowns },
  speed: game.speed,
  paused: game.paused,
});

const getEnemyDamage = (kind: EnemyKind) => {
  if (kind === "boss") return 48;
  if (kind === "demolisher") return 24;
  if (kind === "armored") return 30;
  if (kind === "elite") return 26;
  if (kind === "witch") return 20;
  return kind === "ranged" ? 14 : 16;
};

const getEnemyRadius = (kind: EnemyKind) => {
  if (kind === "boss") return 40;
  if (kind === "demolisher") return 30;
  if (kind === "armored") return 28;
  if (kind === "flying") return 18;
  return kind === "elite" ? 26 : 20;
};

const getEnemyAttackCooldown = (kind: EnemyKind) => {
  if (kind === "boss") return 0.78;
  if (kind === "demolisher") return 0.95;
  if (kind === "elite") return 0.9;
  if (kind === "witch") return 1.85;
  return kind === "ranged" ? 1.45 : 1.15;
};

const getEnemyReward = (kind: EnemyKind) => {
  if (kind === "boss") return { gold: 80, score: 260 };
  if (kind === "demolisher") return { gold: 32, score: 110 };
  if (kind === "flying") return { gold: 14, score: 48 };
  if (kind === "armored") return { gold: 24, score: 80 };
  if (kind === "witch") return { gold: 18, score: 65 };
  if (kind === "elite") return { gold: 18, score: 60 };
  return kind === "ranged" ? { gold: 10, score: 35 } : { gold: 8, score: 25 };
};

const getEnemyShield = (kind: EnemyKind, hpScale: number) => {
  if (kind === "demolisher") return Math.round(95 * hpScale);
  if (kind === "boss") return Math.round(140 * hpScale);
  return 0;
};

const getEnemyTowerDamage = (enemy: Enemy) => {
  if (enemy.kind === "demolisher") return enemy.damage + 34;
  if (enemy.kind === "boss") return enemy.damage + 16;
  return enemy.damage;
};

const isFlyingEnemy = (enemy: Enemy) => enemy.kind === "flying";

const pushEnemy = (game: GameModel, kind: EnemyKind, hpScale: number, lane: number) => {
  const template = ENEMIES[kind];
  const hp = Math.round(template.hp * hpScale);
  const shield = getEnemyShield(kind, hpScale);
  const groundY = LANE_GROUND(lane);

  game.enemies.push({
    id: game.nextId++,
    kind,
    lane,
    x: WIDTH + (kind === "boss" ? 70 : 36),
    y: kind === "flying" ? groundY - 80 - Math.random() * 30 : groundY - (kind === "boss" ? 35 : 22),
    hp,
    maxHp: hp,
    shield,
    maxShield: shield,
    speed: template.speed + (kind === "boss" ? game.wave * 0.7 : game.wave * 1.5),
    damage: getEnemyDamage(kind),
    radius: getEnemyRadius(kind),
    attackTimer: kind === "boss" ? 1.2 : 0.6 + Math.random() * 1.5,
  });
};

const spawnBoss = (game: GameModel) => {
  const bossScale = 1 + Math.max(0, game.wave - 5) * 0.16;
  const lane = Math.floor(Math.random() * NUM_LANES);
  pushEnemy(game, "boss", bossScale, lane);
  addText(game, WIDTH / 2, LANE_Y(lane) - 40, "南瓜幽灵王出现!", "#ff9f1c");
};

const spawnEnemy = (game: GameModel) => {
  const eliteChance = Math.min(0.12 + game.wave * 0.025, 0.34);
  const armoredChance = game.wave >= 4 ? Math.min(0.08 + game.wave * 0.012, 0.22) : 0;
  const witchChance = game.wave >= 6 ? Math.min(0.05 + game.wave * 0.01, 0.18) : 0;
  const demolisherChance = game.wave >= 8 ? Math.min(0.04 + game.wave * 0.012, 0.2) : 0;
  const flyingChance = game.wave >= 7 ? Math.min(0.06 + game.wave * 0.01, 0.19) : 0;
  const rangedChance = 0.2;
  const roll = Math.random();
  let cursor = eliteChance;
  let kind: EnemyKind = roll < cursor ? "elite" : "normal";

  if (kind === "normal") { cursor += armoredChance; kind = roll < cursor ? "armored" : "normal"; }
  if (kind === "normal") { cursor += witchChance; kind = roll < cursor ? "witch" : "normal"; }
  if (kind === "normal") { cursor += demolisherChance; kind = roll < cursor ? "demolisher" : "normal"; }
  if (kind === "normal") { cursor += flyingChance; kind = roll < cursor ? "flying" : "normal"; }
  if (kind === "normal") { cursor += rangedChance; kind = roll < cursor ? "ranged" : "normal"; }

  const lane = Math.floor(Math.random() * NUM_LANES);
  const hpScale = 1 + (game.wave - 1) * 0.12;
  pushEnemy(game, kind, hpScale, lane);
};

const damageEnemy = (game: GameModel, enemy: Enemy, amount: number, shieldBreak = 1) => {
  let remainingDamage = amount;
  if (enemy.shield > 0) {
    const shieldDamage = Math.min(enemy.shield, remainingDamage * shieldBreak);
    enemy.shield -= shieldDamage;
    remainingDamage -= shieldDamage / shieldBreak;
    addText(game, enemy.x, enemy.y - 36, `${shieldBreak > 1 ? "破盾" : "盾"} -${Math.round(shieldDamage)}`, "#8de9ff");
  }
  if (remainingDamage <= 0) return;
  enemy.hp -= remainingDamage;
  addText(game, enemy.x, enemy.y - 22, `-${Math.round(remainingDamage)}`, "#ffef9f");
};

const damageKing = (game: GameModel, amount: number, x: number, y: number) => {
  game.kingHp -= amount;
  addText(game, x, y, `国王 -${Math.round(amount)}`, "#ff8fab");
  if (game.kingHp <= 0) {
    game.kingHp = 0;
    game.isGameOver = true;
    addText(game, WIDTH / 2, HEIGHT / 2, "国王布丁被幽灵吃掉了", "#ff5d73");
  }
};

const damageTower = (game: GameModel, tower: Tower, amount: number) => {
  if (tower.shield > 0) {
    tower.shield -= 1;
    addText(game, tower.x, tower.y - 34, "护盾抵挡", "#8de9ff");
    return;
  }
  tower.hp -= amount;
  addText(game, tower.x, tower.y - 28, `-${Math.round(amount)}`, "#ff8fab");
};

const createTower = (game: GameModel, x: number, lane: number, kind: PuddingKind) => {
  const ingredients = [kind];
  const stats = getTowerStats(ingredients);
  const groundY = LANE_GROUND(lane);
  game.towers.push({
    id: game.nextId++,
    kind,
    ingredients,
    lane,
    x,
    y: groundY - 18,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    attackTimer: 0.45,
    economyTimer: stats.goldInterval || 0.45,
    shieldTimer: stats.shieldInterval || 0.45,
    shield: kind === "chocolate" ? 1 : 0,
  });
  addText(game, x, groundY - 50, `${PUDDINGS[kind].shortName}落地!`, PUDDINGS[kind].color);
};

const fuseTower = (game: GameModel, tower: Tower, kind: PuddingKind) => {
  const oldMaxHp = tower.maxHp;
  tower.ingredients = [...tower.ingredients, kind];
  const stats = getTowerStats(tower.ingredients);
  const recipe = getTowerRecipe(tower);
  tower.maxHp = stats.maxHp;
  tower.hp = Math.min(stats.maxHp, tower.hp + Math.max(30, stats.maxHp - oldMaxHp + 18));
  tower.attackTimer = Math.min(tower.attackTimer, 0.35);
  tower.economyTimer = Math.min(tower.economyTimer || stats.goldInterval || 0.35, 0.55);
  tower.shieldTimer = Math.min(tower.shieldTimer || stats.shieldInterval || 0.35, 0.55);
  tower.shield = Math.min(stats.shieldCap, tower.shield + (kind === "chocolate" ? 1 : 0));

  if (kind === "cream") {
    const bonus = 6 + countIngredients(tower.ingredients).cream * 4;
    game.gold += bonus;
    addText(game, tower.x, tower.y - 60, `合成返还 +${bonus}`, "#ffe6a7");
  }
  addText(game, tower.x, tower.y - 44, `${recipe?.shortName ?? "布丁塔"}合成!`, recipe?.color ?? PUDDINGS[kind].color);
};

const addTower = (game: GameModel, projectile: Projectile) => {
  const x = clamp(projectile.x, KING_X + KING_WIDTH + 42, WIDTH - 60);
  const kind = projectile.kind;
  const lane = projectile.lane;
  const fusableTower = game.towers
    .filter((tower) => tower.lane === lane && tower.ingredients.length < MAX_FUSION_LEVEL)
    .filter((tower) => Math.abs(tower.x - x) <= FUSION_DISTANCE)
    .sort((left, right) => Math.abs(left.x - x) - Math.abs(right.x - x))[0];

  if (fusableTower) {
    fuseTower(game, fusableTower, kind);
    return;
  }

  const fullTower = game.towers.find(
    (tower) => tower.lane === lane && tower.ingredients.length >= MAX_FUSION_LEVEL && Math.abs(tower.x - x) <= FUSION_DISTANCE,
  );
  if (fullTower) {
    addText(game, fullTower.x, fullTower.y - 44, "已经三合成满级!", "#ffc2d1");
    return;
  }
  createTower(game, x, lane, kind);
};

const applyProjectileSkill = (game: GameModel, projectile: Projectile, hitEnemy: Enemy) => {
  if (projectile.kind === "caramel") {
    const radius = 90;
    const damage = 42 + projectile.power * 24;
    game.enemies.forEach((enemy) => {
      if (enemy.lane === projectile.lane && distance(projectile.x, projectile.y, enemy.x, enemy.y) <= radius + enemy.radius) {
        damageEnemy(game, enemy, damage, 1.15);
        enemy.x += 30 + projectile.power * 48;
      }
    });
    addText(game, projectile.x, projectile.y - 14, "焦糖震荡!", "#ffd166");
    return;
  }

  if (projectile.kind === "cream") {
    const radius = 90;
    const damage = 16 + projectile.power * 11;
    game.enemies.forEach((enemy) => {
      if (enemy.lane === projectile.lane && distance(projectile.x, projectile.y, enemy.x, enemy.y) <= radius + enemy.radius) {
        damageEnemy(game, enemy, damage);
      }
    });
    game.gold += 14;
    addText(game, projectile.x, projectile.y - 14, "+14 金币", "#ffe6a7");
    return;
  }

  game.slowZones.push({
    id: game.nextId++,
    lane: projectile.lane,
    x: hitEnemy.x,
    y: LANE_GROUND(projectile.lane) - 8,
    radius: 100,
    ttl: 5.4,
  });
  game.enemies.forEach((enemy) => {
    if (enemy.lane === projectile.lane && distance(hitEnemy.x, LANE_GROUND(projectile.lane) - 8, enemy.x, enemy.y) <= 100 + enemy.radius) {
      damageEnemy(game, enemy, 10, 1.5);
    }
  });
  addText(game, hitEnemy.x, LANE_GROUND(projectile.lane) - 38, "巧克力泥潭!", "#c08457");
};

const getEnemySlowFactor = (game: GameModel, enemy: Enemy) => {
  const inSlowZone = game.slowZones.some((zone) => zone.lane === enemy.lane && distance(zone.x, zone.y, enemy.x, enemy.y) <= zone.radius);
  const towerAuraFactor = game.towers.reduce((factor, tower) => {
    if (tower.lane !== enemy.lane) return factor;
    const stats = getTowerStats(tower.ingredients);
    if (stats.auraSlowRadius > 0 && distance(tower.x, tower.y, enemy.x, enemy.y) <= stats.auraSlowRadius) {
      return Math.min(factor, stats.auraSlowFactor);
    }
    return factor;
  }, 1);
  return Math.min(inSlowZone ? 0.42 : 1, towerAuraFactor);
};

const findBlockingTower = (game: GameModel, enemy: Enemy) => {
  let target: Tower | undefined;
  let bestX = -Infinity;
  game.towers.forEach((tower) => {
    if (tower.lane !== enemy.lane) return;
    const stats = getTowerStats(tower.ingredients);
    const contactDistance = stats.blockRadius + enemy.radius;
    if (!isFlyingEnemy(enemy) && enemy.x >= tower.x && enemy.x - tower.x <= contactDistance + 3 && tower.x > bestX) {
      target = tower;
      bestX = tower.x;
    }
  });
  return target;
};

const findNearestTower = (game: GameModel, lane: number, x: number, maxDistance: number) => {
  let target: Tower | undefined;
  let best = maxDistance;
  game.towers.forEach((tower) => {
    if (tower.lane !== lane) return;
    const current = Math.abs(tower.x - x);
    if (current < best) { target = tower; best = current; }
  });
  return target;
};

const spitAtTarget = (game: GameModel, enemy: Enemy) => {
  const towerTarget = findNearestTower(game, enemy.lane, enemy.x, 360);
  const targetX = towerTarget?.x ?? KING_X + KING_WIDTH * 0.62;
  const targetY = towerTarget?.y ?? LANE_Y(enemy.lane);
  const flight = clamp(Math.abs(enemy.x - targetX) / 245, 0.85, 1.45);
  const vx = (targetX - enemy.x) / flight;
  const vy = (targetY - enemy.y - 0.5 * SHOT_GRAVITY * flight * flight) / flight;

  game.enemyShots.push({
    id: game.nextId++,
    lane: enemy.lane,
    x: enemy.x - 8,
    y: enemy.y - 12,
    vx,
    vy,
    damage: enemy.damage,
  });
};

const firePudding = (game: GameModel, lane: number) => {
  if (game.isGameOver || game.paused) return;

  const selected = PUDDINGS[game.selected];
  if (game.gold < selected.cost) {
    addText(game, CANNON_X + 60, LANE_Y(lane) - 20, "金币不足", "#ff8fab");
    return;
  }
  if (game.puddingCooldowns[game.selected] > 0) {
    addText(game, CANNON_X + 60, LANE_Y(lane) - 20, `${selected.shortName}冷却中`, "#ffc2d1");
    return;
  }

  game.gold -= selected.cost;
  game.puddingCooldowns[game.selected] = selected.cannonCooldown;

  const groundY = LANE_GROUND(lane);
  const startX = CANNON_X;
  const startY = LANE_Y(lane) - 10;
  const targetX = WIDTH * 0.55 + Math.random() * 60;
  const flightTime = 0.85;
  const vx = (targetX - startX) / flightTime;
  const vy = -280;

  game.projectiles.push({
    id: game.nextId++,
    kind: game.selected,
    lane,
    x: startX,
    y: startY,
    vx,
    vy,
    radius: 14,
    power: 0.7,
  });
  addText(game, startX + 30, startY - 20, `${selected.shortName}发射!`, selected.color);
};

const updateGame = (game: GameModel, dt: number) => {
  if (game.isGameOver) {
    game.floatingTexts.forEach((text) => { text.ttl -= dt; text.y -= 18 * dt; });
    game.floatingTexts = game.floatingTexts.filter((text) => text.ttl > 0);
    return;
  }
  if (game.paused) return;

  const effectiveDt = dt * game.speed;
  game.time += effectiveDt;
  game.wave = Math.min(game.maxWave, Math.floor(game.time / 24) + 1);
  game.spawnTimer -= effectiveDt;
  (Object.keys(game.puddingCooldowns) as PuddingKind[]).forEach((kind) => {
    game.puddingCooldowns[kind] = Math.max(0, game.puddingCooldowns[kind] - effectiveDt);
  });

  if (game.wave >= game.nextBossWave && !game.enemies.some((enemy) => enemy.kind === "boss")) {
    spawnBoss(game);
    game.nextBossWave += 5;
  }

  if (game.spawnTimer <= 0) {
    spawnEnemy(game);
    game.spawnTimer = Math.max(0.75, 2.2 - game.wave * 0.11) + Math.random() * 0.75;
  }

  game.projectiles.forEach((projectile) => {
    projectile.vy += GRAVITY * effectiveDt;
    projectile.x += projectile.vx * effectiveDt;
    projectile.y += projectile.vy * effectiveDt;
  });

  const remainingProjectiles: Projectile[] = [];
  game.projectiles.forEach((projectile) => {
    const groundY = LANE_GROUND(projectile.lane);
    const hitEnemy = game.enemies.find(
      (enemy) => enemy.lane === projectile.lane && distance(projectile.x, projectile.y, enemy.x, enemy.y) <= projectile.radius + enemy.radius,
    );
    if (hitEnemy) { applyProjectileSkill(game, projectile, hitEnemy); return; }
    if (projectile.y >= groundY - 12 && projectile.vy > 0) {
      if (projectile.x > KING_X + KING_WIDTH + 26 && projectile.x < WIDTH - 30) {
        addTower(game, projectile);
      } else {
        addText(game, projectile.x, groundY - 38, "这里放不下布丁", "#ffc2d1");
      }
      return;
    }
    if (projectile.x < WIDTH + 100 && projectile.y < HEIGHT + 100) {
      remainingProjectiles.push(projectile);
    }
  });
  game.projectiles = remainingProjectiles;

  game.slowZones.forEach((zone) => { zone.ttl -= effectiveDt; });
  game.slowZones = game.slowZones.filter((zone) => zone.ttl > 0);

  game.towers.forEach((tower) => {
    const stats = getTowerStats(tower.ingredients);
    tower.attackTimer -= effectiveDt;
    tower.economyTimer -= effectiveDt;
    tower.shieldTimer -= effectiveDt;

    if (stats.attackCooldown > 0 && tower.attackTimer <= 0) {
      const target = game.enemies
        .filter((enemy) => enemy.lane === tower.lane && (!isFlyingEnemy(enemy) || stats.antiAir) && distance(tower.x, tower.y, enemy.x, enemy.y) <= stats.attackRange)
        .sort((a, b) => a.x - b.x)[0];
      if (target) {
        const dx = target.x - tower.x;
        const dy = target.y - tower.y;
        const length = Math.max(1, Math.hypot(dx, dy));
        game.towerBullets.push({
          id: game.nextId++,
          lane: tower.lane,
          x: tower.x,
          y: tower.y - 14,
          vx: (dx / length) * 430,
          vy: (dy / length) * 430,
          damage: stats.bulletDamage,
          targetId: target.id,
          splashRadius: stats.splashRadius,
          slowSeconds: stats.slowSeconds,
          knockback: stats.knockback,
          goldOnHit: stats.goldOnHit,
          shieldBreak: stats.shieldBreak,
        });
        tower.attackTimer = stats.attackCooldown;
      } else {
        tower.attackTimer = 0.18;
      }
    }

    if (stats.goldInterval > 0 && tower.economyTimer <= 0) {
      game.gold += stats.goldAmount;
      addText(game, tower.x, tower.y - 28, `+${stats.goldAmount} 金币`, "#ffe6a7");
      if (countIngredients(tower.ingredients).chocolate > 0) tower.hp = Math.min(tower.maxHp, tower.hp + 5);
      tower.economyTimer = stats.goldInterval;
    }

    if (stats.shieldInterval > 0 && tower.shieldTimer <= 0) {
      if (tower.shield < stats.shieldCap) {
        tower.shield += 1;
        addText(game, tower.x, tower.y - 32, `护盾 ${tower.shield}/${stats.shieldCap}`, "#8de9ff");
      }
      tower.shieldTimer = stats.shieldInterval;
    }
  });

  game.towerBullets.forEach((bullet) => {
    bullet.x += bullet.vx * effectiveDt;
    bullet.y += bullet.vy * effectiveDt;
  });

  const remainingBullets: TowerBullet[] = [];
  game.towerBullets.forEach((bullet) => {
    const target = game.enemies.find((enemy) => enemy.id === bullet.targetId);
    if (!target) return;
    if (distance(bullet.x, bullet.y, target.x, target.y) <= target.radius + 8) {
      damageEnemy(game, target, bullet.damage, bullet.shieldBreak);
      if (bullet.splashRadius > 0) {
        game.enemies.forEach((enemy) => {
          if (enemy.lane === bullet.lane && enemy.id !== target.id && distance(target.x, target.y, enemy.x, enemy.y) <= bullet.splashRadius + enemy.radius) {
            damageEnemy(game, enemy, bullet.damage * 0.45, Math.max(1, bullet.shieldBreak * 0.72));
          }
        });
      }
      if (bullet.slowSeconds > 0) {
        game.slowZones.push({ id: game.nextId++, lane: bullet.lane, x: target.x, y: LANE_GROUND(bullet.lane) - 8, radius: 72 + bullet.slowSeconds * 10, ttl: bullet.slowSeconds });
      }
      if (bullet.knockback > 0) target.x += bullet.knockback;
      if (bullet.goldOnHit > 0) { game.gold += bullet.goldOnHit; addText(game, target.x, target.y - 38, `+${bullet.goldOnHit}`, "#ffe6a7"); }
      return;
    }
    if (bullet.x > -30 && bullet.x < WIDTH + 30 && bullet.y > -30 && bullet.y < HEIGHT + 30) {
      remainingBullets.push(bullet);
    }
  });
  game.towerBullets = remainingBullets;

  game.enemies.forEach((enemy) => {
    enemy.attackTimer -= effectiveDt;
    const blockingTower = findBlockingTower(game, enemy);
    if (blockingTower) {
      const stats = getTowerStats(blockingTower.ingredients);
      enemy.x = blockingTower.x + stats.blockRadius + enemy.radius;
      if (enemy.attackTimer <= 0) {
        damageTower(game, blockingTower, getEnemyTowerDamage(enemy) * (1 - stats.demolitionGuard));
        if (enemy.kind === "demolisher") {
          blockingTower.shield = Math.max(0, blockingTower.shield - 1);
          addText(game, blockingTower.x, blockingTower.y - 48, stats.demolitionGuard > 0 ? "壁垒抗拆!" : "拆迁重锤!", stats.demolitionGuard > 0 ? "#8de9ff" : "#f4a261");
        }
        enemy.attackTimer = getEnemyAttackCooldown(enemy.kind);
      }
      return;
    }

    if ((enemy.kind === "ranged" || enemy.kind === "witch") && enemy.x < WIDTH - 135 && enemy.attackTimer <= 0) {
      spitAtTarget(game, enemy);
      enemy.attackTimer = enemy.kind === "witch" ? 1.95 : 2.75;
    }

    enemy.x -= enemy.speed * getEnemySlowFactor(game, enemy) * effectiveDt;
    if (isFlyingEnemy(enemy)) {
      enemy.y += Math.sin(game.time * 3 + enemy.id) * 8 * effectiveDt;
    }
  });

  const enemiesAfterCombat: Enemy[] = [];
  game.enemies.forEach((enemy) => {
    if (enemy.hp <= 0) {
      const reward = getEnemyReward(enemy.kind);
      game.gold += reward.gold;
      game.score += reward.score;
      addText(game, enemy.x, enemy.y - 24, `击退 +${reward.gold}`, "#b8f7d4");
      return;
    }
    if (enemy.x - enemy.radius <= KING_X + KING_WIDTH - 4) {
      damageKing(game, enemy.damage, KING_X + KING_WIDTH - 8, enemy.y - 16);
      return;
    }
    enemiesAfterCombat.push(enemy);
  });
  game.enemies = enemiesAfterCombat;

  game.enemyShots.forEach((shot) => {
    shot.vy += SHOT_GRAVITY * effectiveDt;
    shot.x += shot.vx * effectiveDt;
    shot.y += shot.vy * effectiveDt;
  });

  const remainingShots: EnemyShot[] = [];
  game.enemyShots.forEach((shot) => {
    const tower = game.towers.find((candidate) => candidate.lane === shot.lane && distance(shot.x, shot.y, candidate.x, candidate.y - 10) <= 22);
    if (tower) { damageTower(game, tower, shot.damage); return; }
    const kingY = LANE_Y(shot.lane);
    const hitKing = shot.x >= KING_X + 10 && shot.x <= KING_X + KING_WIDTH - 8 && Math.abs(shot.y - kingY) < 50;
    if (hitKing) { damageKing(game, shot.damage, shot.x, shot.y - 14); return; }
    if (shot.x > -60 && shot.x < WIDTH + 80 && shot.y < HEIGHT + 80) remainingShots.push(shot);
  });
  game.enemyShots = remainingShots;

  game.towers = game.towers.filter((tower) => {
    if (tower.hp > 0) return true;
    addText(game, tower.x, tower.y - 22, "布丁被吃掉了", "#ff8fab");
    return false;
  });

  game.floatingTexts.forEach((text) => { text.ttl -= effectiveDt; text.y -= 20 * effectiveDt; });
  game.floatingTexts = game.floatingTexts.filter((text) => text.ttl > 0);
};

// ==================== DRAWING ====================

const drawBackground = (ctx: CanvasRenderingContext2D) => {
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, "#1a0f2e");
  sky.addColorStop(0.3, "#2d1748");
  sky.addColorStop(1, "#120a1d");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = "rgba(255, 220, 140, 0.78)";
  ctx.beginPath();
  ctx.arc(WIDTH - 80, 50, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(26, 15, 46, 0.88)";
  ctx.beginPath();
  ctx.arc(WIDTH - 92, 42, 27, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
  [88, 200, 370, 560, 730, 900].forEach((x, index) => {
    ctx.beginPath();
    ctx.arc(x, 20 + (index % 3) * 25, 1.2 + (index % 2), 0, Math.PI * 2);
    ctx.fill();
  });
};

const drawLanes = (ctx: CanvasRenderingContext2D) => {
  for (let i = 0; i < NUM_LANES; i++) {
    const laneTop = LANE_TOP + i * LANE_HEIGHT;
    const groundY = LANE_GROUND(i);

    ctx.fillStyle = i % 2 === 0 ? "rgba(60, 30, 80, 0.35)" : "rgba(40, 20, 60, 0.35)";
    ctx.fillRect(0, laneTop, WIDTH, LANE_HEIGHT);

    const ground = ctx.createLinearGradient(0, groundY - 10, 0, laneTop + LANE_HEIGHT);
    ground.addColorStop(0, "rgba(111, 58, 50, 0.6)");
    ground.addColorStop(1, "rgba(47, 26, 38, 0.6)");
    ctx.fillStyle = ground;
    ctx.fillRect(0, groundY - 10, WIDTH, LANE_HEIGHT - (groundY - laneTop) + 10);

    ctx.strokeStyle = "rgba(255, 182, 90, 0.2)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(KING_X + KING_WIDTH + 20, groundY);
    ctx.lineTo(WIDTH - 20, groundY);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, laneTop);
    ctx.lineTo(WIDTH, laneTop);
    ctx.stroke();
  }
};

const drawKing = (ctx: CanvasRenderingContext2D, hp: number) => {
  for (let i = 0; i < NUM_LANES; i++) {
    const cy = LANE_Y(i);
    const kx = KING_X + KING_WIDTH / 2;

    drawPuddingBlob(ctx, kx, cy + 10, 80, 60, "#ffd166", "#c7802f");

    ctx.fillStyle = "#f8c34a";
    ctx.beginPath();
    ctx.moveTo(kx - 22, cy - 18);
    ctx.lineTo(kx - 10, cy - 2);
    ctx.lineTo(kx, cy - 22);
    ctx.lineTo(kx + 10, cy - 2);
    ctx.lineTo(kx + 22, cy - 18);
    ctx.lineTo(kx + 25, cy + 2);
    ctx.lineTo(kx - 25, cy + 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#40230e";
    ctx.beginPath();
    ctx.arc(kx - 8, cy + 14, 3.5, 0, Math.PI * 2);
    ctx.arc(kx + 8, cy + 14, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#40230e";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(kx, cy + 24, 12, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }

  const barX = 16;
  const barY = 18;
  const barW = 140;
  const barH = 16;
  ctx.fillStyle = "rgba(0,0,0,0.5)";
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 8);
  ctx.fill();
  ctx.fillStyle = hp > 40 ? "#8df7a4" : "#ff6b6b";
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW * (hp / KING_MAX_HP), barH, 8);
  ctx.fill();

  ctx.fillStyle = "#fff8e8";
  ctx.font = "700 11px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`♥ ${Math.ceil(hp)}/${KING_MAX_HP}`, barX + 6, barY + 12);
};

const drawPuddingBlob = (
  ctx: CanvasRenderingContext2D,
  x: number, y: number, width: number, height: number, color: string, accent: string,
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
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.beginPath();
  ctx.ellipse(x - width * 0.14, y - height * 0.18, width * 0.1, height * 0.07, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

const drawCannon = (ctx: CanvasRenderingContext2D, lane: number, selected: PuddingKind) => {
  const cx = CANNON_X;
  const cy = LANE_Y(lane);

  ctx.save();
  ctx.fillStyle = "#3b2149";
  ctx.beginPath();
  ctx.roundRect(cx - 16, cy - 20, 60, 40, 8);
  ctx.fill();

  ctx.fillStyle = "#55405f";
  ctx.fillRect(cx + 30, cy - 10, 30, 20);
  ctx.fillStyle = "#2c183a";
  ctx.fillRect(cx + 50, cy - 7, 14, 14);

  ctx.fillStyle = PUDDINGS[selected].color;
  ctx.beginPath();
  ctx.arc(cx + 4, cy, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
};

const drawEnemy = (ctx: CanvasRenderingContext2D, enemy: Enemy, slowed: boolean) => {
  ctx.save();
  const info = ENEMIES[enemy.kind];
  ctx.fillStyle = slowed ? "#8de9ff" : info.color;
  ctx.beginPath();
  ctx.arc(enemy.x, enemy.y - 6, enemy.radius, Math.PI, 0);
  ctx.lineTo(enemy.x + enemy.radius, enemy.y + 14);
  for (let i = 0; i < 3; i += 1) {
    ctx.quadraticCurveTo(
      enemy.x + enemy.radius - i * enemy.radius * 0.65,
      enemy.y + 22,
      enemy.x + enemy.radius - (i + 0.5) * enemy.radius * 0.65,
      enemy.y + 14,
    );
  }
  ctx.lineTo(enemy.x - enemy.radius, enemy.y + 14);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#251634";
  ctx.beginPath();
  ctx.arc(enemy.x - 6, enemy.y - 7, 3, 0, Math.PI * 2);
  ctx.arc(enemy.x + 6, enemy.y - 7, 3, 0, Math.PI * 2);
  ctx.fill();

  if (enemy.kind === "boss") {
    ctx.fillStyle = "#ffca7a";
    ctx.beginPath();
    ctx.moveTo(enemy.x - 22, enemy.y - 42);
    ctx.lineTo(enemy.x - 6, enemy.y - 22);
    ctx.lineTo(enemy.x, enemy.y - 46);
    ctx.lineTo(enemy.x + 6, enemy.y - 22);
    ctx.lineTo(enemy.x + 22, enemy.y - 42);
    ctx.lineTo(enemy.x + 18, enemy.y - 16);
    ctx.lineTo(enemy.x - 18, enemy.y - 16);
    ctx.closePath();
    ctx.fill();
  }

  if (enemy.kind === "elite") {
    ctx.strokeStyle = "#ff8fab";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(enemy.x - 10, enemy.y - 20);
    ctx.lineTo(enemy.x - 18, enemy.y - 30);
    ctx.moveTo(enemy.x + 10, enemy.y - 20);
    ctx.lineTo(enemy.x + 18, enemy.y - 30);
    ctx.stroke();
  }

  if (enemy.kind === "armored") {
    ctx.strokeStyle = "#f6f1ff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y - 4, enemy.radius + 5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.stroke();
  }

  if (enemy.kind === "demolisher") {
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y - 5, enemy.radius + 6, Math.PI * 0.82, Math.PI * 2.18);
    ctx.stroke();
    ctx.fillStyle = "#3b2149";
    ctx.fillRect(enemy.x + 14, enemy.y - 10, 7, 30);
    ctx.fillStyle = "#f4a261";
    ctx.beginPath();
    ctx.arc(enemy.x + 18, enemy.y + 26, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  if (enemy.kind === "flying") {
    ctx.fillStyle = "rgba(205, 180, 219, 0.78)";
    ctx.beginPath();
    ctx.moveTo(enemy.x - 8, enemy.y - 16);
    ctx.quadraticCurveTo(enemy.x - 38, enemy.y - 36, enemy.x - 26, enemy.y - 2);
    ctx.quadraticCurveTo(enemy.x - 18, enemy.y - 12, enemy.x - 8, enemy.y - 6);
    ctx.moveTo(enemy.x + 8, enemy.y - 16);
    ctx.quadraticCurveTo(enemy.x + 38, enemy.y - 36, enemy.x + 26, enemy.y - 2);
    ctx.quadraticCurveTo(enemy.x + 18, enemy.y - 12, enemy.x + 8, enemy.y - 6);
    ctx.fill();
  }

  if (enemy.kind === "witch") {
    ctx.fillStyle = "#35204c";
    ctx.beginPath();
    ctx.moveTo(enemy.x - 18, enemy.y - 24);
    ctx.lineTo(enemy.x, enemy.y - 50);
    ctx.lineTo(enemy.x + 18, enemy.y - 24);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(enemy.x - 22, enemy.y - 25, 44, 5);
  }

  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.fillRect(enemy.x - enemy.radius, enemy.y - enemy.radius - 14, enemy.radius * 2, 5);
  ctx.fillStyle = "#ff6b6b";
  ctx.fillRect(enemy.x - enemy.radius, enemy.y - enemy.radius - 14, enemy.radius * 2 * (enemy.hp / enemy.maxHp), 5);

  if (enemy.maxShield > 0) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(enemy.x - enemy.radius, enemy.y - enemy.radius - 21, enemy.radius * 2, 4);
    ctx.fillStyle = "#8de9ff";
    ctx.fillRect(enemy.x - enemy.radius, enemy.y - enemy.radius - 21, enemy.radius * 2 * (enemy.shield / enemy.maxShield), 4);
  }

  ctx.restore();
};

const drawTower = (ctx: CanvasRenderingContext2D, tower: Tower) => {
  const stats = getTowerStats(tower.ingredients);
  const colors = getTowerColors(tower);
  const level = tower.ingredients.length;
  const width = 36 + level * 5;
  const height = 30 + level * 4;

  drawPuddingBlob(ctx, tower.x, tower.y, width, height, colors.color, colors.accent);
  ctx.fillStyle = "#251634";
  ctx.beginPath();
  ctx.arc(tower.x - 7, tower.y - 3, 2.5, 0, Math.PI * 2);
  ctx.arc(tower.x + 7, tower.y - 3, 2.5, 0, Math.PI * 2);
  ctx.fill();

  if (tower.shield > 0) {
    ctx.strokeStyle = "rgba(141, 233, 255, 0.65)";
    ctx.lineWidth = 1.5 + tower.shield;
    ctx.beginPath();
    ctx.arc(tower.x, tower.y, 22 + tower.shield * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.font = "700 9px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff8e8";
  ctx.fillText(getTowerLabel(tower), tower.x, tower.y - height / 2 - 6);

  tower.ingredients.forEach((kind, index) => {
    ctx.fillStyle = PUDDINGS[kind].color;
    ctx.beginPath();
    ctx.arc(tower.x - (tower.ingredients.length - 1) * 5 + index * 10, tower.y + height / 2 + 8, 3, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillRect(tower.x - 20, tower.y + 22, 40, 4);
  ctx.fillStyle = "#8df7a4";
  ctx.fillRect(tower.x - 20, tower.y + 22, 40 * (tower.hp / tower.maxHp), 4);
};

const drawHUD = (ctx: CanvasRenderingContext2D, game: GameModel) => {
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.beginPath();
  ctx.roundRect(WIDTH / 2 - 80, 6, 160, 30, 15);
  ctx.fill();
  ctx.fillStyle = "#fff8e8";
  ctx.font = "800 14px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`WAVE ${game.wave} / ${game.maxWave}`, WIDTH / 2, 26);

  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.beginPath();
  ctx.roundRect(WIDTH - 110, 6, 100, 30, 15);
  ctx.fill();
  ctx.fillStyle = "#ffd166";
  ctx.font = "700 13px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`⚡ ${Math.floor(game.gold)}`, WIDTH - 60, 26);
};

const drawLaneButtons = (ctx: CanvasRenderingContext2D, game: GameModel, hoveredLane: number) => {
  for (let i = 0; i < NUM_LANES; i++) {
    const cy = LANE_Y(i);
    const btnX = CANNON_X - 30;
    const btnY = cy - 28;
    const btnW = 28;
    const btnH = 56;

    const isHovered = hoveredLane === i;
    const canFire = game.gold >= PUDDINGS[game.selected].cost && game.puddingCooldowns[game.selected] <= 0;

    ctx.fillStyle = isHovered && canFire
      ? "rgba(255, 209, 102, 0.35)"
      : "rgba(255, 255, 255, 0.08)";
    ctx.beginPath();
    ctx.roundRect(btnX, btnY, btnW, btnH, 8);
    ctx.fill();

    ctx.strokeStyle = isHovered && canFire ? "#ffd166" : "rgba(255, 255, 255, 0.2)";
    ctx.lineWidth = isHovered ? 2 : 1;
    ctx.beginPath();
    ctx.roundRect(btnX, btnY, btnW, btnH, 8);
    ctx.stroke();

    ctx.fillStyle = canFire ? "#ffd166" : "rgba(255,255,255,0.4)";
    ctx.font = "800 16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("▶", btnX + btnW / 2, cy + 5);
  }
};

const drawGame = (canvas: HTMLCanvasElement, game: GameModel, hoveredLane: number) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  drawBackground(ctx);
  drawLanes(ctx);

  game.slowZones.forEach((zone) => {
    ctx.fillStyle = `rgba(96, 55, 42, ${0.2 + zone.ttl * 0.03})`;
    ctx.beginPath();
    ctx.ellipse(zone.x, zone.y + 6, zone.radius, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(192, 132, 87, 0.6)";
    ctx.stroke();
  });

  drawKing(ctx, game.kingHp);

  for (let i = 0; i < NUM_LANES; i++) {
    drawCannon(ctx, i, game.selected);
  }

  drawLaneButtons(ctx, game, hoveredLane);

  game.towers.forEach((tower) => drawTower(ctx, tower));

  game.projectiles.forEach((projectile) => {
    const info = PUDDINGS[projectile.kind];
    drawPuddingBlob(ctx, projectile.x, projectile.y, projectile.radius * 2, projectile.radius * 1.6, info.color, info.accent);
  });

  game.towerBullets.forEach((bullet) => {
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  game.enemyShots.forEach((shot) => {
    ctx.fillStyle = "#b8f7d4";
    ctx.beginPath();
    ctx.ellipse(shot.x, shot.y, 7, 5, 0.2, 0, Math.PI * 2);
    ctx.fill();
  });

  game.enemies.forEach((enemy) => drawEnemy(ctx, enemy, getEnemySlowFactor(game, enemy) < 1));

  game.floatingTexts.forEach((text) => {
    ctx.globalAlpha = clamp(text.ttl, 0, 1);
    ctx.fillStyle = text.color;
    ctx.font = "700 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(text.text, text.x, text.y);
    ctx.globalAlpha = 1;
  });

  drawHUD(ctx, game);

  if (game.isGameOver) {
    ctx.fillStyle = "rgba(13, 7, 24, 0.75)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = "#fff3d7";
    ctx.font = "800 36px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("万圣幽灵吃掉了国王布丁", WIDTH / 2, HEIGHT / 2 - 16);
    ctx.font = "600 16px sans-serif";
    ctx.fillText("点击重新开始按钮再来一局", WIDTH / 2, HEIGHT / 2 + 20);
  }
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<GameModel>(createGame());
  const hoveredLaneRef = useRef<number>(-1);
  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => makeSnapshot(gameRef.current));

  useEffect(() => {
    let animationFrame = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.034, (now - last) / 1000);
      last = now;
      updateGame(gameRef.current, dt);
      if (canvasRef.current) {
        drawGame(canvasRef.current, gameRef.current, hoveredLaneRef.current);
      }
      setSnapshot(makeSnapshot(gameRef.current));
      animationFrame = requestAnimationFrame(tick);
    };

    animationFrame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationFrame);
  }, []);

  const getLaneFromEvent = useCallback((event: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return -1;
    const rect = canvas.getBoundingClientRect();
    const scaleY = HEIGHT / rect.height;
    const y = (event.clientY - rect.top) * scaleY;
    const scaleX = WIDTH / rect.width;
    const x = (event.clientX - rect.left) * scaleX;

    if (x < CANNON_X - 30 || x > CANNON_X + 70) return -1;

    for (let i = 0; i < NUM_LANES; i++) {
      const laneCenter = LANE_Y(i);
      if (Math.abs(y - laneCenter) < LANE_HEIGHT / 2 - 10) return i;
    }
    return -1;
  }, []);

  const handleCanvasClick = useCallback((event: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleY = HEIGHT / rect.height;
    const y = (event.clientY - rect.top) * scaleY;
    const scaleX = WIDTH / rect.width;
    const x = (event.clientX - rect.left) * scaleX;

    for (let i = 0; i < NUM_LANES; i++) {
      const laneCenter = LANE_Y(i);
      if (Math.abs(y - laneCenter) < LANE_HEIGHT / 2) {
        if (x >= CANNON_X - 50 && x <= WIDTH) {
          firePudding(gameRef.current, i);
          return;
        }
      }
    }
  }, []);

  const handleCanvasMove = useCallback((event: React.MouseEvent<HTMLCanvasElement>) => {
    hoveredLaneRef.current = getLaneFromEvent(event);
  }, [getLaneFromEvent]);

  const handleCanvasLeave = useCallback(() => {
    hoveredLaneRef.current = -1;
  }, []);

  const selectPudding = useCallback((kind: PuddingKind) => {
    gameRef.current.selected = kind;
    setSnapshot(makeSnapshot(gameRef.current));
  }, []);

  const setSpeed = useCallback((speed: number) => {
    gameRef.current.speed = speed;
    gameRef.current.paused = false;
    setSnapshot(makeSnapshot(gameRef.current));
  }, []);

  const togglePause = useCallback(() => {
    gameRef.current.paused = !gameRef.current.paused;
    setSnapshot(makeSnapshot(gameRef.current));
  }, []);

  const restart = useCallback(() => {
    gameRef.current = createGame();
    setSnapshot(makeSnapshot(gameRef.current));
  }, []);

  return (
    <div className="game-app">
      <div className="game-container">
        <canvas
          ref={canvasRef}
          className="game-canvas"
          width={WIDTH}
          height={HEIGHT}
          onClick={handleCanvasClick}
          onMouseMove={handleCanvasMove}
          onMouseLeave={handleCanvasLeave}
          aria-label="布丁守卫战战场"
        />

        <div className="bottom-bar">
          <div className="pudding-selector">
            {Object.values(PUDDINGS).map((pudding) => {
              const cd = snapshot.cooldowns[pudding.kind];
              const isSelected = snapshot.selected === pudding.kind;
              const isCooling = cd > 0;
              return (
                <button
                  key={pudding.kind}
                  type="button"
                  className={`pudding-btn ${isSelected ? "active" : ""} ${isCooling ? "cooling" : ""}`}
                  onClick={() => selectPudding(pudding.kind)}
                  style={{ "--pcolor": pudding.color, "--paccent": pudding.accent } as React.CSSProperties}
                >
                  <span className="pudding-icon" />
                  <span className="pudding-label">{pudding.shortName}</span>
                  {isCooling && <span className="pudding-cd">{cd.toFixed(1)}s</span>}
                  <span className="pudding-cost">{pudding.cost}⚡</span>
                </button>
              );
            })}
          </div>

          <div className="game-controls">
            <button type="button" className={`ctrl-btn ${snapshot.paused ? "active" : ""}`} onClick={togglePause}>
              ⏸
            </button>
            <button type="button" className={`ctrl-btn ${!snapshot.paused && snapshot.speed === 1 ? "active" : ""}`} onClick={() => setSpeed(1)}>
              1X
            </button>
            <button type="button" className={`ctrl-btn ${!snapshot.paused && snapshot.speed === 2 ? "active" : ""}`} onClick={() => setSpeed(2)}>
              2X
            </button>
            <button type="button" className="ctrl-btn restart" onClick={restart}>
              ↺
            </button>
          </div>
        </div>
      </div>

      <div className="game-tip">
        <strong>玩法：</strong>选择底部布丁，点击战场任意一路即可向该路发射布丁。布丁砸中幽灵触发技能，落地部署为防御塔。
      </div>

      <VueCodexHost />
    </div>
  );
}
