import { useCallback, useEffect, useRef, useState } from "react";
import {
  ENEMIES,
  PUDDINGS,
  getFusionRecipe,
  type EnemyKind,
  type PuddingKind,
} from "./gameData";
import VueCodexHost from "./components/VueCodexHost";

const WIDTH = 960;
const HEIGHT = 540;
const GROUND_Y = 438;
const GRAVITY = 820;
const SHOT_GRAVITY = 620;
const KING = { x: 74, y: 350, width: 132, height: 94, maxHp: 120 };
const CANNON = { x: 152, y: 312 };
const SHOT_ORIGIN = { x: CANNON.x + 38, y: CANNON.y - 16 };
const MAX_FUSION_LEVEL = 3;
const FUSION_DISTANCE = 58;

/** 右侧幽灵南瓜城：抛射落点在此区域会攻城（类似战争进化史拆基地），不再部署布丁塔 */
const ENEMY_BASE_SIEGE_X_MIN = WIDTH - 102;

const ENEMY_BASE = {
  cx: WIDTH - 76,
  cy: GROUND_Y - 64,
  siegeGroundXMin: ENEMY_BASE_SIEGE_X_MIN,
  /** 布丁塔落点中心不会超过此 x，与攻城带留出间隔 */
  towerPlaceMaxX: ENEMY_BASE_SIEGE_X_MIN - 44,
  maxHp: 2860,
};

const ENEMY_BASE_BULLET_TARGET = -2;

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
  ingredients: PuddingKind[];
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
  enemyBaseHp: number;
  enemyBaseMaxHp: number;
  wave: number;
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
  playerWon: boolean;
}

interface ChargeState {
  active: boolean;
  startedAt: number;
  target: { x: number; y: number };
}

interface GameSnapshot {
  gold: number;
  kingHp: number;
  enemyBaseHp: number;
  enemyBaseMaxHp: number;
  wave: number;
  score: number;
  selected: PuddingKind;
  isCharging: boolean;
  chargeRatio: number;
  isGameOver: boolean;
  playerWon: boolean;
  towerCount: number;
  enemyCount: number;
  selectedCooldown: number;
  selectedCooldownRatio: number;
  cooldowns: Record<PuddingKind, number>;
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

const getDefaultAimTarget = () => ({ x: 620, y: GROUND_Y - 16 });

const clampAimTarget = (x: number, y: number) => ({
  x: clamp(x, SHOT_ORIGIN.x + 48, WIDTH - 32),
  y: clamp(y, 70, GROUND_Y - 16),
});

const getCanvasPoint = (event: React.PointerEvent<HTMLElement>) => {
  if (!(event.currentTarget instanceof HTMLCanvasElement)) {
    return undefined;
  }

  const rect = event.currentTarget.getBoundingClientRect();
  const scaleX = WIDTH / rect.width;
  const scaleY = HEIGHT / rect.height;

  return clampAimTarget((event.clientX - rect.left) * scaleX, (event.clientY - rect.top) * scaleY);
};

const calculateShot = (target: { x: number; y: number }) => {
  const aim = clampAimTarget(target.x, target.y);
  const dx = aim.x - SHOT_ORIGIN.x;
  const dy = aim.y - SHOT_ORIGIN.y;
  const flightTime = clamp(Math.abs(dx) / 430 + Math.max(0, -dy) / 900, 0.55, 1.6);
  const vx = dx / flightTime;
  const vy = (dy - 0.5 * GRAVITY * flightTime * flightTime) / flightTime;

  return {
    ...aim,
    vx,
    vy,
    flightTime,
    power: clamp(Math.hypot(vx, vy) / 820, 0.25, 1),
  };
};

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
        goldInterval: 3.45,
        goldAmount: 7,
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
    goldOnHit: hasCaramel && hasCream ? 1 + counts.cream * 2 : 0,
    goldInterval: hasCream ? clamp(3.35 - counts.cream * 0.42 - level * 0.1, 1.55, 3.45) : 0,
    goldAmount: hasCream ? 5 + counts.cream * 4 + level * 1 : 0,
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
  kingHp: KING.maxHp,
  enemyBaseHp: ENEMY_BASE.maxHp,
  enemyBaseMaxHp: ENEMY_BASE.maxHp,
  wave: 1,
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
  playerWon: false,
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

const makeSnapshot = (game: GameModel, charge: ChargeState): GameSnapshot => {
  const selectedCooldown = game.puddingCooldowns[game.selected];
  const selectedCooldownMax = PUDDINGS[game.selected].cannonCooldown;

  return {
    gold: Math.floor(game.gold),
    kingHp: Math.max(0, Math.ceil(game.kingHp)),
    enemyBaseHp: Math.max(0, Math.ceil(game.enemyBaseHp)),
    enemyBaseMaxHp: game.enemyBaseMaxHp,
    wave: game.wave,
    score: game.score,
    selected: game.selected,
    isCharging: charge.active,
    chargeRatio: getChargeRatio(charge),
    isGameOver: game.isGameOver,
    playerWon: game.playerWon,
    towerCount: game.towers.length,
    enemyCount: game.enemies.length,
    selectedCooldown,
    selectedCooldownRatio: selectedCooldownMax > 0 ? clamp(selectedCooldown / selectedCooldownMax, 0, 1) : 0,
    cooldowns: { ...game.puddingCooldowns },
  };
};

const getChargeRatio = (charge: ChargeState) => {
  if (!charge.active) {
    return 0;
  }

  return clamp((performance.now() - charge.startedAt) / 1350, 0, 1);
};

const getEnemyDamage = (kind: EnemyKind) => {
  if (kind === "boss") {
    return 48;
  }

  if (kind === "demolisher") {
    return 24;
  }

  if (kind === "armored") {
    return 30;
  }

  if (kind === "elite") {
    return 26;
  }

  if (kind === "witch") {
    return 20;
  }

  return kind === "ranged" ? 14 : 16;
};

const getEnemyRadius = (kind: EnemyKind) => {
  if (kind === "boss") {
    return 48;
  }

  if (kind === "demolisher") {
    return 36;
  }

  if (kind === "armored") {
    return 34;
  }

  if (kind === "flying") {
    return 20;
  }

  return kind === "elite" ? 30 : 24;
};

const getEnemyAttackCooldown = (kind: EnemyKind) => {
  if (kind === "boss") {
    return 0.78;
  }

  if (kind === "demolisher") {
    return 0.95;
  }

  if (kind === "elite") {
    return 0.9;
  }

  if (kind === "witch") {
    return 1.85;
  }

  return kind === "ranged" ? 1.45 : 1.15;
};

const getEnemyReward = (kind: EnemyKind) => {
  if (kind === "boss") {
    return { gold: 80, score: 260 };
  }

  if (kind === "demolisher") {
    return { gold: 32, score: 110 };
  }

  if (kind === "flying") {
    return { gold: 14, score: 48 };
  }

  if (kind === "armored") {
    return { gold: 24, score: 80 };
  }

  if (kind === "witch") {
    return { gold: 18, score: 65 };
  }

  if (kind === "elite") {
    return { gold: 18, score: 60 };
  }

  return kind === "ranged" ? { gold: 10, score: 35 } : { gold: 8, score: 25 };
};

const getEnemyShield = (kind: EnemyKind, hpScale: number) => {
  if (kind === "demolisher") {
    return Math.round(95 * hpScale);
  }

  if (kind === "boss") {
    return Math.round(140 * hpScale);
  }

  return 0;
};

const getEnemyTowerDamage = (enemy: Enemy) => {
  if (enemy.kind === "demolisher") {
    return enemy.damage + 34;
  }

  if (enemy.kind === "boss") {
    return enemy.damage + 16;
  }

  return enemy.damage;
};

const isFlyingEnemy = (enemy: Enemy) => enemy.kind === "flying";

const pushEnemy = (game: GameModel, kind: EnemyKind, hpScale: number) => {
  const template = ENEMIES[kind];
  const hp = Math.round(template.hp * hpScale);
  const shield = getEnemyShield(kind, hpScale);

  game.enemies.push({
    id: game.nextId++,
    kind,
    x: WIDTH + (kind === "boss" ? 90 : 42),
    y: kind === "flying" ? GROUND_Y - 145 - Math.random() * 38 : GROUND_Y - (kind === "boss" ? 42 : 30),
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
  pushEnemy(game, "boss", bossScale);
  addText(game, WIDTH - 180, 116, "南瓜幽灵王出现!", "#ff9f1c");
};

const getScaledEnemyGoldReward = (kind: EnemyKind, wave: number) => {
  const baseGold = getEnemyReward(kind).gold;
  const decay = 1 / (1 + Math.max(0, wave - 4) * 0.065);
  return Math.max(3, Math.round(baseGold * decay));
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

  if (kind === "normal") {
    cursor += armoredChance;
    kind = roll < cursor ? "armored" : "normal";
  }

  if (kind === "normal") {
    cursor += witchChance;
    kind = roll < cursor ? "witch" : "normal";
  }

  if (kind === "normal") {
    cursor += demolisherChance;
    kind = roll < cursor ? "demolisher" : "normal";
  }

  if (kind === "normal") {
    cursor += flyingChance;
    kind = roll < cursor ? "flying" : "normal";
  }

  if (kind === "normal") {
    cursor += rangedChance;
    kind = roll < cursor ? "ranged" : "normal";
  }

  const hpScale = 1 + (game.wave - 1) * 0.128;
  pushEnemy(game, kind, hpScale);
};

const damageEnemy = (game: GameModel, enemy: Enemy, amount: number, shieldBreak = 1) => {
  let remainingDamage = amount;

  if (enemy.shield > 0) {
    const shieldDamage = Math.min(enemy.shield, remainingDamage * shieldBreak);
    enemy.shield -= shieldDamage;
    remainingDamage -= shieldDamage / shieldBreak;
    addText(game, enemy.x, enemy.y - 42, `${shieldBreak > 1 ? "破盾" : "盾"} -${Math.round(shieldDamage)}`, "#8de9ff");
  }

  if (remainingDamage <= 0) {
    return;
  }

  enemy.hp -= remainingDamage;
  addText(game, enemy.x, enemy.y - 26, `-${Math.round(remainingDamage)}`, "#ffef9f");
};

const damageKing = (game: GameModel, amount: number, x = KING.x + KING.width / 2, y = KING.y) => {
  game.kingHp -= amount;
  addText(game, x, y, `国王 -${Math.round(amount)}`, "#ff8fab");

  if (game.kingHp <= 0) {
    game.kingHp = 0;
    game.isGameOver = true;
    game.playerWon = false;
    addText(game, KING.x + 60, KING.y - 32, "国王布丁被幽灵吃掉了", "#ff5d73");
  }
};

const damageEnemyBase = (game: GameModel, amount: number, label: string, color = "#ffb703") => {
  if (game.isGameOver) {
    return;
  }

  game.enemyBaseHp -= amount;
  game.score += Math.round(amount * 0.2);
  addText(game, ENEMY_BASE.cx, ENEMY_BASE.cy - 52, `${label} -${Math.round(amount)}`, color);

  if (game.enemyBaseHp <= 0) {
    game.enemyBaseHp = 0;
    game.isGameOver = true;
    game.playerWon = true;
    addText(game, ENEMY_BASE.cx, ENEMY_BASE.cy - 92, "南瓜幽灵城被攻破!", "#8df7a4");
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

const createTower = (game: GameModel, x: number, kind: PuddingKind) => {
  const ingredients = [kind];
  const stats = getTowerStats(ingredients);

  game.towers.push({
    id: game.nextId++,
    kind,
    ingredients,
    x,
    y: GROUND_Y - 23,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    attackTimer: 0.45,
    economyTimer: stats.goldInterval || 0.45,
    shieldTimer: stats.shieldInterval || 0.45,
    shield: kind === "chocolate" ? 1 : 0,
  });
  addText(game, x, GROUND_Y - 60, `${PUDDINGS[kind].shortName}落地!`, PUDDINGS[kind].color);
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
    const bonus = 4 + countIngredients(tower.ingredients).cream * 2;
    game.gold += bonus;
    addText(game, tower.x, tower.y - 76, `合成返还 +${bonus}`, "#ffe6a7");
  }

  addText(game, tower.x, tower.y - 52, `${recipe?.shortName ?? "布丁塔"}合成!`, recipe?.color ?? PUDDINGS[kind].color);
};

const addTower = (game: GameModel, projectile: Projectile) => {
  const x = clamp(projectile.x, KING.x + KING.width + 42, ENEMY_BASE.towerPlaceMaxX);
  const kind = projectile.kind;
  const fusableTower = game.towers
    .filter((tower) => tower.ingredients.length < MAX_FUSION_LEVEL)
    .filter((tower) => Math.abs(tower.x - x) <= FUSION_DISTANCE)
    .sort((left, right) => Math.abs(left.x - x) - Math.abs(right.x - x))[0];

  if (fusableTower) {
    fuseTower(game, fusableTower, kind);
    return;
  }

  const fullTower = game.towers.find(
    (tower) => tower.ingredients.length >= MAX_FUSION_LEVEL && Math.abs(tower.x - x) <= FUSION_DISTANCE,
  );

  if (fullTower) {
    addText(game, fullTower.x, fullTower.y - 56, "已经三合成满级!", "#ffc2d1");
    return;
  }

  createTower(game, x, kind);
};

const applyProjectileSkill = (game: GameModel, projectile: Projectile, hitEnemy: Enemy) => {
  if (projectile.kind === "caramel") {
    const radius = 108;
    const damage = 42 + projectile.power * 24;
    game.enemies.forEach((enemy) => {
      if (distance(projectile.x, projectile.y, enemy.x, enemy.y) <= radius + enemy.radius) {
        damageEnemy(game, enemy, damage, 1.15);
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
    game.gold += 7;
    addText(game, projectile.x, projectile.y - 18, "+7 金币", "#ffe6a7");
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
      damageEnemy(game, enemy, 10, 1.5);
    }
  });
  addText(game, hitEnemy.x, GROUND_Y - 46, "巧克力泥潭!", "#c08457");
};

const applySiegeDamage = (game: GameModel, projectile: Projectile) => {
  if (projectile.kind === "caramel") {
    const amount = 86 + projectile.power * 98;
    damageEnemyBase(game, amount, "焦糖攻城", "#ffd166");
    const radius = 92;
    game.enemies.forEach((enemy) => {
      if (enemy.x >= ENEMY_BASE.siegeGroundXMin - 120 && distance(projectile.x, projectile.y, enemy.x, enemy.y) <= radius + enemy.radius) {
        damageEnemy(game, enemy, 26 + projectile.power * 20, 1.1);
        enemy.x += 20 + projectile.power * 34;
      }
    });
    addText(game, projectile.x, projectile.y - 18, "城墙震荡!", "#ffd166");
    return;
  }

  if (projectile.kind === "cream") {
    const amount = 32 + projectile.power * 34;
    damageEnemyBase(game, amount, "奶油渗城", "#fff3d7");
    game.gold += 4;
    addText(game, projectile.x, projectile.y - 18, "+4 金币", "#ffe6a7");
    return;
  }

  const amount = 44 + projectile.power * 46;
  damageEnemyBase(game, amount, "巧克力裂城", "#c08457");
  game.slowZones.push({
    id: game.nextId++,
    x: ENEMY_BASE.cx - 18,
    y: GROUND_Y - 8,
    radius: 100,
    ttl: 3.4,
  });
  addText(game, projectile.x, projectile.y - 18, "城基泥泞!", "#c08457");
};

const getEnemySlowFactor = (game: GameModel, enemy: Enemy) => {
  const inSlowZone = game.slowZones.some((zone) => distance(zone.x, zone.y, enemy.x, enemy.y) <= zone.radius);
  const towerAuraFactor = game.towers.reduce((factor, tower) => {
    const stats = getTowerStats(tower.ingredients);

    if (stats.auraSlowRadius > 0 && distance(tower.x, tower.y, enemy.x, enemy.y) <= stats.auraSlowRadius) {
      return Math.min(factor, stats.auraSlowFactor);
    }

    return factor;
  }, 1);

  return Math.min(inSlowZone ? 0.42 : 1, towerAuraFactor);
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

const findBlockingTower = (game: GameModel, enemy: Enemy) => {
  let target: Tower | undefined;
  let bestX = -Infinity;

  game.towers.forEach((tower) => {
    const stats = getTowerStats(tower.ingredients);
    const contactDistance = stats.blockRadius + enemy.radius;

    if (!isFlyingEnemy(enemy) && enemy.x >= tower.x && enemy.x - tower.x <= contactDistance + 3 && tower.x > bestX) {
      target = tower;
      bestX = tower.x;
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
  (Object.keys(game.puddingCooldowns) as PuddingKind[]).forEach((kind) => {
    game.puddingCooldowns[kind] = Math.max(0, game.puddingCooldowns[kind] - dt);
  });

  if (game.wave >= game.nextBossWave && !game.enemies.some((enemy) => enemy.kind === "boss")) {
    spawnBoss(game);
    game.nextBossWave += 5;
  }

  if (game.spawnTimer <= 0) {
    spawnEnemy(game);
    game.spawnTimer = Math.max(0.7, 2.08 - game.wave * 0.116) + Math.random() * 0.72;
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
      if (projectile.x >= ENEMY_BASE.siegeGroundXMin) {
        applySiegeDamage(game, projectile);
        return;
      }

      if (projectile.x > KING.x + KING.width + 26 && projectile.x < WIDTH - 28) {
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
    const stats = getTowerStats(tower.ingredients);
    tower.attackTimer -= dt;
    tower.economyTimer -= dt;
    tower.shieldTimer -= dt;

    if (stats.attackCooldown > 0 && tower.attackTimer <= 0) {
      const inRange = game.enemies.filter(
        (enemy) => (!isFlyingEnemy(enemy) || stats.antiAir) && distance(tower.x, tower.y, enemy.x, enemy.y) <= stats.attackRange,
      );
      const target = inRange.sort((a, b) => a.x - b.x)[0];
      const canSiegeBase =
        !target && stats.bulletDamage > 0 && tower.x + stats.attackRange >= ENEMY_BASE.siegeGroundXMin - 6;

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
          damage: stats.bulletDamage,
          targetId: target.id,
          splashRadius: stats.splashRadius,
          slowSeconds: stats.slowSeconds,
          knockback: stats.knockback,
          goldOnHit: stats.goldOnHit,
          shieldBreak: stats.shieldBreak,
        });
        tower.attackTimer = stats.attackCooldown;
      } else if (canSiegeBase) {
        const dx = ENEMY_BASE.cx - tower.x;
        const dy = ENEMY_BASE.cy - (tower.y - 18);
        const length = Math.max(1, Math.hypot(dx, dy));
        game.towerBullets.push({
          id: game.nextId++,
          x: tower.x,
          y: tower.y - 18,
          vx: (dx / length) * 430,
          vy: (dy / length) * 430,
          damage: stats.bulletDamage,
          targetId: ENEMY_BASE_BULLET_TARGET,
          splashRadius: stats.splashRadius,
          slowSeconds: stats.slowSeconds,
          knockback: stats.knockback,
          goldOnHit: 0,
          shieldBreak: stats.shieldBreak,
        });
        tower.attackTimer = stats.attackCooldown;
      } else {
        tower.attackTimer = 0.18;
      }
    }

    if (stats.goldInterval > 0 && tower.economyTimer <= 0) {
      game.gold += stats.goldAmount;
      addText(game, tower.x, tower.y - 34, `+${stats.goldAmount} 金币`, "#ffe6a7");

      if (countIngredients(tower.ingredients).chocolate > 0) {
        tower.hp = Math.min(tower.maxHp, tower.hp + 5);
      }

      tower.economyTimer = stats.goldInterval;
    }

    if (stats.shieldInterval > 0 && tower.shieldTimer <= 0) {
      if (tower.shield < stats.shieldCap) {
        tower.shield += 1;
        addText(game, tower.x, tower.y - 38, `护盾 ${tower.shield}/${stats.shieldCap}`, "#8de9ff");
      }
      tower.shieldTimer = stats.shieldInterval;
    }
  });

  game.towerBullets.forEach((bullet) => {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
  });

  const remainingBullets: TowerBullet[] = [];
  game.towerBullets.forEach((bullet) => {
    if (bullet.targetId === ENEMY_BASE_BULLET_TARGET) {
      const bx = ENEMY_BASE.cx;
      const by = ENEMY_BASE.cy;

      if (distance(bullet.x, bullet.y, bx, by) <= 50) {
        const siegeDamage = bullet.damage * 0.34 + bullet.splashRadius * 0.035 + bullet.knockback * 0.04;
        damageEnemyBase(game, siegeDamage, "炮塔轰城", "#ffe08a");

        if (bullet.splashRadius > 0) {
          game.enemies.forEach((enemy) => {
            if (enemy.x >= ENEMY_BASE.siegeGroundXMin - 150 && distance(bx, by, enemy.x, enemy.y) <= bullet.splashRadius + enemy.radius + 24) {
              damageEnemy(game, enemy, bullet.damage * 0.32, Math.max(1, bullet.shieldBreak * 0.72));
            }
          });
        }

        if (bullet.slowSeconds > 0) {
          game.slowZones.push({
            id: game.nextId++,
            x: bx,
            y: GROUND_Y - 8,
            radius: 78 + bullet.slowSeconds * 8,
            ttl: bullet.slowSeconds * 0.85,
          });
        }

        return;
      }

      if (bullet.x > -30 && bullet.x < WIDTH + 40 && bullet.y > -30 && bullet.y < HEIGHT + 30) {
        remainingBullets.push(bullet);
      }

      return;
    }

    const target = game.enemies.find((enemy) => enemy.id === bullet.targetId);

    if (!target) {
      return;
    }

    if (distance(bullet.x, bullet.y, target.x, target.y) <= target.radius + 8) {
      damageEnemy(game, target, bullet.damage, bullet.shieldBreak);

      if (bullet.splashRadius > 0) {
        game.enemies.forEach((enemy) => {
          if (enemy.id !== target.id && distance(target.x, target.y, enemy.x, enemy.y) <= bullet.splashRadius + enemy.radius) {
            damageEnemy(game, enemy, bullet.damage * 0.45, Math.max(1, bullet.shieldBreak * 0.72));
          }
        });
      }

      if (bullet.slowSeconds > 0) {
        game.slowZones.push({
          id: game.nextId++,
          x: target.x,
          y: GROUND_Y - 8,
          radius: 72 + bullet.slowSeconds * 10,
          ttl: bullet.slowSeconds,
        });
      }

      if (bullet.knockback > 0) {
        target.x += bullet.knockback;
      }

      if (bullet.goldOnHit > 0) {
        game.gold += bullet.goldOnHit;
        addText(game, target.x, target.y - 46, `+${bullet.goldOnHit}`, "#ffe6a7");
      }
      return;
    }

    if (bullet.x > -30 && bullet.x < WIDTH + 30 && bullet.y > -30 && bullet.y < HEIGHT + 30) {
      remainingBullets.push(bullet);
    }
  });
  game.towerBullets = remainingBullets;

  game.enemies.forEach((enemy) => {
    enemy.attackTimer -= dt;
    const blockingTower = findBlockingTower(game, enemy);

    if (blockingTower) {
      const stats = getTowerStats(blockingTower.ingredients);
      enemy.x = blockingTower.x + stats.blockRadius + enemy.radius;

      if (enemy.attackTimer <= 0) {
        damageTower(game, blockingTower, getEnemyTowerDamage(enemy) * (1 - stats.demolitionGuard));

        if (enemy.kind === "demolisher") {
          blockingTower.shield = Math.max(0, blockingTower.shield - 1);
          addText(
            game,
            blockingTower.x,
            blockingTower.y - 58,
            stats.demolitionGuard > 0 ? "壁垒抗拆!" : "拆迁重锤!",
            stats.demolitionGuard > 0 ? "#8de9ff" : "#f4a261",
          );
        }

        enemy.attackTimer = getEnemyAttackCooldown(enemy.kind);
      }

      return;
    }

    if ((enemy.kind === "ranged" || enemy.kind === "witch") && enemy.x < WIDTH - 135 && enemy.attackTimer <= 0) {
      spitAtTarget(game, enemy);
      enemy.attackTimer = enemy.kind === "witch" ? 1.95 : 2.75;
    }

    enemy.x -= enemy.speed * getEnemySlowFactor(game, enemy) * dt;

    if (isFlyingEnemy(enemy)) {
      enemy.y += Math.sin(game.time * 3 + enemy.id) * 10 * dt;
    }
  });

  const enemiesAfterCombat: Enemy[] = [];
  game.enemies.forEach((enemy) => {
    if (enemy.hp <= 0) {
      const reward = getEnemyReward(enemy.kind);
      const goldReward = getScaledEnemyGoldReward(enemy.kind, game.wave);
      game.gold += goldReward;
      game.score += reward.score;
      addText(game, enemy.x, enemy.y - 30, `击退 +${goldReward}`, "#b8f7d4");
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

const firePudding = (game: GameModel, target: { x: number; y: number }) => {
  if (game.isGameOver) {
    return;
  }

  const selected = PUDDINGS[game.selected];
  if (game.gold < selected.cost) {
    addText(game, CANNON.x + 16, CANNON.y - 58, "金币不足", "#ff8fab");
    return;
  }

  if (game.puddingCooldowns[game.selected] > 0) {
    addText(game, CANNON.x + 16, CANNON.y - 58, `${selected.shortName}冷却中`, "#ffc2d1");
    return;
  }

  const shot = calculateShot(target);
  game.gold -= selected.cost;
  game.puddingCooldowns[game.selected] = selected.cannonCooldown;
  game.projectiles.push({
    id: game.nextId++,
    kind: game.selected,
    x: SHOT_ORIGIN.x,
    y: SHOT_ORIGIN.y,
    vx: shot.vx,
    vy: shot.vy,
    radius: 16,
    power: shot.power,
  });
  addText(game, SHOT_ORIGIN.x, CANNON.y - 48, `${selected.shortName}发射!`, selected.color);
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

const drawEnemyCitadel = (ctx: CanvasRenderingContext2D, game: GameModel) => {
  ctx.save();
  const cx = ENEMY_BASE.cx;
  const baseY = GROUND_Y;
  ctx.fillStyle = "#120818";
  ctx.fillRect(cx - 46, baseY - 134, 92, 134);
  ctx.fillStyle = "#1f102c";
  ctx.fillRect(cx - 60, baseY - 94, 40, 94);
  ctx.fillRect(cx + 24, baseY - 106, 42, 106);
  ctx.fillStyle = "#2c1838";
  ctx.beginPath();
  ctx.moveTo(cx - 32, baseY - 134);
  ctx.lineTo(cx, baseY - 172);
  ctx.lineTo(cx + 32, baseY - 134);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#e85d2c";
  ctx.beginPath();
  ctx.arc(cx, baseY - 156, 23, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  const barW = 94;
  const barY = ENEMY_BASE.cy - 108;
  ctx.fillRect(cx - barW / 2, barY, barW, 9);
  const ratio = game.enemyBaseMaxHp > 0 ? clamp(game.enemyBaseHp / game.enemyBaseMaxHp, 0, 1) : 0;
  ctx.fillStyle = ratio > 0.4 ? "#ff9f1c" : ratio > 0.18 ? "#ff6978" : "#ff2d3a";
  ctx.fillRect(cx - barW / 2, barY, barW * ratio, 9);
  ctx.fillStyle = "rgba(255, 248, 232, 0.78)";
  ctx.font = "700 11px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("幽灵南瓜城", cx, barY - 8);
  ctx.restore();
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

  const shot = calculateShot(charge.target);
  let x = SHOT_ORIGIN.x;
  let y = SHOT_ORIGIN.y;
  let vx = shot.vx;
  let vy = shot.vy;

  ctx.save();
  ctx.strokeStyle = "rgba(255, 248, 232, 0.32)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(SHOT_ORIGIN.x, SHOT_ORIGIN.y);
  ctx.lineTo(shot.x, shot.y);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  for (let i = 0; i < 32; i += 1) {
    x += vx * 0.055;
    vy += GRAVITY * 0.055;
    y += vy * 0.055;
    if (y > GROUND_Y + 12 || x > WIDTH) {
      break;
    }
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, 5 - i * 0.12), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "#ffca7a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(shot.x, shot.y, 12, 0, Math.PI * 2);
  ctx.stroke();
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

  if (enemy.kind === "boss") {
    ctx.fillStyle = "#ffca7a";
    ctx.beginPath();
    ctx.moveTo(enemy.x - 28, enemy.y - 54);
    ctx.lineTo(enemy.x - 8, enemy.y - 28);
    ctx.lineTo(enemy.x, enemy.y - 58);
    ctx.lineTo(enemy.x + 8, enemy.y - 28);
    ctx.lineTo(enemy.x + 28, enemy.y - 54);
    ctx.lineTo(enemy.x + 22, enemy.y - 20);
    ctx.lineTo(enemy.x - 22, enemy.y - 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#2c183a";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y + 2, 18, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }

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

  if (enemy.kind === "armored") {
    ctx.strokeStyle = "#f6f1ff";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y - 5, enemy.radius + 6, Math.PI * 0.95, Math.PI * 2.05);
    ctx.stroke();
  }

  if (enemy.kind === "demolisher") {
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y - 6, enemy.radius + 8, Math.PI * 0.82, Math.PI * 2.18);
    ctx.stroke();
    ctx.fillStyle = "#3b2149";
    ctx.fillRect(enemy.x + 18, enemy.y - 12, 9, 38);
    ctx.fillStyle = "#f4a261";
    ctx.beginPath();
    ctx.arc(enemy.x + 22, enemy.y + 34, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  if (enemy.kind === "flying") {
    ctx.fillStyle = "rgba(205, 180, 219, 0.82)";
    ctx.beginPath();
    ctx.moveTo(enemy.x - 10, enemy.y - 22);
    ctx.quadraticCurveTo(enemy.x - 52, enemy.y - 48, enemy.x - 34, enemy.y - 4);
    ctx.quadraticCurveTo(enemy.x - 24, enemy.y - 18, enemy.x - 10, enemy.y - 8);
    ctx.moveTo(enemy.x + 10, enemy.y - 22);
    ctx.quadraticCurveTo(enemy.x + 52, enemy.y - 48, enemy.x + 34, enemy.y - 4);
    ctx.quadraticCurveTo(enemy.x + 24, enemy.y - 18, enemy.x + 10, enemy.y - 8);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 248, 232, 0.3)";
    ctx.beginPath();
    ctx.moveTo(enemy.x - 34, enemy.y + 30);
    ctx.quadraticCurveTo(enemy.x - 4, GROUND_Y - 30, enemy.x + 22, GROUND_Y - 8);
    ctx.stroke();
  }

  if (enemy.kind === "witch") {
    ctx.fillStyle = "#35204c";
    ctx.beginPath();
    ctx.moveTo(enemy.x - 24, enemy.y - 30);
    ctx.lineTo(enemy.x, enemy.y - 64);
    ctx.lineTo(enemy.x + 24, enemy.y - 30);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(enemy.x - 28, enemy.y - 31, 56, 7);
  }

  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.fillRect(enemy.x - enemy.radius, enemy.y - enemy.radius - 18, enemy.radius * 2, 6);
  ctx.fillStyle = "#ff6b6b";
  ctx.fillRect(enemy.x - enemy.radius, enemy.y - enemy.radius - 18, enemy.radius * 2 * (enemy.hp / enemy.maxHp), 6);

  if (enemy.maxShield > 0) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(enemy.x - enemy.radius, enemy.y - enemy.radius - 27, enemy.radius * 2, 5);
    ctx.fillStyle = "#8de9ff";
    ctx.fillRect(enemy.x - enemy.radius, enemy.y - enemy.radius - 27, enemy.radius * 2 * (enemy.shield / enemy.maxShield), 5);
  }

  ctx.restore();
};

const drawTower = (ctx: CanvasRenderingContext2D, tower: Tower) => {
  const stats = getTowerStats(tower.ingredients);
  const colors = getTowerColors(tower);
  const level = tower.ingredients.length;
  const width = 44 + level * 6;
  const height = 38 + level * 5;

  drawPuddingBlob(ctx, tower.x, tower.y, width, height, colors.color, colors.accent);
  ctx.fillStyle = "#251634";
  ctx.beginPath();
  ctx.arc(tower.x - 9, tower.y - 4, 3, 0, Math.PI * 2);
  ctx.arc(tower.x + 9, tower.y - 4, 3, 0, Math.PI * 2);
  ctx.fill();

  if (stats.attackRange > 0) {
    ctx.strokeStyle = "rgba(255, 209, 102, 0.2)";
    ctx.beginPath();
    ctx.arc(tower.x, tower.y, stats.attackRange, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (stats.auraSlowRadius > 0) {
    ctx.strokeStyle = "rgba(141, 233, 255, 0.2)";
    ctx.beginPath();
    ctx.arc(tower.x, tower.y, stats.auraSlowRadius, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (tower.shield > 0) {
    ctx.strokeStyle = "rgba(141, 233, 255, 0.72)";
    ctx.lineWidth = 2 + tower.shield;
    ctx.beginPath();
    ctx.arc(tower.x, tower.y, 30 + tower.shield * 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.beginPath();
  ctx.ellipse(tower.x, tower.y + 16, stats.blockRadius, 10, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = "700 10px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff8e8";
  ctx.fillText(getTowerLabel(tower), tower.x, tower.y - height / 2 - 8);

  tower.ingredients.forEach((kind, index) => {
    ctx.fillStyle = PUDDINGS[kind].color;
    ctx.beginPath();
    ctx.arc(tower.x - (tower.ingredients.length - 1) * 6 + index * 12, tower.y + height / 2 + 12, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillRect(tower.x - 24, tower.y + 30, 48, 5);
  ctx.fillStyle = "#8df7a4";
  ctx.fillRect(tower.x - 24, tower.y + 30, 48 * (tower.hp / tower.maxHp), 5);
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
  drawEnemyCitadel(ctx, game);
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
    if (game.playerWon) {
      ctx.fillText("幽灵南瓜城倒塌！", WIDTH / 2, HEIGHT / 2 - 20);
      ctx.font = "600 20px sans-serif";
      ctx.fillText("甜点王国守住了，点击右侧「重新开始」再玩一局", WIDTH / 2, HEIGHT / 2 + 24);
    } else {
      ctx.fillText("万圣幽灵吃掉了国王布丁", WIDTH / 2, HEIGHT / 2 - 20);
      ctx.font = "600 20px sans-serif";
      ctx.fillText("点击右侧重新开始，再守护一次甜点王国", WIDTH / 2, HEIGHT / 2 + 24);
    }
  }
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<GameModel>(createGame());
  const chargeRef = useRef<ChargeState>({ active: false, startedAt: 0, target: getDefaultAimTarget() });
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

  const updateAim = useCallback((event: React.PointerEvent<HTMLElement>) => {
    const point = getCanvasPoint(event);

    if (point) {
      chargeRef.current.target = point;
    }
  }, []);

  const beginCharge = useCallback((event: React.PointerEvent<HTMLElement>) => {
    event.preventDefault();
    const game = gameRef.current;
    const selected = PUDDINGS[game.selected];
    const point = getCanvasPoint(event);

    if (game.isGameOver) {
      return;
    }

    if (game.gold < selected.cost) {
      addText(game, CANNON.x + 12, CANNON.y - 56, "金币不足，等奶油布丁产钱", "#ff8fab");
      return;
    }

    if (game.puddingCooldowns[game.selected] > 0) {
      addText(game, CANNON.x + 12, CANNON.y - 56, `${selected.shortName}还要 ${game.puddingCooldowns[game.selected].toFixed(1)} 秒`, "#ffc2d1");
      return;
    }

    if (point) {
      chargeRef.current.target = point;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    chargeRef.current.active = true;
    chargeRef.current.startedAt = performance.now();
  }, []);

  const finishCharge = useCallback((event: React.PointerEvent<HTMLElement>) => {
    event.preventDefault();
    const point = getCanvasPoint(event);

    if (point) {
      chargeRef.current.target = point;
    }

    if (!chargeRef.current.active) {
      return;
    }

    const target = chargeRef.current.target;
    chargeRef.current.active = false;
    firePudding(gameRef.current, target);

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  const cancelCharge = useCallback(() => {
    chargeRef.current.active = false;
  }, []);

  const restart = useCallback(() => {
    gameRef.current = createGame();
    chargeRef.current = { active: false, startedAt: 0, target: getDefaultAimTarget() };
    setSnapshot(makeSnapshot(gameRef.current, chargeRef.current));
  }, []);

  const selected = PUDDINGS[snapshot.selected];
  const selectedIsAffordable = snapshot.gold >= selected.cost;
  const selectedIsReady = snapshot.selectedCooldown <= 0;

  return (
    <div className="app">
      <header className="hero">
        <div>
          <p className="eyebrow">Halloween Pudding Defense</p>
          <h1>布丁守卫战</h1>
          <p className="tagline">
            幽灵们万圣节讨不到糖，决定来吃国王布丁。守住国王、拆掉右侧幽灵南瓜城才能获胜：把布丁抛到最右侧城墙下可攻城，炮塔射程够远时也会自动轰城。
          </p>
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
              onPointerMove={updateAim}
              onPointerUp={finishCharge}
              onPointerCancel={cancelCharge}
              onPointerLeave={cancelCharge}
              aria-label="布丁守卫战战场"
            />
          </div>
          <div className="quick-tip">
            <strong>玩法:</strong>{" "}
            先选择布丁，按住战场拖到鼠标位置瞄准，炮口会画出一条到鼠标点的抛物线，松开后布丁沿这条曲线飞出。把落点放在战场最右侧可轰击幽灵南瓜城；国王与敌城生命见右侧面板。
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
              <span>敌城耐久</span>
              <strong>
                {snapshot.enemyBaseHp}/{snapshot.enemyBaseMaxHp}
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
                  className={`pudding-card ${snapshot.selected === pudding.kind ? "selected" : ""} ${
                    snapshot.cooldowns[pudding.kind] > 0 ? "cooling" : ""
                  }`}
                  onClick={() => selectPudding(pudding.kind)}
                  style={
                    {
                      "--pudding-color": pudding.color,
                      "--pudding-accent": pudding.accent,
                      "--cooldown": `${(snapshot.cooldowns[pudding.kind] / pudding.cannonCooldown) * 100}%`,
                    } as React.CSSProperties
                  }
                >
                  <span className="pudding-orb" />
                  <span>
                    <strong>{pudding.name}</strong>
                    <small>
                      {pudding.cost} 金币 / {pudding.cannonCooldownLabel}
                      {snapshot.cooldowns[pudding.kind] > 0 ? ` / 冷却 ${snapshot.cooldowns[pudding.kind].toFixed(1)}s` : ""}
                    </small>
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
            <div className="charge-meter" aria-label="瞄准锁定条">
              <span style={{ width: `${snapshot.chargeRatio * 100}%` }} />
            </div>
            <div className="cooldown-meter" aria-label="当前布丁冷却条">
              <span style={{ width: `${(1 - snapshot.selectedCooldownRatio) * 100}%` }} />
            </div>
            <button
              type="button"
              className="fire-button"
              disabled={!selectedIsAffordable || !selectedIsReady || snapshot.isGameOver}
              onPointerDown={beginCharge}
              onPointerUp={finishCharge}
              onPointerCancel={cancelCharge}
              onPointerLeave={cancelCharge}
            >
              {snapshot.isCharging
                ? "松开发射!"
                : !selectedIsAffordable
                  ? "金币不足"
                  : selectedIsReady
                    ? "按住后在战场拖动瞄准"
                    : `装填冷却 ${snapshot.selectedCooldown.toFixed(1)}s`}
            </button>
            <p>
              每种布丁有独立装填 CD：焦糖短、奶油中、巧克力长。切换布丁可以穿插发射，但高经济和强控制不能连续堆叠。
            </p>
            <button type="button" className="restart-button" onClick={restart}>
              {snapshot.isGameOver ? (snapshot.playerWon ? "再来一局" : "重新开始") : "重置本局"}
            </button>
          </section>

          <VueCodexHost />
        </aside>
      </main>
    </div>
  );
}
