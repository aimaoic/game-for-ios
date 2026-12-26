// ============================================================================
//  《暗影防线：复仇 Demo》核心引擎（暗黑奇幻手绘重制版 · 60fps Canvas + iPhone 适配）
// ============================================================================
(() => {
  const CFG = window.GAME_CONFIG;
  const SFX = window.SFX;
  const MAP_W = CFG.map.width;
  const MAP_H = CFG.map.height;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // 受击闪白离屏合成画布（避免纯色圆圈，精确对精灵剪影闪白）
  const flashCanvas = document.createElement("canvas");
  flashCanvas.width = 160;
  flashCanvas.height = 160;
  const flashCtx = flashCanvas.getContext("2d");

  // HUD 元素
  const elLives = document.getElementById("hudLives");
  const elGold = document.getElementById("hudGold");
  const elWave = document.getElementById("hudWave");
  const btnSpeed = document.getElementById("btnSpeed");
  const btnPause = document.getElementById("btnPause");
  const btnSound = document.getElementById("btnSound");
  const btnRestart = document.getElementById("btnRestart");
  const btnHero = document.getElementById("btnHero");
  const heroHpFill = document.getElementById("heroHpFill");
  const heroCdMask = document.getElementById("heroCdMask");
  const btnReinforce = document.getElementById("btnReinforce");
  const reinforceCdMask = document.getElementById("reinforceCdMask");
  const btnMeteor = document.getElementById("btnMeteor");
  const meteorCdMask = document.getElementById("meteorCdMask");
  const btnWave = document.getElementById("btnWave");
  const btnWaveText = document.getElementById("btnWaveText");
  const elToast = document.getElementById("toast");
  const overlay = document.getElementById("overlay");
  const modalTitle = document.getElementById("modalTitle");
  const modalSubtitle = document.getElementById("modalSubtitle");
  const modalTips = document.getElementById("modalTips");
  const modalAction = document.getElementById("modalAction");

  // ==================== 高清手绘美术资产加载（带安全降级） ====================
  const ASSET_KEYS = [
    "map_bg",
    "build_pad",
    "landmark_portal",
    "landmark_mine",
    "tower_archer_1", "tower_archer_2", "tower_archer_3",
    "tower_barrack_1", "tower_barrack_2", "tower_barrack_3",
    "tower_mage_1", "tower_mage_2", "tower_mage_3",
    "tower_rocket_1", "tower_rocket_2", "tower_rocket_3",
    "hero_veruk",
    "ally_orc",
    "ally_imp",
    "enemy_bruiser",
    "enemy_warhammer",
    "enemy_boss",
    "icon_archer",
    "icon_barrack",
    "icon_mage",
    "icon_rocket",
    "icon_upgrade",
    "icon_sell",
    "icon_rally"
  ];

  const SPRITES = {};
  for (const key of ASSET_KEYS) {
    const img = new Image();
    img.decoding = "async";
    img.src = `./assets/${key}.png`;
    SPRITES[key] = img;
  }

  function getSprite(key) {
    const img = SPRITES[key];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  // 工具函数
  const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // 预计算路径累积长度，方便精准按速度沿路线移动
  const pathPts = CFG.map.path;
  const pathSegs = [];
  let totalPathLen = 0;
  for (let i = 0; i < pathPts.length - 1; i++) {
    const a = pathPts[i], b = pathPts[i + 1];
    const len = dist(a.x, a.y, b.x, b.y);
    pathSegs.push({ a, b, len, start: totalPathLen, end: totalPathLen + len });
    totalPathLen += len;
  }

  function pointOnPath(d) {
    const clamped = clamp(d, 0, totalPathLen);
    for (let i = 0; i < pathSegs.length; i++) {
      const s = pathSegs[i];
      if (clamped <= s.end || i === pathSegs.length - 1) {
        const t = s.len > 0 ? (clamped - s.start) / s.len : 0;
        return {
          x: lerp(s.a.x, s.b.x, t),
          y: lerp(s.a.y, s.b.y, t),
          dx: s.b.x - s.a.x,
          dy: s.b.y - s.a.y
        };
      }
    }
    return { x: pathPts[0].x, y: pathPts[0].y, dx: -1, dy: 0 };
  }

  // 备用装饰（仅当 map_bg 尚未加载或失败时启用）
  const fallbackProps = [];
  function generateFallbackProps() {
    fallbackProps.length = 0;
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const tooCloseToPath = (x, y, minD) => {
      for (let d = 0; d <= totalPathLen; d += 22) {
        const p = pointOnPath(d);
        if (dist(x, y, p.x, p.y) < minD) return true;
      }
      return false;
    };
    for (let i = 0; i < 50; i++) {
      const x = 40 + rand() * (MAP_W - 80);
      const y = 45 + rand() * (MAP_H - 95);
      if (tooCloseToPath(x, y, 52)) continue;
      if (CFG.map.spots.some((s) => dist(x, y, s.x, s.y) < 58)) continue;
      fallbackProps.push({ x, y, type: rand() < 0.72 ? "pine" : "rock", scale: 0.75 + rand() * 0.5 });
    }
    fallbackProps.sort((a, b) => a.y - b.y);
  }
  generateFallbackProps();

  // Toast 提示
  let toastTimer = null;
  function showToast(msg, duration = 2000) {
    elToast.textContent = msg;
    elToast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.remove("show"), duration);
  }

  // 游戏状态
  let state = null;
  let nextId = 1;

  function createInitialState() {
    nextId = 1;
    const heroCfg = CFG.hero;
    return {
      gold: CFG.startGold,
      lives: CFG.startLives,
      waveIndex: -1,
      waveCountdown: 0,
      spawningQueue: [],
      waveActive: false,
      paused: false,
      speed: 1,
      gameOver: false,
      victory: false,
      time: 0,
      shake: 0,

      spots: CFG.map.spots.map((s) => ({
        id: s.id,
        x: s.x,
        y: s.y,
        rallyX: s.rallyX,
        rallyY: s.rallyY,
        tower: null
      })),

      enemies: [],
      allies: [],
      projectiles: [],
      decals: [],
      effects: [],
      floatTexts: [],

      hero: {
        id: "hero",
        isHero: true,
        name: heroCfg.name,
        x: heroCfg.spawnPos.x,
        y: heroCfg.spawnPos.y,
        targetX: heroCfg.spawnPos.x,
        targetY: heroCfg.spawnPos.y,
        hp: heroCfg.maxHp,
        maxHp: heroCfg.maxHp,
        damage: heroCfg.damage,
        armor: heroCfg.armor,
        attackTimer: 0,
        attackCooldown: heroCfg.attackCooldown,
        moveSpeed: heroCfg.moveSpeed,
        regenPerSec: heroCfg.regenPerSec,
        alive: true,
        respawnTimer: 0,
        engagedEnemyId: null,
        facing: 1,
        walkPhase: 0,
        attackAnim: 0
      },

      cdMeteor: 0,
      cdReinforce: 0,

      mode: null,
      rallySpotId: null,
      radialMenu: null
    };
  }

  function resetGame(hideModal = true) {
    state = createInitialState();
    btnSpeed.textContent = "1x";
    btnSpeed.classList.remove("active");
    btnPause.textContent = "暂停";
    btnPause.classList.remove("active");
    updateModeUI();
    updateHUD();
    if (hideModal) overlay.classList.add("hidden");
  }

  // ==================== 坐标缩放与自适应 ====================
  let renderScale = 1;
  function resizeCanvas() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = Math.min(vw / MAP_W, vh / MAP_H);
    renderScale = scale;
    const cssW = Math.floor(MAP_W * scale);
    const cssH = Math.floor(MAP_H * scale);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.style.width = cssW + "px";
    canvas.style.height = cssH + "px";
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    ctx.setTransform(canvas.width / MAP_W, 0, 0, canvas.height / MAP_H, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
  }
  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("orientationchange", () => setTimeout(resizeCanvas, 120));
  resizeCanvas();

  function clientToMap(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * MAP_W,
      y: ((clientY - rect.top) / rect.height) * MAP_H
    };
  }

  // ==================== 经典王国保卫战轮盘菜单 ====================
  function openSpotMenu(spot) {
    state.mode = null;
    updateModeUI();
    const cx = clamp(spot.x, 128, MAP_W - 128);
    const cy = clamp(spot.y, 128, MAP_H - 128);
    const r = 78;
    const items = [];

    if (!spot.tower) {
      const order = [
        { key: "archer",  angle: -Math.PI * 0.75, iconKey: "icon_archer" },
        { key: "barrack", angle: -Math.PI * 0.25, iconKey: "icon_barrack" },
        { key: "mage",    angle:  Math.PI * 0.75, iconKey: "icon_mage" },
        { key: "rocket",  angle:  Math.PI * 0.25, iconKey: "icon_rocket" }
      ];
      for (const o of order) {
        const def = CFG.towers[o.key];
        const lv0 = def.levels[0];
        items.push({
          action: "build",
          towerType: o.key,
          x: cx + Math.cos(o.angle) * r,
          y: cy + Math.sin(o.angle) * r,
          radius: 35,
          label: def.shortName,
          sub: lv0.cost + "金",
          cost: lv0.cost,
          iconKey: o.iconKey,
          color: def.color
        });
      }
    } else {
      const t = spot.tower;
      const def = CFG.towers[t.type];
      const nextLv = def.levels[t.level + 1];
      items.push({
        action: "upgrade",
        x: cx,
        y: cy - r,
        radius: 36,
        label: nextLv ? "升级" : "满级",
        sub: nextLv ? nextLv.cost + "金" : "MAX",
        cost: nextLv ? nextLv.cost : Infinity,
        iconKey: "icon_upgrade",
        color: nextLv ? "#eab308" : "#64748b",
        disabled: !nextLv
      });

      const refund = Math.floor(t.totalInvested * CFG.sellRefundRatio);
      items.push({
        action: "sell",
        x: cx,
        y: cy + r,
        radius: 32,
        label: "出售",
        sub: "+" + refund,
        cost: 0,
        iconKey: "icon_sell",
        color: "#dc2626"
      });

      if (t.type === "barrack") {
        items.push({
          action: "rally",
          x: cx + r,
          y: cy,
          radius: 32,
          label: "集结",
          sub: "调位",
          cost: 0,
          iconKey: "icon_rally",
          color: "#22c55e"
        });
      }
    }

    state.radialMenu = { spotId: spot.id, cx, cy, openT: 0, items };
  }

  function spawnBuildVfx(x, y, mainColor, isUpgrade = false) {
    // 施工烟尘圈
    for (let i = 0; i < (isUpgrade ? 12 : 8); i++) {
      const ang = (Math.PI * 2 * i) / (isUpgrade ? 12 : 8) + Math.random() * 0.3;
      const spd = 24 + Math.random() * 48;
      state.effects.push({
        kind: "smoke",
        x: x + Math.cos(ang) * 14,
        y: y + Math.sin(ang) * 8 + 4,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.5 - 12,
        color: isUpgrade ? "#fde047" : "#d6c7ae",
        size: 7 + Math.random() * 6,
        t: 0,
        dur: 0.45 + Math.random() * 0.2
      });
    }
    // 上升金色符文星屑
    for (let i = 0; i < (isUpgrade ? 16 : 10); i++) {
      state.effects.push({
        kind: "spark",
        x: x + (Math.random() - 0.5) * 44,
        y: y + (Math.random() - 0.5) * 18,
        vx: (Math.random() - 0.5) * 18,
        vy: -55 - Math.random() * 65,
        color: i % 2 === 0 ? "#fef08a" : mainColor,
        size: 2.5 + Math.random() * 2.5,
        t: 0,
        dur: 0.55 + Math.random() * 0.25
      });
    }
    state.effects.push({
      kind: "ring",
      x, y: y + 4,
      r: isUpgrade ? 56 : 44,
      color: isUpgrade ? "#fde047" : mainColor,
      t: 0,
      dur: 0.35
    });
  }

  function buildTower(spot, type) {
    const def = CFG.towers[type];
    const lv0 = def.levels[0];
    if (state.gold < lv0.cost) {
      showToast("金币不足，需要 " + lv0.cost + " 金币！");
      return;
    }
    state.gold -= lv0.cost;
    const tower = {
      id: nextId++,
      spotId: spot.id,
      type,
      level: 0,
      x: spot.x,
      y: spot.y,
      rallyX: spot.rallyX,
      rallyY: spot.rallyY,
      totalInvested: lv0.cost,
      cooldownTimer: 0.2,
      respawnTimers: [0, 0, 0],
      attackAnim: 0,
      buildAnim: 1
    };
    spot.tower = tower;
    SFX.playBuild();
    spawnBuildVfx(spot.x, spot.y, def.color, false);
    addFloatText(spot.x, spot.y - 38, def.name, "#fef08a");

    if (type === "barrack") {
      spawnBarrackSquad(tower);
    }
    state.radialMenu = null;
    updateHUD();
  }

  function upgradeTower(spot) {
    const t = spot.tower;
    if (!t) return;
    const def = CFG.towers[t.type];
    const nextLv = def.levels[t.level + 1];
    if (!nextLv) return;
    if (state.gold < nextLv.cost) {
      showToast("金币不足，升级需要 " + nextLv.cost + " 金币！");
      return;
    }
    state.gold -= nextLv.cost;
    t.level += 1;
    t.totalInvested += nextLv.cost;
    t.buildAnim = 1;
    SFX.playBuild();
    spawnBuildVfx(t.x, t.y, def.color, true);
    addFloatText(t.x, t.y - 42, nextLv.name, "#fde047");

    if (t.type === "barrack") {
      for (const a of state.allies) {
        if (a.towerId === t.id) {
          a.maxHp = nextLv.unitHp;
          a.hp = nextLv.unitHp;
          a.damage = nextLv.unitDamage;
          a.armor = nextLv.unitArmor;
        }
      }
      spawnBarrackSquad(t);
    }
    state.radialMenu = null;
    updateHUD();
  }

  function sellTower(spot) {
    const t = spot.tower;
    if (!t) return;
    const refund = Math.floor(t.totalInvested * CFG.sellRefundRatio);
    state.gold += refund;
    for (const a of state.allies) {
      if (a.towerId === t.id) releaseEnemyEngagement(a.id);
    }
    state.allies = state.allies.filter((a) => a.towerId !== t.id);
    spot.tower = null;
    SFX.playSell();
    spawnBuildVfx(spot.x, spot.y, "#facc15", false);
    addFloatText(spot.x, spot.y - 24, "+" + refund + " 金币", "#fef08a");
    state.radialMenu = null;
    updateHUD();
  }

  function getBarrackSlotPos(tower, slotIndex) {
    const offsets = [
      { dx: -18, dy: -8 },
      { dx: 18, dy: -8 },
      { dx: 0, dy: 14 }
    ];
    const o = offsets[slotIndex % 3];
    return { x: tower.rallyX + o.dx, y: tower.rallyY + o.dy };
  }

  function spawnBarrackSquad(tower) {
    const lv = CFG.towers.barrack.levels[tower.level];
    for (let slot = 0; slot < 3; slot++) {
      const exists = state.allies.some((a) => a.towerId === tower.id && a.slot === slot);
      if (!exists) {
        const pos = getBarrackSlotPos(tower, slot);
        state.allies.push({
          id: nextId++,
          towerId: tower.id,
          slot,
          kind: "orc",
          x: tower.x,
          y: tower.y,
          homeX: pos.x,
          homeY: pos.y,
          hp: lv.unitHp,
          maxHp: lv.unitHp,
          damage: lv.unitDamage,
          armor: lv.unitArmor,
          attackCooldown: lv.cooldown,
          attackTimer: 0,
          moveSpeed: 95,
          engagedEnemyId: null,
          ttl: null,
          facing: 1,
          walkPhase: Math.random() * 6,
          attackAnim: 0
        });
      }
    }
  }

  // ==================== 波次系统 ====================
  function startNextWave(manualCall = false) {
    if (state.gameOver) return;
    if (state.waveIndex + 1 >= CFG.waves.length) return;

    if (manualCall && state.waveCountdown > 0 && state.waveIndex >= 0) {
      const bonus = Math.max(5, Math.floor(state.waveCountdown * CFG.earlyWaveBonusPerSec));
      state.gold += bonus;
      addFloatText(900, 120, "提前出兵 +" + bonus + "金", "#fde047");
    }

    state.waveIndex += 1;
    state.waveActive = true;
    state.waveCountdown = 0;
    const wave = CFG.waves[state.waveIndex];
    SFX.playWaveHorn();
    showToast(wave.name, 2200);

    let cursor = 0.2;
    for (const grp of wave.groups) {
      cursor += grp.delay || 0;
      for (let i = 0; i < grp.count; i++) {
        state.spawningQueue.push({
          time: state.time + cursor,
          type: grp.type,
          offsetY: (Math.random() - 0.5) * 18
        });
        cursor += grp.interval;
      }
    }
    state.spawningQueue.sort((a, b) => a.time - b.time);
    updateHUD();
  }

  function spawnEnemy(type, offsetY) {
    const def = CFG.enemies[type];
    const start = pointOnPath(0);
    state.enemies.push({
      id: nextId++,
      type,
      name: def.name,
      hp: def.hp,
      maxHp: def.hp,
      speed: def.speed,
      armor: def.armor,
      magicRes: def.magicRes,
      shredTimer: 0,
      shredAmount: 0,
      damage: def.damage,
      attackCooldown: def.attackCooldown,
      attackTimer: 0.4,
      gold: def.gold,
      livesCost: def.livesCost,
      radius: def.radius,
      color: def.color,
      helmetColor: def.helmetColor,
      isBoss: !!def.isBoss,
      progress: 0,
      offsetY,
      x: start.x,
      y: start.y + offsetY,
      facing: -1,
      blockedById: null,
      hitFlash: 0,
      walkPhase: Math.random() * 6.28,
      attackAnim: 0
    });
  }

  // ==================== 技能释放 ====================
  function castMeteor(x, y) {
    const sk = CFG.skills.soulImpact;
    state.cdMeteor = sk.cooldown;
    state.mode = null;
    updateModeUI();

    const offsets = [
      { dx: 0, dy: 0, delay: 0 },
      { dx: -38, dy: 18, delay: 0.16 },
      { dx: 36, dy: -16, delay: 0.30 }
    ];
    offsets.forEach((o) => {
      state.effects.push({
        kind: "meteor",
        tx: x + o.dx,
        ty: y + o.dy,
        t: -o.delay,
        dur: 0.38,
        radius: sk.radius,
        damage: sk.damage * 0.55,
        impacted: false
      });
    });
    showToast("灵魂冲击降临！", 1300);
  }

  function castReinforcements(x, y) {
    const sk = CFG.skills.reinforcements;
    state.cdReinforce = sk.cooldown;
    state.mode = null;
    updateModeUI();
    SFX.playBuild();
    spawnBuildVfx(x, y, "#c084fc", false);

    for (let i = 0; i < sk.unitCount; i++) {
      const ox = i === 0 ? -16 : 16;
      state.allies.push({
        id: nextId++,
        towerId: null,
        kind: "imp",
        x: x + ox,
        y: y + (i === 0 ? -6 : 8),
        homeX: x + ox,
        homeY: y + (i === 0 ? -6 : 8),
        hp: sk.unitHp,
        maxHp: sk.unitHp,
        damage: sk.unitDamage,
        armor: 0.05,
        attackCooldown: 0.85,
        attackTimer: 0,
        moveSpeed: 105,
        engagedEnemyId: null,
        ttl: sk.duration,
        facing: 1,
        walkPhase: Math.random() * 6,
        attackAnim: 0
      });
    }
    addFloatText(x, y - 28, "恶魔援军！", "#f5d0fe");
  }

  // ==================== 伤害与特效 ====================
  function dealDamage(enemy, rawDmg, dmgType = "physical", armorShred = 0) {
    if (!enemy || enemy.hp <= 0) return;
    if (armorShred > 0) {
      enemy.shredAmount = Math.max(enemy.shredAmount, armorShred);
      enemy.shredTimer = 4.0;
    }
    let effDmg = rawDmg;
    if (dmgType === "physical") {
      const effArmor = Math.max(0, enemy.armor - (enemy.shredTimer > 0 ? enemy.shredAmount : 0));
      effDmg = rawDmg * (1 - effArmor);
    } else if (dmgType === "magic") {
      effDmg = rawDmg * (1 - enemy.magicRes);
    }
    effDmg = Math.max(1, effDmg);
    enemy.hp -= effDmg;
    enemy.hitFlash = 0.13;

    if (enemy.hp <= 0) {
      killEnemy(enemy);
    }
  }

  function killEnemy(enemy) {
    state.gold += enemy.gold;
    SFX.playGold();
    spawnBurst(enemy.x, enemy.y, enemy.isBoss ? "#facc15" : "#93c5fd", enemy.isBoss ? 32 : 10);
    if (enemy.isBoss) {
      state.shake = Math.max(state.shake, 10);
      state.effects.push({ kind: "ring", x: enemy.x, y: enemy.y, r: 85, color: "#fde047", t: 0, dur: 0.45 });
    }
    addFloatText(enemy.x, enemy.y - 20, "+" + enemy.gold + "金", "#fde047");
    if (enemy.blockedById != null) {
      if (state.hero.engagedEnemyId === enemy.id) state.hero.engagedEnemyId = null;
      for (const a of state.allies) {
        if (a.engagedEnemyId === enemy.id) a.engagedEnemyId = null;
      }
    }
    updateHUD();
  }

  function releaseEnemyEngagement(allyId) {
    for (const e of state.enemies) {
      if (e.blockedById === allyId) e.blockedById = null;
    }
  }

  function spawnBurst(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 38 + Math.random() * 120;
      state.effects.push({
        kind: "particle",
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24,
        color,
        size: 2.4 + Math.random() * 3.4,
        t: 0,
        dur: 0.34 + Math.random() * 0.24
      });
    }
  }

  function spawnSlash(x, y, facing, color = "#fef08a", radius = 26) {
    state.effects.push({
      kind: "slash",
      x, y, facing, color, radius,
      t: 0, dur: 0.18
    });
  }

  function addFloatText(x, y, text, color = "#fff") {
    state.floatTexts.push({ x, y, text, color, t: 0, dur: 0.95 });
  }

  // ==================== 主更新循环 ====================
  function update(dt) {
    if (state.paused || state.gameOver) return;
    const step = dt * state.speed;
    state.time += step;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - step * 28);
    if (state.radialMenu && state.radialMenu.openT < 1) {
      state.radialMenu.openT = Math.min(1, state.radialMenu.openT + dt * 7);
    }

    if (state.cdMeteor > 0) state.cdMeteor = Math.max(0, state.cdMeteor - step);
    if (state.cdReinforce > 0) state.cdReinforce = Math.max(0, state.cdReinforce - step);

    // 1. 生成当前波次的敌人
    while (state.spawningQueue.length > 0 && state.spawningQueue[0].time <= state.time) {
      const item = state.spawningQueue.shift();
      spawnEnemy(item.type, item.offsetY);
    }

    // 2. 波次间隔倒计时与胜负判定
    if (state.waveActive && state.spawningQueue.length === 0) {
      if (state.waveIndex + 1 < CFG.waves.length) {
        if (state.waveCountdown <= 0) {
          state.waveCountdown = 15;
        } else {
          state.waveCountdown -= step;
          if (state.waveCountdown <= 0) {
            startNextWave(false);
          }
        }
      } else if (state.enemies.length === 0) {
        triggerEnd(true);
        return;
      }
    }

    // 3. 更新防御塔
    for (const spot of state.spots) {
      const t = spot.tower;
      if (!t) continue;
      if (t.attackAnim > 0) t.attackAnim = Math.max(0, t.attackAnim - step * 4.5);
      if (t.buildAnim > 0) t.buildAnim = Math.max(0, t.buildAnim - step * 4.2);
      const lv = CFG.towers[t.type].levels[t.level];

      if (t.type === "barrack") {
        for (let slot = 0; slot < 3; slot++) {
          const alive = state.allies.some((a) => a.towerId === t.id && a.slot === slot);
          if (!alive) {
            t.respawnTimers[slot] += step;
            if (t.respawnTimers[slot] >= lv.respawn) {
              t.respawnTimers[slot] = 0;
              const pos = getBarrackSlotPos(t, slot);
              state.allies.push({
                id: nextId++,
                towerId: t.id,
                slot,
                kind: "orc",
                x: t.x,
                y: t.y,
                homeX: pos.x,
                homeY: pos.y,
                hp: lv.unitHp,
                maxHp: lv.unitHp,
                damage: lv.unitDamage,
                armor: lv.unitArmor,
                attackCooldown: lv.cooldown,
                attackTimer: 0,
                moveSpeed: 95,
                engagedEnemyId: null,
                ttl: null,
                facing: 1,
                walkPhase: Math.random() * 6,
                attackAnim: 0
              });
            }
          }
        }
      } else {
        t.cooldownTimer -= step;
        if (t.cooldownTimer <= 0) {
          let target = null;
          for (const e of state.enemies) {
            if (e.hp <= 0) continue;
            if (dist(t.x, t.y, e.x, e.y) <= lv.range) {
              if (!target || e.progress > target.progress) target = e;
            }
          }
          if (target) {
            t.cooldownTimer = lv.cooldown;
            t.attackAnim = 1;
            fireTowerProjectile(t, lv, target);
          }
        }
      }
    }

    // 4. 更新英雄和友军
    updateHero(step);
    updateAllies(step);

    // 5. 更新敌人
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      if (e.hp <= 0) {
        state.enemies.splice(i, 1);
        continue;
      }
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - step);
      if (e.shredTimer > 0) e.shredTimer = Math.max(0, e.shredTimer - step);
      if (e.attackAnim > 0) e.attackAnim = Math.max(0, e.attackAnim - step * 4.5);

      let blocker = null;
      if (e.blockedById === "hero" && state.hero.alive && state.hero.engagedEnemyId === e.id) {
        blocker = state.hero;
      } else if (e.blockedById != null) {
        blocker = state.allies.find((a) => a.id === e.blockedById && a.hp > 0 && a.engagedEnemyId === e.id) || null;
      }
      if (!blocker) e.blockedById = null;

      if (blocker) {
        if (Math.abs(blocker.x - e.x) > 2) e.facing = blocker.x >= e.x ? 1 : -1;
        e.attackTimer -= step;
        if (e.attackTimer <= 0) {
          e.attackTimer = e.attackCooldown;
          e.attackAnim = 1;
          const dmg = Math.max(1, e.damage * (1 - (blocker.armor || 0)));
          blocker.hp -= dmg;
          SFX.playSword();
          spawnBurst(blocker.x, blocker.y - 6, "#fca5a5", 4);
          if (blocker.hp <= 0) {
            if (blocker.isHero) {
              blocker.alive = false;
              blocker.hp = 0;
              blocker.respawnTimer = CFG.hero.respawnTime;
              blocker.engagedEnemyId = null;
              e.blockedById = null;
              showToast("维鲁克重伤撤退，将在 " + CFG.hero.respawnTime + " 秒后重返战场");
            } else {
              e.blockedById = null;
            }
          }
        }
      } else {
        e.progress += e.speed * step;
        e.walkPhase += step * 9.5;
        if (e.progress >= totalPathLen) {
          state.lives = Math.max(0, state.lives - e.livesCost);
          SFX.playLeak();
          state.shake = 9;
          addFloatText(68, 282, "-" + e.livesCost + " 生命", "#ef4444");
          state.enemies.splice(i, 1);
          updateHUD();
          if (state.lives <= 0) {
            triggerEnd(false);
            return;
          }
          continue;
        }
        const p = pointOnPath(e.progress);
        if (Math.abs(p.dx) > 0.5) e.facing = p.dx >= 0 ? 1 : -1;
        e.x = p.x;
        e.y = p.y + e.offsetY;
      }
    }

    // 6. 更新弹道（计算精准切线角度 + 烟雾/火花尾迹）
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      const prevX = p.x;
      const prevY = p.y;
      p.t += step / p.dur;
      const target = state.enemies.find((e) => e.id === p.targetId && e.hp > 0);
      if (target && p.homing) {
        p.tx = target.x;
        p.ty = target.y - 8;
      }
      const u = clamp(p.t, 0, 1);
      p.x = lerp(p.sx, p.tx, u);
      p.y = lerp(p.sy, p.ty, u) - Math.sin(u * Math.PI) * p.arc;

      const vx = p.x - prevX;
      const vy = p.y - prevY;
      if (Math.hypot(vx, vy) > 0.2) {
        p.angle = Math.atan2(vy, vx);
      }

      // 记录轨迹点用于丝滑拖尾
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > (p.kind === "arrow" ? 6 : 8)) p.trail.shift();

      // 火箭与炼狱火球喷射尾焰/烟雾粒子
      p.emitTimer = (p.emitTimer || 0) - step;
      if (p.emitTimer <= 0) {
        if (p.kind === "rocket") {
          p.emitTimer = 0.025;
          state.effects.push({
            kind: "smoke",
            x: p.x - Math.cos(p.angle) * 8,
            y: p.y - Math.sin(p.angle) * 8,
            vx: (Math.random() - 0.5) * 18,
            vy: -12 - Math.random() * 14,
            color: Math.random() < 0.4 ? "#fb923c" : "#cbd5e1",
            size: 4 + Math.random() * 4.5,
            t: 0,
            dur: 0.34
          });
        } else if (p.kind === "orb") {
          p.emitTimer = 0.03;
          state.effects.push({
            kind: "spark",
            x: p.x + (Math.random() - 0.5) * 5,
            y: p.y + (Math.random() - 0.5) * 5,
            vx: (Math.random() - 0.5) * 26,
            vy: -16 - Math.random() * 20,
            color: Math.random() < 0.5 ? "#fef08a" : "#f97316",
            size: 2.2 + Math.random() * 2,
            t: 0,
            dur: 0.26
          });
        }
      }

      if (p.t >= 1) {
        if (p.splash > 0) {
          SFX.playExplosion();
          state.shake = Math.max(state.shake, 5.5);
          state.effects.push({ kind: "ring", x: p.tx, y: p.ty, r: p.splash, color: "#fb923c", t: 0, dur: 0.3 });
          state.effects.push({ kind: "ring", x: p.tx, y: p.ty, r: p.splash * 0.6, color: "#fef08a", t: 0, dur: 0.2 });
          spawnBurst(p.tx, p.ty, "#f97316", 16);
          spawnBurst(p.tx, p.ty, "#fef08a", 8);
          for (let s = 0; s < 6; s++) {
            const ang = Math.random() * Math.PI * 2;
            state.effects.push({
              kind: "smoke",
              x: p.tx + Math.cos(ang) * 14,
              y: p.ty + Math.sin(ang) * 10,
              vx: Math.cos(ang) * 32,
              vy: -22 - Math.random() * 24,
              color: "#64748b",
              size: 9 + Math.random() * 7,
              t: 0,
              dur: 0.52
            });
          }
          for (const e of [...state.enemies]) {
            const d = dist(p.tx, p.ty, e.x, e.y);
            if (d <= p.splash) {
              const falloff = 1 - (d / p.splash) * 0.35;
              dealDamage(e, p.damage * falloff, "physical", 0);
            }
          }
        } else if (target) {
          dealDamage(target, p.damage, p.dmgType, p.armorShred || 0);
          spawnBurst(p.tx, p.ty, p.color, p.kind === "orb" ? 9 : 5);
        }
        state.projectiles.splice(i, 1);
      }
    }

    // 7. 更新地面裂痕贴花与特效
    for (let i = state.decals.length - 1; i >= 0; i--) {
      const dc = state.decals[i];
      dc.t += step;
      if (dc.t >= dc.dur) state.decals.splice(i, 1);
    }

    for (let i = state.effects.length - 1; i >= 0; i--) {
      const fx = state.effects[i];
      fx.t += step;
      if (fx.kind === "particle") {
        fx.x += fx.vx * step;
        fx.y += fx.vy * step;
        fx.vy += 240 * step;
      } else if (fx.kind === "smoke" || fx.kind === "spark") {
        fx.x += fx.vx * step;
        fx.y += fx.vy * step;
      } else if (fx.kind === "meteor" && !fx.impacted && fx.t >= fx.dur) {
        fx.impacted = true;
        SFX.playMeteor();
        state.shake = Math.max(state.shake, 11);
        // 裂地焦坑贴花
        state.decals.push({ x: fx.tx, y: fx.ty, r: fx.radius * 0.52, t: 0, dur: 4.5 });
        state.effects.push({ kind: "ring", x: fx.tx, y: fx.ty, r: fx.radius, color: "#c084fc", t: 0, dur: 0.42 });
        state.effects.push({ kind: "ring", x: fx.tx, y: fx.ty, r: fx.radius * 0.65, color: "#fb923c", t: 0, dur: 0.28 });
        spawnBurst(fx.tx, fx.ty, "#a855f7", 24);
        spawnBurst(fx.tx, fx.ty, "#fb923c", 14);
        spawnBurst(fx.tx, fx.ty, "#fef08a", 8);
        for (const e of [...state.enemies]) {
          if (dist(fx.tx, fx.ty, e.x, e.y) <= fx.radius) {
            dealDamage(e, fx.damage, "true", 0);
          }
        }
      }
      if (fx.t >= fx.dur) state.effects.splice(i, 1);
    }

    for (let i = state.floatTexts.length - 1; i >= 0; i--) {
      const ft = state.floatTexts[i];
      ft.t += step;
      ft.y -= 30 * step;
      if (ft.t >= ft.dur) state.floatTexts.splice(i, 1);
    }

    updateHUDDynamic();
  }

  function fireTowerProjectile(tower, lv, target) {
    const startY = tower.y - (tower.type === "mage" ? 36 : tower.type === "archer" ? 34 : 30);
    const d = dist(tower.x, startY, target.x, target.y - 8);
    const dur = Math.max(0.12, d / lv.projSpeed);
    const initAngle = Math.atan2(target.y - 8 - startY, target.x - tower.x);

    if (tower.type === "archer") {
      SFX.playArrow();
      state.projectiles.push({
        kind: "arrow",
        sx: tower.x, sy: startY,
        x: tower.x, y: startY,
        tx: target.x, ty: target.y - 8,
        targetId: target.id,
        homing: true,
        damage: lv.damage,
        dmgType: "physical",
        splash: 0,
        arc: 28,
        angle: initAngle,
        trail: [],
        color: "#d8b4fe",
        t: 0, dur
      });
    } else if (tower.type === "mage") {
      SFX.playMagic();
      spawnBurst(tower.x, startY, "#fb923c", 4);
      state.projectiles.push({
        kind: "orb",
        sx: tower.x, sy: startY,
        x: tower.x, y: startY,
        tx: target.x, ty: target.y - 8,
        targetId: target.id,
        homing: true,
        damage: lv.damage,
        dmgType: "magic",
        armorShred: lv.armorShred,
        splash: 0,
        arc: 12,
        angle: initAngle,
        trail: [],
        color: "#fb923c",
        t: 0, dur
      });
    } else if (tower.type === "rocket") {
      SFX.playRocket();
      state.effects.push({
        kind: "smoke",
        x: tower.x, y: startY + 6,
        vx: (Math.random() - 0.5) * 16, vy: -18,
        color: "#e2e8f0", size: 9, t: 0, dur: 0.42
      });
      state.projectiles.push({
        kind: "rocket",
        sx: tower.x, sy: startY,
        x: tower.x, y: startY,
        tx: target.x, ty: target.y,
        targetId: target.id,
        homing: false,
        damage: lv.damage,
        dmgType: "physical",
        splash: lv.splash,
        arc: 62,
        angle: initAngle,
        trail: [],
        color: "#ef4444",
        t: 0, dur
      });
    }
  }

  function updateHero(step) {
    const h = state.hero;
    if (h.attackAnim > 0) h.attackAnim = Math.max(0, h.attackAnim - step * 4.8);
    if (!h.alive) {
      h.respawnTimer -= step;
      if (h.respawnTimer <= 0) {
        h.alive = true;
        h.hp = h.maxHp;
        h.x = CFG.hero.spawnPos.x;
        h.y = CFG.hero.spawnPos.y;
        h.targetX = h.x;
        h.targetY = h.y;
        spawnBuildVfx(h.x, h.y, "#4ade80", false);
        showToast("维鲁克重返战场！");
      }
      return;
    }

    const dToTarget = dist(h.x, h.y, h.targetX, h.targetY);
    if (dToTarget > 6) {
      if (h.engagedEnemyId != null) {
        releaseEnemyEngagement("hero");
        h.engagedEnemyId = null;
      }
      const nx = (h.targetX - h.x) / dToTarget;
      const ny = (h.targetY - h.y) / dToTarget;
      h.facing = nx >= 0 ? 1 : -1;
      h.walkPhase += step * 11;
      const move = Math.min(dToTarget, h.moveSpeed * step);
      h.x += nx * move;
      h.y += ny * move;
      return;
    }

    let target = state.enemies.find((e) => e.id === h.engagedEnemyId && e.hp > 0);
    if (!target) {
      h.engagedEnemyId = null;
      let best = null, bestD = CFG.hero.engageRange;
      for (const e of state.enemies) {
        if (e.hp <= 0) continue;
        const d = dist(h.x, h.y, e.x, e.y);
        if (d < bestD && (e.blockedById == null || e.blockedById === "hero")) {
          bestD = d; best = e;
        }
      }
      if (best) {
        h.engagedEnemyId = best.id;
        best.blockedById = "hero";
        target = best;
      }
    }

    if (target) {
      if (Math.abs(target.x - h.x) > 2) h.facing = target.x >= h.x ? 1 : -1;
      const d = dist(h.x, h.y, target.x, target.y);
      if (d > 24) {
        h.walkPhase += step * 11;
        const move = Math.min(d - 20, h.moveSpeed * step);
        h.x += ((target.x - h.x) / d) * move;
        h.y += ((target.y - h.y) / d) * move;
      } else {
        h.attackTimer -= step;
        if (h.attackTimer <= 0) {
          h.attackTimer = h.attackCooldown;
          h.attackAnim = 1;
          SFX.playSword();
          spawnSlash(h.x + h.facing * 12, h.y - 10, h.facing, "#bef264", 34);
          for (const e of [...state.enemies]) {
            if (dist(h.x, h.y, e.x, e.y) <= 44) {
              dealDamage(e, e.id === target.id ? h.damage : h.damage * 0.5, "physical", 0);
            }
          }
          state.effects.push({ kind: "ring", x: h.x, y: h.y, r: 36, color: "#4ade80", t: 0, dur: 0.18 });
        }
      }
    } else if (h.hp < h.maxHp) {
      h.hp = Math.min(h.maxHp, h.hp + h.regenPerSec * step);
    }
  }

  function updateAllies(step) {
    for (let i = state.allies.length - 1; i >= 0; i--) {
      const a = state.allies[i];
      if (a.attackAnim > 0) a.attackAnim = Math.max(0, a.attackAnim - step * 5);
      if (a.ttl != null) {
        a.ttl -= step;
        if (a.ttl <= 0) a.hp = 0;
      }
      if (a.hp <= 0) {
        releaseEnemyEngagement(a.id);
        spawnBurst(a.x, a.y, a.kind === "imp" ? "#c084fc" : "#4ade80", 7);
        state.allies.splice(i, 1);
        continue;
      }

      let target = state.enemies.find((e) => e.id === a.engagedEnemyId && e.hp > 0);
      if (!target) {
        a.engagedEnemyId = null;
        let best = null, bestD = 76;
        for (const e of state.enemies) {
          if (e.hp <= 0 || e.blockedById != null) continue;
          const d = dist(a.homeX, a.homeY, e.x, e.y);
          if (d < bestD) { bestD = d; best = e; }
        }
        if (best) {
          a.engagedEnemyId = best.id;
          best.blockedById = a.id;
          target = best;
        }
      }

      if (target) {
        if (Math.abs(target.x - a.x) > 2) a.facing = target.x >= a.x ? 1 : -1;
        const d = dist(a.x, a.y, target.x, target.y);
        if (d > 22) {
          a.walkPhase += step * 11;
          const move = Math.min(d - 18, a.moveSpeed * step);
          a.x += ((target.x - a.x) / d) * move;
          a.y += ((target.y - a.y) / d) * move;
        } else {
          a.attackTimer -= step;
          if (a.attackTimer <= 0) {
            a.attackTimer = a.attackCooldown;
            a.attackAnim = 1;
            SFX.playSword();
            spawnSlash(a.x + a.facing * 8, a.y - 6, a.facing, a.kind === "imp" ? "#e879f9" : "#e2e8f0", 19);
            dealDamage(target, a.damage, "physical", 0);
          }
        }
      } else {
        const dHome = dist(a.x, a.y, a.homeX, a.homeY);
        if (dHome > 4) {
          a.walkPhase += step * 10;
          if (Math.abs(a.homeX - a.x) > 2) a.facing = a.homeX >= a.x ? 1 : -1;
          const move = Math.min(dHome, a.moveSpeed * step);
          a.x += ((a.homeX - a.x) / dHome) * move;
          a.y += ((a.homeY - a.y) / dHome) * move;
        } else if (a.hp < a.maxHp && a.kind === "orc") {
          a.hp = Math.min(a.maxHp, a.hp + 8 * step);
        }
      }
    }
  }

  function triggerEnd(victory) {
    state.gameOver = true;
    state.victory = victory;
    state.radialMenu = null;
    if (victory) {
      SFX.playVictory();
      const stars = state.lives >= 18 ? "★★★" : state.lives >= 10 ? "★★" : "★";
      modalTitle.textContent = "暗影军团大获全胜！ " + stars;
      modalSubtitle.textContent = `剩余生命 ${state.lives} / ${CFG.startLives} · 矮人防线已被彻底攻破`;
      modalTips.innerHTML =
        "<b>恭喜通关暗黑奇幻重制试玩版！</b><br/><br/>" +
        "<b>提示：</b>你可以直接打开电脑上的 <code>config.js</code> 修改金币、防御塔伤害或技能冷却，保存后在 iPhone 刷新网页即可立刻生效！";
      modalAction.textContent = "再战一局";
    } else {
      SFX.playDefeat();
      modalTitle.textContent = "暗影防线失守！";
      modalSubtitle.textContent = `坚守至第 ${state.waveIndex + 1} / ${CFG.waves.length} 波`;
      modalTips.innerHTML =
        "<b>战术建议：</b><br/>" +
        "• 在拐角处放置<b>兽人兵营</b>拦截矮人，周围搭配<b>火箭骑兵</b>清群怪<br/>" +
        "• 第3波起出现高物防的<b>战锤护卫</b>，务必建造<b>炼狱法师</b>破甲！";
      modalAction.textContent = "重新挑战";
    }
    overlay.classList.remove("hidden");
  }

  // ==================== 分层暗黑奇幻手绘渲染 ====================
  function draw() {
    ctx.save();
    if (state.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }

    drawTerrain();
    drawDecals();
    drawLandmarks();
    drawBuildSpots();

    // 按 y 坐标深度排序绘制场上塔与单位，营造 2.5D 立体遮挡感
    const drawables = [];
    for (const spot of state.spots) {
      if (spot.tower) drawables.push({ y: spot.y + 8, fn: () => drawTower(spot.tower) });
    }
    for (const a of state.allies) {
      drawables.push({ y: a.y, fn: () => drawAlly(a) });
    }
    if (state.hero.alive) {
      drawables.push({ y: state.hero.y, fn: () => drawHero(state.hero) });
    }
    for (const e of state.enemies) {
      drawables.push({ y: e.y, fn: () => drawEnemy(e) });
    }
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();

    drawProjectiles();
    drawEffects();
    drawFloatTexts();
    drawSkillTargetingOverlay();
    drawRadialMenu();

    ctx.restore();
  }

  function drawTerrain() {
    const bg = getSprite("map_bg");
    if (bg) {
      ctx.drawImage(bg, 0, 0, MAP_W, MAP_H);
      return;
    }
    // 图片尚未加载时的优雅降级底图
    const grad = ctx.createLinearGradient(0, 0, MAP_W, MAP_H);
    grad.addColorStop(0, "#312c38");
    grad.addColorStop(0.5, "#4c5730");
    grad.addColorStop(1, "#4f3f30");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, MAP_W, MAP_H);

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#3a2b1d";
    ctx.lineWidth = 62;
    tracePath();
    ctx.stroke();
    ctx.strokeStyle = "#b89968";
    ctx.lineWidth = 48;
    tracePath();
    ctx.stroke();

    for (const p of fallbackProps) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(p.scale, p.scale);
      if (p.type === "pine") {
        ctx.fillStyle = "#1c4a27";
        ctx.beginPath();
        ctx.moveTo(0, -28); ctx.lineTo(-15, 4); ctx.lineTo(15, 4); ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = "#65605a";
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 9, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function tracePath() {
    ctx.beginPath();
    ctx.moveTo(pathPts[0].x, pathPts[0].y);
    for (let i = 1; i < pathPts.length; i++) {
      ctx.lineTo(pathPts[i].x, pathPts[i].y);
    }
  }

  function drawDecals() {
    for (const dc of state.decals) {
      const alpha = 1 - clamp(dc.t / dc.dur, 0, 1);
      ctx.save();
      ctx.translate(dc.x, dc.y);
      ctx.globalAlpha = alpha * 0.72;
      // 焦黑陨石裂地坑
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, dc.r);
      g.addColorStop(0, "rgba(18, 10, 26, 0.92)");
      g.addColorStop(0.55, "rgba(56, 20, 48, 0.55)");
      g.addColorStop(1, "rgba(18, 10, 26, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, dc.r, dc.r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();

      // 放射裂纹与暗紫余烬
      ctx.strokeStyle = "rgba(216, 180, 254, 0.55)";
      ctx.lineWidth = 1.6;
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI * 2 * k) / 6 + 0.3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * dc.r * 0.75, Math.sin(ang) * dc.r * 0.45);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawLandmarks() {
    // 1. 左侧：维兹南暗影传送门（我方防守终点）
    const px = 38, py = 294;
    const pulse = Math.sin(state.time * 4.2) * 5;

    // 动态紫黑魔力光晕
    const aura = ctx.createRadialGradient(px + 2, py - 8, 8, px + 2, py - 8, 62 + pulse);
    aura.addColorStop(0, "rgba(232, 121, 249, 0.48)");
    aura.addColorStop(0.55, "rgba(147, 51, 234, 0.22)");
    aura.addColorStop(1, "rgba(88, 28, 135, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(px + 2, py - 8, 62 + pulse, 0, Math.PI * 2);
    ctx.fill();

    const portalImg = getSprite("landmark_portal");
    if (portalImg) {
      ctx.drawImage(portalImg, px - 52, py - 68, 104, 114);
      // 门内旋转符文光环叠加
      ctx.save();
      ctx.translate(px, py - 8);
      ctx.scale(0.72, 1);
      ctx.rotate(state.time * 1.9);
      ctx.strokeStyle = "rgba(250, 232, 255, 0.65)";
      ctx.lineWidth = 2.4;
      ctx.setLineDash([10, 9]);
      ctx.beginPath();
      ctx.arc(0, 0, 22 + pulse * 0.25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else {
      ctx.strokeStyle = "#e9d5ff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(px, py, 16, 30, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2. 右侧：矮人矿洞大门（敌军出兵口）
    const gx = 974, gy = 104;
    const mineImg = getSprite("landmark_mine");
    if (mineImg) {
      ctx.drawImage(mineImg, gx - 64, gy - 68, 120, 110);
      // 矿洞两侧灯笼暖黄摇曳微光
      const flicker = 0.28 + 0.14 * Math.sin(state.time * 7.5);
      for (const lx of [gx - 35, gx + 31]) {
        const lg = ctx.createRadialGradient(lx, gy - 3, 2, lx, gy - 3, 22);
        lg.addColorStop(0, `rgba(254, 240, 138, ${flicker + 0.25})`);
        lg.addColorStop(1, "rgba(249, 115, 22, 0)");
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, gy - 3, 22, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = "#44403c";
      ctx.beginPath();
      ctx.arc(gx, gy, 32, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBuildSpots() {
    const padImg = getSprite("build_pad");
    for (const spot of state.spots) {
      // 射程光圈（经典王国保卫战双环设计）
      const isSelected = state.radialMenu && state.radialMenu.spotId === spot.id && spot.tower;
      const isRallyMode = state.mode === "rally" && state.rallySpotId === spot.id && spot.tower;

      if (isSelected || isRallyMode) {
        const lv = CFG.towers[spot.tower.type].levels[spot.tower.level];
        const ringColor = isRallyMode ? "74, 222, 128" : "250, 204, 21";
        ctx.save();
        ctx.fillStyle = `rgba(${ringColor}, 0.11)`;
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, lv.range, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(${ringColor}, 0.85)`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, lv.range, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(${ringColor}, 0.42)`;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, lv.range - 6, state.time * 0.4, state.time * 0.4 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // 兵营显示当前集结旗帜位置
        if (spot.tower.type === "barrack") {
          drawRallyFlag(spot.tower.rallyX, spot.tower.rallyY);
        }
        ctx.restore();
      }

      if (!spot.tower) {
        if (padImg) {
          ctx.drawImage(padImg, spot.x - 38, spot.y - 25, 76, 52);
        } else {
          ctx.fillStyle = "#5c5044";
          ctx.strokeStyle = "#1a1316";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(spot.x, spot.y, 29, 17, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        // 呼吸闪烁的暗金符文提示圈
        const glowA = 0.25 + 0.35 * Math.sin(state.time * 3.2 + spot.id * 1.1);
        ctx.strokeStyle = `rgba(253, 224, 71, ${glowA})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(spot.x, spot.y - 1, 21, 10.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawRallyFlag(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = "rgba(74, 222, 128, 0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 2, 18, 9, 0, 0, Math.PI * 2);
    ctx.stroke();

    const flagImg = getSprite("icon_rally");
    if (flagImg) {
      ctx.drawImage(flagImg, -15, -30, 30, 30);
    } else {
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(0, -24); ctx.stroke();
      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.moveTo(0, -24); ctx.lineTo(14, -18); ctx.lineTo(0, -12); ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTower(t) {
    const def = CFG.towers[t.type];
    const spriteKey = `tower_${t.type}_${t.level + 1}`;
    const img = getSprite(spriteKey);

    ctx.save();
    ctx.translate(t.x, t.y);

    // 建造/升级弹跳 + 攻击后坐力缩放动画
    let sx = 1, sy = 1;
    if (t.buildAnim > 0) {
      const b = Math.sin(t.buildAnim * Math.PI);
      sx = 1 + b * 0.14;
      sy = 1 - b * 0.12;
    } else if (t.attackAnim > 0) {
      const k = Math.sin(t.attackAnim * Math.PI);
      sx = 1 + k * 0.08;
      sy = 1 - k * 0.07;
    }
    ctx.scale(sx, sy);

    if (img) {
      const w = 90;
      const h = 90;
      ctx.drawImage(img, -w / 2, -h + 20, w, h);

      // 炼狱法师塔顶呼吸火光
      if (t.type === "mage") {
        const pulse = 0.26 + 0.14 * Math.sin(state.time * 6 + t.id);
        const fg = ctx.createRadialGradient(0, -40, 2, 0, -40, 26);
        fg.addColorStop(0, `rgba(254, 240, 138, ${pulse + 0.18})`);
        fg.addColorStop(0.5, `rgba(249, 115, 22, ${pulse})`);
        fg.addColorStop(1, "rgba(249, 115, 22, 0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(0, -40, 26, 0, Math.PI * 2);
        ctx.fill();
      }
      // 暗影弓手 Lv3 紫水晶微光
      if (t.type === "archer" && t.level >= 2) {
        const pulse = 0.22 + 0.15 * Math.sin(state.time * 5 + t.id);
        const pg = ctx.createRadialGradient(0, -44, 4, 0, -44, 34);
        pg.addColorStop(0, `rgba(216, 180, 254, ${pulse})`);
        pg.addColorStop(1, "rgba(147, 51, 234, 0)");
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(0, -44, 34, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 矢量安全降级
      ctx.fillStyle = "#334155";
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-22, -26, 44, 32, 8);
      ctx.fill();
      ctx.stroke();
    }

    // 塔底暗金等级徽章（1~3 颗金星）
    ctx.scale(1 / sx, 1 / sy);
    const starCount = t.level + 1;
    const badgeW = 14 + starCount * 11;
    ctx.fillStyle = "rgba(18, 12, 28, 0.88)";
    ctx.strokeStyle = "#d99b26";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-badgeW / 2, 13, badgeW, 14, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fde047";
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("★".repeat(starCount), 0, 20.5);
    ctx.restore();
  }

  function drawSpriteWithFlash(img, dw, dh, hitFlash) {
    if (hitFlash <= 0) {
      ctx.drawImage(img, -dw / 2, -dh + 10, dw, dh);
      return;
    }
    // 离屏精准剪影闪白
    const cw = Math.min(160, Math.ceil(dw * 2));
    const ch = Math.min(160, Math.ceil(dh * 2));
    flashCtx.clearRect(0, 0, cw, ch);
    flashCtx.globalCompositeOperation = "source-over";
    flashCtx.drawImage(img, 0, 0, cw, ch);
    flashCtx.globalCompositeOperation = "source-atop";
    flashCtx.fillStyle = `rgba(255, 255, 255, ${clamp(hitFlash * 6.5, 0.35, 0.82)})`;
    flashCtx.fillRect(0, 0, cw, ch);
    flashCtx.globalCompositeOperation = "source-over";
    ctx.drawImage(flashCanvas, 0, 0, cw, ch, -dw / 2, -dh + 10, dw, dh);
  }

  function drawHero(h) {
    // 移动目标旗帜光圈
    if (dist(h.x, h.y, h.targetX, h.targetY) > 10) {
      ctx.save();
      ctx.strokeStyle = "#4ade80";
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.ellipse(h.targetX, h.targetY, 14, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    const moving = dist(h.x, h.y, h.targetX, h.targetY) > 6;
    const bob = moving ? Math.abs(Math.sin(h.walkPhase)) * 4 : Math.sin(state.time * 3.5) * 1.2;
    const lunge = h.attackAnim > 0 ? Math.sin(h.attackAnim * Math.PI) * 7 * h.facing : 0;

    ctx.save();
    ctx.translate(h.x, h.y);

    // 旋转暗金英雄光环
    ctx.strokeStyle = "rgba(250, 204, 21, 0.85)";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 8, 22, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(250, 204, 21, 0.14)";
    ctx.fill();

    // 地面阴影
    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    ctx.beginPath();
    ctx.ellipse(0, 8, 17, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const img = getSprite("hero_veruk");
    ctx.save();
    ctx.translate(lunge, -bob);
    ctx.scale(h.facing, 1);
    if (h.attackAnim > 0) ctx.rotate(Math.sin(h.attackAnim * Math.PI) * 0.22);
    if (img) {
      ctx.drawImage(img, -28, -46, 56, 56);
    } else {
      ctx.fillStyle = "#4d7c0f";
      ctx.beginPath();
      ctx.arc(0, -14, 15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawHpBar(0, -52, 42, 6, h.hp / h.maxHp, "#4ade80", false, false, true);
    ctx.restore();
  }

  function drawAlly(a) {
    const bob = Math.abs(Math.sin(a.walkPhase)) * 2.5;
    const lunge = a.attackAnim > 0 ? Math.sin(a.attackAnim * Math.PI) * 5 * a.facing : 0;

    ctx.save();
    ctx.translate(a.x, a.y);

    ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
    ctx.beginPath();
    ctx.ellipse(0, 6, 12, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const img = getSprite(a.kind === "imp" ? "ally_imp" : "ally_orc");
    const size = a.kind === "imp" ? 36 : 38;
    ctx.save();
    ctx.translate(lunge, -bob);
    ctx.scale(a.facing, 1);
    if (img) {
      ctx.drawImage(img, -size / 2, -size + 8, size, size);
    } else {
      ctx.fillStyle = a.kind === "imp" ? "#9333ea" : "#4d7c0f";
      ctx.beginPath();
      ctx.arc(0, -10, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawHpBar(0, -size + 1, 26, 4.5, a.hp / a.maxHp, a.kind === "imp" ? "#c084fc" : "#4ade80", false, false, false);
    ctx.restore();
  }

  function drawEnemy(e) {
    const bob = e.blockedById ? 0 : Math.abs(Math.sin(e.walkPhase)) * (e.isBoss ? 3.2 : 4);
    const tilt = e.blockedById ? 0 : Math.sin(e.walkPhase) * 0.06;
    const lunge = e.attackAnim > 0 ? Math.sin(e.attackAnim * Math.PI) * 5 * e.facing : 0;

    ctx.save();
    ctx.translate(e.x, e.y);

    // Boss 专属暗金威压光环
    if (e.isBoss) {
      ctx.strokeStyle = "rgba(250, 204, 21, 0.75)";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 10, 28, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 地面阴影
    const shadowR = e.isBoss ? 24 : e.type === "warhammer_guard" ? 16 : 13;
    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    ctx.beginPath();
    ctx.ellipse(0, 8, shadowR, shadowR * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // 破甲燃烧光圈
    if (e.shredTimer > 0) {
      const pulse = 0.5 + 0.35 * Math.sin(state.time * 10);
      ctx.strokeStyle = `rgba(251, 146, 60, ${pulse})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 7, shadowR + 5, (shadowR + 5) * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const spriteKey =
      e.type === "dwarf_boss" ? "enemy_boss" :
      e.type === "warhammer_guard" ? "enemy_warhammer" :
      "enemy_bruiser";
    const img = getSprite(spriteKey);
    const size = e.isBoss ? 68 : e.type === "warhammer_guard" ? 46 : 40;

    ctx.save();
    ctx.translate(lunge, -bob);
    ctx.scale(e.facing, 1);
    ctx.rotate(tilt);
    if (img) {
      drawSpriteWithFlash(img, size, size, e.hitFlash);
    } else {
      ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : e.color;
      ctx.beginPath();
      ctx.arc(0, -12, e.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 带护甲/破甲标志的血条
    const barW = e.isBoss ? 56 : e.type === "warhammer_guard" ? 34 : 28;
    const barH = e.isBoss ? 6.5 : 4.8;
    const barY = -size + (e.isBoss ? 1 : 3);
    drawHpBar(
      0, barY, barW, barH,
      e.hp / e.maxHp,
      e.isBoss ? "#facc15" : "#ef4444",
      e.armor > 0,
      e.shredTimer > 0,
      e.isBoss
    );
    ctx.restore();
  }

  function drawHpBar(cx, cy, w, h, ratio, color, hasArmor, isShredded, isRoyal) {
    const r = clamp(ratio, 0, 1);
    ctx.save();
    // 外框
    ctx.fillStyle = "#120c18";
    ctx.fillRect(cx - w / 2 - 1.5, cy - 1.5, w + 3, h + 3);
    ctx.strokeStyle = isRoyal ? "#eab308" : "#2e2638";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - w / 2 - 1.5, cy - 1.5, w + 3, h + 3);

    // 血条填充 + 顶部微高光
    ctx.fillStyle = color;
    ctx.fillRect(cx - w / 2, cy, w * r, h);
    if (w * r > 2) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
      ctx.fillRect(cx - w / 2, cy, w * r, Math.max(1, h * 0.35));
    }

    // 物理护甲盾牌 / 破甲图标
    if (hasArmor) {
      const sx = cx - w / 2 - 7;
      const sy = cy + h / 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 5);
      ctx.lineTo(sx + 4.5, sy - 3.5);
      ctx.lineTo(sx + 3.5, sy + 2.5);
      ctx.lineTo(sx, sy + 5);
      ctx.lineTo(sx - 3.5, sy + 2.5);
      ctx.lineTo(sx - 4.5, sy - 3.5);
      ctx.closePath();
      ctx.fillStyle = isShredded ? "#f97316" : "#94a3b8";
      ctx.fill();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (isShredded) {
        // 破甲斜裂纹
        ctx.strokeStyle = "#fef08a";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(sx - 3, sy - 3);
        ctx.lineTo(sx + 3, sy + 3);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawProjectiles() {
    for (const p of state.projectiles) {
      // 拖尾丝带
      if (p.trail && p.trail.length > 1) {
        ctx.save();
        for (let i = 1; i < p.trail.length; i++) {
          const frac = i / p.trail.length;
          ctx.strokeStyle =
            p.kind === "arrow" ? `rgba(216, 180, 254, ${frac * 0.55})` :
            p.kind === "orb" ? `rgba(251, 146, 60, ${frac * 0.65})` :
            `rgba(254, 215, 170, ${frac * 0.5})`;
          ctx.lineWidth = (p.kind === "arrow" ? 2.6 : 5.2) * frac;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
          ctx.lineTo(p.trail[i].x, p.trail[i].y);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle || 0);

      if (p.kind === "arrow") {
        // 暗影羽箭（按飞行切线精准旋转）
        ctx.strokeStyle = "#1c1229";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-11, 0); ctx.lineTo(8, 0);
        ctx.stroke();

        ctx.strokeStyle = "#f5d0fe";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-10, 0); ctx.lineTo(7, 0);
        ctx.stroke();

        // 紫光箭羽
        ctx.fillStyle = "#c084fc";
        ctx.beginPath();
        ctx.moveTo(-11, 0); ctx.lineTo(-15, -4); ctx.lineTo(-8, -3); ctx.lineTo(-7, 0);
        ctx.lineTo(-8, 3); ctx.lineTo(-15, 4); ctx.closePath();
        ctx.fill();

        // 精钢箭头
        ctx.fillStyle = "#e2e8f0";
        ctx.strokeStyle = "#1a1316";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(12, 0); ctx.lineTo(4, -3.8); ctx.lineTo(6, 0); ctx.lineTo(4, 3.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === "orb") {
        // 炼狱炎魔火球
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 14);
        glow.addColorStop(0, "#fef9c3");
        glow.addColorStop(0.45, "#fb923c");
        glow.addColorStop(0.8, "rgba(220, 38, 38, 0.55)");
        glow.addColorStop(1, "rgba(220, 38, 38, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#fef08a";
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "rocket") {
        // 哥布林赤金火箭弹（带尾焰）
        const flame = 8 + Math.random() * 6;
        ctx.fillStyle = "#f97316";
        ctx.beginPath();
        ctx.moveTo(-11, -3.5); ctx.lineTo(-11 - flame, 0); ctx.lineTo(-11, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#fef08a";
        ctx.beginPath();
        ctx.moveTo(-10, -2); ctx.lineTo(-10 - flame * 0.55, 0); ctx.lineTo(-10, 2);
        ctx.closePath();
        ctx.fill();

        // 尾翼
        ctx.fillStyle = "#64748b";
        ctx.strokeStyle = "#1a1316";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-10, -4); ctx.lineTo(-14, -8); ctx.lineTo(-5, -4);
        ctx.moveTo(-10, 4); ctx.lineTo(-14, 8); ctx.lineTo(-5, 4);
        ctx.fill(); ctx.stroke();

        // 红色弹体
        ctx.fillStyle = "#dc2626";
        ctx.beginPath();
        ctx.roundRect(-10, -4.5, 16, 9, 2);
        ctx.fill(); ctx.stroke();

        // 金色弹头
        ctx.fillStyle = "#facc15";
        ctx.beginPath();
        ctx.moveTo(6, -4.5); ctx.lineTo(14, 0); ctx.lineTo(6, 4.5);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawEffects() {
    for (const fx of state.effects) {
      if (fx.t < 0) continue;
      const ratio = clamp(fx.t / fx.dur, 0, 1);
      const alpha = 1 - ratio;

      if (fx.kind === "particle" || fx.kind === "spark") {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (fx.kind === "smoke") {
        ctx.save();
        ctx.globalAlpha = alpha * 0.62;
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.size * (0.65 + ratio * 0.75), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (fx.kind === "ring") {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 4.5 * alpha + 1.2;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.r * (0.3 + 0.7 * ratio), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (fx.kind === "slash") {
        ctx.save();
        ctx.translate(fx.x, fx.y);
        ctx.scale(fx.facing, 1);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 4 * alpha + 1;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, fx.radius, -1.1 + ratio * 0.6, 0.9 + ratio * 0.4);
        ctx.stroke();
        ctx.restore();
      } else if (fx.kind === "meteor" && !fx.impacted) {
        const u = ratio;
        const mx = lerp(fx.tx - 105, fx.tx, u);
        const my = lerp(fx.ty - 290, fx.ty, u);

        // 地面紫金预警符文圈
        ctx.save();
        ctx.strokeStyle = `rgba(216, 180, 254, ${0.4 + 0.5 * u})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(fx.tx, fx.ty, fx.radius * 0.48 * (1.15 - u * 0.25), fx.radius * 0.3 * (1.15 - u * 0.25), 0, 0, Math.PI * 2);
        ctx.stroke();

        // 陨石炽烈暗紫拖尾
        const tailGrad = ctx.createLinearGradient(mx, my, mx - 46, my - 125);
        tailGrad.addColorStop(0, "rgba(251, 146, 60, 0.95)");
        tailGrad.addColorStop(0.45, "rgba(168, 85, 247, 0.75)");
        tailGrad.addColorStop(1, "rgba(88, 28, 135, 0)");
        ctx.strokeStyle = tailGrad;
        ctx.lineWidth = 22;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx - 42, my - 115);
        ctx.stroke();

        // 陨石火核
        ctx.fillStyle = "#581c87";
        ctx.strokeStyle = "#fb923c";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(mx, my, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#fef08a";
        ctx.beginPath();
        ctx.arc(mx + 2, my + 2, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawFloatTexts() {
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "900 15px -apple-system, BlinkMacSystemFont, sans-serif";
    for (const ft of state.floatTexts) {
      const alpha = 1 - clamp(ft.t / ft.dur, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = "rgba(12, 8, 18, 0.92)";
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  function drawSkillTargetingOverlay() {
    if (!state.mode) return;
    ctx.save();
    ctx.fillStyle = "rgba(16, 9, 28, 0.24)";
    ctx.fillRect(0, 0, MAP_W, MAP_H);
    ctx.restore();
  }

  function drawRadialMenu() {
    const m = state.radialMenu;
    if (!m) return;

    const ease = 1 - Math.pow(1 - clamp(m.openT, 0, 1), 3);
    const wheelR = 78 * (0.72 + 0.28 * ease);

    ctx.save();
    // 暗金双层轮盘外环
    ctx.strokeStyle = "rgba(217, 155, 38, 0.85)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(m.cx, m.cy, wheelR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(168, 85, 247, 0.55)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(m.cx, m.cy, wheelR - 7, state.time * 0.7, state.time * 0.7 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    for (const item of m.items) {
      const canAfford = !item.disabled && state.gold >= item.cost;
      const ix = lerp(m.cx, item.x, ease);
      const iy = lerp(m.cy, item.y, ease);

      ctx.save();
      ctx.translate(ix, iy);

      // 按钮投影
      ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
      ctx.beginPath();
      ctx.arc(0, 4, item.radius + 1, 0, Math.PI * 2);
      ctx.fill();

      // 深石板金属徽章底盘
      const bg = ctx.createRadialGradient(-8, -10, 4, 0, 0, item.radius);
      if (canAfford) {
        bg.addColorStop(0, "#3b2c52");
        bg.addColorStop(0.65, "#201630");
        bg.addColorStop(1, "#120c1c");
      } else {
        bg.addColorStop(0, "#2d2633");
        bg.addColorStop(1, "#141019");
      }
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, item.radius, 0, Math.PI * 2);
      ctx.fill();

      // 双层暗金/职业色金属框
      ctx.strokeStyle = canAfford ? item.color : "#52525b";
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.strokeStyle = canAfford ? "rgba(254, 240, 138, 0.45)" : "rgba(148, 163, 184, 0.2)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, item.radius - 4, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = canAfford ? 1 : 0.48;

      // 精绘透明图标
      const iconImg = getSprite(item.iconKey);
      if (iconImg) {
        ctx.drawImage(iconImg, -17, -26, 34, 34);
      }

      // 塔名标签
      ctx.fillStyle = "#faf6eb";
      ctx.font = "800 11.5px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(item.label, 0, 13);

      // 底部金币价格铭牌
      ctx.globalAlpha = 1;
      ctx.fillStyle = canAfford ? "#1c1229" : "#29151a";
      ctx.strokeStyle = canAfford ? "#eab308" : "#ef4444";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-22, 22, 44, 15, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = canAfford ? "#fde047" : "#fca5a5";
      ctx.font = "900 10.5px sans-serif";
      ctx.fillText(item.sub, 0, 29.8);

      ctx.restore();
    }
    ctx.restore();
  }

  // ==================== 交互控制（完美支持手机触屏和电脑鼠标） ====================
  canvas.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    SFX.unlock();
    if (state.gameOver || state.paused) return;

    const pt = clientToMap(ev.clientX, ev.clientY);

    // 1. 优先响应轮盘菜单点击
    if (state.radialMenu) {
      const spot = state.spots.find((s) => s.id === state.radialMenu.spotId);
      for (const item of state.radialMenu.items) {
        if (dist(pt.x, pt.y, item.x, item.y) <= item.radius + 7) {
          if (item.action === "build") buildTower(spot, item.towerType);
          else if (item.action === "upgrade") upgradeTower(spot);
          else if (item.action === "sell") sellTower(spot);
          else if (item.action === "rally") {
            state.radialMenu = null;
            state.mode = "rally";
            state.rallySpotId = spot.id;
            updateModeUI();
            showToast("点击绿色射程圈内的路面设置集结点");
          }
          return;
        }
      }
      state.radialMenu = null;
      return;
    }

    // 2. 技能/移动/集结目标点选择模式
    if (state.mode === "meteor") {
      castMeteor(pt.x, pt.y);
      return;
    }
    if (state.mode === "reinforce") {
      castReinforcements(pt.x, pt.y);
      return;
    }
    if (state.mode === "heroMove") {
      state.hero.targetX = clamp(pt.x, 30, MAP_W - 30);
      state.hero.targetY = clamp(pt.y, 40, MAP_H - 40);
      state.mode = null;
      updateModeUI();
      SFX.playBuild();
      return;
    }
    if (state.mode === "rally") {
      const spot = state.spots.find((s) => s.id === state.rallySpotId);
      if (spot && spot.tower) {
        const lv = CFG.towers.barrack.levels[spot.tower.level];
        const d = dist(spot.x, spot.y, pt.x, pt.y);
        let rx = pt.x, ry = pt.y;
        if (d > lv.range) {
          rx = spot.x + ((pt.x - spot.x) / d) * lv.range;
          ry = spot.y + ((pt.y - spot.y) / d) * lv.range;
        }
        spot.tower.rallyX = rx;
        spot.tower.rallyY = ry;
        for (const a of state.allies) {
          if (a.towerId === spot.tower.id) {
            const p = getBarrackSlotPos(spot.tower, a.slot);
            a.homeX = p.x;
            a.homeY = p.y;
            if (a.engagedEnemyId != null) {
              releaseEnemyEngagement(a.id);
              a.engagedEnemyId = null;
            }
          }
        }
        SFX.playBuild();
        addFloatText(rx, ry - 18, "已集结", "#86efac");
      }
      state.mode = null;
      state.rallySpotId = null;
      updateModeUI();
      return;
    }

    // 3. 点击建塔石台或已有防御塔
    for (const spot of state.spots) {
      if (dist(pt.x, pt.y, spot.x, spot.y) <= 38) {
        openSpotMenu(spot);
        return;
      }
    }

    // 4. 直接点击英雄本身快捷选中移动
    if (state.hero.alive && dist(pt.x, pt.y, state.hero.x, state.hero.y) <= 34) {
      state.mode = "heroMove";
      updateModeUI();
      showToast("点击地图任意位置指挥维鲁克移动");
    }
  });

  // ==================== HUD 按钮事件 ====================
  function updateModeUI() {
    btnHero.classList.toggle("selected", state.mode === "heroMove");
    btnReinforce.classList.toggle("selected", state.mode === "reinforce");
    btnMeteor.classList.toggle("selected", state.mode === "meteor");
  }

  function updateHUD() {
    elLives.textContent = state.lives;
    elGold.textContent = state.gold;
    elWave.textContent = `${Math.max(0, state.waveIndex + 1)} / ${CFG.waves.length}`;
    updateHUDDynamic();
  }

  function setWaveButtonLabel(label) {
    if (btnWaveText) btnWaveText.textContent = label;
    else btnWave.textContent = label;
  }

  function updateHUDDynamic() {
    const h = state.hero;
    heroHpFill.style.width = `${clamp((h.hp / h.maxHp) * 100, 0, 100)}%`;
    if (!h.alive) {
      heroCdMask.textContent = Math.ceil(h.respawnTimer) + "s";
      heroCdMask.classList.remove("hidden");
    } else {
      heroCdMask.classList.add("hidden");
    }

    if (state.cdReinforce > 0) {
      reinforceCdMask.textContent = Math.ceil(state.cdReinforce) + "s";
      reinforceCdMask.classList.remove("hidden");
      btnReinforce.classList.add("cooldown");
    } else {
      reinforceCdMask.classList.add("hidden");
      btnReinforce.classList.remove("cooldown");
    }

    if (state.cdMeteor > 0) {
      meteorCdMask.textContent = Math.ceil(state.cdMeteor) + "s";
      meteorCdMask.classList.remove("hidden");
      btnMeteor.classList.add("cooldown");
    } else {
      meteorCdMask.classList.add("hidden");
      btnMeteor.classList.remove("cooldown");
    }

    if (state.waveIndex < 0) {
      setWaveButtonLabel("开始第 1 波");
      btnWave.classList.remove("hidden");
    } else if (state.waveCountdown > 0 && state.waveIndex + 1 < CFG.waves.length) {
      setWaveButtonLabel(`下一波 (${Math.ceil(state.waveCountdown)}s)`);
      btnWave.classList.remove("hidden");
    } else {
      btnWave.classList.add("hidden");
    }
  }

  btnHero.addEventListener("click", () => {
    SFX.unlock();
    if (!state.hero.alive) return;
    state.radialMenu = null;
    state.mode = state.mode === "heroMove" ? null : "heroMove";
    updateModeUI();
    if (state.mode) showToast("点击地图任意位置指挥维鲁克移动");
  });

  btnReinforce.addEventListener("click", () => {
    SFX.unlock();
    if (state.cdReinforce > 0) return;
    state.radialMenu = null;
    state.mode = state.mode === "reinforce" ? null : "reinforce";
    updateModeUI();
    if (state.mode) showToast("点击路面召唤 2 名恶魔援军");
  });

  btnMeteor.addEventListener("click", () => {
    SFX.unlock();
    if (state.cdMeteor > 0) return;
    state.radialMenu = null;
    state.mode = state.mode === "meteor" ? null : "meteor";
    updateModeUI();
    if (state.mode) showToast("点击敌人密集处释放灵魂冲击！");
  });

  btnWave.addEventListener("click", () => {
    SFX.unlock();
    state.radialMenu = null;
    startNextWave(true);
  });

  btnSpeed.addEventListener("click", () => {
    SFX.unlock();
    state.speed = state.speed === 1 ? 2 : 1;
    btnSpeed.textContent = state.speed + "x";
    btnSpeed.classList.toggle("active", state.speed === 2);
  });

  btnPause.addEventListener("click", () => {
    SFX.unlock();
    state.paused = !state.paused;
    btnPause.textContent = state.paused ? "继续" : "暂停";
    btnPause.classList.toggle("active", state.paused);
  });

  btnSound.addEventListener("click", () => {
    const on = SFX.toggle();
    btnSound.textContent = on ? "音效" : "静音";
    btnSound.classList.toggle("active", on);
  });

  btnRestart.addEventListener("click", () => {
    SFX.unlock();
    resetGame(true);
    showToast("已重新开局！");
  });

  modalAction.addEventListener("click", () => {
    SFX.unlock();
    if (state.gameOver) {
      resetGame(true);
    } else {
      overlay.classList.add("hidden");
      showToast("先点符文石台造 1~2 座塔，再点右下角号角出兵！", 3200);
    }
  });

  // ==================== 启动游戏循环 ====================
  resetGame(false);
  let lastTs = performance.now();
  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
