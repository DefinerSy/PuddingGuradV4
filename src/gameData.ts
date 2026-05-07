export type PuddingKind = "caramel" | "cream" | "chocolate";
export type EnemyKind = "normal" | "ranged" | "elite" | "armored" | "witch" | "demolisher" | "flying" | "boss";
export type FusionLevel = 2 | 3;
export type SkillTag = "火力" | "防空" | "破盾" | "控制" | "经济" | "壁垒" | "全能";

export interface PuddingInfo {
  kind: PuddingKind;
  name: string;
  shortName: string;
  cost: number;
  cannonCooldown: number;
  color: string;
  accent: string;
  groundSkill: string;
  projectileSkill: string;
  cooldownLabel: string;
  cannonCooldownLabel: string;
}

export interface EnemyInfo {
  kind: EnemyKind;
  name: string;
  color: string;
  hp: number;
  speed: number;
  attack: string;
  description: string;
  counterHint?: string;
}

export interface FusionRecipe {
  key: string;
  level: FusionLevel;
  ingredients: PuddingKind[];
  name: string;
  shortName: string;
  color: string;
  accent: string;
  theme: string;
  effects: string[];
  skills?: SkillTag[];
  counters?: string[];
}

const PUDDING_ORDER: PuddingKind[] = ["caramel", "cream", "chocolate"];

const byPuddingOrder = (left: PuddingKind, right: PuddingKind) =>
  PUDDING_ORDER.indexOf(left) - PUDDING_ORDER.indexOf(right);

export const getFusionKey = (ingredients: PuddingKind[]) => [...ingredients].sort(byPuddingOrder).join("+");

export const PUDDINGS: Record<PuddingKind, PuddingInfo> = {
  caramel: {
    kind: "caramel",
    name: "焦糖布丁",
    shortName: "焦糖",
    cost: 30,
    cannonCooldown: 1.15,
    color: "#ffd166",
    accent: "#b56b20",
    groundSkill: "落地后成为布丁炮台，每隔一段时间向射程内幽灵发射布丁子弹。",
    projectileSkill: "直接砸中敌人时造成大范围伤害，并把敌人震退。",
    cooldownLabel: "1.35 秒 / 发",
    cannonCooldownLabel: "1.15 秒装填",
  },
  cream: {
    kind: "cream",
    name: "奶油布丁",
    shortName: "奶油",
    cost: 24,
    cannonCooldown: 2.2,
    color: "#fff3d7",
    accent: "#f6a8d7",
    groundSkill: "落地后定期产出金币，让玩家可以继续装填更多布丁。",
    projectileSkill: "直接砸中敌人时造成大范围小伤害，并立即生成一次金币。",
    cooldownLabel: "3 秒 / 金币",
    cannonCooldownLabel: "2.2 秒装填",
  },
  chocolate: {
    kind: "chocolate",
    name: "巧克力布丁",
    shortName: "巧克力",
    cost: 36,
    cannonCooldown: 2.8,
    color: "#7b4a2f",
    accent: "#2f1d16",
    groundSkill: "落地后定期叠加护盾，最多 3 层，可抵挡幽灵口水或碰撞伤害。",
    projectileSkill: "砸中敌人时在地面炸出巧克力泥潭，范围内敌人减速。",
    cooldownLabel: "4 秒 / 护盾",
    cannonCooldownLabel: "2.8 秒装填",
  },
};

export const FUSION_RECIPES: Record<string, FusionRecipe> = {
  "caramel+caramel": {
    key: "caramel+caramel",
    level: 2,
    ingredients: ["caramel", "caramel"],
    name: "焦糖双管炮",
    shortName: "双焦糖",
    color: "#ffb347",
    accent: "#8f4d16",
    theme: "纯焦糖火力线",
    effects: ["更快发射焦糖弹", "子弹小范围溅射", "命中会轻微震退幽灵"],
    skills: ["火力"],
    counters: ["普通/精英幽灵", "密集小怪"],
  },
  "caramel+cream": {
    key: "caramel+cream",
    level: 2,
    ingredients: ["caramel", "cream"],
    name: "焦糖奶油机枪",
    shortName: "糖霜炮",
    color: "#ffe39b",
    accent: "#d27a46",
    theme: "输出转经济",
    effects: ["保留焦糖射击", "子弹命中掉落少量金币", "攻击频率略高"],
    skills: ["火力", "防空", "经济"],
    counters: ["蝙蝠飞行幽灵", "经济压力波次"],
  },
  "caramel+chocolate": {
    key: "caramel+chocolate",
    level: 2,
    ingredients: ["caramel", "chocolate"],
    name: "熔岩巧克力炮",
    shortName: "熔岩炮",
    color: "#c8793b",
    accent: "#3a1d14",
    theme: "伤害加控制",
    effects: ["焦糖弹变成熔岩弹", "命中区域减速", "塔体生命提高"],
    skills: ["火力", "破盾", "控制"],
    counters: ["盾锤拆迁幽灵", "南瓜幽灵王护盾"],
  },
  "cream+cream": {
    key: "cream+cream",
    level: 2,
    ingredients: ["cream", "cream"],
    name: "奶油金库",
    shortName: "金库",
    color: "#fff0b8",
    accent: "#f08ac6",
    theme: "纯奶油经济线",
    effects: ["产金币更快", "单次金币更多", "合成时立即返还一笔金币"],
    skills: ["经济"],
    counters: ["高消耗布丁合成路线"],
  },
  "cream+chocolate": {
    key: "cream+chocolate",
    level: 2,
    ingredients: ["cream", "chocolate"],
    name: "可可奶油银行",
    shortName: "可可银行",
    color: "#d7a66d",
    accent: "#4f2a1f",
    theme: "经济加防御",
    effects: ["持续产金币", "周期性叠护盾", "被攻击时更能拖住幽灵"],
    skills: ["经济", "壁垒"],
    counters: ["远程幽灵", "女巫幽灵"],
  },
  "chocolate+chocolate": {
    key: "chocolate+chocolate",
    level: 2,
    ingredients: ["chocolate", "chocolate"],
    name: "黑巧壁垒",
    shortName: "黑巧墙",
    color: "#5c3428",
    accent: "#170d0a",
    theme: "纯巧克力防线",
    effects: ["更高生命与阻挡半径", "护盾上限提高", "附近幽灵轻微减速"],
    skills: ["壁垒", "控制"],
    counters: ["盾锤拆迁幽灵", "精英幽灵"],
  },
  "caramel+caramel+caramel": {
    key: "caramel+caramel+caramel",
    level: 3,
    ingredients: ["caramel", "caramel", "caramel"],
    name: "焦糖流星塔",
    shortName: "流星塔",
    color: "#ff9f1c",
    accent: "#6f310f",
    theme: "纯输出终点",
    effects: ["高速发射高伤焦糖弹", "大范围溅射", "击中时明显震退敌群"],
    skills: ["火力", "防空"],
    counters: ["蝙蝠飞行幽灵", "密集小怪", "精英幽灵"],
  },
  "caramel+caramel+cream": {
    key: "caramel+caramel+cream",
    level: 3,
    ingredients: ["caramel", "caramel", "cream"],
    name: "焦糖奶油加农",
    shortName: "招财加农",
    color: "#ffc86b",
    accent: "#a55725",
    theme: "主输出副经济",
    effects: ["强力溅射炮击", "击中敌人额外产金币", "适合清怪后滚雪球"],
    skills: ["火力", "防空", "经济"],
    counters: ["蝙蝠飞行幽灵", "普通/远程混合波"],
  },
  "caramel+caramel+chocolate": {
    key: "caramel+caramel+chocolate",
    level: 3,
    ingredients: ["caramel", "caramel", "chocolate"],
    name: "焦糖熔岩堡",
    shortName: "熔岩堡",
    color: "#b9652d",
    accent: "#25110b",
    theme: "主输出副控制",
    effects: ["溅射弹附带减速泥点", "生命值显著提高", "更适合顶住精英幽灵"],
    skills: ["火力", "破盾", "控制"],
    counters: ["盾锤拆迁幽灵", "南瓜幽灵王", "护甲幽灵"],
  },
  "caramel+cream+cream": {
    key: "caramel+cream+cream",
    level: 3,
    ingredients: ["caramel", "cream", "cream"],
    name: "糖霜赏金炮",
    shortName: "赏金炮",
    color: "#ffe6ad",
    accent: "#d96b9f",
    theme: "主经济副输出",
    effects: ["普通射击也会返金币", "产金币速度很高", "适合早期铺经济"],
    skills: ["经济", "防空", "火力"],
    counters: ["蝙蝠飞行幽灵", "金币短缺局面"],
  },
  "caramel+cream+chocolate": {
    key: "caramel+cream+chocolate",
    level: 3,
    ingredients: ["caramel", "cream", "chocolate"],
    name: "万圣三拼布丁",
    shortName: "三拼塔",
    color: "#caa472",
    accent: "#5d2d24",
    theme: "全能终点",
    effects: ["射击、产钱、护盾全部保留", "命中同时返金币并减速", "阻挡能力均衡"],
    skills: ["全能", "火力", "防空", "破盾", "控制", "经济", "壁垒"],
    counters: ["所有后期干扰敌人"],
  },
  "caramel+chocolate+chocolate": {
    key: "caramel+chocolate+chocolate",
    level: 3,
    ingredients: ["caramel", "chocolate", "chocolate"],
    name: "可可破甲炮",
    shortName: "破甲炮",
    color: "#8a4f32",
    accent: "#1f100c",
    theme: "主防御副输出",
    effects: ["生命和护盾很高", "熔岩弹持续减速", "能长期卡住高血量敌人"],
    skills: ["壁垒", "破盾", "控制"],
    counters: ["盾锤拆迁幽灵", "护甲幽灵", "Boss 推进"],
  },
  "cream+cream+cream": {
    key: "cream+cream+cream",
    level: 3,
    ingredients: ["cream", "cream", "cream"],
    name: "奶油皇家金库",
    shortName: "皇家金库",
    color: "#fff7cf",
    accent: "#ef7bbb",
    theme: "纯经济终点",
    effects: ["最快金币产出", "合成时大量返金币", "适合后排安全位置"],
    skills: ["经济"],
    counters: ["快速补出对策塔"],
  },
  "cream+cream+chocolate": {
    key: "cream+cream+chocolate",
    level: 3,
    ingredients: ["cream", "cream", "chocolate"],
    name: "奶油护金塔",
    shortName: "护金塔",
    color: "#e8c487",
    accent: "#633527",
    theme: "主经济副防御",
    effects: ["高金币产出", "护盾上限提高", "被打时比纯金库更稳"],
    skills: ["经济", "壁垒"],
    counters: ["远程/女巫消耗", "拆迁前排后的补线"],
  },
  "cream+chocolate+chocolate": {
    key: "cream+chocolate+chocolate",
    level: 3,
    ingredients: ["cream", "chocolate", "chocolate"],
    name: "甜心巧克力堡",
    shortName: "甜心堡",
    color: "#9a6649",
    accent: "#27130e",
    theme: "主防御副经济",
    effects: ["很强阻挡和护盾", "仍会稳定产金币", "周围敌人会被巧克力香气拖慢"],
    skills: ["壁垒", "控制", "经济"],
    counters: ["精英幽灵", "拆迁幽灵推进"],
  },
  "chocolate+chocolate+chocolate": {
    key: "chocolate+chocolate+chocolate",
    level: 3,
    ingredients: ["chocolate", "chocolate", "chocolate"],
    name: "巧克力城墙",
    shortName: "城墙",
    color: "#3a2119",
    accent: "#090504",
    theme: "纯防御终点",
    effects: ["最高生命与阻挡半径", "最高护盾上限", "持续减速附近幽灵"],
    skills: ["壁垒", "控制"],
    counters: ["盾锤拆迁幽灵", "Boss 冲城"],
  },
};

export const FUSION_TREE = Object.values(FUSION_RECIPES);

export const getFusionRecipe = (ingredients: PuddingKind[]) => FUSION_RECIPES[getFusionKey(ingredients)];

export const ENEMIES: Record<EnemyKind, EnemyInfo> = {
  normal: {
    kind: "normal",
    name: "普通幽灵",
    color: "#d8e7ff",
    hp: 52,
    speed: 52,
    attack: "近战",
    description: "讨不到糖就直奔国王布丁，移动和血量都比较平均。",
    counterHint: "任何输出塔都能处理。",
  },
  ranged: {
    kind: "ranged",
    name: "远程幽灵",
    color: "#c7f9cc",
    hp: 42,
    speed: 38,
    attack: "抛物线口水",
    description: "会在远处吐出口水，优先攻击附近布丁，否则攻击国王布丁。",
    counterHint: "用焦糖火力尽快击退，或用奶油巧克力系护盾吸收消耗。",
  },
  elite: {
    kind: "elite",
    name: "精英幽灵",
    color: "#e0b1ff",
    hp: 130,
    speed: 68,
    attack: "高血量近战",
    description: "血量很高、速度稍快，碰到国王时会造成更重伤害。",
    counterHint: "需要高火力或巧克力控制减速。",
  },
  armored: {
    kind: "armored",
    name: "护甲幽灵",
    color: "#9bb1ff",
    hp: 190,
    speed: 34,
    attack: "重甲推进",
    description: "披着糖果桶盔甲缓慢推进，生命很高，专门消耗前排布丁塔。",
    counterHint: "用熔岩/控制路线持续减速，再用高火力击穿。",
  },
  witch: {
    kind: "witch",
    name: "女巫幽灵",
    color: "#b9fbc0",
    hp: 92,
    speed: 44,
    attack: "强化口水",
    description: "更强的远程敌人，会从远处连续吐出腐蚀口水攻击布丁防线。",
    counterHint: "用防空/远程火力提前处理，或用护盾经济塔顶住消耗。",
  },
  demolisher: {
    kind: "demolisher",
    name: "盾锤拆迁幽灵",
    color: "#f4a261",
    hp: 240,
    speed: 36,
    attack: "护盾拆塔",
    description: "后期出现的拆迁单位，自带一层幽灵护盾，碰到布丁塔时会造成高额塔伤害。",
    counterHint: "需要焦糖+巧克力的破盾技能，或纯巧克力壁垒减伤抗拆。",
  },
  flying: {
    kind: "flying",
    name: "蝙蝠飞行幽灵",
    color: "#cdb4db",
    hp: 76,
    speed: 86,
    attack: "飞越防线",
    description: "飞行单位会越过地面布丁塔，不会被阻挡，需要用炮台射击或手动抛射拦截。",
    counterHint: "需要焦糖+奶油系防空塔，或手动瞄准抛射拦截。",
  },
  boss: {
    kind: "boss",
    name: "南瓜幽灵王",
    color: "#ff7a3d",
    hp: 720,
    speed: 30,
    attack: "Boss 冲城",
    description: "每隔数波出现一次的巨型 Boss，生命极高，攻击布丁塔和国王都非常痛。",
    counterHint: "需要破盾、控制、壁垒与经济补线一起应对。",
  },
};

export const PUDDING_LIST = Object.values(PUDDINGS);
export const ENEMY_LIST = Object.values(ENEMIES);
