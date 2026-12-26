/**
 * 強化ショップ定義（役割が明確な3カテゴリ：銃・プレス機・屋台）
 * すべての強化は「1発の極み（常に1発のみ発射）」と圧縮循環ループを強化する。
 */

export const UPGRADE_CATEGORIES = [
  { id: 'all', label: 'すべて' },
  { id: 'gun', label: '🔫 銃' },
  { id: 'press', label: '🗜️ プレス機' },
  { id: 'stall', label: '🏮 屋台' },
];

export const PRESS_CAP_STEPS = [2, 3, 5, 8];
export const PIT_CAP_STEPS = [6, 10, 16];

export const UPGRADE_DEFS = [
  // ===== 🔫 銃（射出機構） =====
  {
    id: 'gunPower',
    category: 'gun',
    name: '射出パワー（バネ→高圧空気）',
    desc: '重い圧縮弾を遠くまで真っ直ぐ飛ばし、基礎撃力も上昇',
    baseCost: 35,
    growthRate: 1.58,
    maxLevel: 12,
    formatValue: (lv) =>
      `適正${getLaunchCapacity(lv).toFixed(1)}kg / ×${getGunPowerMultiplier(lv).toFixed(2)}`,
  },
  {
    id: 'reload',
    category: 'gun',
    name: '装填速度（コッキング）',
    desc: '発射後のリロード時間を短縮（最短0.25秒）',
    baseCost: 40,
    growthRate: 1.65,
    maxLevel: 10,
    formatValue: (lv, baseReload = 0.85) => `${getEffectiveReloadTime(baseReload, lv).toFixed(2)}秒`,
  },
  {
    id: 'stability',
    category: 'gun',
    name: '安定性（ストック/サイト）',
    desc: '手ブレ振幅を軽減し、息止め時の安定性能を向上',
    baseCost: 35,
    growthRate: 1.60,
    maxLevel: 10,
    formatValue: (lv) => `ブレ-${Math.round((1 - getSwayUpgradeMultiplier(lv)) * 100)}%`,
  },

  // ===== 🗜️ プレス機（圧縮機構） =====
  {
    id: 'pressCap',
    category: 'press',
    name: '圧縮キャパシティ',
    desc: '1発の圧縮弾に混ぜられる景品の最大個数を増やす',
    baseCost: 60,
    growthRate: 4.5,
    stepCosts: [60, 260, 1200],
    maxLevel: 3,
    formatValue: (lv) => `最大 ${getPressCapacity(lv)}個`,
  },
  {
    id: 'pressDensity',
    category: 'press',
    name: '高密度圧縮率',
    desc: '同じ景品を圧縮してもより高い撃力＆材質特性を引き出す',
    baseCost: 50,
    growthRate: 1.65,
    maxLevel: 10,
    formatValue: (lv) => `圧縮効率 ×${getPressDensityMultiplier(lv).toFixed(2)}`,
  },
  {
    id: 'pitCap',
    category: 'press',
    name: 'ピット容量',
    desc: '回収ピットに貯められる景品の上限を増やす',
    baseCost: 45,
    growthRate: 4.8,
    stepCosts: [45, 220],
    maxLevel: 2,
    formatValue: (lv) => `上限 ${getPitCapacity(lv)}個`,
  },

  // ===== 🏮 屋台（採掘場） =====
  {
    id: 'prizeGrade',
    category: 'stall',
    name: '景品グレード',
    desc: '棚に並ぶ上位景品を解放（高額・金属素材が出現）',
    baseCost: 80,
    growthRate: 2.55,
    maxLevel: 5,
    formatValue: (lv) => {
      const labels = [
        'Lv0: 駄菓子・瓶',
        'Lv1: ビー玉瓶・駄菓子袋',
        'Lv2: ミニカー(金属)',
        'Lv3: 木箱おもちゃ',
        'Lv4: ブリキロボ(金属)',
        'Lv5: 特賞ラジコン',
      ];
      return labels[Math.min(labels.length - 1, lv)];
    },
  },
  {
    id: 'restock',
    category: 'stall',
    name: '棚補充＆陳列数',
    desc: '棚全滅時の補充時間を短縮＆同時陳列数を増やす',
    baseCost: 65,
    growthRate: 1.90,
    maxLevel: 6,
    formatValue: (lv) => `${getShelfCapacity(lv)}個 / ${getRestockDelay(lv).toFixed(2)}秒`,
  },
];

export function createInitialUpgradeLevels() {
  const levels = {};
  for (const def of UPGRADE_DEFS) {
    levels[def.id] = 0;
  }
  return levels;
}

export function getUpgradeDef(id) {
  return UPGRADE_DEFS.find((u) => u.id === id) || null;
}

export function getUpgradeCost(id, currentLevel) {
  const def = getUpgradeDef(id);
  if (!def || currentLevel >= def.maxLevel) return null;
  if (Array.isArray(def.stepCosts) && def.stepCosts[currentLevel] != null) {
    return def.stepCosts[currentLevel];
  }
  return Math.floor(def.baseCost * Math.pow(def.growthRate, currentLevel));
}

export function getLaunchCapacity(gunPowerLevel) {
  // 初期 2.2kg まで適正、Lvごとに +0.85kg（最大 12.4kg）
  return Number((2.2 + (gunPowerLevel || 0) * 0.85).toFixed(2));
}

export function getGunPowerMultiplier(gunPowerLevel) {
  return 1 + (gunPowerLevel || 0) * 0.12;
}

export function getEffectiveReloadTime(baseReloadTime, reloadLevel) {
  const reduced = baseReloadTime - (reloadLevel || 0) * 0.06;
  return Math.max(0.25, Number(reduced.toFixed(3)));
}

export function getSwayUpgradeMultiplier(stabilityLevel) {
  return Math.max(0.4, 1 - (stabilityLevel || 0) * 0.06);
}

export function getBreathSwayRatio(stabilityLevel) {
  return Math.max(0.1, 0.22 - (stabilityLevel || 0) * 0.012);
}

export function getPressCapacity(pressCapLevel) {
  const idx = Math.max(0, Math.min(PRESS_CAP_STEPS.length - 1, Math.floor(pressCapLevel || 0)));
  return PRESS_CAP_STEPS[idx];
}

export function getPressDensityMultiplier(pressDensityLevel) {
  return 1 + (pressDensityLevel || 0) * 0.14;
}

export function getPitCapacity(pitCapLevel) {
  const idx = Math.max(0, Math.min(PIT_CAP_STEPS.length - 1, Math.floor(pitCapLevel || 0)));
  return PIT_CAP_STEPS[idx];
}

export function getRestockDelay(restockLevel) {
  return Math.max(0.35, Number((1.0 - (restockLevel || 0) * 0.11).toFixed(2)));
}

export function getShelfCapacity(restockLevel) {
  const lv = restockLevel || 0;
  if (lv >= 4) return 9;
  if (lv >= 2) return 8;
  return 7;
}

/**
 * 現在の強化レベルと第1段階デバッグベース値から実効パラメータを算出する
 */
export function computeEffectiveStats(tuning, upgrades) {
  const gunPowerMul = getGunPowerMultiplier(upgrades.gunPower);
  const swayMul = getSwayUpgradeMultiplier(upgrades.stability);

  return {
    launchCapacity: getLaunchCapacity(upgrades.gunPower),
    gunPowerMul,
    baseBulletPower: tuning.bulletPower * gunPowerMul,
    reloadTime: getEffectiveReloadTime(tuning.reloadTime, upgrades.reload),
    swayStrength: tuning.swayStrength * swayMul,
    breathSwayRatio: getBreathSwayRatio(upgrades.stability),
    pressCapacity: getPressCapacity(upgrades.pressCap),
    pressDensityMul: getPressDensityMultiplier(upgrades.pressDensity),
    pitCapacity: getPitCapacity(upgrades.pitCap),
    prizeGrade: upgrades.prizeGrade || 0,
    shelfCapacity: getShelfCapacity(upgrades.restock),
    restockDelay: getRestockDelay(upgrades.restock),
  };
}
