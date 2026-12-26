import { DEFAULT_TUNING, STAGE_CONFIG } from './config/prizes.js';
import {
  computeEffectiveStats,
  getUpgradeCost,
  getUpgradeDef,
} from './config/upgrades.js';
import {
  calcShelfTotalBasePoints,
  createBullet,
  createShelfPrizes,
  inspectAimTarget,
  stepPhysics,
} from './engine/physics.js';
import { AudioEngine } from './engine/audio.js';
import { InputController } from './engine/input.js';
import { StageRenderer } from './engine/renderer.js';
import { formatDuration, formatPoints, HudController } from './ui/hud.js';
import { SaveManager } from './ui/save.js';
import { countAffordableUpgrades, ShopController } from './ui/shop.js';

const FIXED_DT = 1 / 60;
const BASE_SWAY_X = 15.5;
const BASE_SWAY_Y = 9.2;

// ==================== DOM参照 ====================
const canvas = document.getElementById('game-canvas');
const stageHint = document.getElementById('stage-hint');
const pointsValueEl = document.getElementById('points-value');
const ammoLabelEl = document.getElementById('ammo-label');
const reloadFill = document.getElementById('reload-fill');
const reloadStatusText = document.getElementById('reload-status-text');

const shopToggleBtn = document.getElementById('shop-toggle-btn');
const shopBadgeEl = document.getElementById('shop-badge');
const modeToggleBtn = document.getElementById('mode-toggle-btn');
const resetPrizesBtn = document.getElementById('reset-prizes-btn');
const debugToggleBtn = document.getElementById('debug-toggle-btn');
const errorBadge = document.getElementById('error-badge');

const modeAPanel = document.getElementById('mode-a-panel');
const modeBPanel = document.getElementById('mode-b-panel');
const trackpad = document.getElementById('trackpad');
const touchIndicator = document.getElementById('trackpad-touch-indicator');
const fireBtn = document.getElementById('fire-btn');
const fireBtnLabel = document.getElementById('fire-btn-label');
const fireBtnSub = document.getElementById('fire-btn-sub');

const shopOverlay = document.getElementById('shop-overlay');
const shopCloseBtn = document.getElementById('shop-close-btn');
const shopPointsDisplay = document.getElementById('shop-points-display');
const shopTabsEl = document.getElementById('shop-tabs');
const shopListEl = document.getElementById('shop-list');

const debugOverlay = document.getElementById('debug-overlay');
const debugCloseBtn = document.getElementById('debug-close-btn');
const add1kBtn = document.getElementById('add-1k-btn');
const add100kBtn = document.getElementById('add-100k-btn');
const muteToggleBtn = document.getElementById('mute-toggle-btn');
const statsSummaryEl = document.getElementById('stats-summary');
const copyParamsBtn = document.getElementById('copy-params-btn');
const resetParamsBtn = document.getElementById('reset-params-btn');
const copySaveBtn = document.getElementById('copy-save-btn');
const wipeSaveBtn = document.getElementById('wipe-save-btn');
const copyErrorsBtn = document.getElementById('copy-errors-btn');
const clearErrorsBtn = document.getElementById('clear-errors-btn');
const errorLogOutput = document.getElementById('error-log-output');
const errorCountEl = document.getElementById('error-count');
const toastEl = document.getElementById('toast');

const confirmResetOverlay = document.getElementById('confirm-reset-overlay');
const confirmResetCancel = document.getElementById('confirm-reset-cancel');
const confirmResetOk = document.getElementById('confirm-reset-ok');

const sliders = {
  aimSensitivity: {
    input: document.getElementById('slider-sensitivity'),
    output: document.getElementById('val-sensitivity'),
    format: (v) => v.toFixed(2),
  },
  swayStrength: {
    input: document.getElementById('slider-sway'),
    output: document.getElementById('val-sway'),
    format: (v) => v.toFixed(2),
  },
  bulletPower: {
    input: document.getElementById('slider-power'),
    output: document.getElementById('val-power'),
    format: (v) => v.toFixed(2),
  },
  reloadTime: {
    input: document.getElementById('slider-reload'),
    output: document.getElementById('val-reload'),
    format: (v) => v.toFixed(2),
  },
  bulletDrop: {
    input: document.getElementById('slider-drop'),
    output: document.getElementById('val-drop'),
    format: (v) => String(Math.round(v)),
  },
};

function reportAppError(context, err) {
  const detail = err instanceof Error ? err.stack || err.message : String(err);
  if (typeof window.__SHATEKI_REPORT_ERROR__ === 'function') {
    window.__SHATEKI_REPORT_ERROR__(context, detail);
  }
}

// ==================== セーブ・経済・強化状態の初期化 ====================
const tuning = { ...DEFAULT_TUNING };

let saveManager = null;
const progress = {
  points: 0,
  totalPoints: 0,
  upgrades: {},
  stats: {},
  settings: { mode: 'B', muted: false },
};

saveManager = new SaveManager(() => ({
  points: progress.points,
  totalPoints: progress.totalPoints,
  upgrades: { ...progress.upgrades },
  stats: { ...progress.stats },
  settings: {
    mode: input ? input.mode : progress.settings.mode,
    muted: audio ? audio.muted : progress.settings.muted,
  },
}));

function applyLoadedSave(data) {
  progress.points = data.points;
  progress.totalPoints = data.totalPoints;
  progress.upgrades = { ...data.upgrades };
  progress.stats = { ...data.stats };
  progress.settings = { ...data.settings };
}

applyLoadedSave(saveManager.load());

function getEffectiveStats() {
  return computeEffectiveStats(tuning, progress.upgrades);
}

// 棚の初期化
const initialEff = getEffectiveStats();
const initialPrizes = createShelfPrizes(false, {
  prizeGrade: initialEff.prizeGrade,
  shelfCapacity: initialEff.shelfCapacity,
  useInitialSample: initialEff.prizeGrade === 0 && initialEff.shelfCapacity === 7,
});

const world = {
  prizes: initialPrizes,
  currentShelfTotalBasePoints: calcShelfTotalBasePoints(initialPrizes),
  shelfClearAwarded: false,
  activeBullet: null,
  restockTimer: 0,
};

const state = {
  time: 0,
  reloadElapsed: initialEff.reloadTime,
  reloadReady: true,
  hitstopTimer: 0,
  shakeIntensity: 0,
  shakeX: 0,
  shakeY: 0,
  celebrateFlash: 0,
  breathFactor: 1.0,
  reticleX: STAGE_CONFIG.width * 0.5,
  reticleY: 205,
  isHighHover: false,
  isLowHover: false,
  gunRecoil: 0,
  gunCockAnim: 0,
  particles: [],
  rings: [],
  popups: [],
  chainFallCounts: new Map(),
};

// ==================== エンジン・UIコントローラ生成 ====================
const audio = new AudioEngine();
audio.setMuted(progress.settings.muted);

const renderer = new StageRenderer(canvas);
renderer.resize();

const hud = new HudController({
  pointsEl: pointsValueEl,
  ammoLabelEl,
  reloadFillEl: reloadFill,
  reloadStatusEl: reloadStatusText,
  fireBtnEl: fireBtn,
  fireBtnLabelEl: fireBtnLabel,
  fireBtnSubEl: fireBtnSub,
  shopBadgeEl,
  stageHintEl: stageHint,
  toastEl,
});

const input = new InputController({
  canvas,
  trackpad,
  touchIndicator,
  fireBtn,
  getTuning: () => tuning,
  getCameraZoom: () => 1.0,
  clientToStage: (cx, cy) => renderer.clientToStage(cx, cy),
  onFirstGesture: () => audio.unlock(),
  onFire: () => tryFireShot(),
});

const shop = new ShopController({
  overlayEl: shopOverlay,
  closeBtnEl: shopCloseBtn,
  pointsDisplayEl: shopPointsDisplay,
  tabsContainerEl: shopTabsEl,
  listContainerEl: shopListEl,
  getState: () => ({
    points: progress.points,
    upgrades: progress.upgrades,
    tuning,
  }),
  onBuy: (upgradeId) => handlePurchaseUpgrade(upgradeId),
});

// ==================== ポイント加算 & 強化購入 ====================
function addPoints(amount, animate = true) {
  const delta = Math.max(0, Math.round(amount || 0));
  if (delta <= 0) return;
  progress.points += delta;
  progress.totalPoints += delta;
  hud.updatePoints(progress.points, animate);
  updateShopAvailability();
  if (shop.isOpen) {
    shop.render();
  }
}

function updateShopAvailability() {
  const affordable = countAffordableUpgrades(progress.points, progress.upgrades);
  hud.updateShopBadge(affordable);
}

function refreshShelfWithCurrentUpgrades(animate = true, hintMessage = '') {
  const eff = getEffectiveStats();
  const nextPrizes = createShelfPrizes(animate, {
    prizeGrade: eff.prizeGrade,
    shelfCapacity: eff.shelfCapacity,
  });
  world.prizes = nextPrizes;
  world.currentShelfTotalBasePoints = calcShelfTotalBasePoints(nextPrizes);
  world.shelfClearAwarded = false;
  world.activeBullet = null;
  world.restockTimer = 0;
  state.chainFallCounts.clear();
  if (hintMessage) {
    hud.showStageHint(hintMessage);
  }
}

function handlePurchaseUpgrade(upgradeId) {
  try {
    audio.unlock();
    const def = getUpgradeDef(upgradeId);
    if (!def) return;
    const currentLv = progress.upgrades[upgradeId] || 0;
    const cost = getUpgradeCost(upgradeId, currentLv);
    if (cost === null || progress.points < cost) return;

    progress.points -= cost;
    progress.upgrades[upgradeId] = currentLv + 1;

    audio.playPurchase();
    audio.vibrate([14, 18, 22]);

    const eff = getEffectiveStats();
    hud.updatePoints(progress.points, false);
    hud.updateAmmoLabel(eff.ammo.shortName);
    updateShopAvailability();

    if (upgradeId === 'reload' && state.reloadElapsed >= eff.reloadTime) {
      state.reloadElapsed = eff.reloadTime;
      state.reloadReady = true;
    }

    if (upgradeId === 'prizeGrade') {
      refreshShelfWithCurrentUpgrades(true, `新景品グレード Lv.${currentLv + 1} 解放！`);
    } else if (upgradeId === 'restock') {
      refreshShelfWithCurrentUpgrades(true, `棚容量 ${eff.shelfCapacity}個 / 補充 ${eff.restockDelay.toFixed(2)}秒`);
    } else if (upgradeId === 'ammoTier') {
      hud.showStageHint(`弾種ランクアップ：${eff.ammo.name}！`);
    }

    saveManager.saveNow();
  } catch (err) {
    reportAppError('PurchaseUpgradeError', err);
  }
}

// ==================== 射撃シーケンス（常に1発のみ） ====================
function tryFireShot() {
  audio.unlock();

  if (shop.isOpen || !debugOverlay.classList.contains('hidden')) return;
  if (!state.reloadReady) return;
  if (world.activeBullet && !world.activeBullet.resolved) return;

  const eff = getEffectiveStats();
  const normX = (state.reticleX - STAGE_CONFIG.width * 0.5) / (STAGE_CONFIG.width * 0.5);
  const muzzleX = STAGE_CONFIG.muzzleOrigin.x + normX * 22;
  const muzzleY = STAGE_CONFIG.muzzleOrigin.y - 54;

  world.activeBullet = createBullet(state.reticleX, state.reticleY, muzzleX, muzzleY, {
    drop: tuning.bulletDrop,
    power: eff.bulletPower,
    ammoSpec: eff.ammo,
  });

  progress.stats.shotsFired += 1;
  state.reloadReady = false;
  state.reloadElapsed = 0;

  state.gunRecoil = 1.0;
  addScreenShake(2.8 + eff.ammo.tier * 1.1);
  spawnMuzzleSmoke(muzzleX, muzzleY, eff.ammo.tier);
  audio.playShoot(eff.ammo.tier);
  audio.vibrate(14 + eff.ammo.tier * 5);
}

// ==================== 固定60Hz物理・演出更新 ====================
function fixedUpdate(dt) {
  state.time += dt;
  progress.stats.playTimeSec += dt;
  input.update(dt);

  const eff = getEffectiveStats();

  // 1. 息止め補間（安定性強化でブレ軽減率がさらに向上）
  const targetBreath = input.isHoldingBreath ? eff.breathSwayRatio : 1.0;
  state.breathFactor += (targetBreath - state.breathFactor) * Math.min(1, dt * 11);

  // 2. 8の字リサージュ曲線＋微ノイズによる手ブレ（安定性強化を反映）
  const t = state.time;
  const swayAmp = eff.swayStrength * state.breathFactor;
  const noiseX = Math.sin(t * 3.7 + 0.4) * 0.18 + Math.sin(t * 6.1 + 1.9) * 0.08;
  const noiseY = Math.cos(t * 4.3 + 1.1) * 0.18 + Math.sin(t * 5.7 + 0.3) * 0.08;
  const swayX = (Math.sin(t * 1.18) + noiseX) * BASE_SWAY_X * swayAmp;
  const swayY = (Math.sin(t * 2.36) * 0.62 + noiseY) * BASE_SWAY_Y * swayAmp;

  state.reticleX = clamp(input.aimX + swayX, 12, STAGE_CONFIG.width - 12);
  state.reticleY = clamp(input.aimY + swayY, 44, STAGE_CONFIG.height - 46);

  // 3. ハイショット（上1/5）／ローショット（下1/5）ホバー判定
  const hover = inspectAimTarget(world.prizes, state.reticleX, state.reticleY);
  state.isHighHover = Boolean(hover && hover.isHighShot);
  state.isLowHover = Boolean(hover && hover.isLowShot);

  // 4. 銃・祝福フラッシュ減衰
  if (state.gunRecoil > 0) {
    state.gunRecoil = Math.max(0, state.gunRecoil - dt * 5.4);
  }
  if (state.gunCockAnim > 0) {
    state.gunCockAnim = Math.max(0, state.gunCockAnim - dt * 4.2);
  }
  if (state.celebrateFlash > 0) {
    state.celebrateFlash = Math.max(0, state.celebrateFlash - dt * 2.8);
  }

  // 5. 画面振動減衰
  if (state.shakeIntensity > 0.05) {
    state.shakeX = (Math.random() * 2 - 1) * state.shakeIntensity;
    state.shakeY = (Math.random() * 2 - 1) * state.shakeIntensity;
    state.shakeIntensity *= Math.exp(-18 * dt);
  } else {
    state.shakeIntensity = 0;
    state.shakeX = 0;
    state.shakeY = 0;
  }

  // 6. 装填（コッキング）進行（装填速度強化を反映）
  if (!state.reloadReady) {
    state.reloadElapsed += dt;
    if (state.reloadElapsed >= eff.reloadTime) {
      state.reloadElapsed = eff.reloadTime;
      state.reloadReady = true;
      state.gunCockAnim = 1.0;
      audio.playCock();
      hud.triggerReloadReadyFlash();
    }
  }

  // 7. パーティクル・リング・ポップアップ更新
  updateParticles(dt);
  updateRings(dt);
  updatePopups(dt);

  // 8. ヒットストップ処理
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  // 9. 2.5D物理ステップ実行＆イベント処理
  const events = stepPhysics(world, dt, eff);
  for (const ev of events) {
    handlePhysicsEvent(ev);
  }
}

function handlePhysicsEvent(ev) {
  if (ev.type === 'hit') {
    progress.stats.hits += 1;
    const isCritical = ev.isHighShot || ev.isLowShot;
    state.hitstopTimer = isCritical ? 0.05 : 0.03;
    addScreenShake((isCritical ? 5.0 : 2.8) + (ev.ammoTier || 0) * 0.7);
    audio.playHit(ev.material, isCritical, ev.ammoTier || 0);
    audio.vibrate(isCritical ? [20, 20, 32] : 22);

    if (ev.isHighShot) {
      spawnSweetSparks(ev.x, ev.y, ['#fff5b8', '#ffd447', '#ffae33']);
      spawnPopup(ev.x, ev.y - 16, 'HIGH SHOT!', '#ffe066', 15, 'rgba(255, 210, 60, 0.75)');
    } else if (ev.isLowShot) {
      spawnSweetSparks(ev.x, ev.y, ['#ffe4c4', '#ff9d5c', '#ff5733']);
      spawnPopup(ev.x, ev.y - 14, 'LOW SHOT!', '#ff9252', 15, 'rgba(255, 110, 50, 0.75)');
    } else if (ev.isFollowUp) {
      spawnHitDust(ev.x, ev.y, '#ffd499', 9);
      spawnPopup(ev.x, ev.y - 12, '追い打ち!', '#ffb86c', 13);
    } else {
      spawnHitDust(ev.x, ev.y, '#fff0cc', 8);
    }
  } else if (ev.type === 'miss') {
    audio.playMiss();
    spawnCorkBounce(ev.x, ev.y);
  } else if (ev.type === 'domino_hit') {
    audio.playDominoHit(ev.material);
    spawnHitDust(ev.x, ev.y, '#ffe4a8', 8);
    addScreenShake(2.2);
  } else if (ev.type === 'fall_start') {
    progress.stats.drops += 1;

    // 連鎖数カウント
    let chainCount = 1;
    if (ev.chainId) {
      chainCount = (state.chainFallCounts.get(ev.chainId) || 0) + 1;
      state.chainFallCounts.set(ev.chainId, chainCount);
      if (state.chainFallCounts.size > 32) {
        const oldestKey = state.chainFallCounts.keys().next().value;
        state.chainFallCounts.delete(oldestKey);
      }
    }
    if (chainCount > progress.stats.maxChain) {
      progress.stats.maxChain = chainCount;
    }

    // 獲得Pt計算式: 基礎Pt × (1 + 0.35 × 連鎖数) × 一撃ボーナス × グラグラ追撃ボーナス
    const chainBonusCount = chainCount >= 2 ? chainCount : 0;
    const chainMul = 1 + 0.35 * chainBonusCount;
    const oneShotMul = ev.isOneShot ? 1.5 : 1.0;
    const wobbleMul = ev.isWobbleFinish ? 1.2 : 1.0;
    const earnedPt = Math.max(1, Math.round(ev.basePoints * chainMul * oneShotMul * wobbleMul));

    addPoints(earnedPt, true);
    saveManager.scheduleSave();

    // 豪華な落下演出
    spawnDropCelebration(ev.x, ev.y, ev.fallDir, chainCount);
    state.celebrateFlash = Math.min(1, chainCount >= 2 ? 0.95 : 0.65);
    audio.playPrizeGet(chainCount);
    audio.vibrate(chainCount >= 2 ? [18, 25, 30, 25, 40] : [20, 25, 32]);
    addScreenShake(chainCount >= 2 ? 5.6 : 4.2);

    // 獲得Ptポップアップ（最前面）
    spawnPopup(
      ev.x,
      ev.y - 16,
      `+${formatPoints(earnedPt)} Pt`,
      '#ffe57a',
      chainCount >= 2 ? 22 : 19,
      'rgba(255, 215, 70, 0.9)'
    );

    // ボーナスラベルを少し上に重ねて表示
    const bonusTags = [];
    if (chainCount >= 2) bonusTags.push(`${chainCount} CHAIN!`);
    if (ev.isOneShot) bonusTags.push('ONE SHOT!');
    if (ev.isWobbleFinish) bonusTags.push('FINISH!');
    if (ev.fallDir === 'front' && bonusTags.length === 0) bonusTags.push('前倒れ!');

    if (bonusTags.length > 0) {
      const labelColor =
        chainCount >= 2 ? '#ff8a4c' : ev.isOneShot ? '#9be8ff' : '#ffb86c';
      spawnPopup(
        ev.x,
        ev.y - 38,
        bonusTags.join(' '),
        labelColor,
        14,
        'rgba(255, 160, 70, 0.75)'
      );
    }
  } else if (ev.type === 'all_clear') {
    progress.stats.shelfClears += 1;
    addPoints(ev.bonusPoints, true);
    saveManager.saveNow();

    audio.playAllClear();
    state.celebrateFlash = 1.0;
    spawnDropCelebration(STAGE_CONFIG.width * 0.5, 220, 'back', 3);
    spawnPopup(
      STAGE_CONFIG.width * 0.5,
      195,
      `ALL CLEAR! +${formatPoints(ev.bonusPoints)} Pt`,
      '#fff08a',
      20,
      'rgba(255, 200, 60, 0.95)'
    );
    hud.showStageHint(`棚一掃ボーナス +${formatPoints(ev.bonusPoints)} Pt！`, 2200);
  } else if (ev.type === 'fall_land') {
    audio.playFallLand(ev.material);
    audio.vibrate(18);
    addScreenShake(2.8);
  } else if (ev.type === 'restock') {
    audio.playRestock();
    hud.showStageHint('新しい景品を並べました');
  }
}

// ==================== パーティクル・リング・ポップアップ演出 ====================
function spawnMuzzleSmoke(x, y, ammoTier = 0) {
  const count = 6 + ammoTier * 2;
  for (let i = 0; i < count; i++) {
    state.particles.push({
      kind: 'smoke',
      x: x + (Math.random() - 0.5) * 8,
      y: y + (Math.random() - 0.5) * 4,
      vx: (Math.random() - 0.5) * (42 + ammoTier * 14),
      vy: -35 - Math.random() * (45 + ammoTier * 16),
      gravity: -10,
      size: 4 + Math.random() * 4,
      color: ammoTier === 3 ? 'rgba(255, 232, 175, 0.62)' : 'rgba(245, 240, 232, 0.55)',
      life: 0.28 + Math.random() * 0.16,
      maxLife: 0.44,
    });
  }
}

function spawnSweetSparks(x, y, colors = ['#fff5b8', '#ffd447', '#ff8c42']) {
  for (let i = 0; i < 16; i++) {
    const angle = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.35;
    const speed = 72 + Math.random() * 135;
    state.particles.push({
      kind: 'spark',
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 22,
      gravity: 240,
      size: 2.0 + Math.random() * 1.2,
      color: colors[i % colors.length],
      life: 0.24 + Math.random() * 0.18,
      maxLife: 0.42,
    });
  }
}

function spawnDropCelebration(x, y, fallDir, chainCount) {
  const isChain = chainCount >= 2;
  const ringMainColor = isChain ? '#ff7b42' : fallDir === 'front' ? '#7ce8ff' : '#ffe066';

  state.rings.push({
    x,
    y,
    startRadius: 8,
    endRadius: isChain ? 74 : 56,
    lineWidth: isChain ? 4.2 : 3.2,
    color: ringMainColor,
    life: 0.42,
    maxLife: 0.42,
  });
  state.rings.push({
    x,
    y,
    startRadius: 4,
    endRadius: isChain ? 48 : 36,
    lineWidth: 2.2,
    color: '#fff6d6',
    life: 0.3,
    maxLife: 0.3,
  });

  const confettiColors = ['#ffd447', '#ff5947', '#7de2ff', '#ff9ec7', '#fff6dc', '#8ff0a4'];
  const confettiCount = isChain ? 30 : 20;
  for (let i = 0; i < confettiCount; i++) {
    const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.45;
    const speed = 65 + Math.random() * 145;
    state.particles.push({
      kind: 'confetti',
      x: x + (Math.random() - 0.5) * 16,
      y: y + (Math.random() - 0.5) * 12,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 45,
      gravity: 195,
      drag: 1.9,
      w: 5.5 + Math.random() * 3.5,
      h: 3.0 + Math.random() * 2.2,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 13,
      flipPhase: Math.random() * Math.PI * 2,
      color: confettiColors[i % confettiColors.length],
      life: 0.72 + Math.random() * 0.42,
      maxLife: 1.14,
    });
  }

  const starCount = isChain ? 14 : 9;
  for (let i = 0; i < starCount; i++) {
    const angle = (Math.PI * 2 * i) / starCount + (Math.random() - 0.5) * 0.3;
    const speed = 50 + Math.random() * 105;
    state.particles.push({
      kind: 'star',
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 20,
      gravity: 90,
      drag: 2.4,
      size: 3.2 + Math.random() * 2.2,
      rot: Math.random() * Math.PI,
      rotSpeed: (Math.random() - 0.5) * 6,
      color: i % 2 === 0 ? '#fff6bd' : ringMainColor,
      life: 0.45 + Math.random() * 0.25,
      maxLife: 0.7,
    });
  }
}

function spawnHitDust(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 35 + Math.random() * 80;
    state.particles.push({
      kind: 'dot',
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 20,
      gravity: 220,
      size: 1.8 + Math.random() * 2.0,
      color,
      life: 0.22 + Math.random() * 0.18,
      maxLife: 0.4,
    });
  }
}

function spawnCorkBounce(x, y) {
  state.particles.push({
    kind: 'dot',
    x,
    y,
    vx: (Math.random() - 0.5) * 90,
    vy: -70 - Math.random() * 40,
    gravity: 380,
    size: 3.8,
    color: '#d49a62',
    life: 0.42,
    maxLife: 0.42,
  });
  spawnHitDust(x, y, 'rgba(255, 240, 220, 0.7)', 4);
}

function spawnPopup(x, y, text, color, size, glow = '') {
  state.popups.push({
    x: clamp(x, 64, STAGE_CONFIG.width - 64),
    y: clamp(y, 52, STAGE_CONFIG.height - 80),
    text,
    color,
    size,
    glow,
    vy: -40,
    life: 1.0,
    maxLife: 1.0,
  });
}

function updateParticles(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    if (p.drag) {
      const factor = Math.exp(-p.drag * dt);
      p.vx *= factor;
      p.vy *= factor;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.rotSpeed) {
      p.rot = (p.rot || 0) + p.rotSpeed * dt;
    }
  }
}

function updateRings(dt) {
  for (let i = state.rings.length - 1; i >= 0; i--) {
    state.rings[i].life -= dt;
    if (state.rings[i].life <= 0) {
      state.rings.splice(i, 1);
    }
  }
}

function updatePopups(dt) {
  for (let i = state.popups.length - 1; i >= 0; i--) {
    const pop = state.popups[i];
    pop.life -= dt;
    if (pop.life <= 0) {
      state.popups.splice(i, 1);
      continue;
    }
    pop.y += pop.vy * dt;
    pop.vy *= Math.exp(-3.4 * dt);
  }
}

function addScreenShake(amount) {
  state.shakeIntensity = Math.min(10, Math.max(state.shakeIntensity, amount));
}

// ==================== UIボタン・ショップ・デバッグ操作 ====================
function syncModeUI() {
  modeToggleBtn.textContent = input.mode === 'A' ? 'モードA' : 'モードB';
  modeAPanel.classList.toggle('hidden', input.mode !== 'A');
  modeBPanel.classList.toggle('hidden', input.mode !== 'B');
}

function syncMuteUI() {
  muteToggleBtn.textContent = audio.muted ? '音: OFF' : '音: ON';
}

function renderStatsSummary() {
  const s = progress.stats;
  const acc = s.shotsFired > 0 ? Math.round((s.hits / s.shotsFired) * 100) : 0;
  statsSummaryEl.innerHTML = `
    <div class="stat-item"><span>累計獲得</span><strong>${formatPoints(progress.totalPoints)} Pt</strong></div>
    <div class="stat-item"><span>総発射 / 命中</span><strong>${s.shotsFired} (${acc}%)</strong></div>
    <div class="stat-item"><span>総落下数</span><strong>${s.drops} 個</strong></div>
    <div class="stat-item"><span>最大連鎖</span><strong>${s.maxChain} CHAIN</strong></div>
    <div class="stat-item"><span>棚一掃回数</span><strong>${s.shelfClears} 回</strong></div>
    <div class="stat-item"><span>プレイ時間</span><strong>${formatDuration(s.playTimeSec)}</strong></div>
  `;
}

shopToggleBtn.addEventListener('click', () => {
  audio.unlock();
  input.resetTouchStates();
  shop.open();
});

modeToggleBtn.addEventListener('click', () => {
  audio.unlock();
  const nextMode = input.mode === 'A' ? 'B' : 'A';
  input.setMode(nextMode);
  progress.settings.mode = nextMode;
  syncModeUI();
  saveManager.scheduleSave(300);
  hud.showStageHint(
    nextMode === 'A'
      ? 'モードA：トラックパッド＋撃つボタン'
      : 'モードB：画面を直接ドラッグして離すと発射'
  );
});

resetPrizesBtn.addEventListener('click', () => {
  audio.unlock();
  refreshShelfWithCurrentUpgrades(true, '景品を並べ直しました');
  audio.playRestock();
});

// デバッグパネル
function syncSlidersFromTuning() {
  Object.entries(sliders).forEach(([key, cfg]) => {
    cfg.input.value = String(tuning[key]);
    cfg.output.textContent = cfg.format(tuning[key]);
  });
}

Object.entries(sliders).forEach(([key, cfg]) => {
  cfg.input.addEventListener('input', () => {
    const val = Number(cfg.input.value);
    tuning[key] = val;
    cfg.output.textContent = cfg.format(val);
    const eff = getEffectiveStats();
    if (key === 'reloadTime' && state.reloadElapsed >= eff.reloadTime) {
      state.reloadElapsed = eff.reloadTime;
      state.reloadReady = true;
    }
  });
});

debugToggleBtn.addEventListener('click', () => {
  audio.unlock();
  input.resetTouchStates();
  renderStatsSummary();
  syncMuteUI();
  refreshErrorLogUI();
  debugOverlay.classList.remove('hidden');
});

debugCloseBtn.addEventListener('click', () => {
  debugOverlay.classList.add('hidden');
});

debugOverlay.addEventListener('click', (e) => {
  if (e.target === debugOverlay) {
    debugOverlay.classList.add('hidden');
  }
});

add1kBtn.addEventListener('click', () => {
  audio.unlock();
  addPoints(1000, true);
  saveManager.saveNow();
  renderStatsSummary();
  hud.showToast('+1,000 Pt 追加しました');
});

add100kBtn.addEventListener('click', () => {
  audio.unlock();
  addPoints(100000, true);
  saveManager.saveNow();
  renderStatsSummary();
  hud.showToast('+100,000 Pt 追加しました');
});

muteToggleBtn.addEventListener('click', () => {
  const nextMuted = !audio.muted;
  audio.setMuted(nextMuted);
  progress.settings.muted = nextMuted;
  if (!nextMuted) audio.unlock();
  syncMuteUI();
  saveManager.saveNow();
  hud.showToast(nextMuted ? '効果音をOFFにしました' : '効果音をONにしました');
});

resetParamsBtn.addEventListener('click', () => {
  Object.assign(tuning, DEFAULT_TUNING);
  syncSlidersFromTuning();
  hud.showToast('初期パラメータに戻しました');
});

copyParamsBtn.addEventListener('click', async () => {
  const eff = getEffectiveStats();
  const payload = [
    `[縁日射的 調整パラメータ]`,
    `操作モード: モード${input.mode}`,
    `照準感度: ${tuning.aimSensitivity.toFixed(2)}`,
    `手ブレの強さ: ${tuning.swayStrength.toFixed(2)} (実効 ${eff.swayStrength.toFixed(2)})`,
    `弾の威力: ${tuning.bulletPower.toFixed(2)} (実効 ${eff.bulletPower.toFixed(2)} / ${eff.ammo.name})`,
    `装填時間: ${tuning.reloadTime.toFixed(2)}秒 (実効 ${eff.reloadTime.toFixed(2)}秒)`,
    `弾道ドロップ量: ${Math.round(tuning.bulletDrop)}px`,
  ].join('\n');

  const ok = await copyTextToClipboard(payload);
  hud.showToast(ok ? '現在値をコピーしました' : 'コピーに失敗しました');
});

copySaveBtn.addEventListener('click', async () => {
  const json = saveManager.exportJson();
  const ok = await copyTextToClipboard(json);
  hud.showToast(ok ? 'セーブJSONをコピーしました' : 'コピーに失敗しました');
});

wipeSaveBtn.addEventListener('click', () => {
  confirmResetOverlay.classList.remove('hidden');
});

confirmResetCancel.addEventListener('click', () => {
  confirmResetOverlay.classList.add('hidden');
});

confirmResetOverlay.addEventListener('click', (e) => {
  if (e.target === confirmResetOverlay) {
    confirmResetOverlay.classList.add('hidden');
  }
});

confirmResetOk.addEventListener('click', () => {
  try {
    const fresh = saveManager.reset();
    applyLoadedSave(fresh);
    input.setMode(fresh.settings.mode);
    audio.setMuted(fresh.settings.muted);
    syncModeUI();
    syncMuteUI();
    const eff = getEffectiveStats();
    hud.updatePoints(progress.points, false);
    hud.updateAmmoLabel(eff.ammo.shortName);
    updateShopAvailability();
    refreshShelfWithCurrentUpgrades(true, 'セーブデータを初期化しました');
    renderStatsSummary();
    confirmResetOverlay.classList.add('hidden');
    hud.showToast('セーブデータを初期化しました');
  } catch (err) {
    reportAppError('ResetSaveError', err);
  }
});

function refreshErrorLogUI() {
  const list = Array.isArray(window.__SHATEKI_ERRORS__) ? window.__SHATEKI_ERRORS__ : [];
  errorCountEl.textContent = String(list.length);
  errorBadge.classList.toggle('hidden', list.length === 0);
  errorLogOutput.textContent = list.length > 0 ? list.join('\n') : 'エラーはありません';
}

window.__SHATEKI_ON_ERROR__ = () => {
  refreshErrorLogUI();
};

copyErrorsBtn.addEventListener('click', async () => {
  const list = Array.isArray(window.__SHATEKI_ERRORS__) ? window.__SHATEKI_ERRORS__ : [];
  const text = list.length > 0 ? list.join('\n') : 'エラーはありません';
  const ok = await copyTextToClipboard(text);
  hud.showToast(ok ? 'エラーログをコピーしました' : 'コピーに失敗しました');
});

clearErrorsBtn.addEventListener('click', () => {
  if (Array.isArray(window.__SHATEKI_ERRORS__)) {
    window.__SHATEKI_ERRORS__.length = 0;
  }
  refreshErrorLogUI();
  hud.showToast('エラーログをクリアしました');
});

async function copyTextToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {}
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const succeeded = document.execCommand('copy');
    document.body.removeChild(ta);
    return succeeded;
  } catch (_) {
    return false;
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// ==================== 起動時同期＆メインループ（60Hz固定ステップ） ====================
const handleResize = () => renderer.resize();
window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => {
  setTimeout(handleResize, 120);
});

input.setMode(progress.settings.mode);
syncModeUI();
syncMuteUI();
syncSlidersFromTuning();
hud.updatePoints(progress.points, false);
hud.updateAmmoLabel(initialEff.ammo.shortName);
updateShopAvailability();
refreshErrorLogUI();
saveManager.startAutoSave(10000);

let lastTimestamp = performance.now();
let accumulator = 0;

function frame(now) {
  try {
    const rawDt = Math.min(0.1, Math.max(0, (now - lastTimestamp) / 1000));
    lastTimestamp = now;
    accumulator += rawDt;

    let steps = 0;
    while (accumulator >= FIXED_DT && steps < 5) {
      fixedUpdate(FIXED_DT);
      accumulator -= FIXED_DT;
      steps++;
    }

    const eff = getEffectiveStats();
    hud.updateReload({
      reloadReady: state.reloadReady,
      reloadElapsed: state.reloadElapsed,
      effectiveReloadTime: eff.reloadTime,
      isHoldingBreath: input.isHoldingBreath,
      mode: input.mode,
    });

    const reloadProgress = state.reloadReady
      ? 1
      : clamp(state.reloadElapsed / Math.max(0.05, eff.reloadTime), 0, 1);

    renderer.render({
      time: state.time,
      prizes: world.prizes,
      activeBullet: world.activeBullet,
      particles: state.particles,
      rings: state.rings,
      popups: state.popups,
      reticleX: state.reticleX,
      reticleY: state.reticleY,
      isHoldingBreath: input.isHoldingBreath,
      isHighHover: state.isHighHover,
      isLowHover: state.isLowHover,
      mode: input.mode,
      isDirectAiming: input.isDirectAiming,
      directFingerStageX: input.directFingerStageX,
      directFingerStageY: input.directFingerStageY,
      celebrateFlash: state.celebrateFlash,
      shakeX: state.shakeX,
      shakeY: state.shakeY,
      gunRecoil: state.gunRecoil,
      gunCockAnim: state.gunCockAnim,
      reloadProgress,
      ammoSpec: eff.ammo,
    });
  } catch (err) {
    reportAppError('MainLoopError', err);
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
