import { INITIAL_SHELF_LAYOUT, PRIZE_CATALOG, STAGE_CONFIG } from '../config/prizes.js';

const SLIDE_GRAVITY = 5.5;
const BASE_ANGULAR_IMPULSE = 1.26;
const BASE_SLIDE_IMPULSE = 1.72;
const SIDE_TIP_DROP_ANGLE = Math.PI * 0.45; // 横倒れで隣に当たったあとに落下移行する角度

let nextPrizeUid = 1;
let nextChainUid = 1;

/**
 * 初期配置から景品インスタンス配列を生成する
 */
export function createShelfPrizes(animateSpawn = false) {
  return INITIAL_SHELF_LAYOUT.map((slot, index) => {
    const spec = PRIZE_CATALOG[slot.type];
    return {
      uid: nextPrizeUid++,
      slotIndex: index,
      type: spec.type,
      name: spec.name,
      material: spec.material,
      spec,
      shelfIndex: slot.shelfIndex,
      x: slot.x,
      z: slot.z, // 0.0 = 棚手前 〜 1.0 = 落下ライン
      vx: 0,
      vz: 0,
      thetaZ: 0, // 奥への傾き角（正＝奥へ傾く）
      omegaZ: 0,
      thetaX: 0, // 横への傾き角（正＝右へ傾く、負＝左へ傾く）
      omegaX: 0,
      wobbleEnergy: 0,     // 0..1 グラグラ演出強度
      wobblePhase: 0,
      hitFlash: 0,         // 0..1 命中フラッシュ
      state: 'standing',   // 'standing' | 'toppling_side' | 'falling' | 'fallen'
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
      spawnProgress: animateSpawn ? 0 : 1,
      spawnDelay: animateSpawn ? index * 0.055 : 0,
      dominoCooldown: 0,
    };
  });
}

/**
 * 景品の現在のスクリーン投影ベース座標と当たり判定ボックスを計算する
 */
export function getPrizeMetrics(prize) {
  const shelf = STAGE_CONFIG.shelves[prize.shelfIndex];
  const zClamped = Math.max(-0.08, Math.min(1.15, prize.z));
  // 奥へ行くほど少し上へ・少し小さく見える2.5Dパース
  const depthPerspective = 1 - zClamped * 0.11;
  const scale = shelf.depthScale * depthPerspective;
  const baseY = shelf.frontY - (shelf.frontY - shelf.backY) * zClamped;
  const width = prize.spec.width * scale;
  const height = prize.spec.height * scale;

  // 奥傾きによる見た目の高さ短縮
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
    // 軸平行バウンディングボックス（横傾き分も反映）
    left: Math.min(prize.x, topX) - width * 0.5,
    right: Math.max(prize.x, topX) + width * 0.5,
    top: topY,
    bottom: baseY,
  };
}

/**
 * 照準座標が現在どの景品のスイートスポット（上部25%）に乗っているか判定する
 */
export function inspectAimTarget(prizes, aimX, aimY) {
  // 手前の下段（shelfIndex=1）を優先して判定
  const sorted = [...prizes].sort((a, b) => b.shelfIndex - a.shelfIndex);
  for (const prize of sorted) {
    if (prize.state !== 'standing') continue;
    const hit = hitTestPrizePoint(prize, aimX, aimY, 2);
    if (hit) {
      return {
        prize,
        relX: hit.relX,
        relY: hit.relY,
        isSweetSpot: hit.relY <= 0.25,
      };
    }
  }
  return null;
}

/**
 * 単一景品に対する点当たり判定（横傾き回転を考慮したローカル座標へ逆変換）
 */
export function hitTestPrizePoint(prize, px, py, padding = 3) {
  if (prize.state !== 'standing' && prize.state !== 'toppling_side') {
    return null;
  }
  const m = getPrizeMetrics(prize);
  // 底面支点 (baseX, baseY) からの相対ベクトルを -thetaX 回転してローカル判定
  const dx = px - m.baseX;
  const dy = py - m.baseY;
  const cos = Math.cos(-prize.thetaX);
  const sin = Math.sin(-prize.thetaX);
  const localX = dx * cos - dy * sin;
  const localY = dx * sin + dy * cos; // 底面が0、上端が -visualHeight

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
 * コルク弾1発を生成する（ゲームの絶対ルール：常に1発のみ）
 */
export function createBullet(aimX, aimY, muzzleX, muzzleY, tuning) {
  // 狙っている高さから対象段の飛行時間（0.12〜0.18秒）を滑らかに補間
  const upperY = STAGE_CONFIG.shelves[0].frontY - 24;
  const lowerY = STAGE_CONFIG.shelves[1].frontY - 24;
  const tShelf = Math.max(0, Math.min(1, (aimY - upperY) / Math.max(1, lowerY - upperY)));
  const flightTime = 0.168 - tShelf * 0.036; // 上段側 0.168s 〜 下段側 0.132s

  return {
    startX: muzzleX,
    startY: muzzleY,
    targetX: aimX,
    targetY: aimY,
    x: muzzleX,
    y: muzzleY,
    elapsed: 0,
    flightTime,
    drop: tuning.bulletDrop,
    power: tuning.bulletPower,
    trail: [{ x: muzzleX, y: muzzleY, alpha: 1 }],
    resolved: false,
    checkedShelves: [false, false],
  };
}

/**
 * 景品へのコルク弾命中処理（上端当て・グラグラ追撃・横傾きドミノ誘発）
 */
export function applyBulletImpact(prize, hitInfo, bulletPower, events) {
  const { relX, relY, worldX, worldY } = hitInfo;
  const spec = prize.spec;
  const massEff = Math.pow(spec.mass, 0.82);

  const isSweetSpot = relY <= 0.25;
  const isLowerHalf = relY > 0.5;
  const isWobbling =
    prize.wobbleEnergy > 0.16 ||
    Math.abs(prize.thetaZ) > 0.06 ||
    Math.abs(prize.omegaZ) > 0.35;

  // レバーアーム倍率：上端25%で最大、下半分は極小（後ろへズレるだけ）
  let leverFactor;
  if (isSweetSpot) {
    // 0.0(最上端)〜0.25 で 1.42〜1.28
    leverFactor = 1.42 - (relY / 0.25) * 0.14;
  } else if (!isLowerHalf) {
    // 0.25〜0.50 で 1.06〜0.78
    const t = (relY - 0.25) / 0.25;
    leverFactor = 1.06 - t * 0.28;
  } else {
    // 0.50〜1.00 で 0.44〜0.18
    const t = (relY - 0.5) / 0.5;
    leverFactor = 0.44 - t * 0.26;
  }

  // 重心が高い景品ほど上端の回転が効きやすい
  const comBonus = 0.86 + spec.comHeight * 0.28;
  const wobbleFollowUpBonus = isWobbling ? 1.38 : 1.0;

  // 奥への回転角速度を加算
  const dOmegaZ =
    ((BASE_ANGULAR_IMPULSE * bulletPower * leverFactor * comBonus * wobbleFollowUpBonus) /
      massEff);

  // もし揺り戻し（手前方向への負の角速度）の最中でも、押し返して奥へ倒れるようにする
  if (prize.omegaZ < 0) {
    prize.omegaZ = prize.omegaZ * 0.25 + dOmegaZ;
  } else {
    prize.omegaZ += dOmegaZ;
  }

  // スライド速度：下半分ほど奥へ押し出されやすい
  const slideRatio = isLowerHalf ? 1.05 : isSweetSpot ? 0.42 : 0.72;
  const dVz = ((BASE_SLIDE_IMPULSE * bulletPower * slideRatio * spec.slideScale) / massEff);
  prize.vz += dVz;

  // 左右の端当てによる横傾き（ドミノ連鎖の起点）
  // 左端（relX < 0）に当てると右へ（正）、右端（relX > 0）に当てると左へ（負）傾く
  const absRelX = Math.abs(relX);
  let inducedSideTip = false;
  if (absRelX > 0.24) {
    const edgeStrength = (absRelX - 0.24) / 0.76; // 0..1
    const sideDir = relX < 0 ? 1 : -1;
    // 細長い瓶や上半分への端当てほど横に強く傾く
    const heightLeverage = 1.25 - relY * 0.65;
    const slenderFactor = spec.height / Math.max(20, spec.width) * 0.52;
    const dOmegaX =
      sideDir *
      ((0.88 * bulletPower * edgeStrength * heightLeverage * slenderFactor * wobbleFollowUpBonus) /
        massEff);
    prize.omegaX += dOmegaX;
    prize.vx += sideDir * 24 * edgeStrength * bulletPower / massEff;
    inducedSideTip = edgeStrength > 0.3;
  }

  // 連鎖グループIDを新規発行
  const chainId = nextChainUid++;
  prize.chainId = chainId;
  prize.chainDepth = 1;
  prize.hitCount += 1;
  prize.hitFlash = 1.0;
  prize.wobbleEnergy = Math.min(1, prize.wobbleEnergy + (isLowerHalf ? 0.25 : 0.72));

  events.push({
    type: 'hit',
    prize,
    x: worldX,
    y: worldY,
    material: prize.material,
    isSweetSpot,
    isLowerHalf,
    isFollowUp: isWobbling,
    inducedSideTip,
  });
}

/**
 * 1ステップ（60Hz固定 dt）の物理更新
 */
export function stepPhysics(world, dt, tuning) {
  const events = [];
  const { prizes } = world;

  // 1. 飛行中のコルク弾（最大1個）を更新・命中判定
  if (world.activeBullet && !world.activeBullet.resolved) {
    stepBullet(world, dt, events);
  }

  // 2. 各景品の剛体傾き・スライド・グラグラ・落下更新
  for (const prize of prizes) {
    if (prize.hitFlash > 0) {
      prize.hitFlash = Math.max(0, prize.hitFlash - dt * 5.5);
    }
    if (prize.dominoCooldown > 0) {
      prize.dominoCooldown = Math.max(0, prize.dominoCooldown - dt);
    }

    // 補充アニメーション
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

  // 3. 同一棚の隣接景品どうしのドミノ衝突判定
  resolveDominoCollisions(prizes, world, events);

  // 4. 棚が空になったかチェックし、1秒後に自動補充
  const remaining = prizes.filter((p) => p.state === 'standing' || p.state === 'toppling_side').length;
  if (remaining === 0 && prizes.length > 0) {
    if (world.restockTimer <= 0) {
      world.restockTimer = 1.0; // 仕様：すべて落ちたら1秒後に並び直し
    } else {
      world.restockTimer -= dt;
      if (world.restockTimer <= 0) {
        world.prizes = createShelfPrizes(true);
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
 * 弾の軌道更新と棚面到達時の当たり判定
 */
function stepBullet(world, dt, events) {
  const b = world.activeBullet;
  b.elapsed += dt;
  const t = Math.min(1, b.elapsed / b.flightTime);

  // 銃口→照準へ線形補間しつつ重力で下へ放物線ドロップ（t^2）
  b.x = b.startX + (b.targetX - b.startX) * t;
  b.y = b.startY + (b.targetY - b.startY) * t + b.drop * t * t;

  b.trail.push({ x: b.x, y: b.y, alpha: 1 });
  if (b.trail.length > 14) {
    b.trail.shift();
  }

  // 手前の下段（t >= 0.80）でまず下段景品をチェック、その後到達時（t >= 1.0）に上段をチェック
  const lowerCheckT = 0.82;
  if (!b.checkedShelves[1] && t >= lowerCheckT) {
    b.checkedShelves[1] = true;
    const hitLower = findHitOnShelf(world.prizes, 1, b.x, b.y);
    if (hitLower) {
      b.resolved = true;
      applyBulletImpact(hitLower.prize, hitLower.hit, b.power, events);
      return;
    }
  }

  if (t >= 1) {
    b.resolved = true;
    // 上段優先チェック（もし下段をすり抜けて下段景品の奥にあった場合も念のため確認）
    const hitUpper = findHitOnShelf(world.prizes, 0, b.x, b.y);
    if (hitUpper) {
      applyBulletImpact(hitUpper.prize, hitUpper.hit, b.power, events);
      return;
    }
    const hitLowerFallback = findHitOnShelf(world.prizes, 1, b.x, b.y);
    if (hitLowerFallback) {
      applyBulletImpact(hitLowerFallback.prize, hitLowerFallback.hit, b.power, events);
      return;
    }

    // どの景品にも当たらず背板へヒット
    events.push({
      type: 'miss',
      x: b.x,
      y: b.y,
    });
  }
}

function findHitOnShelf(prizes, shelfIndex, x, y) {
  for (const prize of prizes) {
    if (prize.shelfIndex !== shelfIndex) continue;
    if (prize.state !== 'standing') continue;
    const hit = hitTestPrizePoint(prize, x, y, 3.5);
    if (hit) {
      return { prize, hit };
    }
  }
  return null;
}

/**
 * 立っている景品の2.5D傾き・復元・グラグラ振動・スライド物理
 */
function stepStandingPrize(prize, dt, events) {
  const spec = prize.spec;
  const shelf = STAGE_CONFIG.shelves[prize.shelfIndex];

  // --- 1) 奥方向スライド（z）と底面摩擦 ---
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
    const decelX = spec.friction * 240 * dt;
    if (Math.abs(prize.vx) <= decelX) {
      prize.vx = 0;
    } else {
      prize.vx -= Math.sign(prize.vx) * decelX;
    }
    // 棚の両端クランプ
    const minX = shelf.leftX + spec.width * 0.45;
    const maxX = shelf.rightX - spec.width * 0.45;
    if (prize.x < minX) {
      prize.x = minX;
      prize.vx *= -0.3;
    } else if (prize.x > maxX) {
      prize.x = maxX;
      prize.vx *= -0.3;
    }
  }

  // --- 2) 奥傾き（thetaZ）の非線形ポテンシャル物理 ---
  // しきい角 tipAngleZ に近づくほど復元トルクが0に近づき、超えると転倒トルクへ反転する
  const ratioZ = prize.thetaZ / spec.tipAngleZ;
  if (prize.thetaZ >= 0) {
    const torqueZ = -spec.restoringK * prize.thetaZ * (1 - ratioZ * ratioZ);
    prize.omegaZ += torqueZ * dt;
  } else {
    // 手前側への揺り戻し：底面の前角で軽く跳ね返り、2〜3秒間グラグラ減衰振動する
    const frontTorque = -spec.restoringK * 1.45 * prize.thetaZ;
    prize.omegaZ += frontTorque * dt;
    if (prize.thetaZ < -0.15 && prize.omegaZ < 0) {
      prize.thetaZ = -0.15;
      prize.omegaZ = -prize.omegaZ * 0.62;
    }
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

  // 静止スナップ（微小振動の収束）
  const motionMag =
    Math.abs(prize.thetaZ) / spec.tipAngleZ +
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
  // 奥へ押し出し（z >= 1.0）または奥傾きがしきい角を超過
  if (prize.z >= 1.0 || prize.thetaZ >= spec.tipAngleZ * 1.05) {
    startFalling(prize, 'back', events);
    return;
  }

  // 横傾きがしきい角を超過 → まず「横倒れ込み状態」へ移行（隣へドミノ衝突させる）
  if (Math.abs(prize.thetaX) >= spec.tipAngleX * 1.05) {
    prize.state = 'toppling_side';
    const dir = Math.sign(prize.thetaX) || 1;
    prize.omegaX = dir * Math.max(Math.abs(prize.omegaX), 2.4);
    prize.z = Math.min(0.95, prize.z + 0.08);
  }
}

/**
 * 横倒れ込み中（ドミノで隣に当たりつつ、倒れ切ったら棚奥へ落下する）
 */
function stepSideTopplingPrize(prize, dt, events) {
  const dir = Math.sign(prize.thetaX) || 1;
  // 重力で横へ加速しながら倒れる
  prize.omegaX += dir * 9.5 * dt;
  prize.thetaX += prize.omegaX * dt;
  prize.thetaZ += 1.4 * dt;
  prize.z += 0.35 * dt;
  prize.x += dir * 18 * dt;

  if (Math.abs(prize.thetaX) >= SIDE_TIP_DROP_ANGLE || prize.z >= 1.0) {
    startFalling(prize, 'side', events);
  }
}

/**
 * 落下開始処理
 */
function startFalling(prize, reason, events) {
  const m = getPrizeMetrics(prize);
  prize.state = 'falling';
  prize.fallTime = 0;
  prize.fallX = prize.x;
  prize.fallY = m.baseY;
  prize.fallScale = m.scale;
  prize.fallRot = prize.thetaX;
  prize.fallRotSpeed =
    reason === 'side'
      ? (Math.sign(prize.thetaX) || 1) * (3.6 + Math.abs(prize.omegaX) * 0.4)
      : (prize.thetaX >= 0 ? 1 : -1) * (1.5 + Math.abs(prize.omegaZ) * 0.35);
  prize.fallVx = reason === 'side' ? (Math.sign(prize.thetaX) || 1) * 34 : prize.vx * 0.5;
  prize.fallVy = -26; // 奥の縁を少し越えてから下へ落ちる放物線
  prize.landed = false;

  events.push({
    type: 'fall_start',
    prize,
    x: m.baseX,
    y: m.baseY - m.visualHeight * 0.5,
    chainId: prize.chainId,
    chainDepth: prize.chainDepth,
  });
}

/**
 * 棚の奥へ回転しながら縮小落下するアニメーション更新
 */
function stepFallingPrize(prize, dt, events) {
  prize.fallTime += dt;
  prize.fallVy += 460 * dt;
  prize.fallX += prize.fallVx * dt;
  prize.fallY += prize.fallVy * dt;
  prize.fallRot += prize.fallRotSpeed * dt;
  prize.fallScale = Math.max(0.32, prize.fallScale - dt * 0.92);

  // 棚裏への着地タイミング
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

/**
 * 同じ棚に並ぶ隣接景品どうしのドミノ衝突処理
 */
function resolveDominoCollisions(prizes, world, events) {
  for (let i = 0; i < prizes.length; i++) {
    const a = prizes[i];
    if (a.state !== 'standing' && a.state !== 'toppling_side') continue;
    if (Math.abs(a.thetaX) < 0.14 && Math.abs(a.vx) < 12) continue;

    const mA = getPrizeMetrics(a);
    // 傾いている方向にある景品に対して接触判定
    const tipDir = Math.sign(a.thetaX) || Math.sign(a.vx);
    if (tipDir === 0) continue;

    // 景品Aの上部（重心より少し上）の先端X座標
    const reachX = a.x + Math.sin(a.thetaX) * mA.height * 0.78 + tipDir * (mA.width * 0.48);

    for (let j = 0; j < prizes.length; j++) {
      if (i === j) continue;
      const b = prizes[j];
      if (b.shelfIndex !== a.shelfIndex) continue;
      if (b.state !== 'standing') continue;
      if (b.dominoCooldown > 0) continue;

      // 傾いている側にいるか確認
      const dx = b.x - a.x;
      if (Math.sign(dx) !== tipDir) continue;
      if (Math.abs(dx) > 105) continue;

      const mB = getPrizeMetrics(b);
      const bNearEdge = b.x - tipDir * (mB.width * 0.5);
      const overlap = tipDir > 0 ? reachX - bNearEdge : bNearEdge - reachX;

      if (overlap > -2) {
        // 運動量を隣へ伝達！
        const speedA = Math.abs(a.omegaX) + Math.abs(a.thetaX) * 2.2;
        const massRatio = a.spec.mass / Math.max(0.5, b.spec.mass);
        const transferX = Math.max(1.15, speedA * 0.88) * Math.min(1.5, 0.72 + massRatio * 0.55);

        b.omegaX += tipDir * transferX;
        // 隣にぶつかった衝撃で奥方向にも少し押し出す
        b.omegaZ += 0.55 * Math.min(1.4, massRatio);
        b.vz += 0.32 * Math.min(1.4, massRatio);
        b.vx += tipDir * 22 * Math.min(1.3, massRatio);
        b.wobbleEnergy = Math.min(1, b.wobbleEnergy + 0.85);
        b.hitFlash = 0.75;
        b.dominoCooldown = 0.24;

        // 連鎖情報を伝播
        const activeChainId = a.chainId || nextChainUid++;
        a.chainId = activeChainId;
        b.chainId = activeChainId;
        b.chainDepth = Math.max(b.chainDepth, (a.chainDepth || 1) + 1);

        // ぶつけた側もわずかに反発・減速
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
