import { STAGE_CONFIG } from '../config/prizes.js?v=3.0';

/**
 * 武器専用Canvas 2Dレンダラー
 * 1) 一人称視点の武器グラフィック＆系統別固有アニメーション
 * 2) ショップ用プレビューサムネイル描画（カラー＆未解放シルエット両対応）
 * 3) 武器ごとの飛翔弾形状 ＋ 圧縮弾（スクラップ・アモ）の融合表現
 */

// ==================== 1. 一人称視点の武器描画 ====================
export function drawFirstPersonWeapon(ctx, state) {
  const weapon = state.weapon;
  if (!weapon) return;

  const W = STAGE_CONFIG.width;
  const H = STAGE_CONFIG.height;
  const normX = (state.reticleX - W * 0.5) / (W * 0.5);
  const normY = (state.reticleY - H * 0.5) / (H * 0.5);

  const recoil = state.gunRecoil || 0;
  const cockLift = Math.sin((state.gunCockAnim || 0) * Math.PI) * 10;
  const drawCharge = state.drawCharge || 0; // 弓引き絞り・異次元収束 (0..1)
  const stringTwang = state.stringTwang || 0; // 発射直後の弦振動 (0..1)
  const time = state.time || 0;

  const baseX = W * 0.5 + normX * 26;
  const baseY = H + 12 + recoil * 18 - cockLift;
  const aimAngle = normX * 0.16;
  const pitchLift = -normY * 6 + recoil * 12;

  ctx.save();
  ctx.translate(baseX, baseY);
  ctx.rotate(aimAngle);

  const renderCtx = {
    weapon,
    pitchLift,
    recoil,
    drawCharge,
    stringTwang,
    time,
    reloadProgress: state.reloadProgress ?? 1,
    ammo: state.ammoSpec,
    lastFiredAmmo: state.lastFiredAmmo,
  };

  switch (weapon.id) {
    case 'cork_gun':
      drawFpCorkGun(ctx, renderCtx);
      break;
    case 'air_rifle':
      drawFpAirRifle(ctx, renderCtx);
      break;
    case 'amr_sniper':
      drawFpAmrSniper(ctx, renderCtx);
      break;
    case 'railgun':
      drawFpRailgun(ctx, renderCtx);
      break;
    case 'slingshot':
      drawFpSlingshot(ctx, renderCtx);
      break;
    case 'crossbow':
      drawFpCrossbow(ctx, renderCtx);
      break;
    case 'compound_bow':
      drawFpCompoundBow(ctx, renderCtx);
      break;
    case 'ballista':
      drawFpBallista(ctx, renderCtx);
      break;
    case 'catapult':
      drawFpCatapult(ctx, renderCtx);
      break;
    case 'rune_rod':
      drawFpRuneRod(ctx, renderCtx);
      break;
    case 'plasma_cannon':
      drawFpPlasmaCannon(ctx, renderCtx);
      break;
    case 'gravity_sling':
      drawFpGravitySling(ctx, renderCtx);
      break;
    default:
      drawFpCorkGun(ctx, renderCtx);
      break;
  }

  ctx.restore();
}

// --- 共通ヘルパー：装填中の圧縮弾／標準弾チップ ---
function drawLoadedAmmoKnob(ctx, x, y, ammo, weapon, scale = 1) {
  const isCompressed = Boolean(ammo && ammo.isCompressed);
  const vc = ammo && ammo.visualColors ? ammo.visualColors : null;
  const r = (isCompressed ? 6.2 : 5.0) * scale;

  ctx.save();
  ctx.translate(x, y);
  if (isCompressed && vc && vc.glow) {
    ctx.shadowColor = vc.glow;
    ctx.shadowBlur = 7;
  }
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 0.8, 0, 0, r);
  g.addColorStop(0, isCompressed && vc ? vc.coreLight : weapon.colors.glow);
  g.addColorStop(0.65, isCompressed && vc ? vc.coreMid : weapon.colors.accent);
  g.addColorStop(1, isCompressed && vc ? vc.coreDark : weapon.colors.secondary);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isCompressed && vc ? vc.stroke : 'rgba(20, 12, 8, 0.7)';
  ctx.lineWidth = isCompressed ? 1.2 : 0.9;
  ctx.stroke();
  ctx.restore();
}

function drawMuzzleFlash(ctx, x, y, recoil, colorRgb, radiusBase = 11) {
  if (recoil <= 0.62) return;
  const fAlpha = (recoil - 0.62) / 0.38;
  ctx.save();
  ctx.fillStyle = `rgba(${colorRgb}, ${(fAlpha * 0.9).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(x, y, radiusBase + fAlpha * 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(255, 255, 255, ${(fAlpha * 0.8).toFixed(3)})`;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * 2 * i) / 6 + fAlpha;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4);
    ctx.lineTo(x + Math.cos(a) * (12 + fAlpha * 12), y + Math.sin(a) * (12 + fAlpha * 12));
    ctx.stroke();
  }
  ctx.restore();
}

// ===== ルートA：スタンダード重火器 一人称描画 =====

function drawFpCorkGun(ctx, r) {
  const topY = -66 - r.pitchLift;
  // 鉄パイプ銃身
  const bGrad = ctx.createLinearGradient(-10, topY, 10, 0);
  bGrad.addColorStop(0, '#5a5054');
  bGrad.addColorStop(0.45, '#2b2429');
  bGrad.addColorStop(1, '#141014');
  ctx.fillStyle = bGrad;
  ctx.beginPath();
  ctx.moveTo(-7, topY);
  ctx.lineTo(7, topY);
  ctx.lineTo(12, -14);
  ctx.lineTo(-12, -14);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 224, 185, 0.32)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-2.5, topY + 3);
  ctx.lineTo(-4.5, -18);
  ctx.stroke();

  // 照星
  ctx.fillStyle = '#1b1416';
  ctx.fillRect(-1.5, topY - 5, 3, 6);

  if (r.reloadProgress >= 1) {
    drawLoadedAmmoKnob(ctx, 0, topY - 1.5, r.ammo, r.weapon, 0.92);
  }
  drawMuzzleFlash(ctx, 0, topY - 7, r.recoil, '255, 228, 158', 10);

  // 木製ストック
  const sGrad = ctx.createLinearGradient(-26, -22, 26, 20);
  sGrad.addColorStop(0, '#854c29');
  sGrad.addColorStop(0.5, '#592f17');
  sGrad.addColorStop(1, '#2b150a');
  ctx.fillStyle = sGrad;
  ctx.beginPath();
  ctx.moveTo(-15, -18);
  ctx.lineTo(15, -18);
  ctx.lineTo(28, 22);
  ctx.lineTo(-28, 22);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#9b9199';
  const leverY = -20 + (1 - r.reloadProgress) * 9;
  ctx.fillRect(10, leverY, 9, 4);
}

function drawFpAirRifle(ctx, r) {
  const topY = -78 - r.pitchLift;
  // 金属バレル＋下部エアシリンダー
  const bGrad = ctx.createLinearGradient(-10, topY, 10, 0);
  bGrad.addColorStop(0, '#9eb0c4');
  bGrad.addColorStop(0.4, '#4c5a69');
  bGrad.addColorStop(1, '#1d242e');
  ctx.fillStyle = bGrad;
  ctx.beginPath();
  ctx.moveTo(-6, topY);
  ctx.lineTo(6, topY);
  ctx.lineTo(10, -16);
  ctx.lineTo(-10, -16);
  ctx.closePath();
  ctx.fill();

  // オレンジ競技ライン
  ctx.fillStyle = '#ff8a3d';
  ctx.fillRect(-2.5, topY + 14, 5, 22);

  // 簡易リングサイト
  ctx.strokeStyle = '#d4e2f0';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, topY - 5, 5.5, 0, Math.PI * 2);
  ctx.stroke();

  if (r.reloadProgress >= 1 && r.ammo && r.ammo.isCompressed) {
    drawLoadedAmmoKnob(ctx, 0, topY - 2, r.ammo, r.weapon, 0.9);
  }
  drawMuzzleFlash(ctx, 0, topY - 8, r.recoil, '255, 214, 130', 12);

  // レシーバー＋ボルトハンドル
  ctx.fillStyle = '#2d3742';
  ctx.fillRect(-14, -28, 28, 22);
  ctx.fillStyle = '#c8d6e5';
  const boltShift = (1 - r.reloadProgress) * 10;
  ctx.fillRect(13, -24 + boltShift, 11, 4);
  ctx.beginPath();
  ctx.arc(24, -22 + boltShift, 3.8, 0, Math.PI * 2);
  ctx.fill();

  // エルゴノミックストック
  ctx.fillStyle = '#232930';
  ctx.beginPath();
  ctx.moveTo(-16, -12);
  ctx.lineTo(16, -12);
  ctx.lineTo(26, 24);
  ctx.lineTo(-26, 24);
  ctx.closePath();
  ctx.fill();
}

function drawFpAmrSniper(ctx, r) {
  const topY = -88 - r.pitchLift;
  // バイポッド脚（左右に広がるシルエット）
  ctx.strokeStyle = '#283028';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-8, topY + 26);
  ctx.lineTo(-26, topY + 52);
  ctx.moveTo(8, topY + 26);
  ctx.lineTo(26, topY + 52);
  ctx.stroke();

  // 極太フルーテッドバレル
  const bGrad = ctx.createLinearGradient(-12, topY, 12, 0);
  bGrad.addColorStop(0, '#788774');
  bGrad.addColorStop(0.45, '#3b4539');
  bGrad.addColorStop(1, '#181e18');
  ctx.fillStyle = bGrad;
  ctx.beginPath();
  ctx.moveTo(-8, topY + 8);
  ctx.lineTo(8, topY + 8);
  ctx.lineTo(13, -18);
  ctx.lineTo(-13, -18);
  ctx.closePath();
  ctx.fill();

  // 大型マズルブレーキ
  ctx.fillStyle = '#242924';
  ctx.fillRect(-13, topY - 4, 26, 13);
  ctx.fillStyle = '#ffd257';
  ctx.fillRect(-11, topY + 1, 5, 3);
  ctx.fillRect(6, topY + 1, 5, 3);

  // 上部大型スコープ
  ctx.fillStyle = '#1b201c';
  ctx.fillRect(-9, -46, 18, 28);
  ctx.strokeStyle = '#ffd257';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, -45, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(130, 220, 255, 0.35)';
  ctx.fill();

  if (r.reloadProgress >= 1 && r.ammo && r.ammo.isCompressed) {
    drawLoadedAmmoKnob(ctx, 0, topY - 4, r.ammo, r.weapon, 1.0);
  }
  drawMuzzleFlash(ctx, 0, topY - 10, r.recoil, '255, 210, 90', 16);

  // 重厚レシーバー
  ctx.fillStyle = '#2f382e';
  ctx.beginPath();
  ctx.moveTo(-18, -20);
  ctx.lineTo(18, -20);
  ctx.lineTo(30, 24);
  ctx.lineTo(-30, 24);
  ctx.closePath();
  ctx.fill();
}

function drawFpRailgun(ctx, r) {
  const topY = -88 - r.pitchLift;
  const pulse = 0.65 + Math.sin(r.time * 7) * 0.35;

  // 二連電磁レール（左右に分かれた未来銃身）
  [-1, 1].forEach((side) => {
    const rx = side * 10;
    const rGrad = ctx.createLinearGradient(rx - 5, topY, rx + 5, 0);
    rGrad.addColorStop(0, '#728aa6');
    rGrad.addColorStop(0.5, '#2b3a4f');
    rGrad.addColorStop(1, '#121924');
    ctx.fillStyle = rGrad;
    ctx.beginPath();
    ctx.moveTo(rx - 4.5, topY);
    ctx.lineTo(rx + 4.5, topY);
    ctx.lineTo(rx + 6.5, -16);
    ctx.lineTo(rx - 6.5, -16);
    ctx.closePath();
    ctx.fill();
  });

  // レール間の発光エネルギーコイル＆電流スパーク
  ctx.save();
  ctx.shadowColor = '#5ce8ff';
  ctx.shadowBlur = 10;
  for (let i = 0; i < 4; i++) {
    const cy = topY + 12 + i * 16;
    ctx.fillStyle = `rgba(92, 232, 255, ${(0.5 + pulse * 0.45).toFixed(2)})`;
    ctx.fillRect(-5.5, cy, 11, 3.2);
  }
  // 中心プラズマアーク
  ctx.strokeStyle = `rgba(180, 250, 255, ${(0.45 + pulse * 0.45).toFixed(2)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(Math.sin(r.time * 28) * 3, topY + 26);
  ctx.lineTo(0, topY + 4);
  ctx.stroke();
  ctx.restore();

  if (r.reloadProgress >= 1) {
    drawLoadedAmmoKnob(ctx, 0, topY + 4, r.ammo, r.weapon, 0.95);
  }
  drawMuzzleFlash(ctx, 0, topY - 8, r.recoil, '120, 240, 255', 18);

  // タクティカルボディ
  ctx.fillStyle = '#1b2636';
  ctx.beginPath();
  ctx.moveTo(-20, -20);
  ctx.lineTo(20, -20);
  ctx.lineTo(30, 24);
  ctx.lineTo(-30, 24);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5ce8ff';
  ctx.lineWidth = 1.3;
  ctx.strokeRect(-14, -14, 28, 10);
}

// ===== ルートB：弓・ボウガン系統 一人称描画 =====

function drawFpSlingshot(ctx, r) {
  const forkY = -58 - r.pitchLift;
  const pullY = forkY + 10 + r.drawCharge * 24;
  const twang = Math.sin(r.time * 52) * r.stringTwang * 7;

  // ゴムバンド（引き絞りで手前へ伸び、発射でビィンと振動）
  ctx.strokeStyle = '#e0583c';
  ctx.lineWidth = 3.2 - r.drawCharge * 0.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-22, forkY);
  ctx.quadraticCurveTo(-11, pullY + twang, 0, pullY + twang);
  ctx.quadraticCurveTo(11, pullY - twang, 22, forkY);
  ctx.stroke();

  // 竹製Y字フォーク
  const bGrad = ctx.createLinearGradient(-24, forkY, 24, 16);
  bGrad.addColorStop(0, '#a3cc6e');
  bGrad.addColorStop(0.5, '#6e9642');
  bGrad.addColorStop(1, '#3d5721');
  ctx.strokeStyle = bGrad;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-22, forkY);
  ctx.lineTo(-8, -24);
  ctx.lineTo(0, -16);
  ctx.lineTo(0, 22);
  ctx.moveTo(22, forkY);
  ctx.lineTo(8, -24);
  ctx.lineTo(0, -16);
  ctx.stroke();

  // 竹の節
  ctx.strokeStyle = '#d7f2a7';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-18, forkY + 12);
  ctx.lineTo(-12, forkY + 14);
  ctx.moveTo(18, forkY + 12);
  ctx.lineTo(12, forkY + 14);
  ctx.stroke();

  // 革ポーチ＆弾
  if (r.reloadProgress >= 1) {
    ctx.fillStyle = '#4f2c19';
    ctx.fillRect(-7, pullY - 3, 14, 6);
    drawLoadedAmmoKnob(ctx, 0, pullY - 2, r.ammo, r.weapon, 0.95);
    if (r.drawCharge > 0.75) {
      drawSparkleTip(ctx, 0, pullY - 7, '#e2ffad', r.drawCharge);
    }
  }
}

function drawFpCrossbow(ctx, r) {
  const bowY = -66 - r.pitchLift;
  const pullY = bowY + 16 + r.drawCharge * 22;
  const twang = Math.sin(r.time * 55) * r.stringTwang * 6;
  const flex = r.drawCharge * 8;

  // 横張りの弓リム
  ctx.strokeStyle = '#3b444f';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-48, bowY + 12 + flex);
  ctx.quadraticCurveTo(0, bowY - 10, 48, bowY + 12 + flex);
  ctx.stroke();

  // 弦
  ctx.strokeStyle = '#e8eef5';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-47, bowY + 12 + flex);
  ctx.lineTo(0, pullY + twang);
  ctx.lineTo(47, bowY + 12 + flex);
  ctx.stroke();

  // 中央金属レール＆木製ストック
  ctx.fillStyle = '#754224';
  ctx.beginPath();
  ctx.moveTo(-12, -20);
  ctx.lineTo(12, -20);
  ctx.lineTo(22, 22);
  ctx.lineTo(-22, 22);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#48525e';
  ctx.fillRect(-5, bowY - 2, 10, 56);

  // 番えた鉄ボルト（圧縮弾時は先端に塊を巻いた改造矢！）
  if (r.reloadProgress >= 1) {
    drawLoadedArrowOnBow(ctx, 0, pullY, bowY - 12 + r.drawCharge * 10, r.ammo, r.weapon, r.drawCharge, 1.0);
  }
}

function drawFpCompoundBow(ctx, r) {
  const bowY = -72 - r.pitchLift;
  const pullY = bowY + 20 + r.drawCharge * 26;
  const twang = Math.sin(r.time * 58) * r.stringTwang * 7;
  const flex = r.drawCharge * 9;

  // 機械式カーボンリム
  ctx.strokeStyle = '#1d242b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-54, bowY + 16 + flex);
  ctx.quadraticCurveTo(0, bowY - 12, 54, bowY + 16 + flex);
  ctx.stroke();
  ctx.strokeStyle = '#3ee89e';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-48, bowY + 14 + flex);
  ctx.quadraticCurveTo(0, bowY - 9, 48, bowY + 14 + flex);
  ctx.stroke();

  // 両端の滑車（カム）
  [-53, 53].forEach((cx) => {
    ctx.fillStyle = '#3ee89e';
    ctx.beginPath();
    ctx.arc(cx, bowY + 16 + flex, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#12181f';
    ctx.beginPath();
    ctx.arc(cx, bowY + 16 + flex, 2.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // 弦（二重ケーブル風）
  ctx.strokeStyle = '#c8ffe6';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-52, bowY + 16 + flex);
  ctx.lineTo(0, pullY + twang);
  ctx.lineTo(52, bowY + 16 + flex);
  ctx.stroke();

  // 光るドットサイトリング
  ctx.strokeStyle = '#3ee89e';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, bowY - 4, 7.5, 0, Math.PI * 2);
  ctx.stroke();

  // グリップライザー
  ctx.fillStyle = '#1f262e';
  ctx.fillRect(-7, bowY + 4, 14, 72);

  if (r.reloadProgress >= 1) {
    drawLoadedArrowOnBow(ctx, 0, pullY, bowY - 16 + r.drawCharge * 12, r.ammo, r.weapon, r.drawCharge, 1.05);
  }
}

function drawFpBallista(ctx, r) {
  const bowY = -74 - r.pitchLift;
  const pullY = bowY + 18 + r.drawCharge * 24;
  const twang = Math.sin(r.time * 44) * r.stringTwang * 6;
  const flex = r.drawCharge * 7;

  // 重装木製アーム＋鉄金具
  ctx.strokeStyle = '#6e3f22';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-62, bowY + 18 + flex);
  ctx.lineTo(-16, bowY - 2);
  ctx.moveTo(62, bowY + 18 + flex);
  ctx.lineTo(16, bowY - 2);
  ctx.stroke();

  // 歯車巻き上げ機構（左右）
  [-20, 20].forEach((gx) => {
    ctx.save();
    ctx.translate(gx, -16);
    ctx.rotate(r.drawCharge * 2.5);
    ctx.fillStyle = '#d9a441';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#36271d';
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // 極太縄弦
  ctx.strokeStyle = '#f2d9a2';
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(-60, bowY + 18 + flex);
  ctx.lineTo(0, pullY + twang);
  ctx.lineTo(60, bowY + 18 + flex);
  ctx.stroke();

  // 重厚フレーム
  ctx.fillStyle = '#4a2915';
  ctx.fillRect(-13, bowY - 4, 26, 86);
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-13, bowY - 4, 26, 86);

  if (r.reloadProgress >= 1) {
    drawLoadedArrowOnBow(ctx, 0, pullY, bowY - 22 + r.drawCharge * 10, r.ammo, r.weapon, r.drawCharge, 1.35);
  }
}

function drawLoadedArrowOnBow(ctx, x, tailY, tipY, ammo, weapon, drawCharge, scale) {
  const isCompressed = Boolean(ammo && ammo.isCompressed);

  // 矢軸
  ctx.strokeStyle = '#dce7f2';
  ctx.lineWidth = 2.6 * scale;
  ctx.beginPath();
  ctx.moveTo(x, tailY);
  ctx.lineTo(x, tipY);
  ctx.stroke();

  // 矢羽根
  ctx.fillStyle = weapon.colors.accent;
  ctx.beginPath();
  ctx.moveTo(x, tailY - 2);
  ctx.lineTo(x - 6 * scale, tailY + 5);
  ctx.lineTo(x, tailY - 12);
  ctx.lineTo(x + 6 * scale, tailY + 5);
  ctx.closePath();
  ctx.fill();

  // 矢じり（圧縮弾なら圧縮スクラップ塊を巻き付けた特大改造矢じり！）
  if (isCompressed) {
    drawLoadedAmmoKnob(ctx, x, tipY + 4, ammo, weapon, 1.05 * scale);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x, tipY - 8 * scale);
    ctx.lineTo(x + 4 * scale, tipY + 1);
    ctx.lineTo(x - 4 * scale, tipY + 1);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#e8f4ff';
    ctx.beginPath();
    ctx.moveTo(x, tipY - 9 * scale);
    ctx.lineTo(x + 4.8 * scale, tipY + 2);
    ctx.lineTo(x - 4.8 * scale, tipY + 2);
    ctx.closePath();
    ctx.fill();
  }

  if (drawCharge > 0.65) {
    drawSparkleTip(ctx, x, tipY - 8 * scale, weapon.colors.glow, drawCharge);
  }
}

function drawSparkleTip(ctx, x, y, color, intensity) {
  const s = 4 + intensity * 6;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.28, -s * 0.28);
  ctx.lineTo(s, 0);
  ctx.lineTo(s * 0.28, s * 0.28);
  ctx.lineTo(0, s);
  ctx.lineTo(-s * 0.28, s * 0.28);
  ctx.lineTo(-s, 0);
  ctx.lineTo(-s * 0.28, -s * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ===== ルートC：異次元・ロマン遠距離系統 一人称描画 =====

function drawFpCatapult(ctx, r) {
  const frameY = -46 - r.pitchLift;
  // 発射時に木製アームが前方へバチンッと振り上がる
  const swingUp = r.recoil * 34;
  const armTopY = frameY - 12 - swingUp;

  // 木製土台フレーム
  ctx.fillStyle = '#6b3e1f';
  ctx.fillRect(-34, frameY + 22, 68, 38);
  ctx.fillStyle = '#8f552d';
  ctx.fillRect(-30, frameY, 9, 54);
  ctx.fillRect(21, frameY, 9, 54);
  ctx.fillStyle = '#4a2812';
  ctx.fillRect(-32, frameY + 4, 64, 7);

  // 巻きバネ機構
  ctx.strokeStyle = '#c4cfd9';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-22, frameY + 28);
  ctx.lineTo(22, frameY + 28);
  ctx.stroke();

  // 投擲アーム＋バケット受け皿
  ctx.fillStyle = '#a86938';
  ctx.fillRect(-5, armTopY, 10, 44 + swingUp * 0.4);
  ctx.fillStyle = '#522f18';
  ctx.beginPath();
  ctx.arc(0, armTopY, 12, 0, Math.PI, false);
  ctx.fill();

  if (r.reloadProgress >= 1) {
    drawLoadedAmmoKnob(ctx, 0, armTopY - 2, r.ammo, r.weapon, 1.15);
  }
}

function drawFpRuneRod(ctx, r) {
  const topY = -74 - r.pitchLift;
  const spinSpeed = 1.6 + r.drawCharge * 5.2;
  const angle = r.time * spinSpeed;
  const ringR = 20 - r.drawCharge * 5;

  // 杖の柄（紫檀＋金装飾）
  const sGrad = ctx.createLinearGradient(-8, topY + 20, 8, 20);
  sGrad.addColorStop(0, '#854eb8');
  sGrad.addColorStop(0.5, '#462266');
  sGrad.addColorStop(1, '#1f0e33');
  ctx.fillStyle = sGrad;
  ctx.beginPath();
  ctx.moveTo(-5.5, topY + 18);
  ctx.lineTo(5.5, topY + 18);
  ctx.lineTo(10, 24);
  ctx.lineTo(-10, 24);
  ctx.closePath();
  ctx.fill();

  // 金色の杖冠
  ctx.strokeStyle = '#ffd866';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, topY + 16, 9, Math.PI * 0.1, Math.PI * 0.9);
  ctx.stroke();

  // 回転する幾何学的魔法陣
  ctx.save();
  ctx.translate(0, topY - 4);
  ctx.rotate(angle);
  ctx.shadowColor = '#c07bff';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = 'rgba(220, 175, 255, 0.88)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // 六芒星（2つの正三角形）
  for (let t = 0; t < 2; t++) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (Math.PI * 2 * i) / 3 + t * Math.PI;
      const px = Math.cos(a) * (ringR - 2);
      const py = Math.sin(a) * (ringR - 2);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();

  // 中央の浮遊クリスタル／圧縮オーブ
  const bob = Math.sin(r.time * 4) * 2.5;
  if (r.reloadProgress >= 1) {
    drawLoadedAmmoKnob(ctx, 0, topY - 4 + bob, r.ammo, r.weapon, 1.05);
  }
  drawMuzzleFlash(ctx, 0, topY - 4, r.recoil, '210, 150, 255', 16);
}

function drawFpPlasmaCannon(ctx, r) {
  const topY = -80 - r.pitchLift;
  const pulse = 0.7 + Math.sin(r.time * 8 + r.drawCharge * 6) * 0.3;

  // 外殻フレーム
  ctx.fillStyle = '#243a4d';
  ctx.beginPath();
  ctx.moveTo(-16, topY + 6);
  ctx.lineTo(16, topY + 6);
  ctx.lineTo(24, 22);
  ctx.lineTo(-24, 22);
  ctx.closePath();
  ctx.fill();

  // 透明エネルギーシリンダー
  ctx.fillStyle = 'rgba(130, 240, 255, 0.22)';
  ctx.fillRect(-10, topY + 12, 20, 44);
  ctx.strokeStyle = '#8cf2ff';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-10, topY + 12, 20, 44);

  // シリンダー内で脈打つプラズマコア
  ctx.save();
  ctx.shadowColor = '#ff66c4';
  ctx.shadowBlur = 12;
  ctx.fillStyle = `rgba(255, 118, 206, ${(0.72 + pulse * 0.25).toFixed(2)})`;
  ctx.beginPath();
  ctx.arc(0, topY + 34, 6 + pulse * 3 + r.drawCharge * 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 砲口エミッターリング
  ctx.strokeStyle = '#ff66c4';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, topY + 4, 15, 5, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (r.reloadProgress >= 1) {
    drawLoadedAmmoKnob(ctx, 0, topY + 1, r.ammo, r.weapon, 1.08);
  }
  drawMuzzleFlash(ctx, 0, topY - 4, r.recoil, '255, 128, 220', 18);
}

function drawFpGravitySling(ctx, r) {
  // 銃身がなく、3重の金属リングが空間に浮かんで回転する超兵器
  const cy = -58 - r.pitchLift;
  const speed = 1.4 + r.drawCharge * 4.5 + r.recoil * 6;
  const radii = [28, 21, 14];

  radii.forEach((rad, idx) => {
    ctx.save();
    ctx.translate(0, cy);
    ctx.rotate(r.time * speed * (idx % 2 === 0 ? 1 : -1.35) + idx * 1.1);
    const tilt = 0.42 + Math.sin(r.time * 2.1 + idx) * 0.22;
    ctx.scale(1, tilt);
    ctx.strokeStyle = idx === 0 ? '#ffd866' : idx === 1 ? '#b28cff' : '#8ce8ff';
    ctx.lineWidth = idx === 0 ? 3.2 : 2.2;
    ctx.shadowColor = '#9e6bff';
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(0, 0, rad - r.drawCharge * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  // 中心の特異点コア（または圧縮オーブ）
  if (r.reloadProgress >= 1) {
    if (r.ammo && r.ammo.isCompressed) {
      drawLoadedAmmoKnob(ctx, 0, cy, r.ammo, r.weapon, 1.18);
    } else {
      ctx.save();
      ctx.shadowColor = '#9e6bff';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#090612';
      ctx.beginPath();
      ctx.arc(0, cy, 8 + r.drawCharge * 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffd866';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }
  }
  drawMuzzleFlash(ctx, 0, cy, r.recoil, '182, 130, 255', 20);
}

// ==================== 2. 飛翔中の弾描画（武器標準弾 ＋ 圧縮弾融合） ====================
export function drawWeaponProjectile(ctx, bullet) {
  const t = Math.min(1, bullet.elapsed / Math.max(0.01, bullet.flightTime));
  const trail = bullet.trail;
  const weapon = bullet.weaponSpec;
  const ammo = bullet.ammoSpec;
  const isCompressed = Boolean(ammo && ammo.isCompressed);
  const vc = ammo && ammo.visualColors ? ammo.visualColors : null;

  // 1. 軌跡トレイル
  if (trail.length >= 2) {
    ctx.save();
    ctx.lineCap = 'round';
    const trailColor = isCompressed && vc ? vc.trail : weapon ? weapon.colors.trail : 'rgba(255,250,240,0.56)';
    const baseW = isCompressed ? 7.6 : weapon && weapon.id === 'railgun' ? 8.2 : 5.4;

    for (let i = 1; i < trail.length; i++) {
      const p0 = trail[i - 1];
      const p1 = trail[i];
      const ratio = i / trail.length;
      ctx.globalAlpha = ratio * (isCompressed ? 0.86 : 0.72);
      ctx.strokeStyle = trailColor;
      ctx.lineWidth = Math.max(1.0, (1 - t * 0.5) * ratio * baseW);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 進行角度（矢・槍の回転向け）
  let heading = -Math.PI * 0.5;
  if (trail.length >= 2) {
    const prev = trail[trail.length - 2];
    heading = Math.atan2(bullet.y - prev.y, bullet.x - prev.x);
  }

  const scale = 1 - t * 0.52;
  const route = weapon ? weapon.route : 'firearm';
  const shape = weapon ? weapon.ammoShape : 'cork';

  ctx.save();
  ctx.translate(bullet.x, bullet.y);

  // === 弓・ボウガン系（矢・ボルト・大槍 ＋ 圧縮塊巻き付け改造矢） ===
  if (route === 'bow' && shape !== 'pebble') {
    ctx.rotate(heading + Math.PI * 0.5);
    const len = (shape === 'spear_bolt' ? 30 : 22) * scale;
    const shaftW = (shape === 'spear_bolt' ? 3.4 : 2.1) * scale;

    // 矢軸
    ctx.strokeStyle = '#eef5ff';
    ctx.lineWidth = Math.max(1.2, shaftW);
    ctx.beginPath();
    ctx.moveTo(0, len * 0.55);
    ctx.lineTo(0, -len * 0.45);
    ctx.stroke();

    // 矢羽根
    ctx.fillStyle = weapon.colors.accent;
    ctx.beginPath();
    ctx.moveTo(0, len * 0.55);
    ctx.lineTo(-5 * scale, len * 0.78);
    ctx.lineTo(0, len * 0.25);
    ctx.lineTo(5 * scale, len * 0.78);
    ctx.closePath();
    ctx.fill();

    // 先端（圧縮弾なら矢じりに圧縮塊を巻き付けた改造矢！）
    if (isCompressed && vc) {
      const r = 6.2 * scale;
      if (vc.glow) {
        ctx.shadowColor = vc.glow;
        ctx.shadowBlur = 8;
      }
      ctx.fillStyle = vc.coreMid;
      ctx.beginPath();
      ctx.arc(0, -len * 0.28, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = vc.stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -len * 0.72);
    ctx.lineTo(4.2 * scale, -len * 0.34);
    ctx.lineTo(-4.2 * scale, -len * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  // === 異次元系：エネルギー殻オーブ（圧縮弾なら内部にスクラップ塊を内包！） ===
  if (route === 'exotic' && shape !== 'iron_ball') {
    const r = (isCompressed ? 9.4 : 7.8) * scale;
    ctx.shadowColor = weapon.colors.glow;
    ctx.shadowBlur = 12;

    if (shape === 'singularity_orb') {
      // 重力特異点弾：歪みリングを纏う黒い光球
      ctx.strokeStyle = '#ffd866';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.65, r * 0.65, bullet.elapsed * 16, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = isCompressed && vc ? vc.coreDark : '#0b0618';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isCompressed && vc ? vc.stroke : '#b68aff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else {
      // マナ弾／プラズマ球（＋圧縮殻融合）
      ctx.fillStyle = isCompressed && vc ? vc.coreMid : weapon.colors.accent;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      if (isCompressed && vc) {
        ctx.strokeStyle = vc.stroke;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.35, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  // === 重火器系 / 小石 / 鉄球（＋圧縮スラッグ融合） ===
  if (shape === 'rail_slug' || shape === 'rifle_round') {
    ctx.rotate(heading + Math.PI * 0.5);
    const rw = (isCompressed ? 5.6 : 4.0) * scale;
    const rh = (shape === 'rail_slug' ? 16 : 12) * scale;
    ctx.shadowColor = isCompressed && vc && vc.glow ? vc.glow : weapon.colors.glow;
    ctx.shadowBlur = shape === 'rail_slug' ? 12 : 6;
    ctx.fillStyle = isCompressed && vc ? vc.coreMid : weapon.colors.accent;
    ctx.beginPath();
    ctx.moveTo(0, -rh * 0.7);
    ctx.lineTo(rw, rh * 0.45);
    ctx.lineTo(-rw, rh * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
    return;
  }

  // 標準丸弾（コルク・ペレット・小石・鉄球・圧縮塊）
  const baseR = ammo ? ammo.radius : 7.6;
  const radius = baseR * scale;
  const grad = ctx.createRadialGradient(-radius * 0.28, -radius * 0.28, 0.8, 0, 0, radius);
  if (isCompressed && vc) {
    grad.addColorStop(0, vc.coreLight);
    grad.addColorStop(0.62, vc.coreMid);
    grad.addColorStop(1, vc.coreDark);
    if (vc.glow) {
      ctx.shadowColor = vc.glow;
      ctx.shadowBlur = 8;
    }
  } else if (shape === 'iron_ball' || shape === 'pellet') {
    grad.addColorStop(0, '#eef4fa');
    grad.addColorStop(0.55, '#7e8c9c');
    grad.addColorStop(1, '#2a323b');
  } else if (shape === 'pebble') {
    grad.addColorStop(0, '#e3fbff');
    grad.addColorStop(0.55, '#59c79e');
    grad.addColorStop(1, '#1c5e4a');
  } else {
    grad.addColorStop(0, '#f3cca0');
    grad.addColorStop(0.62, '#c98e52');
    grad.addColorStop(1, '#7a4b22');
  }

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isCompressed && vc ? vc.stroke : 'rgba(40, 24, 14, 0.8)';
  ctx.lineWidth = isCompressed ? 1.1 : 0.85;
  ctx.stroke();
  ctx.restore();
}

// ==================== 3. ショップ用プレビューサムネイル描画 ====================
export function drawWeaponPreview(canvas, weapon, { silhouette = false } = {}) {
  if (!canvas || !weapon) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || 88;
  const h = canvas.clientHeight || 54;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);

  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.scale(dpr, dpr);

  // 背景パネル（系統カラーがほのかに光る）
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#1e1421');
  bg.addColorStop(1, '#120b14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.52, 4, w * 0.5, h * 0.52, w * 0.48);
  glow.addColorStop(0, silhouette ? 'rgba(255, 212, 121, 0.24)' : `${weapon.colors.accent}33`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  if (silhouette) {
    // オフスクリーンCanvasに武器のみを描画し、暗黒シルエット化して背景グロウの上に浮かび上がらせる（iOS Safari互換）
    const off = document.createElement('canvas');
    off.width = canvas.width;
    off.height = canvas.height;
    const octx = off.getContext('2d');
    octx.scale(dpr, dpr);
    octx.translate(w * 0.5, h * 0.52);
    drawWeaponSideArt(octx, weapon);
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.globalCompositeOperation = 'source-atop';
    octx.fillStyle = '#0c0713';
    octx.fillRect(0, 0, off.width, off.height);

    ctx.save();
    ctx.shadowColor = 'rgba(255, 212, 121, 0.42)';
    ctx.shadowBlur = 4;
    ctx.drawImage(off, 0, 0, w, h);
    ctx.restore();

    ctx.fillStyle = 'rgba(255, 224, 150, 0.85)';
    ctx.font = '900 17px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 4;
    ctx.fillText('?', w * 0.5, h * 0.53);
  } else {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.52);
    drawWeaponSideArt(ctx, weapon);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * ショップカード用の横向き／アイコン側面アートワーク（全12種）
 */
function drawWeaponSideArt(ctx, weapon) {
  const c = weapon.colors;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (weapon.id) {
    case 'cork_gun':
      // 木製ストック＋細身銃身＋コルク栓
      ctx.fillStyle = c.primary;
      ctx.beginPath();
      ctx.moveTo(-32, 10);
      ctx.lineTo(-10, -2);
      ctx.lineTo(10, -2);
      ctx.lineTo(6, 6);
      ctx.lineTo(-12, 6);
      ctx.lineTo(-26, 15);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c.secondary;
      ctx.fillRect(-4, -7, 34, 6);
      ctx.fillStyle = c.accent;
      ctx.fillRect(30, -7, 5, 6);
      break;

    case 'air_rifle':
      ctx.fillStyle = c.secondary;
      ctx.beginPath();
      ctx.moveTo(-34, 11);
      ctx.lineTo(-12, -2);
      ctx.lineTo(14, -2);
      ctx.lineTo(10, 7);
      ctx.lineTo(-28, 15);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c.primary;
      ctx.fillRect(-8, -8, 42, 6);
      ctx.fillStyle = c.accent;
      ctx.fillRect(0, -4, 16, 3);
      ctx.strokeStyle = '#d4e2f0';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-6, -13, 14, 4);
      break;

    case 'amr_sniper':
      // 対物ライフル＋スコープ＋バイポッド＋マズルブレーキ
      ctx.strokeStyle = '#333b33';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, 3);
      ctx.lineTo(19, 16);
      ctx.moveTo(10, 3);
      ctx.lineTo(6, 16);
      ctx.stroke();
      ctx.fillStyle = c.primary;
      ctx.fillRect(-34, -2, 22, 10);
      ctx.fillRect(-14, -6, 42, 9);
      ctx.fillStyle = c.secondary;
      ctx.fillRect(28, -8, 9, 12);
      ctx.fillStyle = c.accent;
      ctx.fillRect(30, -4, 5, 3);
      // スコープ
      ctx.fillStyle = '#181e18';
      ctx.fillRect(-14, -15, 22, 7);
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-14, -15, 22, 7);
      break;

    case 'railgun':
      // 二連レール＋青白発光コア
      ctx.fillStyle = c.primary;
      ctx.fillRect(-32, -4, 24, 14);
      ctx.fillRect(-10, -11, 44, 6);
      ctx.fillRect(-10, 1, 44, 6);
      ctx.shadowColor = c.accent;
      ctx.shadowBlur = 8;
      ctx.fillStyle = c.accent;
      ctx.fillRect(-8, -4, 40, 4);
      ctx.shadowBlur = 0;
      break;

    case 'slingshot':
      // 竹Y字パチンコ＋赤ゴム
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-14, -12);
      ctx.lineTo(-24, 4);
      ctx.lineTo(14, -12);
      ctx.stroke();
      ctx.strokeStyle = c.primary;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-14, -12);
      ctx.lineTo(0, 2);
      ctx.lineTo(0, 18);
      ctx.moveTo(14, -12);
      ctx.lineTo(0, 2);
      ctx.stroke();
      break;

    case 'crossbow':
      // クロスボウ＋鉄ボルト
      ctx.strokeStyle = c.secondary;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(14, -18);
      ctx.quadraticCurveTo(26, 0, 14, 18);
      ctx.stroke();
      ctx.strokeStyle = '#dce8f5';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(14, -17);
      ctx.lineTo(-6, 0);
      ctx.lineTo(14, 17);
      ctx.stroke();
      ctx.fillStyle = c.primary;
      ctx.fillRect(-30, -3, 46, 6);
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(32, 0);
      ctx.stroke();
      break;

    case 'compound_bow':
      // コンパウンドボウ＋滑車＋カーボン矢
      ctx.strokeStyle = c.primary;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(-2, -19);
      ctx.quadraticCurveTo(22, 0, -2, 19);
      ctx.stroke();
      ctx.fillStyle = c.accent;
      ctx.beginPath();
      ctx.arc(-2, -18, 4.5, 0, Math.PI * 2);
      ctx.arc(-2, 18, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c8ffe6';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-2, -18);
      ctx.lineTo(-18, 0);
      ctx.lineTo(-2, 18);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(30, 0);
      ctx.stroke();
      break;

    case 'ballista':
      // 攻城バリスタ＋大槍
      ctx.fillStyle = c.primary;
      ctx.fillRect(-30, -6, 50, 12);
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(10, -20);
      ctx.lineTo(20, 0);
      ctx.lineTo(10, 20);
      ctx.stroke();
      ctx.strokeStyle = '#fff0b8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(34, 0);
      ctx.stroke();
      ctx.fillStyle = c.accent;
      ctx.beginPath();
      ctx.arc(-10, 8, 5, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'catapult':
      // 卓上カタパルト＋鉄球
      ctx.fillStyle = c.primary;
      ctx.fillRect(-26, 8, 52, 8);
      ctx.fillRect(-10, -8, 7, 18);
      ctx.strokeStyle = '#c4814b';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(14, 10);
      ctx.lineTo(-16, -12);
      ctx.stroke();
      ctx.fillStyle = c.accent;
      ctx.beginPath();
      ctx.arc(-18, -14, 6.5, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'rune_rod':
      // 魔導ルーンロッド＋魔法陣＋クリスタル
      ctx.strokeStyle = c.primary;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-32, 12);
      ctx.lineTo(10, -4);
      ctx.stroke();
      ctx.save();
      ctx.translate(16, -6);
      ctx.shadowColor = c.accent;
      ctx.shadowBlur = 9;
      ctx.strokeStyle = c.glow;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = c.accent;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 8);
      ctx.lineTo(-6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;

    case 'plasma_cannon':
      // プラズマ砲＋発光シリンダー
      ctx.fillStyle = c.primary;
      ctx.fillRect(-30, -8, 52, 18);
      ctx.fillStyle = 'rgba(140, 242, 255, 0.35)';
      ctx.fillRect(-16, -5, 28, 12);
      ctx.shadowColor = c.accent;
      ctx.shadowBlur = 10;
      ctx.fillStyle = c.accent;
      ctx.beginPath();
      ctx.arc(-2, 1, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(22, -10, 8, 22);
      ctx.shadowBlur = 0;
      break;

    case 'gravity_sling':
      // 3重浮遊リング＋特異点コア
      ctx.save();
      ctx.shadowColor = c.glow;
      ctx.shadowBlur = 10;
      [
        { rx: 22, ry: 11, rot: 0.4, col: c.accent },
        { rx: 18, ry: 9, rot: -0.6, col: '#b28cff' },
        { rx: 13, ry: 7, rot: 1.2, col: '#8ce8ff' },
      ].forEach((rg) => {
        ctx.strokeStyle = rg.col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, rg.rx, rg.ry, rg.rot, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.fillStyle = '#090612';
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
      break;
  }
}
