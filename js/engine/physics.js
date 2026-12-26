import {
  generateShelfLayout,
  INITIAL_SHELF_LAYOUT,
  PRIZE_CATALOG,
  STAGE_CONFIG,
} from '../config/prizes.js';

const SLIDE_GRAVITY = 6.6;
const BASE_ANGULAR_IMPULSE = 1.18;
const BASE_SLIDE_IMPULSE = 0.66;
const SIDE_TIP_DROP_ANGLE = Math.PI * 0.45;

// 上下 1/5（20%）をハイショット／ローショット判定範囲に設定
export const HIGH_SHOT_ZONE = 0.20;
export const LOW_SHOT_ZONE = 0.80;

let nextPrizeUid = 1;
let nextChainUid = 1;

/**
 * 現在の屋台グレード・同時配置数から棚の景品配列を生成する
 */
export function createShelfPrizes(animateSpawn = false, options = {}) {
  const { prizeGrade = 0, shelfCapacity = 7, useInitialSample = false } = options;
  const layout =
    useInitialSample && prizeGrade === 0 && shelfCapacity === 7
      ? INITIAL_SHELF_LAYOUT
      : generateShelfLayout(prizeGrade, shelfCapacity);

  return layout.map((slot, index) => {
    const spec = PRIZE_CATALOG[slot.type] || PRIZE_CATALOG.caramel;
    return {
      uid: nextPrizeUid++,
      slotIndex: index,
      type: spec.type,
      name: spec.name,
      material: spec.material,
      basePoints: spec.basePoints,
      spec,
      shelfIndex: slot.shelfIndex,
      x: slot.x,
      z: slot.z, // 0.0 = 棚手前 〜 1.0 = 落下ライン
      vx: 0,
      vz: 0,
      thetaZ: 0, // 奥への傾き角（正＝後ろ倒れ、負＝手前倒れ）
      omegaZ: 0,
      thetaX: 0, // 横への傾き角（正＝右傾き、負＝左傾き）
      omegaX: 0,
      wobbleEnergy: 0,
      wobblePhase: 0,
      hitFlash: 0,
      state: 'standing',   // 'standing' | 'toppling_side' | 'falling' | 'fallen'
      fallDir: 'back',     // 'back' | 'front' | 'side'
      fallTime: 0,
      fallX: slot.x,
      fallY: 0,
      fallVx: 0,
      fallVy: 0,
      fallScale: 1,
      fallRot: 0,
      fallRotSpeed: 0,
      landed: false,
      chainId: 0,
      chainDepth: 0,
      hitCount: 0,
      wasWobblingAtLastHit: false,
      spawnProgress: animateSpawn ? 0 : 1,
      spawnDelay: animateSpawn ? index * 0.05 : 0,
      dominoCooldown: 0,
    };
  });
}

/**
 * 棚の景品リストの基礎Pt合計を算出（棚一掃ボーナス30%の基準）
 */
export function calcShelfTotalBasePoints(prizes) {
  return prizes.reduce((sum, p) => sum + (p.basePoints || 0), 0);
}

/**
 * 景品の現在のスクリーン投影ベース座標と当たり判定ボックスを計算する
 */
export function getPrizeMetrics(prize) {
  const shelf = STAGE_CONFIG.shelves[prize.shelfIndex];
  const zClamped = Math.max(-0.1, Math.min(1.15, prize.z));
  const depthPerspective = 1 - zClamped * 0.11;
  const scale = shelf.depthScale * depthPerspective;
  const baseY = shelf.frontY - (shelf.frontY - shelf.backY) * zClamped;
  const width = prize.spec.width * scale;
  const height = prize.spec.height * scale;

  const visualHeight = height * Math.max(0.32, Math.cos(Math.min(1.25, Math.abs(prize.thetaZ))));
  const topOffsetX = Math.sin(prize.thetaX) * visualHeight * 0.85;
  const topX = prize.x + topOffsetX;
  const topY = baseY - visualHeight;

  return {
    shelf,
    scale,
    baseX: prize.x,
    baseY,
    width,
    height,
    visualHeight,
    topX,
    topY,
    left: Math.min(prize.x, topX) - width * 0.5,
    right: Math.max(prize.x, topX) + width * 0.5,
    top: topY,
    bottom: baseY,
  };
}

/**
 * 照準座標が現在どの景品のハイショット（上1/5）／ローショット（下1/5）に乗っているか判定する
 */
export function inspectAimTarget(prizes, aimX, aimY) {
  const sorted = [...prizes].sort((a, b) => b.shelfIndex - a.shelfIndex);
  for (const prize of sorted) {
    if (prize.state !== 'standing') continue;
    const hit = hitTestPrizePoint(prize, aimX, aimY, 1.5);
    if (hit) {
      return {
        prize,
        relX: hit.relX,
        relY: hit.relY,
        isHighShot: hit.relY <= HIGH_SHOT_ZONE,
        isLowShot: hit.relY >= LOW_SHOT_ZONE,
      };
    }
  }
  return null;
}

/**
 * 単一景品に対する点当たり判定（横傾き回転を考慮したローカル座標へ逆変換）
 */
export function hitTestPrizePoint(prize, px, py, padding = 2) {
  if (prize.state !== 'standing' && prize.state !== 'toppling_side') {
    return null;
  }
  const m = getPrizeMetrics(prize);
  const dx = px - m.baseX;
  const dy = py - m.baseY;
  const cos = Math.cos(-prize.thetaX);
  const sin = Math.sin(-prize.thetaX);
  const localX = dx * cos - dy * sin;
  const localY = dx * sin + dy * cos;

  const halfW = m.width * 0.5 + padding;
  const h = m.visualHeight;

  if (localX >= -halfW && localX <= halfW && localY <= padding && localY >= -h - padding) {
    const relX = Math.max(-1, Math.min(1, localX / (m.width * 0.5)));
    const relY = Math.max(0, Math.min(1, (h + localY) / Math.max(1, h))); // 0=最上端, 1=底面
    return {
      relX,
      relY,
      worldX: px,
      worldY: py,
      metrics: m,
    };
  }
  return null;
}

/**
 * 弾1発を生成する（ゲームの絶対ルール：常に1発のみ）
 */
export function createBullet(aimX, aimY, muzzleX, muzzleY, bulletOptions) {
  const upperY = STAGE_CONFIG.shelves[0].frontY - 22;
  const lowerY = STAGE_CONFIG.shelves[1].frontY - 22;
  const tShelf = Math.max(0, Math.min(1, (aimY - upperY) / Math.max(1, lowerY - upperY)));
  const flightTime = 0.176 - tShelf * 0.032;

  return {
    startX: muzzleX,
    startY: muzzleY,
    targetX: aimX,
    targetY: aimY,
    x: muzzleX,
    y: muzzleY,
    elapsed: 0,
    flightTime,
    drop: bulletOptions.drop,
    power: bulletOptions.power,
    ammoTier: bulletOptions.ammoSpec ? bulletOptions.ammoSpec.tier : 0,
    ammoSpec: bulletOptions.ammoSpec || null,
    trail: [{ x: muzzleX, y: muzzleY, alpha: 1 }],
    resolved: false,
    checkedShelves: [false, false],
  };
}

/**
 * 景品への弾命中処理
 * - ハイショット（上部 1/5: relY <= 0.20）：後ろ側へ強く倒れる
 * - ローショット（下部 1/5: relY >= 0.80）：足払いで手前側へ強く倒れる
 */
export function applyBulletImpact(prize, hitInfo, bulletPower, ammoTier, events) {
  const { relX, relY, worldX, worldY } = hitInfo;
  const spec = prize.spec;
  const massEff = Math.pow(spec.mass, 0.85);

  const comRelY = 1 - spec.comHeight;
  const isHighShot = relY <= HIGH_SHOT_ZONE;
  const isLowShot = relY >= LOW_SHOT_ZONE;
  const isWobbling =
    prize.wobbleEnergy > 0.16 ||
    Math.abs(prize.thetaZ) > 0.06 ||
    Math.abs(prize.omegaZ) > 0.35;

  let leverFactor = 0;
  let hitZone = 'mid';

  if (isHighShot) {
    const t = relY / HIGH_SHOT_ZONE;
    leverFactor = 1.72 - t * 0.22;
    hitZone = 'high';
  } else if (relY < comRelY - 0.05) {
    const span = Math.max(0.08, comRelY - 0.05 - HIGH_SHOT_ZONE);
    const t = (relY - HIGH_SHOT_ZONE) / span;
    leverFactor = 1.06 - t * 0.62;
    hitZone = 'upper_mid';
  } else if (isLowShot) {
    const t = (relY - LOW_SHOT_ZONE) / (1 - LOW_SHOT_ZONE);
    leverFactor = -(1.46 + t * 0.24);
    hitZone = 'low';
  } else if (relY > comRelY + 0.06) {
    const span = Math.max(0.08, LOW_SHOT_ZONE - (comRelY + 0.06));
    const t = (relY - (comRelY + 0.06)) / span;
    leverFactor = -(0.42 + t * 0.62);
    hitZone = 'lower_mid';
  } else {
    leverFactor = (comRelY - relY) * 2.0;
    hitZone = 'mid';
  }

  const comBonus = 0.88 + spec.comHeight * 0.26;
  const wobbleFollowUpBonus = isWobbling ? 1.38 : 1.0;

  const dOmegaZ =
    (BASE_ANGULAR_IMPULSE * bulletPower * leverFactor * comBonus * wobbleFollowUpBonus) / massEff;

  if (Math.sign(prize.omegaZ) !== 0 && Math.sign(prize.omegaZ) !== Math.sign(dOmegaZ)) {
    prize.omegaZ = prize.omegaZ * 0.22 + dOmegaZ;
  } else {
    prize.omegaZ += dOmegaZ;
  }

  const slideRatio = isLowShot ? 0.92 : isHighShot ? 0.3 : 0.62;
  const dVz = (BASE_SLIDE_IMPULSE * bulletPower * slideRatio * spec.slideScale) / massEff;
  prize.vz += dVz;

  // 左右の端当てによる横傾き（ドミノ連鎖）
  const absRelX = Math.abs(relX);
  let inducedSideTip = false;
  if (absRelX > 0.26) {
    const edgeStrength = (absRelX - 0.26) / 0.74;
    const sideDir = relX < 0 ? 1 : -1;
    const edgeVertLeverage = 0.75 + Math.abs(relY - comRelY) * 1.1;
    const slenderFactor = (spec.height / Math.max(20, spec.width)) * 0.52;
    const dOmegaX =
      sideDir *
      ((0.86 * bulletPower * edgeStrength * edgeVertLeverage * slenderFactor * wobbleFollowUpBonus) /
        massEff);
    prize.omegaX += dOmegaX;
    prize.vx += (sideDir * 14 * edgeStrength * bulletPower) / massEff;
    inducedSideTip = edgeStrength > 0.3;
  }

  const chainId = nextChainUid++;
  prize.chainId = chainId;
  prize.chainDepth = 1;
  prize.hitCount += 1;
  prize.wasWobblingAtLastHit = isWobbling;
  prize.hitFlash = 1.0;
  prize.wobbleEnergy = Math.min(1, prize.wobbleEnergy + (hitZone === 'mid' ? 0.3 : 0.78));

  events.push({
    type: 'hit',
    prize,
    x: worldX,
    y: worldY,
    material: prize.material,
    ammoTier,
    isHighShot,
    isLowShot,
    isFollowUp: isWobbling,
    inducedSideTip,
  });
}

/**
 * 1ステップ（60Hz固定 dt）の物理更新
 */
export function stepPhysics(world, dt, effectiveStats) {
  const events = [];
  const { prizes } = world;

  if (world.activeBullet && !world.activeBullet.resolved) {
    stepBullet(world, dt, events);
  }

  for (const prize of prizes) {
    if (prize.hitFlash > 0) {
      prize.hitFlash = Math.max(0, prize.hitFlash - dt * 5.5);
    }
    if (prize.dominoCooldown > 0) {
      prize.dominoCooldown = Math.max(0, prize.dominoCooldown - dt);
    }

    if (prize.spawnProgress < 1) {
      if (prize.spawnDelay > 0) {
        prize.spawnDelay = Math.max(0, prize.spawnDelay - dt);
      } else {
        prize.spawnProgress = Math.min(1, prize.spawnProgress + dt * 4.5);
      }
    }

    if (prize.state === 'standing') {
      stepStandingPrize(prize, dt, events);
    } else if (prize.state === 'toppling_side') {
      stepSideTopplingPrize(prize, dt, events);
    } else if (prize.state === 'falling') {
      stepFallingPrize(prize, dt, events);
    }
  }

  resolveDominoCollisions(prizes, world, events);

  // 棚一掃判定＆新景品の自動補充（補充間隔は屋台強化で短縮）
  const remaining = prizes.filter(
    (p) => p.state === 'standing' || p.state === 'toppling_side'
  ).length;
  if (remaining === 0 && prizes.length > 0) {
    if (!world.shelfClearAwarded) {
      world.shelfClearAwarded = true;
      const totalBase = world.currentShelfTotalBasePoints || calcShelfTotalBasePoints(prizes);
      const bonusPoints = Math.max(1, Math.round(totalBase * 0.3));
      events.push({
        type: 'all_clear',
        bonusPoints,
        totalBase,
      });
    }

    const restockDelay =
      effectiveStats && effectiveStats.restockDelay ? effectiveStats.restockDelay : 1.0;

    if (world.restockTimer <= 0) {
      world.restockTimer = restockDelay;
    } else {
      world.restockTimer -= dt;
      if (world.restockTimer <= 0) {
        const nextPrizes = createShelfPrizes(true, {
          prizeGrade: effectiveStats ? effectiveStats.prizeGrade : 0,
          shelfCapacity: effectiveStats ? effectiveStats.shelfCapacity : 7,
        });
        world.prizes = nextPrizes;
        world.currentShelfTotalBasePoints = calcShelfTotalBasePoints(nextPrizes);
        world.shelfClearAwarded = false;
        world.restockTimer = 0;
        events.push({ type: 'restock' });
      }
    }
  } else {
    world.restockTimer = 0;
  }

  return events;
}

function stepBullet(world, dt, events) {
  const b = world.activeBullet;
  b.elapsed += dt;
  const t = Math.min(1, b.elapsed / b.flightTime);

  b.x = b.startX + (b.targetX - b.startX) * t;
  b.y = b.startY + (b.targetY - b.startY) * t + b.drop * t * t;

  b.trail.push({ x: b.x, y: b.y, alpha: 1 });
  if (b.trail.length > 15) {
    b.trail.shift();
  }

  const lowerCheckT = 0.82;
  if (!b.checkedShelves[1] && t >= lowerCheckT) {
    b.checkedShelves[1] = true;
    const hitLower = findHitOnShelf(world.prizes, 1, b.x, b.y);
    if (hitLower) {
      b.resolved = true;
      applyBulletImpact(hitLower.prize, hitLower.hit, b.power, b.ammoTier, events);
      return;
    }
  }

  if (t >= 1) {
    b.resolved = true;
    const hitUpper = findHitOnShelf(world.prizes, 0, b.x, b.y);
    if (hitUpper) {
      applyBulletImpact(hitUpper.prize, hitUpper.hit, b.power, b.ammoTier, events);
      return;
    }
    const hitLowerFallback = findHitOnShelf(world.prizes, 1, b.x, b.y);
    if (hitLowerFallback) {
      applyBulletImpact(hitLowerFallback.prize, hitLowerFallback.hit, b.power, b.ammoTier, events);
      return;
    }

    events.push({
      type: 'miss',
      x: b.x,
      y: b.y,
      ammoTier: b.ammoTier,
    });
  }
}

function findHitOnShelf(prizes, shelfIndex, x, y) {
  for (const prize of prizes) {
    if (prize.shelfIndex !== shelfIndex) continue;
    if (prize.state !== 'standing') continue;
    const hit = hitTestPrizePoint(prize, x, y, 2.0);
    if (hit) {
      return { prize, hit };
    }
  }
  return null;
}

function stepStandingPrize(prize, dt, events) {
  const spec = prize.spec;
  const shelf = STAGE_CONFIG.shelves[prize.shelfIndex];
  const tipFrontZ = spec.tipAngleFrontZ || spec.tipAngleZ * 1.04;

  // --- 1) 奥方向スライド（z）と摩擦 ---
  if (Math.abs(prize.vz) > 0.0001) {
    prize.z += prize.vz * dt;
    const decel = spec.friction * SLIDE_GRAVITY * dt;
    if (Math.abs(prize.vz) <= decel) {
      prize.vz = 0;
    } else {
      prize.vz -= Math.sign(prize.vz) * decel;
    }
  }

  // 横方向スライド（x）と摩擦
  if (Math.abs(prize.vx) > 0.01) {
    prize.x += prize.vx * dt;
    const decelX = spec.friction * 280 * dt;
    if (Math.abs(prize.vx) <= decelX) {
      prize.vx = 0;
    } else {
      prize.vx -= Math.sign(prize.vx) * decelX;
    }
    const minX = shelf.leftX + spec.width * shelf.depthScale * 0.45;
    const maxX = shelf.rightX - spec.width * shelf.depthScale * 0.45;
    if (prize.x < minX) {
      prize.x = minX;
      prize.vx *= -0.25;
    } else if (prize.x > maxX) {
      prize.x = maxX;
      prize.vx *= -0.25;
    }
  }

  // --- 2) 前後傾き（thetaZ）の非線形ポテンシャル物理 ---
  if (prize.thetaZ >= 0) {
    const ratioZ = prize.thetaZ / spec.tipAngleZ;
    const torqueZ = -spec.restoringK * prize.thetaZ * (1 - ratioZ * ratioZ);
    prize.omegaZ += torqueZ * dt;
  } else {
    const ratioFront = Math.abs(prize.thetaZ) / tipFrontZ;
    const torqueFront = -spec.restoringK * prize.thetaZ * (1 - ratioFront * ratioFront);
    prize.omegaZ += torqueFront * dt;
  }
  prize.omegaZ *= Math.exp(-spec.angularDamping * dt);
  prize.thetaZ += prize.omegaZ * dt;

  // --- 3) 横傾き（thetaX）の非線形ポテンシャル物理 ---
  const absThetaX = Math.abs(prize.thetaX);
  const ratioX = absThetaX / spec.tipAngleX;
  const torqueX = -spec.restoringK * 0.92 * prize.thetaX * (1 - ratioX * ratioX);
  prize.omegaX += torqueX * dt;
  prize.omegaX *= Math.exp(-spec.angularDamping * 0.95 * dt);
  prize.thetaX += prize.omegaX * dt;

  const activeTipZ = prize.thetaZ >= 0 ? spec.tipAngleZ : tipFrontZ;
  const motionMag =
    Math.abs(prize.thetaZ) / activeTipZ +
    Math.abs(prize.thetaX) / spec.tipAngleX +
    Math.abs(prize.omegaZ) * 0.25 +
    Math.abs(prize.omegaX) * 0.25;

  if (motionMag < 0.035 && Math.abs(prize.vz) < 0.01) {
    prize.thetaZ *= 0.85;
    prize.omegaZ *= 0.8;
    prize.thetaX *= 0.85;
    prize.omegaX *= 0.8;
    prize.wobbleEnergy = Math.max(0, prize.wobbleEnergy - dt * 1.8);
  } else {
    prize.wobblePhase += dt * 14;
    const targetEnergy = Math.min(1, motionMag * 0.75);
    prize.wobbleEnergy += (targetEnergy - prize.wobbleEnergy) * Math.min(1, dt * 8);
  }

  // --- 4) 転倒・落下判定 ---
  if (prize.z >= 1.0 || prize.thetaZ >= spec.tipAngleZ * 1.04) {
    startFalling(prize, 'back', events);
    return;
  }

  if (prize.thetaZ <= -tipFrontZ * 1.04) {
    startFalling(prize, 'front', events);
    return;
  }

  if (Math.abs(prize.thetaX) >= spec.tipAngleX * 1.05) {
    prize.state = 'toppling_side';
    const dir = Math.sign(prize.thetaX) || 1;
    prize.omegaX = dir * Math.max(Math.abs(prize.omegaX), 2.4);
    prize.z = Math.min(0.95, prize.z + 0.06);
  }
}

function stepSideTopplingPrize(prize, dt, events) {
  const dir = Math.sign(prize.thetaX) || 1;
  prize.omegaX += dir * 9.5 * dt;
  prize.thetaX += prize.omegaX * dt;
  prize.thetaZ += 1.2 * dt;
  prize.z += 0.28 * dt;
  prize.x += dir * 16 * dt;

  if (Math.abs(prize.thetaX) >= SIDE_TIP_DROP_ANGLE || prize.z >= 1.0) {
    startFalling(prize, 'side', events);
  }
}

function startFalling(prize, reason, events) {
  const m = getPrizeMetrics(prize);
  prize.state = 'falling';
  prize.fallDir = reason;
  prize.fallTime = 0;
  prize.fallX = prize.x;
  prize.fallY = m.baseY;
  prize.fallScale = m.scale;
  prize.fallRot = prize.thetaX;

  if (reason === 'front') {
    prize.fallRotSpeed = (prize.thetaX >= 0 ? 1 : -1) * (2.6 + Math.abs(prize.omegaZ) * 0.4);
    prize.fallVx = prize.vx * 0.4 + (prize.thetaX >= 0 ? 14 : -14);
    prize.fallVy = 28;
  } else {
    prize.fallRotSpeed =
      reason === 'side'
        ? (Math.sign(prize.thetaX) || 1) * (3.6 + Math.abs(prize.omegaX) * 0.4)
        : (prize.thetaX >= 0 ? 1 : -1) * (1.5 + Math.abs(prize.omegaZ) * 0.35);
    prize.fallVx = reason === 'side' ? (Math.sign(prize.thetaX) || 1) * 30 : prize.vx * 0.4;
    prize.fallVy = -24;
  }
  prize.landed = false;

  // 一撃ボーナス（1発目命中そのまま落下）／グラグラ追撃ボーナス判定
  const isOneShot = prize.hitCount === 1 && !prize.wasWobblingAtLastHit;
  const isWobbleFinish = Boolean(prize.wasWobblingAtLastHit);

  events.push({
    type: 'fall_start',
    prize,
    basePoints: prize.basePoints,
    fallDir: reason,
    isOneShot,
    isWobbleFinish,
    x: m.baseX,
    y: m.baseY - m.visualHeight * 0.5,
    chainId: prize.chainId,
    chainDepth: prize.chainDepth,
  });
}

function stepFallingPrize(prize, dt, events) {
  prize.fallTime += dt;
  prize.fallVy += 470 * dt;
  prize.fallX += prize.fallVx * dt;
  prize.fallY += prize.fallVy * dt;
  prize.fallRot += prize.fallRotSpeed * dt;

  if (prize.fallDir === 'front') {
    prize.fallScale = Math.min(1.22, prize.fallScale + dt * 0.42);
  } else {
    prize.fallScale = Math.max(0.26, prize.fallScale - dt * 0.85);
  }

  if (!prize.landed && prize.fallTime >= 0.42) {
    prize.landed = true;
    events.push({
      type: 'fall_land',
      prize,
      material: prize.material,
      x: prize.fallX,
      y: prize.fallY,
    });
  }

  if (prize.fallTime >= 0.72) {
    prize.state = 'fallen';
  }
}

function resolveDominoCollisions(prizes, world, events) {
  for (let i = 0; i < prizes.length; i++) {
    const a = prizes[i];
    if (a.state !== 'standing' && a.state !== 'toppling_side') continue;
    if (Math.abs(a.thetaX) < 0.14 && Math.abs(a.vx) < 10) continue;

    const mA = getPrizeMetrics(a);
    const tipDir = Math.sign(a.thetaX) || Math.sign(a.vx);
    if (tipDir === 0) continue;

    const reachX = a.x + Math.sin(a.thetaX) * mA.height * 0.8 + tipDir * (mA.width * 0.48);

    for (let j = 0; j < prizes.length; j++) {
      if (i === j) continue;
      const b = prizes[j];
      if (b.shelfIndex !== a.shelfIndex) continue;
      if (b.state !== 'standing') continue;
      if (b.dominoCooldown > 0) continue;

      const dx = b.x - a.x;
      if (Math.sign(dx) !== tipDir) continue;
      if (Math.abs(dx) > 90) continue;

      const mB = getPrizeMetrics(b);
      const bNearEdge = b.x - tipDir * (mB.width * 0.5);
      const overlap = tipDir > 0 ? reachX - bNearEdge : bNearEdge - reachX;

      if (overlap > -2) {
        const wasBWobbling =
          b.wobbleEnergy > 0.16 || Math.abs(b.thetaZ) > 0.06 || Math.abs(b.omegaZ) > 0.35;
        const speedA = Math.abs(a.omegaX) + Math.abs(a.thetaX) * 2.2;
        const massRatio = a.spec.mass / Math.max(0.5, b.spec.mass);
        const transferX = Math.max(1.18, speedA * 0.9) * Math.min(1.5, 0.74 + massRatio * 0.55);

        b.omegaX += tipDir * transferX;
        b.omegaZ += 0.52 * Math.min(1.4, massRatio);
        b.vz += 0.18 * Math.min(1.4, massRatio);
        b.vx += tipDir * 15 * Math.min(1.3, massRatio);
        b.wobbleEnergy = Math.min(1, b.wobbleEnergy + 0.85);
        b.hitFlash = 0.75;
        b.dominoCooldown = 0.24;
        b.wasWobblingAtLastHit = wasBWobbling;

        const activeChainId = a.chainId || nextChainUid++;
        a.chainId = activeChainId;
        b.chainId = activeChainId;
        b.chainDepth = Math.max(b.chainDepth, (a.chainDepth || 1) + 1);

        a.omegaX *= 0.65;
        a.dominoCooldown = 0.16;

        const impactX = (reachX + bNearEdge) * 0.5;
        const impactY = mB.baseY - mB.visualHeight * 0.62;
        events.push({
          type: 'domino_hit',
          source: a,
          target: b,
          material: b.material,
          x: impactX,
          y: impactY,
        });
      }
    }
  }
}
