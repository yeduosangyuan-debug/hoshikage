import { STAGE_CONFIG } from '../config/prizes.js';
import { getPrizeMetrics } from './physics.js';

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
    // 後ろ傾き（正）で上部が少し細く奥まり、手前傾き（負）で上部が少し大きく迫る2.5Dパース
    const topScale = 1 - leanFactor * 0.15;
    const hw = w * 0.5;
    const thw = hw * topScale;
    const topFaceH = Math.max(1.5, 3.5 + leanFactor * 4.5);

    if (prize.type === 'caramel') {
      // === キャラメルの紙箱 ===
      if (leanFactor > -0.35) {
        ctx.fillStyle = pal.highlight;
        ctx.beginPath();
        ctx.moveTo(-thw, -h);
        ctx.lineTo(thw, -h);
        ctx.lineTo(thw * 0.92, -h - topFaceH);
        ctx.lineTo(-thw * 0.92, -h - topFaceH);
        ctx.closePath();
        ctx.fill();
      }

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
    } else if (prize.type === 'ramune') {
      // === ラムネのガラス瓶 ===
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
    } else {
      // === 重い木箱・おもちゃ箱 ===
      if (leanFactor > -0.35) {
        ctx.fillStyle = pal.highlight;
        ctx.beginPath();
        ctx.moveTo(-thw, -h);
        ctx.lineTo(thw, -h);
        ctx.lineTo(thw * 0.93, -h - topFaceH);
        ctx.lineTo(-thw * 0.93, -h - topFaceH);
        ctx.closePath();
        ctx.fill();
      }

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

      ctx.strokeStyle = 'rgba(65, 34, 14, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.96, -h * 0.34);
      ctx.lineTo(hw * 0.96, -h * 0.34);
      ctx.moveTo(-hw * 0.96, -h * 0.68);
      ctx.lineTo(hw * 0.96, -h * 0.68);
      ctx.stroke();

      ctx.fillStyle = pal.accent;
      ctx.fillRect(-3, -h, 6, h);
      ctx.fillRect(-hw * 0.96, -h * 0.54, w * 0.96, 4.8);
      ctx.fillStyle = '#d9483b';
      ctx.beginPath();
      ctx.arc(0, -h * 0.51, 4.2, 0, Math.PI * 2);
      ctx.fill();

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
    const t = Math.min(1, bullet.elapsed / Math.max(0.01, bullet.flightTime));
    const trail = bullet.trail;

    if (trail.length >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < trail.length; i++) {
        const p0 = trail[i - 1];
        const p1 = trail[i];
        const ratio = i / trail.length;
        ctx.strokeStyle = `rgba(255, 250, 240, ${(ratio * 0.56).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.0, (1 - t * 0.55) * ratio * 5.8);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    const radius = 7.8 * (1 - t * 0.56);
    ctx.save();
    ctx.translate(bullet.x, bullet.y);
    const corkGrad = ctx.createRadialGradient(-radius * 0.25, -radius * 0.25, 0.8, 0, 0, radius);
    corkGrad.addColorStop(0, '#f3cca0');
    corkGrad.addColorStop(0.65, '#c98e52');
    corkGrad.addColorStop(1, '#7a4b22');
    ctx.fillStyle = corkGrad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#522f13';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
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
      } else if (p.kind === 'confetti') {
        // 回転しながらひらひら舞う縁日紙吹雪
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        const flip = Math.cos((p.flipPhase || 0) + p.life * 14);
        ctx.scale(1, Math.max(0.25, Math.abs(flip)));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      } else if (p.kind === 'star') {
        // キラッと光る十字スター粒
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

    ctx.restore();
  }

  _drawCorkGun(ctx, state) {
    const W = STAGE_CONFIG.width;
    const H = STAGE_CONFIG.height;
    const normX = (state.reticleX - W * 0.5) / (W * 0.5);
    const normY = (state.reticleY - H * 0.5) / (H * 0.5);

    const recoil = state.gunRecoil;
    const cockLift = Math.sin(state.gunCockAnim * Math.PI) * 10;

    const baseX = W * 0.5 + normX * 26;
    const baseY = H + 12 + recoil * 18 - cockLift;
    const aimAngle = normX * 0.16;
    const pitchLift = -normY * 6 + recoil * 14;

    ctx.save();
    ctx.translate(baseX, baseY);
    ctx.rotate(aimAngle);

    const barrelTopY = -66 - pitchLift;
    const barrelGrad = ctx.createLinearGradient(-11, barrelTopY, 11, 0);
    barrelGrad.addColorStop(0, '#443d42');
    barrelGrad.addColorStop(0.45, '#241f24');
    barrelGrad.addColorStop(1, '#120e12');

    ctx.fillStyle = barrelGrad;
    ctx.beginPath();
    ctx.moveTo(-7.5, barrelTopY);
    ctx.lineTo(7.5, barrelTopY);
    ctx.lineTo(13, -12);
    ctx.lineTo(-13, -12);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 224, 185, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3, barrelTopY + 3);
    ctx.lineTo(-5, -18);
    ctx.stroke();

    ctx.fillStyle = '#1b1416';
    ctx.fillRect(-1.5, barrelTopY - 5, 3, 6);

    if (state.reloadProgress >= 1) {
      ctx.fillStyle = '#d49a62';
      ctx.beginPath();
      ctx.ellipse(0, barrelTopY - 1, 5.8, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6e421c';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    if (recoil > 0.62) {
      const fAlpha = (recoil - 0.62) / 0.38;
      ctx.fillStyle = `rgba(255, 232, 168, ${(fAlpha * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, barrelTopY - 6, 10 + fAlpha * 8, 0, Math.PI * 2);
      ctx.fill();
    }

    const stockGrad = ctx.createLinearGradient(-24, -22, 24, 18);
    stockGrad.addColorStop(0, '#6b3a1f');
    stockGrad.addColorStop(0.5, '#472412');
    stockGrad.addColorStop(1, '#261209');
    ctx.fillStyle = stockGrad;
    ctx.beginPath();
    ctx.moveTo(-15, -18);
    ctx.lineTo(15, -18);
    ctx.lineTo(28, 22);
    ctx.lineTo(-28, 22);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#8b8389';
    const leverY = -20 + (1 - state.reloadProgress) * 9;
    ctx.fillRect(10, leverY, 9, 4);

    ctx.restore();
  }
}
