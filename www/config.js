// ============================================================================
//  《暗影防线：复仇试玩版》游戏数值配置文件
//  提示：你可以直接用记事本或代码编辑器修改这里的数字，
//        保存后在 iPhone 上刷新网页，改动就会立刻生效！
// ============================================================================

window.GAME_CONFIG = {
  // -------- 基础开局设置 --------
  title: "暗影防线：复仇 Demo",
  stageName: "第1关 · 矮人矿洞入口",
  startGold: 250,          // 初始金币（参考王国保卫战复仇第1关：250）
  startLives: 20,          // 初始生命（漏掉20个敌人失败）
  sellRefundRatio: 0.75,   // 出售防御塔返还金币比例（75%）
  earlyWaveBonusPerSec: 2, // 提前召唤下一波，每秒奖励的金币

  // -------- 4种暗黑军团防御塔（参考 KRV 初始4塔） --------
  towers: {
    archer: {
      id: "archer",
      name: "暗影弓手",
      shortName: "弓手",
      role: "快速物理点射",
      color: "#a855f7",
      accent: "#e9d5ff",
      levels: [
        { name: "暗影弓手 Lv.1", cost: 80,  range: 170, damage: 11, cooldown: 0.65, projSpeed: 540 },
        { name: "暗影神射 Lv.2", cost: 110, range: 195, damage: 18, cooldown: 0.56, projSpeed: 580 },
        { name: "暗影裁决 Lv.3", cost: 160, range: 220, damage: 28, cooldown: 0.48, projSpeed: 640 }
      ]
    },
    barrack: {
      id: "barrack",
      name: "兽人兵营",
      shortName: "兵营",
      role: "召唤3名兽人拦截",
      color: "#22c55e",
      accent: "#bbf7d0",
      levels: [
        { name: "兽人营地 Lv.1", cost: 70,  range: 145, unitHp: 65,  unitDamage: 6,  unitArmor: 0.10, respawn: 9,  cooldown: 1.0 },
        { name: "兽人斗士 Lv.2", cost: 105, range: 160, unitHp: 110, unitDamage: 10, unitArmor: 0.20, respawn: 8,  cooldown: 0.95 },
        { name: "兽人督军 Lv.3", cost: 155, range: 175, unitHp: 170, unitDamage: 16, unitArmor: 0.35, respawn: 7,  cooldown: 0.9 }
      ]
    },
    mage: {
      id: "mage",
      name: "炼狱法师",
      shortName: "法师",
      role: "魔法破甲高伤",
      color: "#f97316",
      accent: "#fed7aa",
      levels: [
        { name: "炼狱术士 Lv.1", cost: 100, range: 160, damage: 24, cooldown: 1.35, projSpeed: 390, armorShred: 0.15 },
        { name: "业火法师 Lv.2", cost: 140, range: 180, damage: 40, cooldown: 1.25, projSpeed: 420, armorShred: 0.25 },
        { name: "地狱领主 Lv.3", cost: 190, range: 205, damage: 64, cooldown: 1.12, projSpeed: 460, armorShred: 0.35 }
      ]
    },
    rocket: {
      id: "rocket",
      name: "火箭骑兵",
      shortName: "炮塔",
      role: "范围爆炸清群怪",
      color: "#ef4444",
      accent: "#fecaca",
      levels: [
        { name: "哥布林炮塔 Lv.1", cost: 120, range: 175, damage: 22, splash: 68, cooldown: 2.1, projSpeed: 320 },
        { name: "重装火箭 Lv.2",   cost: 160, range: 195, damage: 38, splash: 80, cooldown: 1.95, projSpeed: 350 },
        { name: "末日礼花 Lv.3",   cost: 215, range: 215, damage: 60, splash: 96, cooldown: 1.8, projSpeed: 380 }
      ]
    }
  },

  // -------- 英雄设置（参考初始兽人英雄 维鲁克） --------
  hero: {
    name: "维鲁克",
    title: "兽人战将",
    maxHp: 280,
    damage: 20,
    armor: 0.25,
    attackCooldown: 0.85,
    moveSpeed: 125,
    regenPerSec: 18,
    respawnTime: 14,
    engageRange: 65,
    spawnPos: { x: 110, y: 297 }
  },

  // -------- 两大主动技能（屏幕右下角） --------
  skills: {
    soulImpact: {
      name: "灵魂冲击",
      cooldown: 28,
      damage: 115,
      radius: 95
    },
    reinforcements: {
      name: "恶魔援军",
      cooldown: 6,
      duration: 18,
      unitCount: 2,
      unitHp: 75,
      unitDamage: 8
    }
  },

  // -------- 敌人类型（参考第1关矮人部队） --------
  enemies: {
    bruiser: {
      name: "矮人壮汉",
      hp: 65,
      speed: 52,
      armor: 0.0,       // 物理护甲（0~1）
      magicRes: 0.0,    // 魔法抗性（0~1）
      damage: 7,
      attackCooldown: 1.0,
      gold: 8,
      livesCost: 1,
      radius: 13,
      color: "#3b82f6",
      helmetColor: "#cbd5e1"
    },
    warhammer_guard: {
      name: "战锤护卫",
      hp: 155,
      speed: 38,
      armor: 0.45,      // 高物防，推荐用「炼狱法师」打！
      magicRes: 0.0,
      damage: 13,
      attackCooldown: 1.15,
      gold: 16,
      livesCost: 1,
      radius: 16,
      color: "#1d4ed8",
      helmetColor: "#facc15"
    },
    dwarf_boss: {
      name: "铁须督军",
      hp: 760,
      speed: 28,
      armor: 0.35,
      magicRes: 0.15,
      damage: 26,
      attackCooldown: 1.3,
      gold: 80,
      livesCost: 5,
      radius: 23,
      color: "#b45309",
      helmetColor: "#fef08a",
      isBoss: true
    }
  },

  // -------- 6波敌人配置（参考 KRV 第1关 6 波节奏） --------
  waves: [
    {
      name: "第1波：先头部队",
      groups: [
        { type: "bruiser", count: 6, interval: 1.15, delay: 0 },
        { type: "bruiser", count: 4, interval: 0.85, delay: 2.2 }
      ]
    },
    {
      name: "第2波：矮人增援",
      groups: [
        { type: "bruiser", count: 8, interval: 0.9, delay: 0 },
        { type: "bruiser", count: 6, interval: 0.7, delay: 2.0 }
      ]
    },
    {
      name: "第3波：矿洞突袭",
      groups: [
        { type: "bruiser", count: 10, interval: 0.72, delay: 0 },
        { type: "warhammer_guard", count: 2, interval: 1.6, delay: 1.5 },
        { type: "bruiser", count: 8, interval: 0.55, delay: 1.8 }
      ]
    },
    {
      name: "第4波：重甲战锤",
      groups: [
        { type: "warhammer_guard", count: 3, interval: 1.5, delay: 0 },
        { type: "bruiser", count: 8, interval: 0.65, delay: 1.0 },
        { type: "warhammer_guard", count: 4, interval: 1.35, delay: 1.8 }
      ]
    },
    {
      name: "第5波：钢铁推进",
      groups: [
        { type: "warhammer_guard", count: 5, interval: 1.2, delay: 0 },
        { type: "bruiser", count: 12, interval: 0.5, delay: 0.8 },
        { type: "warhammer_guard", count: 5, interval: 1.1, delay: 1.5 }
      ]
    },
    {
      name: "第6波：铁须督军总攻",
      groups: [
        { type: "bruiser", count: 10, interval: 0.5, delay: 0 },
        { type: "warhammer_guard", count: 5, interval: 1.0, delay: 1.0 },
        { type: "dwarf_boss", count: 1, interval: 1.0, delay: 1.5 },
        { type: "warhammer_guard", count: 4, interval: 0.9, delay: 1.0 },
        { type: "bruiser", count: 12, interval: 0.4, delay: 0.8 }
      ]
    }
  ],

  // -------- 第1关地图几何（参考 KRV Level 1 实际路径和8个建塔点，1024x640逻辑画布） --------
  map: {
    width: 1024,
    height: 640,
    // 敌人从右侧矮人矿洞走到左侧暗影传送门
    path: [
      { x: 990, y: 112 },
      { x: 925, y: 130 },
      { x: 860, y: 162 },
      { x: 800, y: 198 },
      { x: 748, y: 235 },
      { x: 703, y: 278 },
      { x: 670, y: 332 },
      { x: 633, y: 383 },
      { x: 574, y: 407 },
      { x: 511, y: 415 },
      { x: 449, y: 405 },
      { x: 398, y: 368 },
      { x: 368, y: 311 },
      { x: 331, y: 261 },
      { x: 269, y: 253 },
      { x: 215, y: 286 },
      { x: 152, y: 305 },
      { x: 87,  y: 305 },
      { x: 20,  y: 298 }
    ],
    // 8 个建塔点位（带默认兵营集结点）
    spots: [
      { id: 0, x: 518, y: 486, rallyX: 506, rallyY: 412 },
      { id: 1, x: 348, y: 446, rallyX: 416, rallyY: 385 },
      { id: 2, x: 744, y: 416, rallyX: 668, rallyY: 336 },
      { id: 3, x: 562, y: 332, rallyX: 576, rallyY: 404 },
      { id: 4, x: 468, y: 325, rallyX: 402, rallyY: 360 },
      { id: 5, x: 286, y: 332, rallyX: 255, rallyY: 264 },
      { id: 6, x: 162, y: 386, rallyX: 175, rallyY: 302 },
      { id: 7, x: 148, y: 218, rallyX: 130, rallyY: 304 }
    ]
  }
};
