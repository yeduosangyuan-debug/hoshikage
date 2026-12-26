import { STAGE_CONFIG } from '../config/prizes.js?v=4.1';
import { getPrizeMetrics } from './physics.js?v=4.1';
import { drawFirstPersonWeapon, drawWeaponProjectile } from './weapon_renderer.js?v=4.1';

/**
 * HTML5 Canvas 2D レンダラー（devicePixelRatio 完全対応）
 * 夕暮れ〜夜の縁日の屋台・揺れる提灯・遠めの木製2段棚・2.5D前後転倒景品・ロックオンズーム・極小レティクルを描画する。
 */
export class StageRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.cssWidth = STAGE_CONFIG.width;
    this.cssHeight = STAGE_CONFIG.height;
    this.dpr = 1;
    this.viewScale = 1;
    this.viewOffsetX = 0;
    this.viewOffsetY = 0;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.cssWidth = rect.width;
    this.cssHeight = rect.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);

    const targetW = Math.round(this.cssWidth * this.dpr);
    const targetH = Math.round(this.cssHeight * this.dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const scaleX = this.cssWidth / STAGE_CONFIG.width;
    const scaleY = this.cssHeight / STAGE_CONFIG.height;
    this.viewScale = Math.min(scaleX, scaleY);
    this.viewOffsetX = (this.cssWidth - STAGE_CONFIG.width * this.viewScale) * 0.5;
    this.viewOffsetY = (this.cssHeight - STAGE_CONFIG.height * this.viewScale) * 0.5;
  }

  /**
   * ブラウザの clientX / clientY をステージ論理座標へ変換する
   */
  clientToStage(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    return {
      x: (localX - this.viewOffsetX) / Math.max(0.001, this.viewScale),
      y: (localY - this.viewOffsetY) / Math.max(0.001, this.viewScale),
    };
  }

  /**
   * 1フレームの描画
   */
  render(state) {
    // iOS Safari 等で初回レイアウトやアドレスバー伸縮が遅れても確実に描画サイズを追従させる
    const rect = this.canvas.getBoundingClientRect();
    if (
      rect.width > 0 &&
      rect.height > 0 &&
      (Math.abs(rect.width - this.cssWidth) > 0.5 ||
        Math.abs(rect.height - this.cssHeight) > 0.5 ||
        this.canvas.width === 0)
    ) {
      this.resize();
    }

    const ctx = this.ctx;
    const { width: W, height: H } = STAGE_CONFIG;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // キャンバス全体を縁日の夜色で塗りつぶし
    const outerGrad = ctx.createLinearGradient(0, 0, 0, this.cssHeight);
    outerGrad.addColorStop(0, '#1e1028');
    outerGrad.addColorStop(0.55, '#3b1c2a');
    outerGrad.addColorStop(1, '#1a0f0c');
    ctx.fillStyle = outerGrad;
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    // 論理座標空間へ移動＋画面振動のみ（視界がぐわんぐわんしないようズームは固定1.0）
    const shakeX = state.shakeX || 0;
    const shakeY = state.shakeY || 0;

    ctx.translate(this.viewOffsetX, this.viewOffsetY);
    ctx.scale(this.viewScale, this.viewScale);
    ctx.translate(shakeX, shakeY);

    // 1. 夕暮れ〜夜の縁日背景・屋台奥壁・提灯
    this._drawEnnichiBackground(ctx, W, H, state.time);

    // 2. 上段の奥へ落下中の景品（棚の裏側）
    this._drawFallingPrizes(ctx, state.prizes, 0, 'back');

    // 3. 上段の木製棚
    this._drawShelf(ctx, STAGE_CONFIG.shelves[0]);

    // 4. 上段の立っている景品
    this._drawStandingPrizes(ctx, state.prizes, 0, state.time);

    // 5. 上段の手前へ落下中の景品（棚の手前側へ飛び出す）
    this._drawFallingPrizes(ctx, state.prizes, 0, 'front');

    // 6. 下段の奥へ落下中の景品
    this._drawFallingPrizes(ctx, state.prizes, 1, 'back');

    // 7. 下段の木製棚
    this._drawShelf(ctx, STAGE_CONFIG.shelves[1]);

    // 8. 下段の立っている景品
    this._drawStandingPrizes(ctx, state.prizes, 1, state.time);

    // 9. 下段の手前へ落下中の景品
    this._drawFallingPrizes(ctx, state.prizes, 1, 'front');

    // 10. 屋台の左右の柱・手前カウンター縁
    this._drawStallFrame(ctx, W, H);

    // 11. 飛行中のコルク弾＆白い空気の軌跡
    if (state.activeBullet && !state.activeBullet.resolved) {
      this._drawBullet(ctx, state.activeBullet);
    }

    // 12. 落下時の衝撃波リング
    if (state.rings && state.rings.length > 0) {
      this._drawRings(ctx, state.rings);
    }

    // 13. パーティクル（火花・塵・煙・紙吹雪・キラキラ星）
    this._drawParticles(ctx, state.particles);

    // 14. ポップアップテキスト
    this._drawPopups(ctx, state.popups);

    // 15. 極小レティクル（照準）
    this._drawReticle(ctx, state);

    // 16. 画面下端手前の一人称コルク銃シルエット
    this._drawCorkGun(ctx, state);

    ctx.restore();

    // 17. 景品落下時の淡い祝福フラッシュ（視界を揺らさず達成感だけ演出）
    if (state.celebrateFlash > 0.01) {
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const rad = Math.max(this.cssWidth, this.cssHeight) * 0.72;
      const g = ctx.createRadialGradient(
        this.cssWidth * 0.5,
        this.cssHeight * 0.45,
        rad * 0.15,
        this.cssWidth * 0.5,
        this.cssHeight * 0.45,
        rad
      );
      g.addColorStop(0, `rgba(255, 224, 128, ${(state.celebrateFlash * 0.16).toFixed(3)})`);
      g.addColorStop(1, `rgba(255, 138, 66, ${(state.celebrateFlash * 0.24).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);
      ctx.restore();
    }
  }

  _drawEnnichiBackground(ctx, W, H, time) {
    // 大きくズームした際も端が切れないよう広めに背景を描画
    const sky = ctx.createLinearGradient(0, -100, 0, H + 100);
    sky.addColorStop(0, '#241230');
    sky.addColorStop(0.28, '#4e2136');
    sky.addColorStop(0.58, '#2d1722');
    sky.addColorStop(1, '#180d0e');
    ctx.fillStyle = sky;
    ctx.fillRect(-140, -140, W + 280, H + 280);

    // 屋台奥の暗い木目板壁
    ctx.fillStyle = '#201319';
    ctx.fillRect(18, 56, W - 36, H - 70);

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 1;
    for (let x = 44; x < W - 20; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, 56);
      ctx.lineTo(x, H - 10);
      ctx.stroke();
    }

    // 提灯の温かな背景グロー
    const lanternPositions = [66, 150, 240, 324];
    lanternPositions.forEach((lx, i) => {
      const sway = Math.sin(time * 1.4 + i * 1.2) * 3.5;
      const glow = ctx.createRadialGradient(lx + sway, 58, 6, lx + sway, 68, 92);
      glow.addColorStop(0, 'rgba(255, 198, 108, 0.36)');
      glow.addColorStop(0.45, 'rgba(240, 96, 46, 0.16)');
      glow.addColorStop(1, 'rgba(240, 96, 46, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx + sway, 68, 92, 0, Math.PI * 2);
      ctx.fill();
    });

    // 上部の紅白幕
    const stripeW = 24;
    for (let x = -48, idx = 0; x < W + 48; x += stripeW, idx++) {
      ctx.fillStyle = idx % 2 === 0 ? '#a82323' : '#e6d6bc';
      ctx.fillRect(x, 0, stripeW, 28);
    }
    const curtainShadow = ctx.createLinearGradient(0, 28, 0, 44);
    curtainShadow.addColorStop(0, 'rgba(0,0,0,0.55)');
    curtainShadow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = curtainShadow;
    ctx.fillRect(0, 28, W, 16);

    // 提灯の綱
    ctx.strokeStyle = '#3b2419';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(10, 22);
    ctx.quadraticCurveTo(W * 0.5, 36, W - 10, 22);
    ctx.stroke();

    // 揺れる提灯4つ
    const labels = ['縁', '日', '射', '的'];
    lanternPositions.forEach((lx, i) => {
      const swayAngle = Math.sin(time * 1.4 + i * 1.25) * 0.065;
      const anchorY = 26 + Math.sin(((lx - 10) / (W - 20)) * Math.PI) * 7;
      this._drawLantern(ctx, lx, anchorY, swayAngle, labels[i], time + i);
    });
  }

  _drawLantern(ctx, x, y, angle, char, phase) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.strokeStyle = '#1b110f';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 8);
    ctx.stroke();

    ctx.fillStyle = '#201414';
    ctx.fillRect(-8, 7, 16, 4);

    const flicker = 0.94 + Math.sin(phase * 5.2) * 0.06;
    const bodyGrad = ctx.createRadialGradient(0, 24, 2, 0, 26, 22);
    bodyGrad.addColorStop(0, `rgba(255, 228, 152, ${flicker})`);
    bodyGrad.addColorStop(0.55, `rgba(235, 76, 46, ${flicker})`);
    bodyGrad.addColorStop(1, '#9c1e16');

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 26, 17, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 16, 14, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(110, 22, 16, 0.45)';
    ctx.lineWidth = 1;
    [-7, 0, 7].forEach((dy) => {
      ctx.beginPath();
      ctx.moveTo(-15, 26 + dy);
      ctx.quadraticCurveTo(0, 29 + dy, 15, 26 + dy);
      ctx.stroke();
    });

    ctx.fillStyle = '#260b0a';
    ctx.font = 'bold 13px "Hiragino Mincho ProN", "Yu Mincho", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(char, 0, 27);

    ctx.fillStyle = '#201414';
    ctx.fillRect(-7, 43, 14, 4);

    ctx.restore();
  }

  _drawShelf(ctx, shelf) {
    const { leftX, rightX, frontY, backY } = shelf;
    const backInset = 10;

    // 棚の下に落ちる暗い影
    const underShadow = ctx.createLinearGradient(0, frontY + 12, 0, frontY + 38);
    underShadow.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    underShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = underShadow;
    ctx.fillRect(leftX, frontY + 12, rightX - leftX, 26);

    // 2.5D天板
    const topGrad = ctx.createLinearGradient(0, backY, 0, frontY);
    topGrad.addColorStop(0, '#3a2114');
    topGrad.addColorStop(0.28, '#5f3721');
    topGrad.addColorStop(1, '#7c4a2d');

    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.moveTo(leftX + backInset, backY);
    ctx.lineTo(rightX - backInset, backY);
    ctx.lineTo(rightX, frontY);
    ctx.lineTo(leftX, frontY);
    ctx.closePath();
    ctx.fill();

    // 奥の落下ライン
    ctx.strokeStyle = 'rgba(255, 198, 130, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftX + backInset, backY + 0.5);
    ctx.lineTo(rightX - backInset, backY + 0.5);
    ctx.stroke();

    // 木目ライン
    ctx.strokeStyle = 'rgba(32, 14, 6, 0.28)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      const y = backY + (frontY - backY) * t;
      const lx = leftX + backInset * (1 - t);
      const rx = rightX - backInset * (1 - t);
      ctx.beginPath();
      ctx.moveTo(lx, y);
      ctx.lineTo(rx, y);
      ctx.stroke();
    }

    // 棚板の手前厚み
    const edgeGrad = ctx.createLinearGradient(0, frontY, 0, frontY + 13);
    edgeGrad.addColorStop(0, '#8c5534');
    edgeGrad.addColorStop(0.2, '#623820');
    edgeGrad.addColorStop(1, '#361d11');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(leftX, frontY, rightX - leftX, 13);

    ctx.strokeStyle = 'rgba(255, 220, 165, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftX, frontY + 0.5);
    ctx.lineTo(rightX, frontY + 0.5);
    ctx.stroke();

    // 棚受け木枠
    ctx.fillStyle = '#3c2114';
    ctx.fillRect(leftX + 10, frontY + 13, 9, 10);
    ctx.fillRect(rightX - 19, frontY + 13, 9, 10);
  }

  _drawStandingPrizes(ctx, prizes, shelfIndex, time) {
    const list = prizes
      .filter(
        (p) =>
          p.shelfIndex === shelfIndex &&
          (p.state === 'standing' || p.state === 'toppling_side') &&
          p.spawnProgress > 0
      )
      .sort((a, b) => b.z - a.z);

    for (const prize of list) {
      this._drawSinglePrize(ctx, prize, time);
    }
  }

  _drawFallingPrizes(ctx, prizes, shelfIndex, layer) {
    const list = prizes.filter((p) => {
      if (p.shelfIndex !== shelfIndex || p.state !== 'falling') return false;
      const isFront = p.fallDir === 'front';
      return layer === 'front' ? isFront : !isFront;
    });

    for (const prize of list) {
      const alpha = Math.max(0, 1 - prize.fallTime / 0.7);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(prize.fallX, prize.fallY);
      ctx.rotate(prize.fallRot);
      const w = prize.spec.width * prize.fallScale;
      const h = prize.spec.height * prize.fallScale;
      const lean = prize.fallDir === 'front' ? -0.65 : 0.65;
      this._drawPrizeArtwork(ctx, prize, w, h, lean);
      ctx.restore();
    }
  }

  _drawSinglePrize(ctx, prize, time) {
    const m = getPrizeMetrics(prize);
    const spawnEase = 1 - Math.pow(1 - prize.spawnProgress, 3);
    const spawnOffsetY = (1 - spawnEase) * -24;

    ctx.save();
    ctx.globalAlpha = spawnEase;

    // 1. 接地影（前後傾き thetaZ / 横傾き thetaX に合わせてズレる）
    const tiltAmount = Math.min(1, Math.abs(prize.thetaZ) * 1.4 + Math.abs(prize.thetaX) * 1.1);
    const shadowOffsetX = Math.sin(prize.thetaX) * m.width * 0.45;
    const shadowOffsetY = -prize.thetaZ * 9; // 後ろ傾きで奥へ、前傾きで手前へ影がズレる
    const shadowW = m.width * (0.58 + tiltAmount * 0.16);
    const shadowH = Math.max(3.8, m.width * 0.16 * (1 - tiltAmount * 0.35));
    ctx.fillStyle = `rgba(10, 4, 2, ${(0.48 - tiltAmount * 0.22).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      m.baseX + shadowOffsetX,
      m.baseY + shadowOffsetY + 1,
      shadowW,
      shadowH,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // 2. 景品本体
    ctx.save();
    ctx.translate(m.baseX, m.baseY + spawnOffsetY);
    ctx.rotate(prize.thetaX);

    // 符号付き傾き係数（正＝後ろ倒れ、負＝前倒れ）
    const tipRef = prize.thetaZ >= 0 ? prize.spec.tipAngleZ : prize.spec.tipAngleFrontZ || prize.spec.tipAngleZ;
    const leanFactor = Math.max(-1, Math.min(1, prize.thetaZ / Math.max(0.25, tipRef)));
    this._drawPrizeArtwork(ctx, prize, m.width, m.visualHeight, leanFactor);

    if (prize.hitFlash > 0.02) {
      ctx.fillStyle = `rgba(255, 248, 220, ${(prize.hitFlash * 0.55).toFixed(3)})`;
      ctx.fillRect(-m.width * 0.5, -m.visualHeight, m.width, m.visualHeight);
    }

    ctx.restore();

    // 3. グラグラ揺れ線エフェクト
    if (prize.wobbleEnergy > 0.22 && prize.state === 'standing') {
      this._drawWobbleLines(ctx, m, prize, time);
    }

    ctx.restore();
  }

  _drawPrizeArtwork(ctx, prize, w, h, leanFactor) {
    const pal = prize.spec.palette;
    const topScale = 1 - leanFactor * 0.15;
    const hw = w * 0.5;
    const thw = hw * topScale;
    const topFaceH = Math.max(1.5, 3.5 + leanFactor * 4.5);

    switch (prize.type) {
      case 'caramel':
        this._drawCaramelBox(ctx, pal, w, h, hw, thw, leanFactor, topFaceH);
        break;
      case 'menko':
        this._drawMenkoStack(ctx, pal, w, h, hw, thw);
        break;
      case 'ramune':
        this._drawRamuneBottle(ctx, pal, w, h, hw, thw);
        break;
      case 'marble_jar':
        this._drawMarbleJar(ctx, pal, w, h, hw, thw);
        break;
      case 'dagashi_bag':
        this._drawDagashiBag(ctx, pal, w, h, hw, thw);
        break;
      case 'minicar':
        this._drawMinicarBox(ctx, pal, w, h, hw, thw, leanFactor, topFaceH);
        break;
      case 'woodbox':
        this._drawWoodBox(ctx, pal, w, h, hw, thw, leanFactor, topFaceH);
        break;
      case 'tin_robot':
        this._drawTinRobot(ctx, pal, w, h, hw, thw);
        break;
      case 'plamo_box':
        this._drawPlamoBox(ctx, pal, w, h, hw, thw, leanFactor, topFaceH);
        break;
      case 'rc_car':
        this._drawRcCarBox(ctx, pal, w, h, hw, thw, leanFactor, topFaceH);
        break;
      case 'retro_console':
        this._drawRetroConsole(ctx, pal, w, h, hw, thw, leanFactor, topFaceH);
        break;
      case 'daruma':
        this._drawDaruma(ctx, pal, w, h, hw, thw);
        break;
      case 'maneki_neko':
      case 'gold_neko':
        this._drawManekiNeko(ctx, pal, w, h, hw, thw, prize.type === 'gold_neko');
        break;
      case 'karakuri_clock':
        this._drawKarakuriClock(ctx, pal, w, h, hw, thw, leanFactor, topFaceH);
        break;
      case 'silver_trophy':
        this._drawSilverTrophy(ctx, pal, w, h, hw, thw);
        break;
      case 'lacquer_chest':
        this._drawLacquerChest(ctx, pal, w, h, hw, thw, leanFactor, topFaceH);
        break;
      case 'crystal_vase':
        this._drawCrystalVase(ctx, pal, w, h, hw, thw);
        break;
      case 'gold_bar':
        this._drawGoldBar(ctx, pal, w, h, hw, thw, leanFactor, topFaceH);
        break;
      case 'jade_dragon':
        this._drawJadeDragon(ctx, pal, w, h, hw, thw);
        break;
      case 'royal_jewelbox':
        this._drawRoyalJewelBox(ctx, pal, w, h, hw, thw, leanFactor, topFaceH);
        break;
      case 'gold_shachi':
        this._drawGoldShachi(ctx, pal, w, h, hw, thw);
        break;
      case 'star_kaleido':
        this._drawStarKaleido(ctx, pal, w, h, hw, thw);
        break;
      case 'legend_mikoshi':
        this._drawLegendMikoshi(ctx, pal, w, h, hw, thw);
        break;
      default:
        this._drawCaramelBox(ctx, pal, w, h, hw, thw, leanFactor, topFaceH);
        break;
    }
  }

  _drawBoxTopFace(ctx, color, thw, h, topFaceH, leanFactor) {
    if (leanFactor <= -0.35) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-thw, -h);
    ctx.lineTo(thw, -h);
    ctx.lineTo(thw * 0.92, -h - topFaceH);
    ctx.lineTo(-thw * 0.92, -h - topFaceH);
    ctx.closePath();
    ctx.fill();
  }

  _drawCaramelBox(ctx, pal, w, h, hw, thw, leanFactor, topFaceH) {
    this._drawBoxTopFace(ctx, pal.highlight, thw, h, topFaceH, leanFactor);

    const grad = ctx.createLinearGradient(-hw, -h, hw, 0);
    grad.addColorStop(0, pal.highlight);
    grad.addColorStop(0.28, pal.main);
    grad.addColorStop(1, pal.shade);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-thw, -h);
    ctx.lineTo(thw, -h);
    ctx.lineTo(hw, 0);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.accent;
    ctx.fillRect(-hw * 0.94, -h * 0.72, w * 0.94, h * 0.16);
    ctx.fillStyle = pal.label;
    ctx.beginPath();
    ctx.arc(0, -h * 0.4, Math.min(hw * 0.54, h * 0.2), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.strokeStyle = '#6e430b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-thw, -h);
    ctx.lineTo(thw, -h);
    ctx.lineTo(hw, 0);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.stroke();
  }

  _drawMenkoStack(ctx, pal, w, h, hw, thw) {
    // 束ねた丸メンコ（厚みのある積層円盤＋輪ゴム）
    const r = Math.min(hw, h * 0.5);
    const cy = -r;
    // 束の奥行き感（後ろに少しズレた枚数）
    ctx.fillStyle = '#f2e4c4';
    ctx.beginPath();
    ctx.arc(0, cy - 3, r * 0.98, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#75472a';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 正面メンコ本体
    const grad = ctx.createRadialGradient(-r * 0.3, cy - r * 0.3, 2, 0, cy, r);
    grad.addColorStop(0, pal.highlight);
    grad.addColorStop(0.55, pal.main);
    grad.addColorStop(1, pal.shade);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // 内側の和風リングと絵柄
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, cy, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = pal.label;
    ctx.beginPath();
    ctx.arc(0, cy, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f4e8c';
    ctx.beginPath();
    ctx.moveTo(0, cy - r * 0.3);
    ctx.lineTo(r * 0.24, cy + r * 0.2);
    ctx.lineTo(-r * 0.24, cy + r * 0.2);
    ctx.closePath();
    ctx.fill();

    // 束ねる輪ゴム（十字）
    ctx.strokeStyle = '#e0aa53';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r, cy);
    ctx.lineTo(r, cy);
    ctx.moveTo(0, cy - r);
    ctx.lineTo(0, cy + r);
    ctx.stroke();

    ctx.strokeStyle = '#5e1a12';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  _drawRamuneBottle(ctx, pal, w, h, hw, thw) {
    const neckW = thw * 0.56;
    const waistW = hw * 0.74;

    const glassGrad = ctx.createLinearGradient(-hw, -h, hw, 0);
    glassGrad.addColorStop(0, 'rgba(215, 250, 255, 0.94)');
    glassGrad.addColorStop(0.35, 'rgba(116, 210, 236, 0.88)');
    glassGrad.addColorStop(0.85, 'rgba(54, 144, 182, 0.92)');
    glassGrad.addColorStop(1, 'rgba(180, 240, 252, 0.9)');

    ctx.fillStyle = glassGrad;
    ctx.beginPath();
    ctx.moveTo(-neckW, -h);
    ctx.lineTo(neckW, -h);
    ctx.lineTo(neckW * 1.05, -h * 0.84);
    ctx.quadraticCurveTo(waistW * 0.72, -h * 0.75, hw * 0.96, -h * 0.62);
    ctx.lineTo(hw, -2);
    ctx.quadraticCurveTo(hw, 0, hw - 2.5, 0);
    ctx.lineTo(-hw + 2.5, 0);
    ctx.quadraticCurveTo(-hw, 0, -hw, -2);
    ctx.lineTo(-hw * 0.96, -h * 0.62);
    ctx.quadraticCurveTo(-waistW * 0.72, -h * 0.75, -neckW * 1.05, -h * 0.84);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2d76c4';
    ctx.fillRect(-neckW * 1.12, -h - 1.5, neckW * 2.24, 4.5);

    ctx.fillStyle = '#e8fbff';
    ctx.beginPath();
    ctx.arc(0, -h * 0.78, Math.max(2.1, neckW * 0.54), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 120, 160, 0.7)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    ctx.fillStyle = pal.label;
    ctx.fillRect(-hw * 0.84, -h * 0.52, w * 0.84, h * 0.34);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-hw * 0.84, -h * 0.52, w * 0.84, 2.4);
    ctx.fillRect(-hw * 0.84, -h * 0.18 - 2.4, w * 0.84, 2.4);
    ctx.fillStyle = '#1b5f9e';
    ctx.beginPath();
    ctx.arc(0, -h * 0.35, Math.min(hw * 0.42, 3.8), 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.58, -h * 0.58);
    ctx.lineTo(-hw * 0.58, -h * 0.08);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(20, 74, 102, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-hw + 2.5, -1);
    ctx.lineTo(hw - 2.5, -1);
    ctx.stroke();
  }

  _drawMarbleJar(ctx, pal, w, h, hw, thw) {
    // ずんぐり広口ガラス瓶＋色とりどりのビー玉ぎっしり＋赤蓋
    const lidW = thw * 0.76;
    const glassGrad = ctx.createLinearGradient(-hw, -h, hw, 0);
    glassGrad.addColorStop(0, 'rgba(225, 255, 252, 0.92)');
    glassGrad.addColorStop(0.5, 'rgba(135, 224, 218, 0.78)');
    glassGrad.addColorStop(1, 'rgba(70, 155, 165, 0.88)');

    ctx.fillStyle = glassGrad;
    ctx.beginPath();
    ctx.moveTo(-lidW * 0.9, -h * 0.84);
    ctx.lineTo(lidW * 0.9, -h * 0.84);
    ctx.quadraticCurveTo(hw * 1.05, -h * 0.72, hw, -h * 0.44);
    ctx.lineTo(hw * 0.95, -2);
    ctx.quadraticCurveTo(hw * 0.95, 0, hw - 4, 0);
    ctx.lineTo(-hw + 4, 0);
    ctx.quadraticCurveTo(-hw * 0.95, 0, -hw * 0.95, -2);
    ctx.lineTo(-hw, -h * 0.44);
    ctx.quadraticCurveTo(-hw * 1.05, -h * 0.72, -lidW * 0.9, -h * 0.84);
    ctx.closePath();
    ctx.fill();

    // 中のビー玉たち
    const marbles = [
      { x: -hw * 0.42, y: -h * 0.2, c: '#ff5252' },
      { x: 0, y: -h * 0.18, c: '#38b6ff' },
      { x: hw * 0.42, y: -h * 0.22, c: '#ffd43b' },
      { x: -hw * 0.28, y: -h * 0.44, c: '#5be38c' },
      { x: hw * 0.24, y: -h * 0.46, c: '#ff7ae5' },
      { x: 0, y: -h * 0.62, c: '#48cae4' },
    ];
    const mr = Math.max(2.6, w * 0.16);
    marbles.forEach((mb) => {
      ctx.fillStyle = mb.c;
      ctx.beginPath();
      ctx.arc(mb.x, mb.y, mr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(mb.x - mr * 0.3, mb.y - mr * 0.3, mr * 0.32, 0, Math.PI * 2);
      ctx.fill();
    });

    // 赤いブリキの蓋
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-lidW, -h, lidW * 2, h * 0.18);
    ctx.strokeStyle = '#751812';
    ctx.lineWidth = 1;
    ctx.strokeRect(-lidW, -h, lidW * 2, h * 0.18);

    // ガラスハイライト
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.62, -h * 0.64);
    ctx.lineTo(-hw * 0.62, -h * 0.14);
    ctx.stroke();
  }

  _drawDagashiBag(ctx, pal, w, h, hw, thw) {
    // 結び口のある駄菓子詰め合わせ袋（ピンク水玉＋透明窓）
    const neckY = -h * 0.8;
    const bagGrad = ctx.createLinearGradient(-hw, -h, hw, 0);
    bagGrad.addColorStop(0, pal.highlight);
    bagGrad.addColorStop(0.4, pal.main);
    bagGrad.addColorStop(1, pal.shade);

    ctx.fillStyle = bagGrad;
    ctx.beginPath();
    // ギザギザ上部フリル
    ctx.moveTo(-thw * 0.72, -h);
    ctx.lineTo(-thw * 0.25, -h * 0.94);
    ctx.lineTo(0, -h);
    ctx.lineTo(thw * 0.25, -h * 0.94);
    ctx.lineTo(thw * 0.72, -h);
    ctx.lineTo(thw * 0.42, neckY);
    // 膨らんだ袋本体
    ctx.quadraticCurveTo(hw * 1.06, -h * 0.5, hw * 0.94, -2);
    ctx.quadraticCurveTo(hw * 0.85, 0, hw * 0.65, 0);
    ctx.lineTo(-hw * 0.65, 0);
    ctx.quadraticCurveTo(-hw * 0.85, 0, -hw * 0.94, -2);
    ctx.quadraticCurveTo(-hw * 1.06, -h * 0.5, -thw * 0.42, neckY);
    ctx.closePath();
    ctx.fill();

    // 金色リボンタイ
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-thw * 0.48, neckY - 2, thw * 0.96, 4.5);

    // 透明窓＆中のカラフルお菓子
    ctx.fillStyle = 'rgba(255, 250, 238, 0.86)';
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.42, hw * 0.64, h * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-hw * 0.36, -h * 0.52, hw * 0.34, h * 0.16);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(hw * 0.04, -h * 0.44, hw * 0.32, h * 0.14);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(-hw * 0.1, -h * 0.3, Math.max(2.5, hw * 0.18), 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#87223d';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  _drawMinicarBox(ctx, pal, w, h, hw, thw, leanFactor, topFaceH) {
    this._drawBoxTopFace(ctx, pal.highlight, thw, h, topFaceH, leanFactor);

    const grad = ctx.createLinearGradient(-hw, -h, hw, 0);
    grad.addColorStop(0, pal.highlight);
    grad.addColorStop(0.35, pal.main);
    grad.addColorStop(1, pal.shade);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-thw, -h);
    ctx.lineTo(thw, -h);
    ctx.lineTo(hw, 0);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.fill();

    // 透明ディスプレイ窓
    const winW = w * 0.78;
    const winH = h * 0.52;
    ctx.fillStyle = '#d9eeff';
    ctx.fillRect(-winW * 0.5, -h * 0.74, winW, winH);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-winW * 0.5, -h * 0.74, winW, winH);

    // 窓の中の赤いスポーツカーシルエット
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.moveTo(-winW * 0.38, -h * 0.34);
    ctx.lineTo(-winW * 0.24, -h * 0.56);
    ctx.lineTo(winW * 0.18, -h * 0.56);
    ctx.lineTo(winW * 0.38, -h * 0.38);
    ctx.lineTo(winW * 0.38, -h * 0.28);
    ctx.lineTo(-winW * 0.38, -h * 0.28);
    ctx.closePath();
    ctx.fill();

    // タイヤ2個
    ctx.fillStyle = '#1f1f24';
    ctx.beginPath();
    ctx.arc(-winW * 0.22, -h * 0.28, Math.max(2.4, h * 0.09), 0, Math.PI * 2);
    ctx.arc(winW * 0.22, -h * 0.28, Math.max(2.4, h * 0.09), 0, Math.PI * 2);
    ctx.fill();

    // 外枠
    ctx.strokeStyle = '#10294d';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-thw, -h);
    ctx.lineTo(thw, -h);
    ctx.lineTo(hw, 0);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.stroke();
  }

  _drawWoodBox(ctx, pal, w, h, hw, thw, leanFactor, topFaceH) {
    this._drawBoxTopFace(ctx, pal.highlight, thw, h, topFaceH, leanFactor);

    const woodGrad = ctx.createLinearGradient(-hw, -h, hw, 0);
    woodGrad.addColorStop(0, pal.highlight);
    woodGrad.addColorStop(0.45, pal.main);
    woodGrad.addColorStop(1, pal.shade);
    ctx.fillStyle = woodGrad;
    ctx.beginPath();
    ctx.moveTo(-thw, -h);
    ctx.lineTo(thw, -h);
    ctx.lineTo(hw, 0);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.fill();

    // 板の合わせ目・木目
    ctx.strokeStyle = 'rgba(65, 34, 14, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.96, -h * 0.34);
    ctx.lineTo(hw * 0.96, -h * 0.34);
    ctx.moveTo(-hw * 0.96, -h * 0.68);
    ctx.lineTo(hw * 0.96, -h * 0.68);
    ctx.stroke();

    // 赤い真田紐＆結び目
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-3.2, -h, 6.4, h);
    ctx.fillRect(-hw * 0.96, -h * 0.54, w * 0.96, 5);
    ctx.fillStyle = '#d9483b';
    ctx.beginPath();
    ctx.arc(0, -h * 0.51, 4.4, 0, Math.PI * 2);
    ctx.fill();

    // 四隅の金属補強パーツ
    ctx.fillStyle = '#3b2c25';
    const cs = 5.5;
    ctx.fillRect(-thw, -h, cs, cs);
    ctx.fillRect(thw - cs, -h, cs, cs);
    ctx.fillRect(-hw, -cs, cs, cs);
    ctx.fillRect(hw - cs, -cs, cs, cs);

    ctx.strokeStyle = '#472814';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-thw, -h);
    ctx.lineTo(thw, -h);
    ctx.lineTo(hw, 0);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.stroke();
  }

  _drawTinRobot(ctx, pal, w, h, hw, thw) {
    // 昭和レトロなブリキロボット（明確に人型シルエット！）
    const metalGrad = ctx.createLinearGradient(-hw, -h, hw, 0);
    metalGrad.addColorStop(0, pal.highlight);
    metalGrad.addColorStop(0.45, pal.main);
    metalGrad.addColorStop(1, pal.shade);

    // アンテナ
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.9);
    ctx.lineTo(0, -h);
    ctx.stroke();
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(0, -h, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // 頭部
    const headW = thw * 1.04;
    const headH = h * 0.22;
    ctx.fillStyle = metalGrad;
    ctx.fillRect(-headW * 0.5, -h * 0.9, headW, headH);
    ctx.strokeStyle = '#364352';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(-headW * 0.5, -h * 0.9, headW, headH);

    // 光る黄色い目
    ctx.fillStyle = pal.label;
    ctx.beginPath();
    ctx.arc(-headW * 0.22, -h * 0.79, 2.2, 0, Math.PI * 2);
    ctx.arc(headW * 0.22, -h * 0.79, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // 胴体
    const bodyW = hw * 1.32;
    const bodyH = h * 0.38;
    ctx.fillStyle = metalGrad;
    ctx.fillRect(-bodyW * 0.5, -h * 0.66, bodyW, bodyH);
    ctx.strokeRect(-bodyW * 0.5, -h * 0.66, bodyW, bodyH);

    // 胸の赤パネル＋計器
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-bodyW * 0.36, -h * 0.59, bodyW * 0.72, bodyH * 0.54);
    ctx.fillStyle = pal.label;
    ctx.fillRect(-bodyW * 0.24, -h * 0.53, bodyW * 0.18, bodyH * 0.22);
    ctx.fillStyle = '#4ad4ff';
    ctx.fillRect(bodyW * 0.06, -h * 0.53, bodyW * 0.18, bodyH * 0.22);

    // 両腕
    ctx.fillStyle = pal.shade;
    ctx.fillRect(-hw, -h * 0.64, hw - bodyW * 0.5, h * 0.32);
    ctx.fillRect(bodyW * 0.5, -h * 0.64, hw - bodyW * 0.5, h * 0.32);

    // 両脚
    const legW = bodyW * 0.36;
    ctx.fillStyle = metalGrad;
    ctx.fillRect(-bodyW * 0.44, -h * 0.28, legW, h * 0.28);
    ctx.fillRect(bodyW * 0.44 - legW, -h * 0.28, legW, h * 0.28);
    ctx.strokeRect(-bodyW * 0.44, -h * 0.28, legW, h * 0.28);
    ctx.strokeRect(bodyW * 0.44 - legW, -h * 0.28, legW, h * 0.28);
    // 赤い靴
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-bodyW * 0.48, -h * 0.07, legW * 1.15, h * 0.07);
    ctx.fillRect(bodyW * 0.48 - legW * 1.15, -h * 0.07, legW * 1.15, h * 0.07);
  }

  _drawPlamoBox(ctx, pal, w, h, hw, thw, leanFactor, topFaceH) {
    this._drawBoxTopFace(ctx, pal.highlight, thw, h, topFaceH, leanFactor);

    // 宇宙・青空グラデーションのパッケージ面
    const boxGrad = ctx.createLinearGradient(-hw, -h, hw, 0);
    boxGrad.addColorStop(0, '#5a8be0');
    boxGrad.addColorStop(0.55, pal.main);
    boxGrad.addColorStop(1, pal.shade);
    ctx.fillStyle = boxGrad;
    ctx.beginPath();
    ctx.moveTo(-thw, -h);
    ctx.lineTo(thw, -h);
    ctx.lineTo(hw, 0);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.fill();

    // メカ翼シルエット風ボックスアート
    ctx.fillStyle = '#fff4d6';
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.82);
    ctx.lineTo(hw * 0.65, -h * 0.42);
    ctx.lineTo(hw * 0.18, -h * 0.34);
    ctx.lineTo(0, -h * 0.18);
    ctx.lineTo(-hw * 0.18, -h * 0.34);
    ctx.lineTo(-hw * 0.65, -h * 0.42);
    ctx.closePath();
    ctx.fill();

    // 赤コックピット＆黄色ロゴ帯
    ctx.fillStyle = '#e83e2e';
    ctx.beginPath();
    ctx.arc(0, -h * 0.54, Math.max(2.5, hw * 0.14), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-hw * 0.94, -h * 0.18, w * 0.94, h * 0.14);

    // 枠線
    ctx.strokeStyle = '#121d40';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-thw, -h);
    ctx.lineTo(thw, -h);
    ctx.lineTo(hw, 0);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.stroke();
  }

  _drawRcCarBox(ctx, pal, w, h, hw, thw, leanFactor, topFaceH) {
    // 漆黒×金の「特賞ラジコンカー」豪華大箱
    this._drawBoxTopFace(ctx, '#ffd866', thw, h, topFaceH, leanFactor);

    const grad = ctx.createLinearGradient(-hw, -h, hw, 0);
    grad.addColorStop(0, pal.highlight);
    grad.addColorStop(0.4, pal.main);
    grad.addColorStop(1, pal.shade);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-thw, -h);
    ctx.lineTo(thw, -h);
    ctx.lineTo(hw, 0);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.fill();

    // 金の豪華フレーム
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.0;
    ctx.strokeRect(-hw * 0.86, -h * 0.88, w * 0.86, h * 0.78);

    // 上部の金色「特賞」リボン帯
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-thw * 0.95, -h * 0.92, thw * 1.9, h * 0.22);
    ctx.fillStyle = '#75110a';
    ctx.font = `900 ${Math.max(7, Math.round(h * 0.17))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('特賞', 0, -h * 0.81);

    // 赤いラジコンバギーのシルエット＋大径タイヤ
    ctx.fillStyle = pal.label;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.58, -h * 0.34);
    ctx.lineTo(-hw * 0.28, -h * 0.58);
    ctx.lineTo(hw * 0.22, -h * 0.58);
    ctx.lineTo(hw * 0.56, -h * 0.38);
    ctx.lineTo(hw * 0.56, -h * 0.24);
    ctx.lineTo(-hw * 0.58, -h * 0.24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffd866';
    ctx.beginPath();
    ctx.arc(-hw * 0.36, -h * 0.24, Math.max(3.5, h * 0.12), 0, Math.PI * 2);
    ctx.arc(hw * 0.36, -h * 0.24, Math.max(3.5, h * 0.12), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b1620';
    ctx.beginPath();
    ctx.arc(-hw * 0.36, -h * 0.24, Math.max(2.0, h * 0.06), 0, Math.PI * 2);
    ctx.arc(hw * 0.36, -h * 0.24, Math.max(2.0, h * 0.06), 0, Math.PI * 2);
    ctx.fill();

    // 外枠
    ctx.strokeStyle = '#ffcb3b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-thw, -h);
    ctx.lineTo(thw, -h);
    ctx.lineTo(hw, 0);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.stroke();
  }

  _drawRetroConsole(ctx, pal, w, h, hw, thw, leanFactor, topFaceH) {
    this._drawBoxTopFace(ctx, pal.highlight, thw, h, topFaceH, leanFactor);
    const g = ctx.createLinearGradient(-hw, -h, hw, 0);
    g.addColorStop(0, pal.highlight);
    g.addColorStop(0.5, pal.main);
    g.addColorStop(1, pal.shade);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-thw, -h);
    ctx.lineTo(thw, -h);
    ctx.lineTo(hw, 0);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.fill();

    // 臙脂色のバンド＋金プレート（ファミコン風）
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-hw * 0.92, -h * 0.78, w * 0.92, h * 0.24);
    ctx.fillStyle = pal.label;
    ctx.fillRect(-hw * 0.56, -h * 0.72, w * 0.56, h * 0.12);
    // 十字キー＆ABボタン風シルエット
    ctx.fillStyle = '#261e24';
    ctx.fillRect(-hw * 0.62, -h * 0.34, w * 0.22, h * 0.08);
    ctx.fillRect(-hw * 0.54, -h * 0.42, w * 0.06, h * 0.24);
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(hw * 0.22, -h * 0.3, Math.max(2.4, h * 0.07), 0, Math.PI * 2);
    ctx.arc(hw * 0.48, -h * 0.3, Math.max(2.4, h * 0.07), 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#6e1620';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-hw * 0.96, -h, w * 0.96, h);
  }

  _drawDaruma(ctx, pal, w, h, hw, thw) {
    const rx = hw * 0.96;
    const ry = h * 0.5;
    const cy = -ry;
    const grad = ctx.createRadialGradient(-rx * 0.3, cy - ry * 0.25, 2, 0, cy, Math.max(rx, ry));
    grad.addColorStop(0, pal.highlight);
    grad.addColorStop(0.45, pal.main);
    grad.addColorStop(1, pal.shade);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // 肌色の顔窓
    ctx.fillStyle = pal.label;
    ctx.beginPath();
    ctx.ellipse(0, cy - ry * 0.18, rx * 0.64, ry * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    // 鶴眉＆黒目＆ひげ
    ctx.fillStyle = '#1f1614';
    ctx.fillRect(-rx * 0.42, cy - ry * 0.32, rx * 0.3, ry * 0.08);
    ctx.fillRect(rx * 0.12, cy - ry * 0.32, rx * 0.3, ry * 0.08);
    ctx.beginPath();
    ctx.arc(-rx * 0.24, cy - ry * 0.16, Math.max(2.2, rx * 0.11), 0, Math.PI * 2);
    ctx.arc(rx * 0.24, cy - ry * 0.16, Math.max(2.2, rx * 0.11), 0, Math.PI * 2);
    ctx.fill();
    // 腹の金模様
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, cy + ry * 0.36, rx * 0.42, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.fillStyle = pal.accent;
    ctx.font = `900 ${Math.max(8, Math.round(h * 0.24))}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('福', 0, cy + ry * 0.42);
  }

  _drawManekiNeko(ctx, pal, w, h, hw, thw, isGold = false) {
    ctx.save();
    if (isGold) {
      ctx.shadowColor = '#ffd84d';
      ctx.shadowBlur = 8;
    }
    const g = ctx.createLinearGradient(-hw, -h, hw, 0);
    g.addColorStop(0, pal.highlight);
    g.addColorStop(0.5, pal.main);
    g.addColorStop(1, pal.shade);

    // 胴体
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.34, hw * 0.86, h * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    // 挙げた右手（招き手）
    ctx.beginPath();
    ctx.ellipse(-hw * 0.66, -h * 0.62, hw * 0.24, h * 0.2, -0.25, 0, Math.PI * 2);
    ctx.fill();
    // 頭＋三角耳
    ctx.beginPath();
    ctx.arc(0, -h * 0.72, hw * 0.64, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-hw * 0.56, -h * 0.84);
    ctx.lineTo(-hw * 0.36, -h);
    ctx.lineTo(-hw * 0.12, -h * 0.88);
    ctx.moveTo(hw * 0.56, -h * 0.84);
    ctx.lineTo(hw * 0.36, -h);
    ctx.lineTo(hw * 0.12, -h * 0.88);
    ctx.fill();

    // 赤い首輪＋金鈴＋小判
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-hw * 0.52, -h * 0.54, w * 0.52, h * 0.08);
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.arc(0, -h * 0.49, Math.max(2.6, hw * 0.14), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isGold ? '#fff8cc' : pal.label;
    ctx.beginPath();
    ctx.ellipse(hw * 0.12, -h * 0.24, hw * 0.3, h * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9e6b08';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 目・鼻
    ctx.fillStyle = '#1f1614';
    ctx.beginPath();
    ctx.arc(-hw * 0.22, -h * 0.73, 1.8, 0, Math.PI * 2);
    ctx.arc(hw * 0.22, -h * 0.73, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawKarakuriClock(ctx, pal, w, h, hw, thw, leanFactor, topFaceH) {
    this._drawBoxTopFace(ctx, pal.highlight, thw * 0.9, h, topFaceH, leanFactor);
    const g = ctx.createLinearGradient(-hw, -h, hw, 0);
    g.addColorStop(0, pal.highlight);
    g.addColorStop(0.5, pal.main);
    g.addColorStop(1, pal.shade);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-thw * 0.92, -h * 0.86);
    ctx.quadraticCurveTo(0, -h * 1.06, thw * 0.92, -h * 0.86);
    ctx.lineTo(hw, 0);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.fill();

    // 文字盤＋針
    const r = Math.min(hw * 0.62, h * 0.22);
    const cy = -h * 0.64;
    ctx.fillStyle = pal.label;
    ctx.beginPath();
    ctx.arc(0, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = '#24140e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(0, cy - r * 0.68);
    ctx.moveTo(0, cy);
    ctx.lineTo(r * 0.52, cy + r * 0.15);
    ctx.stroke();

    // 振り子窓
    ctx.fillStyle = '#1f0f08';
    ctx.fillRect(-hw * 0.36, -h * 0.36, w * 0.36, h * 0.28);
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(0, -h * 0.16, hw * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawSilverTrophy(ctx, pal, w, h, hw, thw) {
    const g = ctx.createLinearGradient(-hw, -h, hw, 0);
    g.addColorStop(0, pal.highlight);
    g.addColorStop(0.45, pal.main);
    g.addColorStop(1, pal.shade);

    // 台座
    ctx.fillStyle = pal.label;
    ctx.fillRect(-hw * 0.68, -h * 0.18, w * 0.68, h * 0.18);
    // 支柱
    ctx.fillStyle = g;
    ctx.fillRect(-hw * 0.18, -h * 0.46, w * 0.18, h * 0.28);
    // 聖杯カップ
    ctx.beginPath();
    ctx.moveTo(-thw * 0.85, -h);
    ctx.lineTo(thw * 0.85, -h);
    ctx.quadraticCurveTo(hw * 0.72, -h * 0.45, 0, -h * 0.44);
    ctx.quadraticCurveTo(-hw * 0.72, -h * 0.45, -thw * 0.85, -h);
    ctx.closePath();
    ctx.fill();

    // 両耳ハンドル
    ctx.strokeStyle = pal.highlight;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(-hw * 0.72, -h * 0.76, hw * 0.26, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hw * 0.72, -h * 0.76, hw * 0.26, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();

    // 青い星エンブレム
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(0, -h * 0.72, hw * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawLacquerChest(ctx, pal, w, h, hw, thw, leanFactor, topFaceH) {
    this._drawBoxTopFace(ctx, pal.highlight, thw, h, topFaceH, leanFactor);
    const g = ctx.createLinearGradient(-hw, -h, hw, 0);
    g.addColorStop(0, pal.highlight);
    g.addColorStop(0.4, pal.main);
    g.addColorStop(1, pal.shade);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-thw, -h);
    ctx.lineTo(thw, -h);
    ctx.lineTo(hw, 0);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.fill();

    // 金の帯金具と錠前
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-hw * 0.96, -h * 0.64, w * 0.96, h * 0.1);
    ctx.fillRect(-hw * 0.94, -h, w * 0.14, h);
    ctx.fillRect(hw * 0.8, -h, w * 0.14, h);
    ctx.fillRect(-hw * 0.2, -h * 0.7, w * 0.2, h * 0.26);
    ctx.fillStyle = pal.label;
    ctx.beginPath();
    ctx.arc(0, -h * 0.58, Math.max(2.4, h * 0.06), 0, Math.PI * 2);
    ctx.fill();
  }

  _drawCrystalVase(ctx, pal, w, h, hw, thw) {
    ctx.save();
    ctx.shadowColor = pal.main;
    ctx.shadowBlur = 9;
    const g = ctx.createLinearGradient(-hw, -h, hw, 0);
    g.addColorStop(0, pal.highlight);
    g.addColorStop(0.35, pal.main);
    g.addColorStop(0.7, pal.accent);
    g.addColorStop(1, pal.shade);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-thw * 0.65, -h);
    ctx.lineTo(thw * 0.65, -h);
    ctx.lineTo(thw * 0.42, -h * 0.72);
    ctx.quadraticCurveTo(hw * 1.05, -h * 0.42, hw * 0.64, 0);
    ctx.lineTo(-hw * 0.64, 0);
    ctx.quadraticCurveTo(-hw * 1.05, -h * 0.42, -thw * 0.42, -h * 0.72);
    ctx.closePath();
    ctx.fill();

    // ダイヤカット光沢線
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.35, -h * 0.58);
    ctx.lineTo(0, -h * 0.35);
    ctx.lineTo(hw * 0.35, -h * 0.58);
    ctx.lineTo(0, -h * 0.14);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  _drawGoldBar(ctx, pal, w, h, hw, thw, leanFactor, topFaceH) {
    ctx.save();
    ctx.shadowColor = '#ffd84d';
    ctx.shadowBlur = 9;
    // 2段積みの純金延べ棒ピラミッド！
    const drawIngot = (cx, by, iw, ih) => {
      const g = ctx.createLinearGradient(cx - iw * 0.5, by - ih, cx + iw * 0.5, by);
      g.addColorStop(0, pal.highlight);
      g.addColorStop(0.45, pal.main);
      g.addColorStop(1, pal.shade);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - iw * 0.36, by - ih);
      ctx.lineTo(cx + iw * 0.36, by - ih);
      ctx.lineTo(cx + iw * 0.5, by);
      ctx.lineTo(cx - iw * 0.5, by);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fff5b8';
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    const ih = h * 0.52;
    drawIngot(-hw * 0.48, 0, w * 0.5, ih);
    drawIngot(hw * 0.48, 0, w * 0.5, ih);
    drawIngot(0, -ih * 0.88, w * 0.54, ih);
    ctx.restore();
  }

  _drawJadeDragon(ctx, pal, w, h, hw, thw) {
    ctx.save();
    ctx.shadowColor = '#4cffb0';
    ctx.shadowBlur = 9;
    // 木製台座
    ctx.fillStyle = '#3b1e10';
    ctx.fillRect(-hw * 0.72, -h * 0.14, w * 0.72, h * 0.14);
    // S字にうねる翡翠の龍
    ctx.strokeStyle = pal.main;
    ctx.lineWidth = Math.max(6, hw * 0.46);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.36, -h * 0.18);
    ctx.bezierCurveTo(hw * 0.7, -h * 0.3, -hw * 0.7, -h * 0.62, hw * 0.2, -h * 0.88);
    ctx.stroke();
    // ハイライト背びれ
    ctx.strokeStyle = pal.highlight;
    ctx.lineWidth = 2;
    ctx.stroke();
    // 龍が抱く金の宝玉
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(-hw * 0.12, -h * 0.76, Math.max(4, hw * 0.24), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawRoyalJewelBox(ctx, pal, w, h, hw, thw, leanFactor, topFaceH) {
    this._drawBoxTopFace(ctx, pal.accent, thw, h, topFaceH, leanFactor);
    const g = ctx.createLinearGradient(-hw, -h, hw, 0);
    g.addColorStop(0, pal.highlight);
    g.addColorStop(0.45, pal.main);
    g.addColorStop(1, pal.shade);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-thw, -h);
    ctx.lineTo(thw, -h);
    ctx.lineTo(hw, 0);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.fill();

    // 溢れる宝石（ダイヤ・ルビー・サファイア）
    const gems = [
      { x: -hw * 0.42, y: -h * 0.82, col: '#66e6ff' },
      { x: 0, y: -h * 0.88, col: '#ffffff' },
      { x: hw * 0.42, y: -h * 0.82, col: '#ff52ba' },
      { x: -hw * 0.22, y: -h * 0.72, col: '#ffe066' },
      { x: hw * 0.22, y: -h * 0.72, col: '#7dffb3' },
    ];
    gems.forEach((gm) => {
      ctx.fillStyle = gm.col;
      ctx.beginPath();
      ctx.arc(gm.x, gm.y, Math.max(3, hw * 0.14), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(-hw * 0.94, -h * 0.62, w * 0.94, h * 0.62);
  }

  _drawGoldShachi(ctx, pal, w, h, hw, thw) {
    ctx.save();
    ctx.shadowColor = '#ffd84d';
    ctx.shadowBlur = 11;
    // 瓦台座
    ctx.fillStyle = '#2d3540';
    ctx.fillRect(-hw * 0.75, -h * 0.14, w * 0.75, h * 0.14);
    // 反り返る金の鯱鉾シルエット
    const g = ctx.createLinearGradient(-hw, -h, hw, 0);
    g.addColorStop(0, pal.highlight);
    g.addColorStop(0.5, pal.main);
    g.addColorStop(1, pal.shade);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.56, -h * 0.14);
    ctx.quadraticCurveTo(-hw * 0.62, -h * 0.65, hw * 0.15, -h * 0.96);
    ctx.lineTo(hw * 0.58, -h * 0.82);
    ctx.quadraticCurveTo(hw * 0.08, -h * 0.58, hw * 0.54, -h * 0.14);
    ctx.closePath();
    ctx.fill();
    // 尾びれ＆赤い目
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(-hw * 0.24, -h * 0.28, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawStarKaleido(ctx, pal, w, h, hw, thw) {
    ctx.save();
    ctx.shadowColor = '#b27aff';
    ctx.shadowBlur = 12;
    const g = ctx.createLinearGradient(-hw, -h, hw, 0);
    g.addColorStop(0, pal.highlight);
    g.addColorStop(0.4, pal.main);
    g.addColorStop(1, pal.shade);
    ctx.fillStyle = g;
    ctx.fillRect(-hw * 0.58, -h * 0.94, w * 0.58, h * 0.94);

    // 金リング装飾
    ctx.fillStyle = pal.label;
    ctx.fillRect(-hw * 0.66, -h * 0.96, w * 0.66, h * 0.1);
    ctx.fillRect(-hw * 0.66, -h * 0.12, w * 0.66, h * 0.12);

    // 星屑ウィンドウ
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(0, -h * 0.52, hw * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -h * 0.52, hw * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawLegendMikoshi(ctx, pal, w, h, hw, thw) {
    ctx.save();
    ctx.shadowColor = '#ffd84d';
    ctx.shadowBlur = 13;
    // 担ぎ棒
    ctx.fillStyle = pal.main;
    ctx.fillRect(-hw * 1.05, -h * 0.14, w * 1.05, h * 0.1);
    // 漆黒の御社本体
    ctx.fillStyle = pal.main;
    ctx.fillRect(-hw * 0.58, -h * 0.58, w * 0.58, h * 0.44);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(-hw * 0.58, -h * 0.58, w * 0.58, h * 0.44);
    // 赤い鳥居飾り
    ctx.fillStyle = pal.label;
    ctx.fillRect(-hw * 0.24, -h * 0.48, w * 0.24, h * 0.28);

    // 反り返る豪華屋根
    ctx.fillStyle = pal.main;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.92, -h * 0.58);
    ctx.quadraticCurveTo(0, -h * 0.92, hw * 0.92, -h * 0.58);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 頂上の純金鳳凰
    ctx.fillStyle = pal.highlight;
    ctx.beginPath();
    ctx.moveTo(0, -h * 1.02);
    ctx.lineTo(hw * 0.34, -h * 0.84);
    ctx.lineTo(0, -h * 0.78);
    ctx.lineTo(-hw * 0.34, -h * 0.84);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawWobbleLines(ctx, m, prize, time) {
    const pulse = 0.55 + Math.sin(time * 24 + prize.uid) * 0.35;
    const alpha = Math.min(0.9, prize.wobbleEnergy * 0.85 * pulse);
    const cy = m.topY + m.visualHeight * 0.28;
    const offset = m.width * 0.66 + 3.5;

    ctx.save();
    ctx.strokeStyle = `rgba(255, 232, 165, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';

    [-1, 1].forEach((side) => {
      const cx = m.topX + side * offset;
      ctx.beginPath();
      ctx.arc(
        cx,
        cy,
        5.5,
        side < 0 ? Math.PI * 0.72 : -Math.PI * 0.28,
        side < 0 ? Math.PI * 1.28 : Math.PI * 0.28
      );
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(
        cx + side * 3.8,
        cy,
        8.2,
        side < 0 ? Math.PI * 0.78 : -Math.PI * 0.22,
        side < 0 ? Math.PI * 1.22 : Math.PI * 0.22
      );
      ctx.stroke();
    });
    ctx.restore();
  }

  _drawStallFrame(ctx, W, H) {
    const pillarW = 18;
    const leftGrad = ctx.createLinearGradient(0, 0, pillarW, 0);
    leftGrad.addColorStop(0, '#29150d');
    leftGrad.addColorStop(0.65, '#4f2c1b');
    leftGrad.addColorStop(1, '#26130b');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, -40, pillarW, H + 80);

    const rightGrad = ctx.createLinearGradient(W - pillarW, 0, W, 0);
    rightGrad.addColorStop(0, '#26130b');
    rightGrad.addColorStop(0.35, '#4f2c1b');
    rightGrad.addColorStop(1, '#29150d');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(W - pillarW, -40, pillarW, H + 80);

    const counterY = H - 30;
    const counterGrad = ctx.createLinearGradient(0, counterY, 0, H);
    counterGrad.addColorStop(0, '#5c341f');
    counterGrad.addColorStop(0.25, '#3b2013');
    counterGrad.addColorStop(1, '#1e0f09');
    ctx.fillStyle = counterGrad;
    ctx.fillRect(0, counterY, W, 50);

    ctx.strokeStyle = 'rgba(255, 210, 150, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, counterY + 0.5);
    ctx.lineTo(W, counterY + 0.5);
    ctx.stroke();
  }

  _drawBullet(ctx, bullet) {
    drawWeaponProjectile(ctx, bullet);
  }

  _drawRings(ctx, rings) {
    for (const r of rings) {
      const progress = 1 - r.life / r.maxLife;
      const radius = r.startRadius + (r.endRadius - r.startRadius) * (1 - Math.pow(1 - progress, 2.5));
      const alpha = Math.max(0, (1 - progress) * 0.85);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1, r.lineWidth * (1 - progress * 0.7));
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawParticles(ctx, particles) {
    for (const p of particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025);
        ctx.stroke();
      } else if (p.kind === 'shell') {
        // エアライフル〜レールガンの排出空薬莢
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.fillStyle = p.color || '#f2c14e';
        ctx.fillRect(-4.2, -1.7, 8.4, 3.4);
        ctx.fillStyle = '#fff3b8';
        ctx.fillRect(-3.6, -1.3, 6.2, 1.1);
        ctx.strokeStyle = '#6e4a12';
        ctx.lineWidth = 0.7;
        ctx.strokeRect(-4.2, -1.7, 8.4, 3.4);
      } else if (p.kind === 'shard') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        const s = p.size;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.4);
        ctx.lineTo(s * 0.95, s * 0.9);
        ctx.lineTo(-s * 0.85, s * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      } else if (p.kind === 'confetti') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        const flip = Math.cos((p.flipPhase || 0) + p.life * 14);
        ctx.scale(1, Math.max(0.25, Math.abs(flip)));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      } else if (p.kind === 'star') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        const s = p.size * (0.7 + alpha * 0.5);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.9);
        ctx.lineTo(s * 0.42, -s * 0.42);
        ctx.lineTo(s * 1.9, 0);
        ctx.lineTo(s * 0.42, s * 0.42);
        ctx.lineTo(0, s * 1.9);
        ctx.lineTo(-s * 0.42, s * 0.42);
        ctx.lineTo(-s * 1.9, 0);
        ctx.lineTo(-s * 0.42, -s * 0.42);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'smoke') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - alpha * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawPopups(ctx, popups) {
    for (const pop of popups) {
      const t = 1 - pop.life / pop.maxLife;
      const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.7);
      // 出現直後にポンッと大きく弾むイージング
      const bounce = t < 0.2 ? 0.72 + (t / 0.2) * 0.45 : 1.17 - Math.min(0.17, (t - 0.2) * 0.45);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(pop.x, pop.y);
      ctx.scale(bounce, bounce);
      ctx.font = `900 ${pop.size}px -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (pop.glow) {
        ctx.shadowColor = pop.glow;
        ctx.shadowBlur = 12;
      }
      ctx.lineWidth = pop.size >= 18 ? 4.5 : 3.5;
      ctx.strokeStyle = 'rgba(20, 8, 12, 0.92)';
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }
  }

  /**
   * 極小・精密な照準マーク（上下1/5のハイ／ロー判定に色反応）
   */
  _drawReticle(ctx, state) {
    const {
      reticleX: rx,
      reticleY: ry,
      isHoldingBreath,
      isHighHover,
      isLowHover,
      mode,
      isDirectAiming,
    } = state;

    if (mode === 'B' && isDirectAiming) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 224, 160, 0.28)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(state.directFingerStageX, state.directFingerStageY);
      ctx.lineTo(rx, ry);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255, 224, 160, 0.18)';
      ctx.beginPath();
      ctx.arc(state.directFingerStageX, state.directFingerStageY, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const dimAlpha = mode === 'B' && !isDirectAiming ? 0.3 : 0.95;
    const isSpot = isHighHover || isLowHover;
    const radius = isHoldingBreath ? 7.2 : 9.5;
    const mainColor = isHighHover
      ? '#ffe066'
      : isLowHover
        ? '#ff8c52'
        : isHoldingBreath
          ? '#ffd88a'
          : '#fff5e4';

    ctx.save();
    ctx.globalAlpha = dimAlpha;
    ctx.translate(rx, ry);

    // 暗い縁取りリング
    ctx.strokeStyle = 'rgba(15, 6, 10, 0.72)';
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    // 極細メインリング
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = isSpot ? 1.4 : 1.05;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    // 小さなクロスヘア4本
    const gap = 2.6;
    const len = radius + 3.2;
    ctx.strokeStyle = 'rgba(15, 6, 10, 0.7)';
    ctx.lineWidth = 2.1;
    [
      [0, -len, 0, -gap],
      [0, gap, 0, len],
      [-len, 0, -gap, 0],
      [gap, 0, len, 0],
    ].forEach(([x1, y1, x2, y2]) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    });

    ctx.strokeStyle = mainColor;
    ctx.lineWidth = 1.05;
    [
      [0, -len, 0, -gap],
      [0, gap, 0, len],
      [-len, 0, -gap, 0],
      [gap, 0, len, 0],
    ].forEach(([x1, y1, x2, y2]) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    });

    // 極小センタードット
    ctx.fillStyle = isHighHover ? '#ffdd33' : isLowHover ? '#ff6a2b' : '#ff4733';
    ctx.beginPath();
    ctx.arc(0, 0, isSpot ? 1.7 : 1.25, 0, Math.PI * 2);
    ctx.fill();

    // 弓・異次元系の引き絞り／収束チャージ弧（視界を邪魔しない極細リング）
    if (state.drawCharge > 0.05 && state.weapon && state.weapon.drawPowerBonus > 0) {
      const charge = Math.min(1, state.drawCharge);
      ctx.strokeStyle = charge >= 0.95 ? '#ffe066' : state.weapon.colors.accent;
      ctx.lineWidth = charge >= 0.95 ? 2.0 : 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, radius + 3.2, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * charge);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawCorkGun(ctx, state) {
    drawFirstPersonWeapon(ctx, state);
  }
}
