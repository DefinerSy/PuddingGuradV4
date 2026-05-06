export type PuddingKind = "caramel" | "cream" | "chocolate";
export type EnemyKind = "normal" | "ranged" | "elite";

export interface PuddingInfo {
  kind: PuddingKind;
  name: string;
  shortName: string;
  cost: number;
  color: string;
  accent: string;
  groundSkill: string;
  projectileSkill: string;
  cooldownLabel: string;
}

export interface EnemyInfo {
  kind: EnemyKind;
  name: string;
  color: string;
  hp: number;
  speed: number;
  attack: string;
  description: string;
}

export const PUDDINGS: Record<PuddingKind, PuddingInfo> = {
  caramel: {
    kind: "caramel",
    name: "焦糖布丁",
    shortName: "焦糖",
    cost: 30,
    color: "#ffd166",
    accent: "#b56b20",
    groundSkill: "落地后成为布丁炮台，每隔一段时间向射程内幽灵发射布丁子弹。",
    projectileSkill: "直接砸中敌人时造成大范围伤害，并把敌人震退。",
    cooldownLabel: "1.35 秒 / 发",
  },
  cream: {
    kind: "cream",
    name: "奶油布丁",
    shortName: "奶油",
    cost: 24,
    color: "#fff3d7",
    accent: "#f6a8d7",
    groundSkill: "落地后定期产出金币，让玩家可以继续装填更多布丁。",
    projectileSkill: "直接砸中敌人时造成大范围小伤害，并立即生成一次金币。",
    cooldownLabel: "3 秒 / 金币",
  },
  chocolate: {
    kind: "chocolate",
    name: "巧克力布丁",
    shortName: "巧克力",
    cost: 36,
    color: "#7b4a2f",
    accent: "#2f1d16",
    groundSkill: "落地后定期叠加护盾，最多 3 层，可抵挡幽灵口水或碰撞伤害。",
    projectileSkill: "砸中敌人时在地面炸出巧克力泥潭，范围内敌人减速。",
    cooldownLabel: "4 秒 / 护盾",
  },
};

export const ENEMIES: Record<EnemyKind, EnemyInfo> = {
  normal: {
    kind: "normal",
    name: "普通幽灵",
    color: "#d8e7ff",
    hp: 52,
    speed: 52,
    attack: "近战",
    description: "讨不到糖就直奔国王布丁，移动和血量都比较平均。",
  },
  ranged: {
    kind: "ranged",
    name: "远程幽灵",
    color: "#c7f9cc",
    hp: 42,
    speed: 38,
    attack: "抛物线口水",
    description: "会在远处吐出口水，优先攻击附近布丁，否则攻击国王布丁。",
  },
  elite: {
    kind: "elite",
    name: "精英幽灵",
    color: "#e0b1ff",
    hp: 130,
    speed: 68,
    attack: "高血量近战",
    description: "血量很高、速度稍快，碰到国王时会造成更重伤害。",
  },
};

export const PUDDING_LIST = Object.values(PUDDINGS);
export const ENEMY_LIST = Object.values(ENEMIES);
