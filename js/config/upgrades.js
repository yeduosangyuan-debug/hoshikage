/**
 * 強化ショップ定義（系統別の本体強化／弾・矢の強化／屋台強化）＆実効ステータス算出
 * - 銃と弾、弓と矢、異次元兵器と異次元弾をそれぞれ独立して強化できる設計
 * - 圧縮ピット関連の強化は廃止し、シンプルで爽快な「武器 × 弾・矢 × 屋台」構成へ刷新
 */

import { getAmmoById } from './ammo.js?v=4.1';
import {
  MAX_PRIZE_GRADE,
  MAX_SHELF_LEVEL,
  PRIZE_GRADE_LABELS,
} from './prizes.js?v=4.1';
import { getWeaponById } from './weapons.js?v=4.1';

export const SHOP_TABS = [
  { id: 'firearm', label: '🔫 銃・弾' },
  { id: 'bow', label: '🏹 弓・矢' },
  { id: 'exotic', label: '✨ 異次元' },
  { id: 'stall', label: '🏮 屋台' },
];

export const UPGRADE_DEFS = [
  // ===== 🔫 銃ルート：本体強化 vs 弾丸強化 =====
  {
    id: 'firearmBody',
    category: 'firearm',
    group: 'weapon',
    name: '銃本体の精密チューン',
    desc: '銃の装填時間短縮・手ブレ軽減・射出安定性を強化',
    baseCost: 45,
    growthRate: 1.65,
    maxLevel: 10,
    formatValue: (lv) => `装填-${Math.round(getBodyReloadReduction(lv) * 100)}% / ブレ-${Math.round(getBodySwayReduction(lv) * 100)}%`,
  },
  {
    id: 'firearmAmmo',
    category: 'firearm',
    group: 'ammo',
    name: '銃弾の火薬・重量強化',
    desc: 'すべての銃の弾丸（コルク〜徹甲弾）の撃力と直進性を強化',
    baseCost: 40,
    growthRate: 1.68,
    maxLevel: 10,
    formatValue: (lv) => `銃弾威力 ×${getAmmoPowerUpgradeMul(lv).toFixed(2)}`,
  },

  // ===== 🏹 弓ルート：弓本体強化 vs 矢の強化 =====
  {
    id: 'bowBody',
    category: 'bow',
    group: 'weapon',
    name: '弓本体の張力・サイト強化',
    desc: '弓の引き絞り威力ボーナス上昇・装填短縮・手ブレ軽減',
    baseCost: 50,
    growthRate: 1.65,
    maxLevel: 10,
    formatValue: (lv) => `引き絞り+${Math.round(lv * 8)}% / 装填-${Math.round(getBodyReloadReduction(lv) * 100)}%`,
  },
  {
    id: 'bowArrow',
    category: 'bow',
    group: 'ammo',
    name: '矢じり・羽根の鍛造強化',
    desc: 'すべての矢・ボルト（竹矢〜破城大槍）の撃力と横スピンを強化',
    baseCost: 45,
    growthRate: 1.68,
    maxLevel: 10,
    formatValue: (lv) => `矢威力 ×${getAmmoPowerUpgradeMul(lv).toFixed(2)} / スピン+${Math.round(lv * 6)}%`,
  },

  // ===== ✨ 異次元ルート：兵器本体強化 vs 異次元弾強化 =====
  {
    id: 'exoticBody',
    category: 'exotic',
    group: 'weapon',
    name: '異次元兵器の出力・制御強化',
    desc: '異次元兵器の装填短縮・収束チャージ強化・空間ブレ軽減',
    baseCost: 60,
    growthRate: 1.68,
    maxLevel: 10,
    formatValue: (lv) => `出力+${Math.round(lv * 8)}% / 装填-${Math.round(getBodyReloadReduction(lv) * 100)}%`,
  },
  {
    id: 'exoticAmmo',
    category: 'exotic',
    group: 'ammo',
    name: '異次元コア弾のエネルギー濃縮',
    desc: 'すべての異次元弾の撃力と衝撃波・重力連鎖の強度を強化',
    baseCost: 55,
    growthRate: 1.7,
    maxLevel: 10,
    formatValue: (lv) => `コア威力 ×${getAmmoPowerUpgradeMul(lv).toFixed(2)} / 波動+${Math.round(lv * 8)}%`,
  },

  // ===== 🏮 屋台（景品と陳列数：最大Lv.20） =====
  {
    id: 'prizeGrade',
    category: 'stall',
    group: 'stall',
    name: '景品グレード解放',
    desc: '棚に並ぶ上位景品を解放（Lv.20「伝説の縁日神輿」まで拡張）',
    baseCost: 80,
    growthRate: 1.82,
    maxLevel: MAX_PRIZE_GRADE,
    formatValue: (lv) => PRIZE_GRADE_LABELS[Math.min(PRIZE_GRADE_LABELS.length - 1, lv)] || `Lv.${lv}`,
  },
  {
    id: 'restock',
    category: 'stall',
    group: 'stall',
    name: '棚の陳列数＆補充速度',
    desc: '1度に棚へ並ぶ景品数を最大27個まで増やし、補充も高速化',
    baseCost: 65,
    growthRate: 1.72,
    maxLevel: MAX_SHELF_LEVEL,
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

export function getBodyReloadReduction(lv) {
  return Math.min(0.42, (lv || 0) * 0.042);
}

export function getBodySwayReduction(lv) {
  return Math.min(0.48, (lv || 0) * 0.048);
}

export function getAmmoPowerUpgradeMul(lv) {
  return 1 + (lv || 0) * 0.14;
}

export function getRestockDelay(restockLevel) {
  return Math.max(0.25, Number((1.0 - (restockLevel || 0) * 0.038).toFixed(2)));
}

export function getShelfCapacity(restockLevel) {
  const lv = Math.max(0, Math.min(MAX_SHELF_LEVEL, Math.floor(restockLevel || 0)));
  return 7 + lv; // Lv.0=7個 → Lv.5=12個 → Lv.10=17個 → Lv.20=27個
}

/**
 * 装備中の武器本体 ＋ 装備中の弾/矢/コア ＋ 系統別強化 ＋ 屋台強化から実効ステータスを算出
 */
export function computeEffectiveStats(tuning, upgrades, equippedWeaponId, equippedAmmoByRoute = {}) {
  const weapon = getWeaponById(equippedWeaponId);
  const route = weapon.route;
  const ammoId = equippedAmmoByRoute ? equippedAmmoByRoute[route] : null;
  const ammo = getAmmoById(ammoId, route);

  // 装備中ルートの「本体強化Lv」と「弾・矢強化Lv」をそれぞれ独立参照
  const bodyUpgradeId =
    route === 'bow' ? 'bowBody' : route === 'exotic' ? 'exoticBody' : 'firearmBody';
  const ammoUpgradeId =
    route === 'bow' ? 'bowArrow' : route === 'exotic' ? 'exoticAmmo' : 'firearmAmmo';

  const bodyLv = upgrades[bodyUpgradeId] || 0;
  const ammoLv = upgrades[ammoUpgradeId] || 0;

  const bodyReloadMul = 1 - getBodyReloadReduction(bodyLv);
  const bodySwayMul = 1 - getBodySwayReduction(bodyLv);
  const bodyPowerMul = 1 + bodyLv * 0.05; // 本体チューンによる僅かな基礎出力上昇

  const ammoPowerUpgradeMul = getAmmoPowerUpgradeMul(ammoLv);
  const ammoDropUpgradeMul = Math.max(0.68, 1 - ammoLv * 0.03);
  const arrowSpinUpgradeMul = route === 'bow' ? 1 + ammoLv * 0.06 : 1.0;
  const exoticWaveUpgradeMul = route === 'exotic' ? 1 + ammoLv * 0.08 : 1.0;

  const reloadTime = Math.max(
    0.24,
    Number((tuning.reloadTime * weapon.reloadMul * bodyReloadMul).toFixed(3))
  );
  const swayStrength = tuning.swayStrength * weapon.swayMul * bodySwayMul;
  const breathSwayRatio = Math.max(0.1, 0.22 - bodyLv * 0.01);

  // 武器本体の威力倍率 × 弾・矢の威力倍率 × 弾・矢の鍛造強化
  const weaponTotalPowerMul = weapon.powerMul * bodyPowerMul;
  const ammoTotalPowerMul = ammo.powerMul * ammoPowerUpgradeMul;
  const totalPowerMul = weaponTotalPowerMul * ammoTotalPowerMul;
  const baseBulletPower = tuning.bulletPower * totalPowerMul;

  // 弓・異次元系の引き絞り／収束ボーナス（本体強化でさらに伸びる）
  const drawPowerBonus =
    weapon.drawPowerBonus > 0
      ? weapon.drawPowerBonus + (route === 'bow' || route === 'exotic' ? bodyLv * 0.08 : 0)
      : 0;

  // 弾道ドロップ（武器 × 弾/矢 × 強化）
  const effectiveDrop = Math.max(
    2,
    Math.round(tuning.bulletDrop * weapon.dropMul * ammo.dropMul * ammoDropUpgradeMul)
  );

  // 合成特性（武器本体 + 弾/矢）
  const combinedSweetZoneBonus = Math.min(
    0.12,
    (weapon.sweetZoneBonus || 0) + (ammo.sweetZoneBonus || 0)
  );
  const combinedFlightSpeedMul = (weapon.flightSpeedMul || 1.0) * (ammo.flightSpeedMul || 1.0);
  const combinedSpinBonus =
    (weapon.spinBonus || 1.0) * (ammo.spinBonus || 1.0) * arrowSpinUpgradeMul;
  const combinedSlideBonus = (weapon.slideBonus || 1.0) * (ammo.slideBonus || 1.0);
  const combinedPierceBonus = (weapon.pierceBonus || 0) + (ammo.pierceBonus || 0);
  const combinedShockStrength =
    ((weapon.shockStrength || 0) + (ammo.shockStrength || 0)) * exoticWaveUpgradeMul;
  const combinedGravityPulse =
    ((weapon.gravityPulse || 0) + (ammo.gravityPulse || 0)) * exoticWaveUpgradeMul;

  return {
    weapon,
    ammo,
    route,
    bodyLv,
    ammoLv,
    weaponTotalPowerMul,
    ammoTotalPowerMul,
    totalPowerMul,
    baseBulletPower,
    drawPowerBonus,
    reloadTime,
    swayStrength,
    breathSwayRatio,
    effectiveDrop,
    combinedSweetZoneBonus,
    combinedFlightSpeedMul,
    combinedSpinBonus,
    combinedSlideBonus,
    combinedPierceBonus,
    combinedShockStrength,
    combinedGravityPulse,
    prizeGrade: upgrades.prizeGrade || 0,
    shelfCapacity: getShelfCapacity(upgrades.restock),
    restockDelay: getRestockDelay(upgrades.restock),
  };
}
