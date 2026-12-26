/**
 * 強化ショップ定義（プレス機・屋台）＆武器性能との統合実効ステータス算出
 * ※銃本体は「🔫 武器」タブの3系統・12種アーセナル進化へ刷新。
 * ※旧セーブの gunPower / reload / stability レベルも後方互換としてそのまま反映します。
 */

import { getWeaponById } from './weapons.js?v=3.0';

export const SHOP_TABS = [
  { id: 'weapons', label: '🔫 武器' },
  { id: 'press', label: '🗜️ プレス機' },
  { id: 'stall', label: '🏮 屋台' },
];

export const PRESS_CAP_STEPS = [2, 3, 5, 8];
export const PIT_CAP_STEPS = [6, 10, 16];

export const UPGRADE_DEFS = [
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
    growthRate: 1.9,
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
 * 装備中の武器＋プレス機・屋台強化（＋旧セーブ互換の銃ボーナス）から実効ステータスを算出
 */
export function computeEffectiveStats(tuning, upgrades, equippedWeaponId) {
  const weapon = getWeaponById(equippedWeaponId);

  // 旧セーブ互換（旧版の gunPower / reload / stability を持っていれば損をしないよう加算）
  const legacyGunPowerLv = upgrades.gunPower || 0;
  const legacyReloadLv = upgrades.reload || 0;
  const legacyStabilityLv = upgrades.stability || 0;

  const legacyPowerMul = 1 + legacyGunPowerLv * 0.12;
  const legacySwayMul = Math.max(0.4, 1 - legacyStabilityLv * 0.06);

  const launchCapacity = Number(
    (2.2 + weapon.launchCapBonus + legacyGunPowerLv * 0.85).toFixed(2)
  );
  const reloadTime = Math.max(
    0.25,
    Number((tuning.reloadTime * weapon.reloadMul - legacyReloadLv * 0.06).toFixed(3))
  );
  const baseBulletPower = tuning.bulletPower * weapon.powerMul * legacyPowerMul;
  const swayStrength = tuning.swayStrength * weapon.swayMul * legacySwayMul;
  const breathSwayRatio = Math.max(0.1, 0.22 - legacyStabilityLv * 0.012);

  return {
    weapon,
    launchCapacity,
    weaponPowerMul: weapon.powerMul * legacyPowerMul,
    baseBulletPower,
    reloadTime,
    swayStrength,
    breathSwayRatio,
    baseDropForWeapon: Math.round(tuning.bulletDrop * weapon.dropMul),
    pressCapacity: getPressCapacity(upgrades.pressCap),
    pressDensityMul: getPressDensityMultiplier(upgrades.pressDensity),
    pitCapacity: getPitCapacity(upgrades.pitCap),
    prizeGrade: upgrades.prizeGrade || 0,
    shelfCapacity: getShelfCapacity(upgrades.restock),
    restockDelay: getRestockDelay(upgrades.restock),
  };
}
