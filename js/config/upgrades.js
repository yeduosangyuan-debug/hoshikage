/**
 * 強化ショップ定義・コスト計算式・弾種 Tier 0〜3 マスターデータ
 * すべての強化は「1発の極み（1発のみ発射）」を強化する設計。
 */

export const AMMO_TIERS = [
  {
    tier: 0,
    id: 'cork',
    name: 'コルク弾',
    shortName: 'コルク',
    powerMultiplier: 1.0,
    massFactor: 1.0,
    radius: 7.6,
    trailColor: 'rgba(255, 250, 240, 0.56)',
    coreLight: '#f3cca0',
    coreMid: '#c98e52',
    coreDark: '#7a4b22',
    stroke: '#522f13',
    desc: '縁日の定番コルク弾。軽い景品向け。',
  },
  {
    tier: 1,
    id: 'rubber',
    name: '硬化ゴム弾',
    shortName: '硬化ゴム',
    powerMultiplier: 1.45,
    massFactor: 1.35,
    radius: 8.1,
    trailColor: 'rgba(255, 178, 102, 0.68)',
    coreLight: '#766b78',
    coreMid: '#2e2730',
    coreDark: '#120e14',
    stroke: '#e85d35',
    desc: '高密度ゴムで撃力1.45倍。中重量の箱も揺らす。',
  },
  {
    tier: 2,
    id: 'marble',
    name: 'ビー玉',
    shortName: 'ビー玉',
    powerMultiplier: 2.1,
    massFactor: 1.85,
    radius: 8.4,
    trailColor: 'rgba(122, 224, 255, 0.78)',
    coreLight: '#e3fbff',
    coreMid: '#3aaae0',
    coreDark: '#124c82',
    stroke: '#b5f3ff',
    desc: '硬質ガラスの衝撃で撃力2.10倍。ブリキも吹き飛ばす。',
  },
  {
    tier: 3,
    id: 'steel',
    name: '鋼鉄球',
    shortName: '鋼鉄球',
    powerMultiplier: 3.1,
    massFactor: 2.6,
    radius: 8.8,
    trailColor: 'rgba(255, 224, 122, 0.88)',
    coreLight: '#ffffff',
    coreMid: '#aeb8c4',
    coreDark: '#47515e',
    stroke: '#ffe07a',
    desc: '圧倒的質量の鋼鉄球（撃力3.10倍）。特賞ラジコンも撃破。',
  },
];

export const UPGRADE_CATEGORIES = [
  { id: 'all', label: 'すべて' },
  { id: 'gun', label: '銃本体' },
  { id: 'ammo', label: '弾丸' },
  { id: 'stall', label: '屋台' },
];

export const UPGRADE_DEFS = [
  // ===== 銃本体 =====
  {
    id: 'reload',
    category: 'gun',
    name: '装填速度（コッキング）',
    desc: '1発ごとの装填時間を短縮（最短0.25秒）',
    baseCost: 40,
    growthRate: 1.65,
    maxLevel: 10,
    formatValue: (lv, baseReload = 0.85) => `${getEffectiveReloadTime(baseReload, lv).toFixed(2)}秒`,
  },
  {
    id: 'power',
    category: 'gun',
    name: '発射パワー（撃力）',
    desc: '1発の撃力を高め、重い高額景品が動くようになる',
    baseCost: 30,
    growthRate: 1.55,
    maxLevel: 12,
    formatValue: (lv) => `×${getPowerUpgradeMultiplier(lv).toFixed(2)}`,
  },
  {
    id: 'stability',
    category: 'gun',
    name: '安定性（サイト/ストック）',
    desc: '手ブレ振幅を軽減し、息止め時の安定度も向上',
    baseCost: 35,
    growthRate: 1.6,
    maxLevel: 10,
    formatValue: (lv) => `ブレ-${Math.round((1 - getSwayUpgradeMultiplier(lv)) * 100)}%`,
  },

  // ===== 弾丸 =====
  {
    id: 'ammoTier',
    category: 'ammo',
    name: '弾種ランクアップ',
    desc: 'コルク → 硬化ゴム → ビー玉 → 鋼鉄球へ進化',
    baseCost: 120,
    growthRate: 4.8,
    stepCosts: [120, 650, 2800],
    maxLevel: 3,
    formatValue: (lv) => {
      const spec = getAmmoTierSpec(lv);
      return `${spec.name} (×${spec.powerMultiplier.toFixed(2)})`;
    },
  },

  // ===== 屋台 =====
  {
    id: 'prizeGrade',
    category: 'stall',
    name: '景品グレード解放',
    desc: '棚に並ぶ景品を豪華にし、高Pt景品を解放する',
    baseCost: 80,
    growthRate: 2.6,
    maxLevel: 5,
    formatValue: (lv) => {
      const labels = [
        'Lv0: 駄菓子・瓶',
        'Lv1: ビー玉瓶・駄菓子袋',
        'Lv2: ミニカー箱',
        'Lv3: ブリキロボット',
        'Lv4: プラモ大箱',
        'Lv5: 特賞ラジコン',
      ];
      return labels[Math.min(labels.length - 1, lv)];
    },
  },
  {
    id: 'restock',
    category: 'stall',
    name: '景品補充の効率化',
    desc: '全滅後の補充時間を短縮＆棚の同時景品数を増加',
    baseCost: 60,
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

/**
 * 次のレベルへの購入コストを計算（最大レベル到達時は null）
 */
export function getUpgradeCost(id, currentLevel) {
  const def = getUpgradeDef(id);
  if (!def || currentLevel >= def.maxLevel) return null;
  if (Array.isArray(def.stepCosts) && def.stepCosts[currentLevel] != null) {
    return def.stepCosts[currentLevel];
  }
  return Math.floor(def.baseCost * Math.pow(def.growthRate, currentLevel));
}

export function getAmmoTierSpec(tierLevel) {
  const idx = Math.max(0, Math.min(AMMO_TIERS.length - 1, Math.floor(tierLevel || 0)));
  return AMMO_TIERS[idx];
}

export function getEffectiveReloadTime(baseReloadTime, reloadLevel) {
  const reduced = baseReloadTime - (reloadLevel || 0) * 0.06;
  return Math.max(0.25, Number(reduced.toFixed(3)));
}

export function getPowerUpgradeMultiplier(powerLevel) {
  return 1 + (powerLevel || 0) * 0.15;
}

export function getSwayUpgradeMultiplier(stabilityLevel) {
  return Math.max(0.4, 1 - (stabilityLevel || 0) * 0.06);
}

export function getBreathSwayRatio(stabilityLevel) {
  // 初期0.22 → 最大強化で0.10まで安定
  return Math.max(0.1, 0.22 - (stabilityLevel || 0) * 0.012);
}

export function getRestockDelay(restockLevel) {
  // 初期1.00秒 → 最短0.35秒
  return Math.max(0.35, Number((1.0 - (restockLevel || 0) * 0.11).toFixed(2)));
}

export function getShelfCapacity(restockLevel) {
  const lv = restockLevel || 0;
  if (lv >= 4) return 9;
  if (lv >= 2) return 8;
  return 7;
}

/**
 * 現在の強化レベルとデバッグベース値から実効パラメータをまとめて算出する
 */
export function computeEffectiveStats(tuning, upgrades) {
  const ammo = getAmmoTierSpec(upgrades.ammoTier);
  const powerUpgradeMul = getPowerUpgradeMultiplier(upgrades.power);
  const swayUpgradeMul = getSwayUpgradeMultiplier(upgrades.stability);

  return {
    ammo,
    reloadTime: getEffectiveReloadTime(tuning.reloadTime, upgrades.reload),
    bulletPower: tuning.bulletPower * powerUpgradeMul * ammo.powerMultiplier,
    swayStrength: tuning.swayStrength * swayUpgradeMul,
    breathSwayRatio: getBreathSwayRatio(upgrades.stability),
    prizeGrade: upgrades.prizeGrade || 0,
    shelfCapacity: getShelfCapacity(upgrades.restock),
    restockDelay: getRestockDelay(upgrades.restock),
  };
}
