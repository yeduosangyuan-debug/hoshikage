import { DEFAULT_CONTROL_MODE, DEFAULT_TUNING, STAGE_CONFIG } from './config/prizes.js';
import {
  createBullet,
  createShelfPrizes,
  inspectAimTarget,
  stepPhysics,
} from './engine/physics.js';
import { AudioEngine } from './engine/audio.js';
import { InputController } from './engine/input.js';
import { StageRenderer } from './engine/renderer.js';

const FIXED_DT = 1 / 60;
const BASE_SWAY_X = 15.5;
const BASE_SWAY_Y = 9.2;
const BREATH_SWAY_RATIO = 0.22; // 息止め時は手ブレを1/4以下に減少

// ==================== DOM参照 ====================
const canvas = document.getElementById('game-canvas');
const stageHint = document.getElementById('stage-hint');
const reloadFill = document.getElementById('reload-fill');
const reloadStatusText = document.getElementById('reload-status-text');
const dropCountEl = document.getElementById('drop-count');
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

const debugOverlay = document.getElementById('debug-overlay');
const debugCloseBtn = document.getElementById('debug-close-btn');
const copyParamsBtn = document.getElementById('copy-params-btn');
const resetParamsBtn = document.getElementById('reset-params-btn');
const copyErrorsBtn = document.getElementById('copy-errors-btn');
const clearErrorsBtn = document.getElementById('clear-errors-btn');
const errorLogOutput = document.getElementById('error-log-output');
const errorCountEl = document.getElementById('error-count');
const toastEl = document.getElementById('toast');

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

// ==================== ゲーム状態 ====================
const tuning = { ...DEFAULT_TUNING };

const world = {
  prizes: createShelfPrizes(false),
  activeBullet: null,
  restockTimer: 0,
};

const state = {
  time: 0,
  dropCount: 0,
  reloadElapsed: DEFAULT_TUNING.reloadTime,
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

const audio = new AudioEngine();
const renderer = new StageRenderer(canvas);
renderer.resize();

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

// ==================== 射撃シーケンス（常に1発のみ） ====================
function tryFireShot() {
  audio.unlock();

  if (!state.reloadReady) return;
  if (world.activeBullet && !world.activeBullet.resolved) return;

  const normX = (state.reticleX - STAGE_CONFIG.width * 0.5) / (STAGE_CONFIG.width * 0.5);
  const muzzleX = STAGE_CONFIG.muzzleOrigin.x + normX * 22;
  const muzzleY = STAGE_CONFIG.muzzleOrigin.y - 54;

  world.activeBullet = createBullet(state.reticleX, state.reticleY, muzzleX, muzzleY, tuning);

  state.reloadReady = false;
  state.reloadElapsed = 0;

  state.gunRecoil = 1.0;
  addScreenShake(3.2);
  spawnMuzzleSmoke(muzzleX, muzzleY);
  audio.playShoot();
  audio.vibrate(15);
}

// ==================== 固定60Hz物理・演出更新 ====================
function fixedUpdate(dt) {
  state.time += dt;
  input.update(dt);

  // 1. 息止め補間（手ブレ減少）
  const targetBreath = input.isHoldingBreath ? BREATH_SWAY_RATIO : 1.0;
  state.breathFactor += (targetBreath - state.breathFactor) * Math.min(1, dt * 11);

  // 2. 8の字リサージュ曲線＋微ノイズによる手ブレ（スウェイ）
  const t = state.time;
  const swayAmp = tuning.swayStrength * state.breathFactor;
  const noiseX = Math.sin(t * 3.7 + 0.4) * 0.18 + Math.sin(t * 6.1 + 1.9) * 0.08;
  const noiseY = Math.cos(t * 4.3 + 1.1) * 0.18 + Math.sin(t * 5.7 + 0.3) * 0.08;
  const swayX = (Math.sin(t * 1.18) + noiseX) * BASE_SWAY_X * swayAmp;
  const swayY = (Math.sin(t * 2.36) * 0.62 + noiseY) * BASE_SWAY_Y * swayAmp;

  state.reticleX = clamp(input.aimX + swayX, 12, STAGE_CONFIG.width - 12);
  state.reticleY = clamp(input.aimY + swayY, 44, STAGE_CONFIG.height - 46);

  // 3. ハイショット（上1/5）／ローショット（下1/5）ホバー判定（カメラズームは固定で視界安定）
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

  // 6. 装填（コッキング）進行
  if (!state.reloadReady) {
    state.reloadElapsed += dt;
    if (state.reloadElapsed >= tuning.reloadTime) {
      state.reloadElapsed = tuning.reloadTime;
      state.reloadReady = true;
      state.gunCockAnim = 1.0;
      audio.playCock();
      triggerReloadReadyFlash();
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
  const events = stepPhysics(world, dt, tuning);
  for (const ev of events) {
    handlePhysicsEvent(ev);
  }
}

function handlePhysicsEvent(ev) {
  if (ev.type === 'hit') {
    const isCritical = ev.isHighShot || ev.isLowShot;
    state.hitstopTimer = isCritical ? 0.05 : 0.03;
    addScreenShake(isCritical ? 5.0 : 2.8);
    audio.playHit(ev.material, isCritical);
    audio.vibrate(isCritical ? [20, 20, 32] : 22);

    if (ev.isHighShot) {
      spawnSweetSparks(ev.x, ev.y, ['#fff5b8', '#ffd447', '#ffae33']);
      spawnPopup(ev.x, ev.y - 16, 'HIGH SHOT!', '#ffe066', 16, 'rgba(255, 210, 60, 0.75)');
    } else if (ev.isLowShot) {
      spawnSweetSparks(ev.x, ev.y, ['#ffe4c4', '#ff9d5c', '#ff5733']);
      spawnPopup(ev.x, ev.y - 14, 'LOW SHOT!', '#ff9252', 16, 'rgba(255, 110, 50, 0.75)');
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
    state.dropCount += 1;
    dropCountEl.textContent = String(state.dropCount);
    triggerDropCounterPop();

    let chainCount = 1;
    if (ev.chainId) {
      chainCount = (state.chainFallCounts.get(ev.chainId) || 0) + 1;
      state.chainFallCounts.set(ev.chainId, chainCount);
      if (state.chainFallCounts.size > 32) {
        const oldestKey = state.chainFallCounts.keys().next().value;
        state.chainFallCounts.delete(oldestKey);
      }
    }

    // 豪華な落下演出（紙吹雪・キラキラ星・二重リング・祝福フラッシュ・獲得ジングル）
    spawnDropCelebration(ev.x, ev.y, ev.fallDir, chainCount);
    state.celebrateFlash = Math.min(1, chainCount >= 2 ? 0.95 : 0.65);
    audio.playPrizeGet(chainCount);
    audio.vibrate(chainCount >= 2 ? [18, 25, 30, 25, 40] : [20, 25, 32]);
    addScreenShake(chainCount >= 2 ? 5.6 : 4.2);

    if (chainCount >= 2) {
      spawnPopup(ev.x, ev.y - 22, `${chainCount} CHAIN!`, '#ff8a4c', 22, 'rgba(255, 120, 40, 0.9)');
    } else if (ev.fallDir === 'front') {
      spawnPopup(ev.x, ev.y - 18, '前倒れ GET!', '#9be8ff', 19, 'rgba(110, 220, 255, 0.85)');
    } else {
      spawnPopup(ev.x, ev.y - 18, 'GET!', '#ffe57a', 21, 'rgba(255, 215, 70, 0.85)');
    }
  } else if (ev.type === 'fall_land') {
    audio.playFallLand(ev.material);
    audio.vibrate(18);
    addScreenShake(2.8);
  } else if (ev.type === 'restock') {
    audio.playRestock();
    showStageHint('新しい景品を並べました');
  }
}

// ==================== パーティクル・リング・ポップアップ演出 ====================
function spawnMuzzleSmoke(x, y) {
  for (let i = 0; i < 6; i++) {
    state.particles.push({
      kind: 'smoke',
      x: x + (Math.random() - 0.5) * 8,
      y: y + (Math.random() - 0.5) * 4,
      vx: (Math.random() - 0.5) * 42,
      vy: -35 - Math.random() * 45,
      gravity: -10,
      size: 4 + Math.random() * 4,
      color: 'rgba(245, 240, 232, 0.55)',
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

/**
 * 景品落下時の豪華演出（縁日紙吹雪＋キラキラ星＋光の衝撃波リング）
 */
function spawnDropCelebration(x, y, fallDir, chainCount) {
  const isChain = chainCount >= 2;
  const ringMainColor = isChain ? '#ff7b42' : fallDir === 'front' ? '#7ce8ff' : '#ffe066';

  // 1. 広がる光の衝撃波リング（2重）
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

  // 2. カラフルな縁日紙吹雪（ひらひら回転しながら舞う）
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

  // 3. 放射状のキラキラ十字スター粒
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
    x: clamp(x, 54, STAGE_CONFIG.width - 54),
    y: clamp(y, 58, STAGE_CONFIG.height - 80),
    text,
    color,
    size,
    glow,
    vy: -42,
    life: 0.9,
    maxLife: 0.9,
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
    pop.vy *= Math.exp(-3.5 * dt);
  }
}

function addScreenShake(amount) {
  state.shakeIntensity = Math.min(9, Math.max(state.shakeIntensity, amount));
}

// ==================== HUD・ステータス更新 ====================
let reloadFlashTimer = null;
function triggerReloadReadyFlash() {
  reloadFill.classList.add('ready-flash');
  clearTimeout(reloadFlashTimer);
  reloadFlashTimer = setTimeout(() => {
    reloadFill.classList.remove('ready-flash');
  }, 180);
}

let dropPopTimer = null;
function triggerDropCounterPop() {
  dropCountEl.classList.remove('pop');
  // 強制リフローで連続落下でも毎回アニメーション発火
  void dropCountEl.offsetWidth;
  dropCountEl.classList.add('pop');
  clearTimeout(dropPopTimer);
  dropPopTimer = setTimeout(() => {
    dropCountEl.classList.remove('pop');
  }, 320);
}

let hintTimer = null;
function showStageHint(msg) {
  stageHint.textContent = msg;
  stageHint.classList.add('visible');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => {
    stageHint.classList.remove('visible');
  }, 1700);
}

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 1800);
}

function syncHud() {
  const progress = state.reloadReady
    ? 1
    : clamp(state.reloadElapsed / Math.max(0.05, tuning.reloadTime), 0, 1);

  reloadFill.style.transform = `scaleX(${progress.toFixed(4)})`;

  if (state.reloadReady) {
    reloadStatusText.textContent = '準備OK';
    reloadStatusText.classList.remove('reloading');
    fireBtn.classList.remove('reloading');
    if (input.isHoldingBreath && input.mode === 'A') {
      fireBtnLabel.textContent = '狙う';
      fireBtnSub.textContent = '離して発射!';
    } else {
      fireBtnLabel.textContent = '撃つ';
      fireBtnSub.textContent = '長押し:息止め';
    }
  } else {
    reloadStatusText.textContent = '装填中…';
    reloadStatusText.classList.add('reloading');
    fireBtn.classList.add('reloading');
    fireBtnLabel.textContent = '装填';
    fireBtnSub.textContent = `${Math.max(0, tuning.reloadTime - state.reloadElapsed).toFixed(2)}s`;
  }
}

function syncModeUI() {
  modeToggleBtn.textContent = input.mode === 'A' ? 'モードA' : 'モードB';
  modeAPanel.classList.toggle('hidden', input.mode !== 'A');
  modeBPanel.classList.toggle('hidden', input.mode !== 'B');
}

// ==================== 操作モード切替・景品リセット ====================
modeToggleBtn.addEventListener('click', () => {
  audio.unlock();
  const nextMode = input.mode === 'A' ? 'B' : 'A';
  input.setMode(nextMode);
  syncModeUI();
  showStageHint(
    nextMode === 'A'
      ? 'モードA：トラックパッド＋撃つボタン'
      : 'モードB：画面を直接ドラッグして離すと発射'
  );
});

resetPrizesBtn.addEventListener('click', () => {
  audio.unlock();
  world.prizes = createShelfPrizes(true);
  world.activeBullet = null;
  world.restockTimer = 0;
  state.chainFallCounts.clear();
  audio.playRestock();
  showStageHint('景品を並べ直しました');
});

// ==================== デバッグ調整パネル＆エラーログ ====================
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
    if (key === 'reloadTime' && state.reloadElapsed >= tuning.reloadTime) {
      state.reloadElapsed = tuning.reloadTime;
      state.reloadReady = true;
    }
  });
});

debugToggleBtn.addEventListener('click', () => {
  audio.unlock();
  input.resetTouchStates();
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

resetParamsBtn.addEventListener('click', () => {
  Object.assign(tuning, DEFAULT_TUNING);
  syncSlidersFromTuning();
  showToast('初期パラメータに戻しました');
});

copyParamsBtn.addEventListener('click', async () => {
  const payload = [
    `[縁日射的 調整パラメータ]`,
    `操作モード: モード${input.mode}`,
    `照準感度: ${tuning.aimSensitivity.toFixed(2)}`,
    `手ブレの強さ: ${tuning.swayStrength.toFixed(2)}`,
    `弾の威力: ${tuning.bulletPower.toFixed(2)}`,
    `装填時間: ${tuning.reloadTime.toFixed(2)}秒`,
    `弾道ドロップ量: ${Math.round(tuning.bulletDrop)}px`,
  ].join('\n');

  const ok = await copyTextToClipboard(payload);
  showToast(ok ? '現在値をコピーしました' : 'コピーに失敗しました');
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
  showToast(ok ? 'エラーログをコピーしました' : 'コピーに失敗しました');
});

clearErrorsBtn.addEventListener('click', () => {
  if (Array.isArray(window.__SHATEKI_ERRORS__)) {
    window.__SHATEKI_ERRORS__.length = 0;
  }
  refreshErrorLogUI();
  showToast('エラーログをクリアしました');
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

// ==================== リサイズ対応＆メインループ（60Hz固定ステップ） ====================
const handleResize = () => renderer.resize();
window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => {
  setTimeout(handleResize, 120);
});

input.setMode(DEFAULT_CONTROL_MODE);
syncModeUI();
syncSlidersFromTuning();
refreshErrorLogUI();
syncHud();

let lastTimestamp = performance.now();
let accumulator = 0;

function frame(now) {
  const rawDt = Math.min(0.1, Math.max(0, (now - lastTimestamp) / 1000));
  lastTimestamp = now;
  accumulator += rawDt;

  let steps = 0;
  while (accumulator >= FIXED_DT && steps < 5) {
    fixedUpdate(FIXED_DT);
    accumulator -= FIXED_DT;
    steps++;
  }

  syncHud();

  const reloadProgress = state.reloadReady
    ? 1
    : clamp(state.reloadElapsed / Math.max(0.05, tuning.reloadTime), 0, 1);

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
  });

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
