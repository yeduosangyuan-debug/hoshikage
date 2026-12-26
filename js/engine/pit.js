/**
 * 回収ピット管理・売却計算・景品圧縮弾（スクラップ・アモ）生成エンジン
 * - 落ちた景品をピットへストック（上限超過分は自動売却してロスゼロ）
 * - 「売却」で倍率タグ込みのPtへ一括換金
 * - 「圧縮」でピット内の景品を最大 pressCapacity 個まで押し固め、次の1発の圧縮弾を生成
 * - 圧縮弾を撃ち切った後は自動で無料の標準コルク弾へ戻る（詰み防止）
 */

import { PRIZE_CATALOG } from '../config/prizes.js?v=3.0';

let nextPitItemUid = 1;

export const MATERIAL_GROUP_LABELS = {
  paper_wood: '紙木',
  glass: '硝子',
  metal: '金属',
};

/**
 * 無料の標準コルク弾スペックを生成する（詰み防止のベース弾）
 */
export function createStandardCorkAmmo() {
  return {
    isCompressed: false,
    name: '標準コルク弾',
    shortName: '標準コルク',
    itemCount: 0,
    totalMass: 1.0,
    densityMul: 1.0,
    powerMultiplier: 1.0,
    ratios: { paper_wood: 0, glass: 0, metal: 0 },
    primaryMaterial: 'cork',
    materialSummary: '標準',
    spinBonus: 1.0,
    glassShock: 0,
    pierceCount: 0,
    pierceRetain: 0,
    radius: 7.6,
    visualColors: {
      coreLight: '#f3cca0',
      coreMid: '#c98e52',
      coreDark: '#7a4b22',
      stroke: '#522f13',
      trail: 'rgba(255, 250, 240, 0.56)',
      glow: '',
    },
  };
}

/**
 * 落下した景品から回収ピット用レコードを作成する（ボーナス倍率タグを売却額へ反映）
 */
export function createPitItemFromFall({ prize, chainCount, isOneShot, isWobbleFinish }) {
  const spec = PRIZE_CATALOG[prize.type] || prize.spec;
  const basePt = spec.basePt ?? spec.basePoints ?? 10;
  const chainBonusCount = chainCount >= 2 ? chainCount : 0;
  const chainMul = 1 + 0.35 * chainBonusCount;
  const oneShotMul = isOneShot ? 1.5 : 1.0;
  const wobbleMul = isWobbleFinish ? 1.2 : 1.0;
  const sellPt = Math.max(1, Math.round(basePt * chainMul * oneShotMul * wobbleMul));

  const bonusTags = [];
  if (chainCount >= 2) bonusTags.push(`${chainCount} CHAIN!`);
  if (isOneShot) bonusTags.push('ONE SHOT!');
  if (isWobbleFinish) bonusTags.push('FINISH!');

  return {
    uid: nextPitItemUid++,
    type: spec.type,
    name: spec.name,
    shortName: spec.shortName || spec.name.slice(0, 1),
    material: spec.material,
    materialGroup: spec.materialGroup || inferMaterialGroup(spec.material),
    mass: spec.mass,
    basePt,
    sellPt,
    bonusTags,
    color: spec.palette ? spec.palette.main : '#d49a62',
    accent: spec.palette ? spec.palette.accent : '#ffd479',
  };
}

function inferMaterialGroup(material) {
  if (material === 'glass') return 'glass';
  if (material === 'metal') return 'metal';
  return 'paper_wood';
}

/**
 * 景品配列を圧縮して「次の1発の圧縮弾（スクラップ・アモ）」を生成する
 */
export function buildCompressedAmmo(items, pressDensityMul = 1.0) {
  if (!Array.isArray(items) || items.length === 0) {
    return createStandardCorkAmmo();
  }

  let totalMass = 0;
  const groupMass = { paper_wood: 0, glass: 0, metal: 0 };

  for (const item of items) {
    const m = Math.max(0.2, Number(item.mass) || 0.8);
    totalMass += m;
    const grp = item.materialGroup || inferMaterialGroup(item.material);
    groupMass[grp] = (groupMass[grp] || 0) + m;
  }

  const ratios = {
    paper_wood: totalMass > 0 ? groupMass.paper_wood / totalMass : 0,
    glass: totalMass > 0 ? groupMass.glass / totalMass : 0,
    metal: totalMass > 0 ? groupMass.metal / totalMass : 0,
  };

  // 質量継承＋高密度圧縮率による撃力倍率
  // 例: キャラメル2個(1.52kg) → ×1.82、特賞ラジコン級の重量を動かすには高質量＋高密度が有効
  const powerMultiplier = Number(((1 + totalMass * 0.54) * pressDensityMul).toFixed(3));

  // 材質ブレンド特性
  // 1) 紙・木：横スピン強化（ドミノ連鎖の起点を作りやすい）
  const spinBonus = Number((1 + ratios.paper_wood * 1.45 * pressDensityMul).toFixed(3));

  // 2) ガラス：飛散ショック（着弾時に周囲の景品へ小衝撃を与えて一斉グラグラ）
  const glassShock =
    ratios.glass >= 0.08
      ? Number((ratios.glass * (0.68 + totalMass * 0.14) * pressDensityMul).toFixed(3))
      : 0;

  // 3) 金属・機械：高密度・貫通（軽い景品を撃ち抜いて奥・背後の景品へ衝撃伝達）
  const pierceCount = ratios.metal >= 0.6 ? 2 : ratios.metal >= 0.22 ? 1 : 0;
  const pierceRetain = pierceCount > 0 ? Math.min(0.88, 0.52 + ratios.metal * 0.34) : 0;

  // 主材質＆ラベル合成
  const orderedGroups = Object.entries(ratios)
    .filter(([, r]) => r >= 0.15)
    .sort((a, b) => b[1] - a[1]);
  const primaryMaterial = orderedGroups.length > 0 ? orderedGroups[0][0] : 'paper_wood';
  const materialSummary =
    orderedGroups.length > 0
      ? orderedGroups.map(([g]) => MATERIAL_GROUP_LABELS[g]).join('+')
      : '混合';

  const visualColors = resolveAmmoVisuals(primaryMaterial, ratios);
  const radius = Math.min(10.6, 7.9 + Math.sqrt(totalMass) * 0.85);

  return {
    isCompressed: true,
    name: `圧縮弾(${items.length}個)`,
    shortName: `圧縮:${materialSummary}`,
    itemCount: items.length,
    totalMass: Number(totalMass.toFixed(2)),
    densityMul: Number(pressDensityMul.toFixed(2)),
    powerMultiplier,
    ratios: {
      paper_wood: Number(ratios.paper_wood.toFixed(3)),
      glass: Number(ratios.glass.toFixed(3)),
      metal: Number(ratios.metal.toFixed(3)),
    },
    primaryMaterial,
    materialSummary,
    spinBonus,
    glassShock,
    pierceCount,
    pierceRetain: Number(pierceRetain.toFixed(3)),
    radius: Number(radius.toFixed(2)),
    visualColors,
  };
}

function resolveAmmoVisuals(primary, ratios) {
  if (primary === 'metal') {
    return {
      coreLight: '#ffffff',
      coreMid: '#a6b4c4',
      coreDark: '#3c4654',
      stroke: ratios.glass > 0.2 ? '#8ce8ff' : '#ffd866',
      trail: 'rgba(255, 224, 122, 0.86)',
      glow: 'rgba(255, 214, 102, 0.75)',
    };
  }
  if (primary === 'glass') {
    return {
      coreLight: '#ebfdff',
      coreMid: '#48bce8',
      coreDark: '#165282',
      stroke: '#d6fbff',
      trail: 'rgba(130, 228, 255, 0.84)',
      glow: 'rgba(110, 224, 255, 0.78)',
    };
  }
  // paper_wood
  return {
    coreLight: '#ffebc2',
    coreMid: '#d98c3f',
    coreDark: '#753d18',
    stroke: '#ffd479',
    trail: 'rgba(255, 198, 120, 0.76)',
    glow: 'rgba(255, 178, 86, 0.65)',
  };
}

/**
 * 装填中の弾と銃の「射出パワー（適正質量キャパシティ）」から、
 * 実効重力ドロップ量と予測飛距離ステータス（適正 / やや重い / 過積載）を計算する
 */
export function evaluateAmmoBallistics(ammo, baseDrop, launchCapacity) {
  const activeAmmo = ammo || createStandardCorkAmmo();
  if (!activeAmmo.isCompressed) {
    return {
      effectiveDrop: baseDrop,
      overloadRatio: activeAmmo.totalMass / Math.max(0.5, launchCapacity),
      status: 'optimal',
      statusLabel: '適正',
    };
  }

  const ratio = activeAmmo.totalMass / Math.max(0.5, launchCapacity);
  const metalDropPenalty = (activeAmmo.ratios.metal || 0) * 10;

  let drop;
  let status;
  let statusLabel;

  if (ratio <= 1.0) {
    // 銃の出力内：わずかな重み変化でほぼ真っ直ぐ飛ぶ
    drop = baseDrop * (1 + Math.max(0, ratio - 0.55) * 0.45) + metalDropPenalty * 0.5;
    status = 'optimal';
    statusLabel = '適正';
  } else if (ratio <= 1.65) {
    // やや重い：弾道が下へ垂れ始める
    drop = baseDrop * (1.2 + (ratio - 1.0) * 2.2) + metalDropPenalty;
    status = 'heavy';
    statusLabel = 'やや重い';
  } else {
    // 過積載：銃パワー不足で大きく手前へドロップ（銃の射出パワー強化がボトルネック解消の鍵）
    drop = baseDrop * (2.63 + (ratio - 1.65) * 3.8) + metalDropPenalty * 1.3;
    status = 'overload';
    statusLabel = '過積載';
  }

  return {
    effectiveDrop: Math.min(165, Math.round(drop)),
    overloadRatio: Number(ratio.toFixed(2)),
    status,
    statusLabel,
  };
}

/**
 * 回収ピットの状態管理クラス
 */
export class PitManager {
  constructor(initialItems = [], initialLoadedAmmo = null) {
    this.items = Array.isArray(initialItems) ? initialItems.map((it) => ({ ...it })) : [];
    this.loadedAmmo =
      initialLoadedAmmo && initialLoadedAmmo.isCompressed ? { ...initialLoadedAmmo } : null;
  }

  getItems() {
    return this.items;
  }

  getCount() {
    return this.items.length;
  }

  getTotalSellValue() {
    return this.items.reduce((sum, item) => sum + (item.sellPt || item.basePt || 0), 0);
  }

  getActiveAmmo() {
    return this.loadedAmmo || createStandardCorkAmmo();
  }

  hasCompressedAmmo() {
    return Boolean(this.loadedAmmo && this.loadedAmmo.isCompressed);
  }

  /**
   * 落下した景品をピットに追加する（満杯なら溢れた分を自動換金して返す）
   */
  addFallenPrize(fallEvent, pitCapacity) {
    const item = createPitItemFromFall(fallEvent);
    if (this.items.length >= pitCapacity) {
      return {
        stored: false,
        overflowAutoSoldPt: item.sellPt,
        item,
      };
    }
    this.items.push(item);
    return {
      stored: true,
      overflowAutoSoldPt: 0,
      item,
    };
  }

  /**
   * ピット内の全景品を売却して合計Ptを返す
   */
  sellAll() {
    if (this.items.length === 0) {
      return { soldCount: 0, earnedPt: 0 };
    }
    const soldCount = this.items.length;
    const earnedPt = this.getTotalSellValue();
    this.items = [];
    return { soldCount, earnedPt };
  }

  /**
   * ピット内の景品を最大 pressCapacity 個まで一気に押し固め、次の1発の圧縮弾を装填する
   */
  compress(pressCapacity, pressDensityMul) {
    if (this.items.length === 0) {
      return { ok: false, reason: 'empty', ammo: null, usedCount: 0 };
    }
    if (this.hasCompressedAmmo()) {
      return { ok: false, reason: 'already_loaded', ammo: this.loadedAmmo, usedCount: 0 };
    }
    const takeCount = Math.min(this.items.length, Math.max(1, pressCapacity));
    const taken = this.items.splice(0, takeCount);
    const ammo = buildCompressedAmmo(taken, pressDensityMul);
    this.loadedAmmo = ammo;
    return { ok: true, reason: 'compressed', ammo, usedCount: taken.length };
  }

  /**
   * 発射時に現在装填中の弾を消費し、次は自動で無料の標準コルク弾へ戻す
   */
  consumeActiveAmmoForShot() {
    const fired = this.getActiveAmmo();
    this.loadedAmmo = null;
    return fired;
  }

  reset() {
    this.items = [];
    this.loadedAmmo = null;
  }

  serialize() {
    return {
      pitItems: this.items.map((it) => ({ ...it })),
      loadedAmmo: this.loadedAmmo ? { ...this.loadedAmmo } : null,
    };
  }
}
