import {
  generateShelfLayout,
  INITIAL_SHELF_LAYOUT,
  PRIZE_CATALOG,
  STAGE_CONFIG,
} from '../config/prizes.js?v=4.1';

const SLIDE_GRAVITY = 6.6;
const BASE_ANGULAR_IMPULSE = 1.18;
const BASE_SLIDE_IMPULSE = 0.66;
const SIDE_TIP_DROP_ANGLE = Math.PI * 0.45;

// 第1段階で確立した上下 1/5（20%）ハイショット／ローショット判定を維持
export const HIGH_SHOT_ZONE = 0.20;
export const LOW_SHOT_ZONE = 0.80;

let nextPrizeUid = 1;
let nextChainUid = 1;

/**
 * 現在の屋台グレード・同時陳列数から棚の景品配列を生成する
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
      materialGroup: spec.materialGroup,
      basePt: spec.basePt ?? spec.basePoints ?? 10,
      basePoints: spec.basePt ?? spec.basePoints ?? 10,
      spec,
      shelfIndex: slot.shelfIndex,
      x: slot.x,
      z: slot.z, // 0.0 = 棚手前 〜 1.0 = 落下ライン
      sizeScale: slot.sizeScale || 1.0,
      vx: 0,
      vz: 0,
      thetaZ: 0, // 正＝後ろ倒れ、負＝手前倒れ
      omegaZ: 0,
      thetaX: 0, // 正＝右傾き、負＝左傾き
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
      spawnDelay: animateSpawn ? Math.min(0.45, index * 0.035) : 0,
      dominoCooldown: 0,
    };
  });
}

export function calcShelfTotalBasePoints(prizes) {
  return prizes.reduce((sum, p) => sum + (p.basePt || p.basePoints || 0), 0);
}

export function getPrizeMetrics(prize) {
  const shelf = STAGE_CONFIG.shelves[prize.shelfIndex];
  const zClamped = Math.max(-0.1, Math.min(1.15, prize.z));
  const depthPerspective = 1 - zClamped * 0.12;
  const scale = shelf.depthScale * depthPerspective * (prize.sizeScale || 1.0);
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

export function inspectAimTarget(prizes, aimX, aimY, sweetZoneBonus = 0) {
  const highLimit = Math.min(0.34, HIGH_SHOT_ZONE + (sweetZoneBonus || 0));
  const lowLimit = Math.max(0.66, LOW_SHOT_ZONE - (sweetZoneBonus || 0));
  // 下段優先・同段内は手前(zが小さい)優先で判定
  const sorted = [...prizes].sort((a, b) =>
    b.shelfIndex !== a.shelfIndex ? b.shelfIndex - a.shelfIndex : a.z - b.z
  );
  for (const prize of sorted) {
    if (prize.state !== 'standing') continue;
    const hit = hitTestPrizePoint(prize, aimX, aimY, 1.5);
    if (hit) {
      return {
        prize,
        relX: hit.relX,
        relY: hit.relY,
        isHighShot: hit.relY <= highLimit,
        isLowShot: hit.relY >= lowLimit,
      };
    }
  }
  return null;
}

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
    const relY = Math.max(0, Math.min(1, (h + localY) / Math.max(1, h)));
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
  const weapon = bulletOptions.weaponSpec || null;
  const ammo = bulletOptions.ammoSpec || null;
  const speedMul =
    bulletOptions.flightSpeedMul ||
    ((weapon && weapon.flightSpeedMul ? weapon.flightSpeedMul : 1.0) *
      (ammo && ammo.flightSpeedMul ? ammo.flightSpeedMul : 1.0));
  const flightTime = Math.max(0.072, (0.176 - tShelf * 0.032) / speedMul);
  const totalPierce =
    bulletOptions.pierceBonus != null
      ? bulletOptions.pierceBonus
      : (weapon && weapon.pierceBonus ? weapon.pierceBonus : 0) +
        (ammo && ammo.pierceBonus ? ammo.pierceBonus : 0);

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
    ammoSpec: ammo,
    weaponSpec: weapon,
    sweetZoneBonus: bulletOptions.sweetZoneBonus || 0,
    spinBonus: bulletOptions.spinBonus || 1.0,
    slideBonus: bulletOptions.slideBonus || 1.0,
    shockStrength: bulletOptions.shockStrength || 0,
    gravityPulse: bulletOptions.gravityPulse || 0,
    pierceRemaining: totalPierce,
    hitPrizeUids: new Set(),
    chainId: nextChainUid++,
    weaponEffectTriggered: false,
    trail: [{ x: muzzleX, y: muzzleY, alpha: 1 }],
    resolved: false,
    checkedShelves: [false, false],
  };
}

/**
 * 景品への弾命中処理（第1段階の物理＋武器本体特性＋弾/矢/コア特性）
 */
export function applyBulletImpact(prize, hitInfo, bullet, isPiercedHit, events, allPrizes, world) {
  const { relX, relY, worldX, worldY } = hitInfo;
  const spec = prize.spec;
  const ammo = bullet.ammoSpec;
  const weapon = bullet.weaponSpec;
  const bulletPower = bullet.power;
  const massEff = Math.pow(spec.mass, 0.85);

  const sweetBonus = bullet.sweetZoneBonus || 0;
  const highLimit = Math.min(0.34, HIGH_SHOT_ZONE + sweetBonus);
  const lowLimit = Math.max(0.66, LOW_SHOT_ZONE - sweetBonus);

  const comRelY = 1 - spec.comHeight;
  const isHighShot = relY <= highLimit;
  const isLowShot = relY >= lowLimit;
  const isWobbling =
    prize.wobbleEnergy > 0.16 ||
    Math.abs(prize.thetaZ) > 0.06 ||
    Math.abs(prize.omegaZ) > 0.35;

  let leverFactor = 0;
  let hitZone = 'mid';

  if (isHighShot) {
    const t = relY / highLimit;
    leverFactor = 1.72 - t * 0.22;
    hitZone = 'high';
  } else if (relY < comRelY - 0.05) {
    const span = Math.max(0.08, comRelY - 0.05 - highLimit);
    const t = (relY - highLimit) / span;
    leverFactor = 1.06 - t * 0.62;
    hitZone = 'upper_mid';
  } else if (isLowShot) {
    const t = (relY - lowLimit) / Math.max(0.08, 1 - lowLimit);
    leverFactor = -(1.46 + t * 0.24);
    hitZone = 'low';
  } else if (relY > comRelY + 0.06) {
    const span = Math.max(0.08, lowLimit - (comRelY + 0.06));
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

  const slideBonus = bullet.slideBonus || 1.0;
  const slideRatio = isLowShot ? 0.92 : isHighShot ? 0.3 : 0.62;
  const dVz =
    (BASE_SLIDE_IMPULSE * bulletPower * slideRatio * spec.slideScale * slideBonus) / massEff;
  prize.vz += dVz;

  // === 横スピン強化（弓・矢／硬化ゴム弾の横回転トルク） ===
  const spinBonus = bullet.spinBonus || 1.0;
  const hasSpinBoost = spinBonus > 1.12;
  const sideThreshold = hasSpinBoost ? 0.1 : 0.26;
  const absRelX = Math.abs(relX);
  let inducedSideTip = false;

  if (absRelX > sideThreshold || hasSpinBoost) {
    const effectiveRelX = absRelX > sideThreshold ? relX : relX >= 0 ? 0.35 : -0.35;
    const edgeStrength = Math.max(
      hasSpinBoost ? 0.38 : 0,
      (Math.abs(effectiveRelX) - sideThreshold) / Math.max(0.1, 1 - sideThreshold)
    );
    const sideDir = effectiveRelX < 0 ? 1 : -1;
    const edgeVertLeverage = 0.75 + Math.abs(relY - comRelY) * 1.1;
    const slenderFactor = (spec.height / Math.max(20, spec.width)) * 0.52;
    const dOmegaX =
      sideDir *
      ((0.86 *
        bulletPower *
        edgeStrength *
        edgeVertLeverage *
        slenderFactor *
        wobbleFollowUpBonus *
        spinBonus) /
        massEff);
    prize.omegaX += dOmegaX;
    prize.vx += (sideDir * 14 * edgeStrength * bulletPower * Math.min(1.8, spinBonus)) / massEff;
    inducedSideTip = edgeStrength > 0.3 || hasSpinBoost;
  }

  prize.chainId = bullet.chainId;
  prize.chainDepth = Math.max(prize.chainDepth, isPiercedHit ? 2 : 1);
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
    ammoSpec: ammo,
    weaponSpec: weapon,
    isHighShot,
    isLowShot,
    isFollowUp: isWobbling,
    isPiercedHit,
    hasSpinBoost,
    inducedSideTip,
  });

  // === 武器＋弾/コアの着弾波動（魔力波紋／プラズマ衝撃波／重力特異点パルス） ===
  if (!bullet.weaponEffectTriggered) {
    if (bullet.gravityPulse > 0) {
      bullet.weaponEffectTriggered = true;
      triggerGravityPullPhase(allPrizes, world, worldX, worldY, bullet.gravityPulse, bullet.chainId);
      events.push({
        type: 'gravity_pulse',
        x: worldX,
        y: worldY,
        strength: bullet.gravityPulse,
      });
    } else if (bullet.shockStrength > 0) {
      bullet.weaponEffectTriggered = true;
      const radius = bullet.shockStrength >= 1.2 ? 168 : 138;
      const affected = applyAreaShockwave(
        allPrizes,
        prize.uid,
        worldX,
        worldY,
        radius,
        bullet.shockStrength,
        bullet.chainId
      );
      events.push({
        type: 'weapon_shock',
        weaponId: weapon ? weapon.id : 'exotic',
        color: ammo && ammo.colors ? ammo.colors.accent : weapon ? weapon.colors.accent : '#c07bff',
        x: worldX,
        y: worldY,
        radius,
        affectedCount: affected,
      });
    }
  }
}

/**
 * 周囲の景品に衝撃波を与えてグラグラ／転倒誘発する共通関数
 */
function applyAreaShockwave(prizes, excludeUid, ox, oy, radius, shockStrength, chainId) {
  let affected = 0;
  for (const p of prizes) {
    if (p.uid === excludeUid || p.state !== 'standing') continue;
    const m = getPrizeMetrics(p);
    const cx = m.baseX;
    const cy = m.baseY - m.visualHeight * 0.5;
    const dist = Math.hypot(cx - ox, cy - oy);
    if (dist > radius) continue;

    const falloff = 1 - dist / radius;
    const massEff = Math.pow(p.spec.mass, 0.8);
    const dirX = cx >= ox ? 1 : -1;

    const shockImpulse = (0.98 * shockStrength * (0.45 + falloff * 0.85)) / massEff;
    p.omegaZ += shockImpulse * 0.84;
    p.omegaX += dirX * shockImpulse * 0.62;
    p.wobbleEnergy = Math.min(1, p.wobbleEnergy + 0.82);
    p.hitFlash = 0.68;
    p.wasWobblingAtLastHit = true;
    if (!p.chainId) {
      p.chainId = chainId;
      p.chainDepth = 2;
    }
    affected++;
  }
  return affected;
}

/**
 * グラビティ・スリング二段階重力パルス：
 * フェーズ1（即時）：周囲の景品を着弾点側へギュッと引き寄せる
 * フェーズ2（0.13秒後）：逆方向＋奥へ一気に弾き飛ばして連鎖を誘発！
 */
function triggerGravityPullPhase(prizes, world, ox, oy, strength, chainId) {
  const radius = 185;
  for (const p of prizes) {
    if (p.state !== 'standing') continue;
    const m = getPrizeMetrics(p);
    const cx = m.baseX;
    const cy = m.baseY - m.visualHeight * 0.5;
    const dist = Math.hypot(cx - ox, cy - oy);
    if (dist > radius) continue;

    const pullDir = cx >= ox ? -1 : 1; // 中心へ向かって引き寄せる
    const massEff = Math.pow(p.spec.mass, 0.8);
    p.omegaX += (pullDir * 1.05 * strength) / massEff;
    p.vx += (pullDir * 36 * strength) / massEff;
    p.wobbleEnergy = Math.min(1, p.wobbleEnergy + 0.9);
    p.hitFlash = 0.8;
    p.wasWobblingAtLastHit = true;
    p.chainId = chainId;
    p.chainDepth = Math.max(p.chainDepth, 2);
  }

  if (world) {
    if (!Array.isArray(world.gravityPulses)) {
      world.gravityPulses = [];
    }
    world.gravityPulses.push({
      x: ox,
      y: oy,
      radius,
      strength,
      chainId,
      timer: 0.13,
    });
  }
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

  // 重力特異点パルスのフェーズ2（引き寄せ→弾き飛ばし）処理
  if (Array.isArray(world.gravityPulses) && world.gravityPulses.length > 0) {
    for (let i = world.gravityPulses.length - 1; i >= 0; i--) {
      const gp = world.gravityPulses[i];
      gp.timer -= dt;
      if (gp.timer <= 0) {
        world.gravityPulses.splice(i, 1);
        const affected = applyAreaShockwave(
          prizes,
          -1,
          gp.x,
          gp.y,
          gp.radius,
          gp.strength * 1.15,
          gp.chainId
        );
        events.push({
          type: 'gravity_burst',
          x: gp.x,
          y: gp.y,
          radius: gp.radius,
          affectedCount: affected,
        });
      }
    }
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

/**
 * 弾道更新＆棚面当たり判定（金属ブレンド圧縮弾の貫通処理対応）
 */
function stepBullet(world, dt, events) {
  const b = world.activeBullet;
  b.elapsed += dt;
  const t = Math.min(1, b.elapsed / b.flightTime);

  b.x = b.startX + (b.targetX - b.startX) * t;
  b.y = b.startY + (b.targetY - b.startY) * t + b.drop * t * t;

  b.trail.push({ x: b.x, y: b.y, alpha: 1 });
  if (b.trail.length > 16) {
    b.trail.shift();
  }

  const lowerCheckT = 0.82;
  if (!b.checkedShelves[1] && t >= lowerCheckT) {
    b.checkedShelves[1] = true;
    const hitLower = findHitOnShelf(world.prizes, 1, b.x, b.y, b.hitPrizeUids);
    if (hitLower) {
      handleBulletContact(world, b, hitLower, events, true);
      if (b.resolved) return;
    }
  }

  if (t >= 1) {
    const hitUpper = findHitOnShelf(world.prizes, 0, b.x, b.y, b.hitPrizeUids);
    if (hitUpper) {
      handleBulletContact(world, b, hitUpper, events, false);
    } else {
      const hitLowerFallback = findHitOnShelf(world.prizes, 1, b.x, b.y, b.hitPrizeUids);
      if (hitLowerFallback) {
        handleBulletContact(world, b, hitLowerFallback, events, false);
      }
    }

    // 貫通が残っていて既に1体に当たっていた場合、奥／隣接の別景品にも貫通衝撃を届ける
    if (!b.resolved && b.hitPrizeUids.size > 0 && b.pierceRemaining > 0) {
      const behindTarget = findPierceFollowTarget(world.prizes, b);
      if (behindTarget) {
        b.hitPrizeUids.add(behindTarget.prize.uid);
        applyBulletImpact(behindTarget.prize, behindTarget.hit, b, true, events, world.prizes, world);
        b.pierceRemaining -= 1;
      }
    }

    b.resolved = true;
    if (b.hitPrizeUids.size === 0) {
      const w = b.weaponSpec;
      const a = b.ammoSpec;
      if (b.gravityPulse > 0) {
        triggerGravityPullPhase(world.prizes, world, b.x, b.y, b.gravityPulse * 0.72, b.chainId);
        events.push({ type: 'gravity_pulse', x: b.x, y: b.y, strength: b.gravityPulse * 0.72 });
      } else if (b.shockStrength >= 0.85) {
        const radius = b.shockStrength >= 1.2 ? 142 : 118;
        const affected = applyAreaShockwave(
          world.prizes,
          -1,
          b.x,
          b.y,
          radius,
          b.shockStrength * 0.65,
          b.chainId
        );
        events.push({
          type: 'weapon_shock',
          weaponId: w ? w.id : 'exotic',
          color: a && a.colors ? a.colors.accent : w ? w.colors.accent : '#c07bff',
          x: b.x,
          y: b.y,
          radius,
          affectedCount: affected,
        });
      }
      events.push({
        type: 'miss',
        x: b.x,
        y: b.y,
        ammoSpec: b.ammoSpec,
        weaponSpec: b.weaponSpec,
      });
    }
  }
}

function handleBulletContact(world, bullet, hitResult, events, canContinueToUpper) {
  const isPiercedHit = bullet.hitPrizeUids.size > 0;
  bullet.hitPrizeUids.add(hitResult.prize.uid);
  applyBulletImpact(hitResult.prize, hitResult.hit, bullet, isPiercedHit, events, world.prizes, world);

  const ammo = bullet.ammoSpec;
  const weapon = bullet.weaponSpec;
  const powerFactor =
    (weapon ? weapon.powerMul : 1.0) * (ammo ? ammo.powerMul : 1.0);
  const effectiveMassLimit = 1.6 + powerFactor * 0.72;

  const canPierce =
    bullet.pierceRemaining > 0 && hitResult.prize.spec.mass <= Math.max(1.2, effectiveMassLimit);

  if (canPierce) {
    bullet.pierceRemaining -= 1;
    bullet.power *= 0.7;
    events.push({
      type: 'pierce',
      x: hitResult.hit.worldX,
      y: hitResult.hit.worldY,
    });
    if (!canContinueToUpper) {
      bullet.resolved = false;
    }
  } else {
    bullet.resolved = true;
  }
}

/**
 * 貫通弾が軽い景品を撃ち抜いたあと、弾道延長線上の奥・近傍にいる別景品を探す
 */
function findPierceFollowTarget(prizes, bullet) {
  let best = null;
  let bestDist = Infinity;
  for (const p of prizes) {
    if (p.state !== 'standing' || bullet.hitPrizeUids.has(p.uid)) continue;
    const m = getPrizeMetrics(p);
    const cx = m.baseX;
    const cy = m.baseY - m.visualHeight * 0.5;
    const dx = Math.abs(cx - bullet.x);
    const dy = Math.abs(cy - bullet.y);
    if (dx <= 74 && dy <= 110) {
      const d = Math.hypot(dx, dy);
      if (d < bestDist) {
        bestDist = d;
        best = {
          prize: p,
          hit: {
            relX: Math.max(-0.8, Math.min(0.8, (bullet.x - m.baseX) / Math.max(10, m.width * 0.5))),
            relY: 0.25,
            worldX: cx,
            worldY: cy,
            metrics: m,
          },
        };
      }
    }
  }
  return best;
}

function findHitOnShelf(prizes, shelfIndex, x, y, excludeUids) {
  const candidates = prizes
    .filter(
      (p) =>
        p.shelfIndex === shelfIndex &&
        p.state === 'standing' &&
        (!excludeUids || !excludeUids.has(p.uid))
    )
    .sort((a, b) => a.z - b.z);
  for (const prize of candidates) {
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

  const isOneShot = prize.hitCount === 1 && !prize.wasWobblingAtLastHit;
  const isWobbleFinish = Boolean(prize.wasWobblingAtLastHit);

  events.push({
    type: 'fall_start',
    prize,
    basePoints: prize.basePt,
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

    const mA = getPrizeMetrics(a);

    // 1) 横倒れドミノ連鎖（同列 z近傍の隣景品へ衝撃伝達）
    if (Math.abs(a.thetaX) >= 0.14 || Math.abs(a.vx) >= 10) {
      const tipDir = Math.sign(a.thetaX) || Math.sign(a.vx);
      if (tipDir !== 0) {
        const reachX = a.x + Math.sin(a.thetaX) * mA.height * 0.8 + tipDir * (mA.width * 0.48);

        for (let j = 0; j < prizes.length; j++) {
          if (i === j) continue;
          const b = prizes[j];
          if (b.shelfIndex !== a.shelfIndex) continue;
          if (b.state !== 'standing') continue;
          if (b.dominoCooldown > 0) continue;
          if (Math.abs(b.z - a.z) > 0.34) continue;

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

    // 2) 手前列→奥列への後ろ倒れドミノ連鎖（2重陳列時に手前の景品が奥へ倒れて巻き込む！）
    if (a.thetaZ > 0.24 || a.vz > 0.45) {
      for (let j = 0; j < prizes.length; j++) {
        if (i === j) continue;
        const b = prizes[j];
        if (b.shelfIndex !== a.shelfIndex || b.state !== 'standing' || b.dominoCooldown > 0) continue;
        const dz = b.z - a.z;
        if (dz <= 0.18 || dz > 0.58) continue;
        const mB = getPrizeMetrics(b);
        if (Math.abs(b.x - a.x) > (mA.width + mB.width) * 0.55) continue;

        const massRatio = a.spec.mass / Math.max(0.5, b.spec.mass);
        b.omegaZ += (1.15 + Math.abs(a.omegaZ) * 0.55) * Math.min(1.4, 0.72 + massRatio * 0.5);
        b.vz += 0.25 * Math.min(1.3, massRatio);
        b.wobbleEnergy = Math.min(1, b.wobbleEnergy + 0.85);
        b.hitFlash = 0.75;
        b.dominoCooldown = 0.28;
        const activeChainId = a.chainId || nextChainUid++;
        a.chainId = activeChainId;
        b.chainId = activeChainId;
        b.chainDepth = Math.max(b.chainDepth, (a.chainDepth || 1) + 1);
        events.push({
          type: 'domino_hit',
          source: a,
          target: b,
          material: b.material,
          x: (a.x + b.x) * 0.5,
          y: mB.baseY - mB.visualHeight * 0.55,
        });
      }
    }
  }
}
