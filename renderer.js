import { STAGE_CONFIG } from '../config/prizes.js';
import { getPrizeMetrics } from './physics.js';

/**
 * HTML5 Canvas 2D レンダラー（devicePixelRatio 完全対応）
 * 夕暮れ〜夜の縁日の屋台・揺れる提灯・木製2段棚・2.5D景品・コルク銃・弾道・パーティクルを描画する。
 */
export class StageRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.cssWidth = STAGE_CONFIG.width;
    this.cssHeight = STAGE_CONFIG.height;
    this.dpr = 1;
    // 論理ステージ座標 → CSSピクセル座標の変換パラメータ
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

    // 論理ステージ（390x440）全体が欠けずに収まるスケールを計算
    const scaleX = this.cssWidth / STAGE_CONFIG.width;
    const scaleY = this.cssHeight / STAGE_CONFIG.height;
    this.viewScale = Math.min(scaleX, scaleY);
    this.viewOffsetX = (this.cssWidth - STAGE_CONFIG.width * this.viewScale) * 0.5;
    this.viewOffsetY = (this.cssHeight - STAGE_CONFIG.height * this.viewScale) * 0.5;
  }

  /**
   * ブラウザの clientX / clientY をステージ論理座標へ変換する（モードB照準用）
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

    // キャンバス全体を縁日の夜色で塗りつぶし（余白に黒帯を出さない）
    const outerGrad = ctx.createLinearGradient(0, 0, 0, this.cssHeight);
    outerGrad.addColorStop(0, '#1e1028');
    outerGrad.addColorStop(0.55, '#3b1c2a');
    outerGrad.addColorStop(1, '#1a0f0c');
    ctx.fillStyle = outerGrad;
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    // 論理座標空間へ移動＋息止めズーム＋画面振動
    const zoom = 1 + state.breathZoom * 0.075;
    const shakeX = state.shakeX || 0;
    const shakeY = state.shakeY || 0;

    ctx.translate(this.viewOffsetX, this.viewOffsetY);
    ctx.scale(this.viewScale, this.viewScale);

    // 息止めズームは照準点を中心に滑らかに寄る
    const pivotX = state.reticleX;
    const pivotY = state.reticleY;
    ctx.translate(pivotX + shakeX, pivotY + shakeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-pivotX, -pivotY);

    // 1. 夕暮れ〜夜の縁日背景・屋台奥壁・提灯
    this._drawEnnichiBackground(ctx, W, H, state.time);

    // 2. 上段の奥へ落下中の景品（棚の裏側に見える）
    this._drawFallingPrizes(ctx, state.prizes, 0);

    // 3. 上段の木製棚
    this._drawShelf(ctx, STAGE_CONFIG.shelves[0]);

    // 4. 上段の立っている景品
    this._drawStandingPrizes(ctx, state.prizes, 0, state.time);

    // 5. 下段の奥へ落下中の景品
    this._drawFallingPrizes(ctx, state.prizes, 1);

    // 6. 下段の木製棚
    this._drawShelf(ctx, STAGE_CONFIG.shelves[1]);

    // 7. 下段の立っている景品
    this._drawStandingPrizes(ctx, state.prizes, 1, state.time);

    // 8. 屋台の左右の柱・手前カウンター縁
    this._drawStallFrame(ctx, W, H);

    // 9. 飛行中のコルク弾＆白い空気の軌跡
    if (state.activeBullet && !state.activeBullet.resolved) {
      this._drawBullet(ctx, state.activeBullet);
    }

    // 10. パーティクル（火花・塵・跳ねコルク・紙吹雪）
    this._drawParticles(ctx, state.particles);

    // 11. ポップアップテキスト（SWEET! / 2 CHAIN! など）
    this._drawPopups(ctx, state.popups);

    // 12. 照準（レティクル）
    this._drawReticle(ctx, state);

    // 13. 画面下端手前の一人称コルク銃シルエット
    this._drawCorkGun(ctx, state);

    ctx.restore();

    // 14. 息止め時の集中ビネット（画面全体オーバーレイ）
    if (state.breathZoom > 0.02) {
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const rad = Math.max(this.cssWidth, this.cssHeight) * 0.72;
      const vGrad = ctx.createRadialGradient(
        this.cssWidth * 0.5,
        this.cssHeight * 0.48,
        rad * 0.35,
        this.cssWidth * 0.5,
        this.cssHeight * 0.48,
        rad
      );
      vGrad.addColorStop(0, 'rgba(0,0,0,0)');
      vGrad.addColorStop(1, `rgba(12, 4, 14, ${(state.breathZoom * 0.42).toFixed(3)})`);
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);
      ctx.restore();
    }
  }

  _drawEnnichiBackground(ctx, W, H, time) {
    // 夕暮れ〜宵のグラデーション（屋台奥）
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#241230');
    sky.addColorStop(0.28, '#4e2136');
    sky.addColorStop(0.58, '#2d1722');
    sky.addColorStop(1, '#180d0e');
    ctx.fillStyle = sky;
    ctx.fillRect(-30, -30, W + 60, H + 60);

    // 屋台奥の暗い木目板壁（景品が落ちる奥の空間）
    ctx.fillStyle = '#201319';
    ctx.fillRect(18, 56, W - 36, H - 70);

    // 縦の板張りライン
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

    // 上部の紅白幕（縁日らしさ）
    const stripeW = 24;
    for (let x = 0, idx = 0; x < W + stripeW; x += stripeW, idx++) {
      ctx.fillStyle = idx % 2 === 0 ? '#a82323' : '#e6d6bc';
      ctx.fillRect(x, 0, stripeW, 28);
    }
    // 幕の下端の影
    const curtainShadow = ctx.createLinearGradient(0, 28, 0, 44);
    curtainShadow.addColorStop(0, 'rgba(0,0,0,0.55)');
    curtainShadow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = curtainShadow;
    ctx.fillRect(0, 28, W, 16);

    // 提灯を吊るす綱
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

    // 紐
    ctx.strokeStyle = '#1b110f';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 8);
    ctx.stroke();

    // 上キャップ
    ctx.fillStyle = '#201414';
    ctx.fillRect(-8, 7, 16, 4);

    // 提灯本体（ほのかな明滅）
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

    // 提灯の骨線
    ctx.strokeStyle = 'rgba(110, 22, 16, 0.45)';
    ctx.lineWidth = 1;
    [-7, 0, 7].forEach((dy) => {
      ctx.beginPath();
      ctx.moveTo(-15, 26 + dy);
      ctx.quadraticCurveTo(0, 29 + dy, 15, 26 + dy);
      ctx.stroke();
    });

    // 文字
    ctx.fillStyle = '#260b0a';
    ctx.font = 'bold 13px "Hiragino Mincho ProN", "Yu Mincho", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(char, 0, 27);

    // 下キャップ
    ctx.fillStyle = '#201414';
    ctx.fillRect(-7, 43, 14, 4);

    ctx.restore();
  }

  _drawShelf(ctx, shelf) {
    const { leftX, rightX, frontY, backY } = shelf;
    const backInset = 10;

    // 棚の下に落ちる暗い影
    const underShadow = ctx.createLinearGradient(0, frontY + 12, 0, frontY + 42);
    underShadow.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    underShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = underShadow;
    ctx.fillRect(leftX, frontY + 12, rightX - leftX, 30);

    // 2.5D天板（手前から奥へ少しすぼまる台形）
    const topGrad = ctx.createLinearGradient(0, backY, 0, frontY);
    topGrad.addColorStop(0, '#3a2114'); // 奥の落下ライン側は暗い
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

    // 奥の落下ライン（境界がわずかに見える）
    ctx.strokeStyle = 'rgba(255, 198, 130, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftX + backInset, backY + 0.5);
    ctx.lineTo(rightX - backInset, backY + 0.5);
    ctx.stroke();

    // 天板の木目ライン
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
    const edgeGrad = ctx.createLinearGradient(0, frontY, 0, frontY + 15);
    edgeGrad.addColorStop(0, '#8c5534');
    edgeGrad.addColorStop(0.2, '#623820');
    edgeGrad.addColorStop(1, '#361d11');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(leftX, frontY, rightX - leftX, 15);

    // 手前上端のハイライト
    ctx.strokeStyle = 'rgba(255, 220, 165, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftX, frontY + 0.5);
    ctx.lineTo(rightX, frontY + 0.5);
    ctx.stroke();

    // 左右の棚受け木枠
    ctx.fillStyle = '#3c2114';
    ctx.fillRect(leftX + 10, frontY + 15, 10, 12);
    ctx.fillRect(rightX - 20, frontY + 15, 10, 12);
  }

  _drawStandingPrizes(ctx, prizes, shelfIndex, time) {
    // 同じ棚内では奥にあるもの（zが大きい）から先に描画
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

  _drawFallingPrizes(ctx, prizes, shelfIndex) {
    const list = prizes.filter((p) => p.shelfIndex === shelfIndex && p.state === 'falling');
    for (const prize of list) {
      const alpha = Math.max(0, 1 - prize.fallTime / 0.7);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(prize.fallX, prize.fallY);
      ctx.rotate(prize.fallRot);
      const w = prize.spec.width * prize.fallScale;
      const h = prize.spec.height * prize.fallScale;
      this._drawPrizeArtwork(ctx, prize, w, h, 0.65);
      ctx.restore();
    }
  }

  _drawSinglePrize(ctx, prize, time) {
    const m = getPrizeMetrics(prize);
    const spawnEase = 1 - Math.pow(1 - prize.spawnProgress, 3);
    const spawnOffsetY = (1 - spawnEase) * -28;

    ctx.save();
    ctx.globalAlpha = spawnEase;

    // 1. 接地影（傾き thetaZ / thetaX に合わせてズレ・薄くなる）
    const tiltAmount = Math.min(1, Math.abs(prize.thetaZ) * 1.4 + Math.abs(prize.thetaX) * 1.1);
    const shadowOffsetX = Math.sin(prize.thetaX) * m.width * 0.45;
    const shadowOffsetY = -Math.max(0, prize.thetaZ) * 10;
    const shadowW = m.width * (0.58 + tiltAmount * 0.16);
    const shadowH = Math.max(4.5, m.width * 0.16 * (1 - tiltAmount * 0.35));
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

    // 2. 景品本体（底面中心を支点にして横傾き thetaX 回転＆奥傾き thetaZ 短縮）
    ctx.save();
    ctx.translate(m.baseX, m.baseY + spawnOffsetY);
    ctx.rotate(prize.thetaX);

    // 奥傾き時のわずかな台形パース（上部を少し狭める表現）
    const leanFactor = Math.max(0, Math.min(1, prize.thetaZ / Math.max(0.25, prize.spec.tipAngleZ)));
    this._drawPrizeArtwork(ctx, prize, m.width, m.visualHeight, leanFactor);

    // 命中時の白フラッシュ
    if (prize.hitFlash > 0.02) {
      ctx.fillStyle = `rgba(255, 248, 220, ${(prize.hitFlash * 0.55).toFixed(3)})`;
      ctx.fillRect(-m.width * 0.5, -m.visualHeight, m.width, m.visualHeight);
    }

    ctx.restore();

    // 3. グラグラ揺れ線エフェクト（(( ))）
    if (prize.wobbleEnergy > 0.22 && prize.state === 'standing') {
      this._drawWobbleLines(ctx, m, prize, time);
    }

    ctx.restore();
  }

  _drawPrizeArtwork(ctx, prize, w, h, leanFactor) {
    const pal = prize.spec.palette;
    const topShrink = 1 - leanFactor * 0.14;
    const hw = w * 0.5;
    const thw = hw * topShrink;

    if (prize.type === 'caramel') {
      // === キャラメルの紙箱（昭和レトロ調） ===
      // 奥傾き時にわずかに見える上面（または手前傾き時の底面厚み）
      ctx.fillStyle = pal.highlight;
      ctx.beginPath();
      ctx.moveTo(-thw, -h);
      ctx.lineTo(thw, -h);
      ctx.lineTo(thw * 0.92, -h - (4 + leanFactor * 4));
      ctx.lineTo(-thw * 0.92, -h - (4 + leanFactor * 4));
      ctx.closePath();
      ctx.fill();

      // 本体（台形パース）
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

      // 赤帯と中央の丸紋
      ctx.fillStyle = pal.accent;
      ctx.fillRect(-hw * 0.94, -h * 0.72, w * 0.94, h * 0.16);
      ctx.fillStyle = pal.label;
      ctx.beginPath();
      ctx.arc(0, -h * 0.4, Math.min(hw * 0.54, h * 0.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 枠線
      ctx.strokeStyle = '#6e430b';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-thw, -h);
      ctx.lineTo(thw, -h);
      ctx.lineTo(hw, 0);
      ctx.lineTo(-hw, 0);
      ctx.closePath();
      ctx.stroke();
    } else if (prize.type === 'ramune') {
      // === ラムネのガラス瓶（くびれ＋ビー玉＋ガラス光沢） ===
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
      // くびれ
      ctx.quadraticCurveTo(waistW * 0.72, -h * 0.75, hw * 0.96, -h * 0.62);
      ctx.lineTo(hw, -2);
      ctx.quadraticCurveTo(hw, 0, hw - 3, 0);
      ctx.lineTo(-hw + 3, 0);
      ctx.quadraticCurveTo(-hw, 0, -hw, -2);
      ctx.lineTo(-hw * 0.96, -h * 0.62);
      ctx.quadraticCurveTo(-waistW * 0.72, -h * 0.75, -neckW * 1.05, -h * 0.84);
      ctx.closePath();
      ctx.fill();

      // 飲み口の青いプラスチックキャップ
      ctx.fillStyle = '#2d76c4';
      ctx.fillRect(-neckW * 1.12, -h - 2, neckW * 2.24, 5.5);

      // 中のビー玉
      ctx.fillStyle = '#e8fbff';
      ctx.beginPath();
      ctx.arc(0, -h * 0.78, Math.max(2.6, neckW * 0.55), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40, 120, 160, 0.7)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // ラベル
      ctx.fillStyle = pal.label;
      ctx.fillRect(-hw * 0.84, -h * 0.52, w * 0.84, h * 0.34);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(-hw * 0.84, -h * 0.52, w * 0.84, 3);
      ctx.fillRect(-hw * 0.84, -h * 0.18 - 3, w * 0.84, 3);
      ctx.fillStyle = '#1b5f9e';
      ctx.beginPath();
      ctx.arc(0, -h * 0.35, Math.min(hw * 0.42, 4.5), 0, Math.PI * 2);
      ctx.fill();

      // ガラスのハイライト反射線
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.58, -h * 0.58);
      ctx.lineTo(-hw * 0.58, -h * 0.08);
      ctx.stroke();

      // 瓶底のガラス厚み表現
      ctx.strokeStyle = 'rgba(20, 74, 102, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-hw + 3, -1);
      ctx.lineTo(hw - 3, -1);
      ctx.stroke();
    } else {
      // === 重い木箱・おもちゃ箱 ===
      // 上面
      ctx.fillStyle = pal.highlight;
      ctx.beginPath();
      ctx.moveTo(-thw, -h);
      ctx.lineTo(thw, -h);
      ctx.lineTo(thw * 0.93, -h - (5 + leanFactor * 5));
      ctx.lineTo(-thw * 0.93, -h - (5 + leanFactor * 5));
      ctx.closePath();
      ctx.fill();

      // 本体木箱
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
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.96, -h * 0.34);
      ctx.lineTo(hw * 0.96, -h * 0.34);
      ctx.moveTo(-hw * 0.96, -h * 0.68);
      ctx.lineTo(hw * 0.96, -h * 0.68);
      ctx.stroke();

      // 赤い真田紐（おもちゃ箱・桐箱の高級感と重み）
      ctx.fillStyle = pal.accent;
      ctx.fillRect(-4, -h, 8, h);
      ctx.fillRect(-hw * 0.96, -h * 0.54, w * 0.96, 6);
      // 結び目
      ctx.fillStyle = '#d9483b';
      ctx.beginPath();
      ctx.arc(0, -h * 0.51, 5.5, 0, Math.PI * 2);
      ctx.fill();

      // 四隅の金属補強パーツ
      ctx.fillStyle = '#3b2c25';
      const cs = 7;
      ctx.fillRect(-thw, -h, cs, cs);
      ctx.fillRect(thw - cs, -h, cs, cs);
      ctx.fillRect(-hw, -cs, cs, cs);
      ctx.fillRect(hw - cs, -cs, cs, cs);

      // 枠線
      ctx.strokeStyle = '#472814';
      ctx.lineWidth = 1.6;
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
    const offset = m.width * 0.66 + 4;

    ctx.save();
    ctx.strokeStyle = `rgba(255, 232, 165, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';

    [-1, 1].forEach((side) => {
      const cx = m.topX + side * offset;
      ctx.beginPath();
      ctx.arc(
        cx,
        cy,
        7,
        side < 0 ? Math.PI * 0.72 : -Math.PI * 0.28,
        side < 0 ? Math.PI * 1.28 : Math.PI * 0.28
      );
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(
        cx + side * 4.5,
        cy,
        10,
        side < 0 ? Math.PI * 0.78 : -Math.PI * 0.22,
        side < 0 ? Math.PI * 1.22 : Math.PI * 0.22
      );
      ctx.stroke();
    });
    ctx.restore();
  }

  _drawStallFrame(ctx, W, H) {
    // 左右の木柱
    const pillarW = 18;
    const leftGrad = ctx.createLinearGradient(0, 0, pillarW, 0);
    leftGrad.addColorStop(0, '#29150d');
    leftGrad.addColorStop(0.65, '#4f2c1b');
    leftGrad.addColorStop(1, '#26130b');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, pillarW, H);

    const rightGrad = ctx.createLinearGradient(W - pillarW, 0, W, 0);
    rightGrad.addColorStop(0, '#26130b');
    rightGrad.addColorStop(0.35, '#4f2c1b');
    rightGrad.addColorStop(1, '#29150d');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(W - pillarW, 0, pillarW, H);

    // 手前の屋台カウンター縁（奥行き感の基準）
    const counterY = H - 30;
    const counterGrad = ctx.createLinearGradient(0, counterY, 0, H);
    counterGrad.addColorStop(0, '#5c341f');
    counterGrad.addColorStop(0.25, '#3b2013');
    counterGrad.addColorStop(1, '#1e0f09');
    ctx.fillStyle = counterGrad;
    ctx.fillRect(0, counterY, W, 32);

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

    // 白い空気の軌跡
    if (trail.length >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < trail.length; i++) {
        const p0 = trail[i - 1];
        const p1 = trail[i];
        const ratio = i / trail.length;
        ctx.strokeStyle = `rgba(255, 250, 240, ${(ratio * 0.58).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.2, (1 - t * 0.5) * ratio * 6.5);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // コルク弾本体（奥へ飛ぶほど小さくなる）
    const radius = 8.5 * (1 - t * 0.52);
    ctx.save();
    ctx.translate(bullet.x, bullet.y);
    const corkGrad = ctx.createRadialGradient(-radius * 0.25, -radius * 0.25, 1, 0, 0, radius);
    corkGrad.addColorStop(0, '#f3cca0');
    corkGrad.addColorStop(0.65, '#c98e52');
    corkGrad.addColorStop(1, '#7a4b22');
    ctx.fillStyle = corkGrad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#522f13';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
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
      const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.6);
      const scale = 0.85 + Math.sin(Math.min(1, (1 - pop.life / pop.maxLife) * 4) * Math.PI * 0.5) * 0.22;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(pop.x, pop.y);
      ctx.scale(scale, scale);
      ctx.font = `900 ${pop.size}px -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(20, 8, 12, 0.88)';
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }
  }

  _drawReticle(ctx, state) {
    const { reticleX: rx, reticleY: ry, isHoldingBreath, isSweetHover, mode, isDirectAiming } = state;

    // モードBでドラッグ中：指位置から照準までの淡いガイド線（60pxオフセットの視認性）
    if (mode === 'B' && isDirectAiming) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 224, 160, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(state.directFingerStageX, state.directFingerStageY);
      ctx.lineTo(rx, ry);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255, 224, 160, 0.22)';
      ctx.beginPath();
      ctx.arc(state.directFingerStageX, state.directFingerStageY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const dimAlpha = mode === 'B' && !isDirectAiming ? 0.35 : 0.95;
    const radius = isHoldingBreath ? 13 : 19;
    const mainColor = isSweetHover
      ? '#ffe066'
      : isHoldingBreath
        ? '#ffd479'
        : '#fff5e4';

    ctx.save();
    ctx.globalAlpha = dimAlpha;
    ctx.translate(rx, ry);

    // 外リングの暗い縁取り（背景に溶けないように）
    ctx.strokeStyle = 'rgba(15, 6, 10, 0.72)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    // メイン外リング
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = isHoldingBreath ? 2.2 : 1.7;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    // クロスヘア4本
    const gap = 5;
    const len = radius + 6;
    ctx.strokeStyle = 'rgba(15, 6, 10, 0.7)';
    ctx.lineWidth = 3;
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
    ctx.lineWidth = 1.6;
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

    // 中心ドット（スイートスポット上では明るく大きく光る）
    ctx.fillStyle = isSweetHover ? '#ff6b35' : '#ff4733';
    ctx.beginPath();
    ctx.arc(0, 0, isSweetHover ? 3.2 : 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * 画面下端手前の一人称コルク銃シルエット
   * 照準に合わせて向きがわずかに追従し、発射時に反動、装填完了時に持ち上がる。
   */
  _drawCorkGun(ctx, state) {
    const W = STAGE_CONFIG.width;
    const H = STAGE_CONFIG.height;
    const normX = (state.reticleX - W * 0.5) / (W * 0.5); // -1..1
    const normY = (state.reticleY - H * 0.5) / (H * 0.5); // -1..1

    const recoil = state.gunRecoil; // 0..1
    const cockLift = Math.sin(state.gunCockAnim * Math.PI) * 10; // ガチャッと持ち上がる

    const baseX = W * 0.5 + normX * 26;
    const baseY = H + 12 + recoil * 18 - cockLift;
    const aimAngle = normX * 0.16;
    const pitchLift = -normY * 6 + recoil * 14;

    ctx.save();
    ctx.translate(baseX, baseY);
    ctx.rotate(aimAngle);

    // 銃身（鉄パイプ風ダークシルエット）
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

    // 銃身ハイライト
    ctx.strokeStyle = 'rgba(255, 224, 185, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3, barrelTopY + 3);
    ctx.lineTo(-5, -18);
    ctx.stroke();

    // フロントサイト（照星）
    ctx.fillStyle = '#1b1416';
    ctx.fillRect(-1.5, barrelTopY - 5, 3, 6);

    // 装填済みのコルク先端が銃口にちょこんと覗く
    if (state.reloadProgress >= 1) {
      ctx.fillStyle = '#d49a62';
      ctx.beginPath();
      ctx.ellipse(0, barrelTopY - 1, 5.8, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6e421c';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 発射瞬間のマズルフラッシュ
    if (recoil > 0.62) {
      const fAlpha = (recoil - 0.62) / 0.38;
      ctx.fillStyle = `rgba(255, 232, 168, ${(fAlpha * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, barrelTopY - 6, 10 + fAlpha * 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 木製ストック（手前）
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

    // コッキングレバー（装填中〜完了時に動く）
    ctx.fillStyle = '#8b8389';
    const leverY = -20 + (1 - state.reloadProgress) * 9;
    ctx.fillRect(10, leverY, 9, 4);

    ctx.restore();
  }
}
