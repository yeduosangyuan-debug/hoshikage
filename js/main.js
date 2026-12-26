import { DEFAULT_TUNING, STAGE_CONFIG } from './config/prizes.js?v=3.0';
import {
  computeEffectiveStats,
  getUpgradeCost,
  getUpgradeDef,
} from './config/upgrades.js?v=3.0';
import {
  DEFAULT_WEAPON_ID,
  getWeaponById,
  isWeaponAvailableToBuy,
  WEAPON_LIST,
} from './config/weapons.js?v=3.0';
import {
  calcShelfTotalBasePoints,
  createBullet,
  createShelfPrizes,
  inspectAimTarget,
  stepPhysics,
} from './engine/physics.js?v=3.0';
import { evaluateAmmoBallistics, PitManager } from './engine/pit.js?v=3.0';
import { AudioEngine } from './engine/audio.js?v=3.0';
import { InputController } from './engine/input.js?v=3.0';
import { StageRenderer } from './engine/renderer.js?v=3.0';
import { formatDuration, formatPoints, HudController } from './ui/hud.js?v=3.0';
import { SaveManager } from './ui/save.js?v=3.0';
import { countAffordableShopItems, ShopController } from './ui/shop.js?v=3.0';

const FIXED_DT = 1 / 60;
const BASE_SWAY_X = 15.5;
const BASE_SWAY_Y = 9.2;

// ==================== DOM参照 ====================
const canvas = document.getElementById('game-canvas');
const stageHint = document.getElementById('stage-hint');
const ammoHudBoxEl = document.getElementById('ammo-hud-box');
const ammoHudNameEl = document.getElementById('ammo-hud-name');
const ammoHudMetaEl = document.getElementById('ammo-hud-meta');
const ammoHudStatusEl = document.getElementById('ammo-hud-status');

const weaponBadgeBtn = document.getElementById('weapon-badge-btn');
const weaponBadgeIconEl = document.getElementById('weapon-badge-icon');
const weaponBadgeNameEl = document.getElementById('weapon-badge-name');
const weaponBadgeSwitchEl = document.getElementById('weapon-badge-switch');

const pitSlotsEl = document.getElementById('pit-slots');
const pitCountEl = document.getElementById('pit-count');
const pitSellBtn = document.getElementById('pit-sell-btn');
const pitCompressBtn = document.getElementById('pit-compress-btn');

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
const add50kBtn = document.getElementById('add-50k-btn');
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

// ==================== セーブ・ピット・武器アーセナル状態の初期化 ====================
const tuning = { ...DEFAULT_TUNING };

const progress = {
  points: 0,
  totalPoints: 0,
  upgrades: {},
  unlockedWeapons: [DEFAULT_WEAPON_ID],
  equippedWeaponId: DEFAULT_WEAPON_ID,
  stats: {},
  settings: { mode: 'B', muted: false },
};

let pit = new PitManager();

const saveManager = new SaveManager(() => {
  const pitSnapshot = pit.serialize();
  return {
    points: progress.points,
    totalPoints: progress.totalPoints,
    upgrades: { ...progress.upgrades },
    unlockedWeapons: [...progress.unlockedWeapons],
    equippedWeaponId: progress.equippedWeaponId,
    pitItems: pitSnapshot.pitItems,
    loadedAmmo: pitSnapshot.loadedAmmo,
    stats: { ...progress.stats },
    settings: {
      mode: input ? input.mode : progress.settings.mode,
      muted: audio ? audio.muted : progress.settings.muted,
    },
  };
});

function applyLoadedSave(data) {
  progress.points = data.points;
  progress.totalPoints = data.totalPoints;
  progress.upgrades = { ...data.upgrades };
  progress.unlockedWeapons = [...data.unlockedWeapons];
  progress.equippedWeaponId = data.equippedWeaponId;
  progress.stats = { ...data.stats };
  progress.settings = { ...data.settings };
  pit = new PitManager(data.pitItems, data.loadedAmmo);
}

applyLoadedSave(saveManager.load());

function getEffectiveStats() {
  return computeEffectiveStats(tuning, progress.upgrades, progress.equippedWeaponId);
}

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
  gravityPulses: [],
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
  drawCharge: 0,       // 弓引き絞り／異次元収束 (0..1)
  bowDrawSoundPlayed: false,
  stringTwang: 0,      // 弦振動減衰 (0..1)
  reticleX: STAGE_CONFIG.width * 0.5,
  reticleY: 205,
  isHighHover: false,
  isLowHover: false,
  gunRecoil: 0,
  gunCockAnim: 0,
  lastFiredAmmo: null,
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
  ammoHudBoxEl,
  ammoHudNameEl,
  ammoHudMetaEl,
  ammoHudStatusEl,
  weaponBadgeBtnEl: weaponBadgeBtn,
  weaponBadgeIconEl,
  weaponBadgeNameEl,
  weaponBadgeSwitchEl,
  pitSlotsEl,
  pitCountEl,
  sellBtnEl: pitSellBtn,
  compressBtnEl: pitCompressBtn,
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
    unlockedWeapons: progress.unlockedWeapons,
    equippedWeaponId: progress.equippedWeaponId,
  }),
  onBuyUpgrade: (upgradeId) => handlePurchaseUpgrade(upgradeId),
  onBuyWeapon: (weaponId) => handlePurchaseWeapon(weaponId),
  onEquipWeapon: (weaponId) => handleEquipWeapon(weaponId),
});

// ==================== 状態同期ヘルパー ====================
function syncPitAndAmmoUI() {
  const eff = getEffectiveStats();
  const activeAmmo = pit.getActiveAmmo();
  const ballistics = evaluateAmmoBallistics(
    activeAmmo,
    eff.baseDropForWeapon,
    eff.launchCapacity
  );

  hud.updateEquippedWeapon(eff.weapon, progress.unlockedWeapons.length);
  hud.updateAmmoHud(activeAmmo, ballistics, eff.weapon);
  hud.updatePit({
    items: pit.getItems(),
    pitCapacity: eff.pitCapacity,
    totalSellPt: pit.getTotalSellValue(),
    pressCapacity: eff.pressCapacity,
    hasCompressedAmmo: pit.hasCompressedAmmo(),
  });
}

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
  const affordable = countAffordableShopItems(
    progress.points,
    progress.upgrades,
    progress.unlockedWeapons
  );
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
  world.gravityPulses = [];
  world.restockTimer = 0;
  state.chainFallCounts.clear();
  if (hintMessage) {
    hud.showStageHint(hintMessage);
  }
}

// ==================== 武器購入＆ワンタップ持ち替え ====================
function handlePurchaseWeapon(weaponId) {
  try {
    audio.unlock();
    const weapon = getWeaponById(weaponId);
    const unlockedSet = new Set(progress.unlockedWeapons);
    if (!isWeaponAvailableToBuy(weapon, unlockedSet)) return;
    if (progress.points < weapon.cost) return;

    progress.points -= weapon.cost;
    progress.unlockedWeapons.push(weapon.id);
    progress.equippedWeaponId = weapon.id;

    state.gunCockAnim = 1.0;
    state.drawCharge = 0;
    state.reloadReady = true;
    state.reloadElapsed = getEffectiveStats().reloadTime;

    audio.playPurchase();
    audio.vibrate([16, 20, 26]);

    hud.updatePoints(progress.points, false);
    updateShopAvailability();
    syncPitAndAmmoUI();
    saveManager.saveNow();

    hud.showStageHint(`新武器「${weapon.name}」を解放＆装備！`, 2300);
  } catch (err) {
    reportAppError('PurchaseWeaponError', err);
  }
}

function handleEquipWeapon(weaponId) {
  try {
    audio.unlock();
    if (!progress.unlockedWeapons.includes(weaponId)) return;
    if (progress.equippedWeaponId === weaponId) return;

    progress.equippedWeaponId = weaponId;
    const weapon = getWeaponById(weaponId);
    state.gunCockAnim = 1.0;
    state.drawCharge = 0;
    state.reloadReady = true;
    state.reloadElapsed = getEffectiveStats().reloadTime;

    audio.playEquip();
    audio.vibrate(14);
    syncPitAndAmmoUI();
    saveManager.saveNow();
    hud.showStageHint(`装備切替：${weapon.name}`);
  } catch (err) {
    reportAppError('EquipWeaponError', err);
  }
}

// 銃右横の装備武器バッジ：解放済み武器が2つ以上ならワンタップ循環持ち替え、1つだけなら武器ショップを開く
weaponBadgeBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  if (progress.unlockedWeapons.length <= 1) {
    input.resetTouchStates();
    shop.open('weapons');
    return;
  }
  // 武器リストの並び順に沿って次の解放済み武器へ循環切替
  const orderedUnlocked = WEAPON_LIST.filter((w) =>
    progress.unlockedWeapons.includes(w.id)
  ).map((w) => w.id);
  const currIdx = orderedUnlocked.indexOf(progress.equippedWeaponId);
  const nextId = orderedUnlocked[(currIdx + 1) % orderedUnlocked.length];
  handleEquipWeapon(nextId);
});

// ==================== 回収ピット操作（売却／圧縮） ====================
pitSellBtn.addEventListener('click', () => {
  try {
    audio.unlock();
    const { soldCount, earnedPt } = pit.sellAll();
    if (soldCount <= 0) return;

    progress.stats.soldCount += soldCount;
    addPoints(earnedPt, true);
    audio.playPurchase();
    audio.vibrate([12, 16, 20]);
    syncPitAndAmmoUI();
    saveManager.saveNow();

    spawnPopup(
      STAGE_CONFIG.width * 0.5,
      STAGE_CONFIG.height - 92,
      `💰 売却 +${formatPoints(earnedPt)} Pt`,
      '#ffe57a',
      19,
      'rgba(255, 212, 70, 0.9)'
    );
    hud.showStageHint(`${soldCount}個を売却して +${formatPoints(earnedPt)} Pt！`);
  } catch (err) {
    reportAppError('PitSellError', err);
  }
});

pitCompressBtn.addEventListener('click', () => {
  try {
    audio.unlock();
    const eff = getEffectiveStats();
    const res = pit.compress(eff.pressCapacity, eff.pressDensityMul);
    if (!res.ok) {
      if (res.reason === 'already_loaded') {
        hud.showToast('圧縮弾がすでに装填されています');
      }
      return;
    }

    audio.playCompress();
    audio.vibrate([22, 18, 28]);
    state.gunCockAnim = 1.0;
    addScreenShake(2.6);
    syncPitAndAmmoUI();
    saveManager.saveNow();

    const ballistics = evaluateAmmoBallistics(
      res.ammo,
      eff.baseDropForWeapon,
      eff.launchCapacity
    );
    spawnPopup(
      STAGE_CONFIG.width * 0.5,
      STAGE_CONFIG.height - 96,
      `🗜️ ${res.ammo.name} [${res.ammo.materialSummary}]`,
      '#9be8ff',
      16,
      'rgba(110, 220, 255, 0.85)'
    );
    hud.showStageHint(
      `${res.usedCount}個を圧縮装填！ (${res.ammo.totalMass.toFixed(1)}kg / ${ballistics.statusLabel})`,
      2200
    );
  } catch (err) {
    reportAppError('PitCompressError', err);
  }
});

// ==================== 強化ショップ購入（プレス機・屋台） ====================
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
    updateShopAvailability();
    syncPitAndAmmoUI();

    if (upgradeId === 'prizeGrade') {
      refreshShelfWithCurrentUpgrades(true, `景品グレード Lv.${currentLv + 1} 解放！`);
    } else if (upgradeId === 'restock') {
      refreshShelfWithCurrentUpgrades(
        true,
        `陳列数 ${eff.shelfCapacity}個 / 補充 ${eff.restockDelay.toFixed(2)}秒`
      );
    } else if (upgradeId === 'pressCap') {
      hud.showStageHint(`プレス機強化：最大 ${eff.pressCapacity}個まで圧縮可能！`);
    } else if (upgradeId === 'pitCap') {
      hud.showStageHint(`ピット容量拡大：上限 ${eff.pitCapacity}個！`);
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
  const weapon = eff.weapon;
  const firedAmmo = pit.consumeActiveAmmoForShot();
  const ballistics = evaluateAmmoBallistics(
    firedAmmo,
    eff.baseDropForWeapon,
    eff.launchCapacity
  );

  // 弓・異次元系の引き絞り（チャージ）威力倍率を反映
  const drawBonusMul =
    weapon.drawPowerBonus > 0 ? 1 + weapon.drawPowerBonus * state.drawCharge : 1.0;
  const totalBulletPower = eff.baseBulletPower * firedAmmo.powerMultiplier * drawBonusMul;

  const normX = (state.reticleX - STAGE_CONFIG.width * 0.5) / (STAGE_CONFIG.width * 0.5);
  const muzzleX = STAGE_CONFIG.muzzleOrigin.x + normX * 22;
  const muzzleY = STAGE_CONFIG.muzzleOrigin.y - 58;

  world.activeBullet = createBullet(state.reticleX, state.reticleY, muzzleX, muzzleY, {
    drop: ballistics.effectiveDrop,
    power: totalBulletPower,
    ammoSpec: firedAmmo,
    weaponSpec: weapon,
  });

  state.lastFiredAmmo = firedAmmo;
  progress.stats.shotsFired += 1;
  if (firedAmmo.isCompressed) {
    progress.stats.compressedShots += 1;
    saveManager.scheduleSave(400);
  }

  state.reloadReady = false;
  state.reloadElapsed = 0;
  state.gunRecoil = 1.0;
  if (weapon.route === 'bow') {
    state.stringTwang = 1.0;
  }
  state.drawCharge = 0;
  state.bowDrawSoundPlayed = false;

  const heavyKick =
    (firedAmmo.isCompressed ? Math.min(3.5, firedAmmo.totalMass * 0.7) : 0) +
    Math.min(3.2, (weapon.powerMul - 1) * 1.1);
  addScreenShake(2.6 + heavyKick);

  // 系統別の発射パーティクル演出
  if (weapon.route === 'firearm') {
    spawnMuzzleSmoke(muzzleX, muzzleY, firedAmmo);
    if (weapon.ejectShell) {
      spawnEjectedShell(muzzleX + 14, muzzleY + 26, weapon.id === 'railgun');
    }
  } else if (weapon.route === 'exotic' && weapon.id !== 'catapult') {
    state.rings.push({
      x: muzzleX,
      y: muzzleY - 4,
      startRadius: 6,
      endRadius: 42,
      lineWidth: 2.6,
      color: weapon.colors.glow,
      life: 0.28,
      maxLife: 0.28,
    });
  }

  audio.playShoot(firedAmmo, weapon);
  audio.vibrate(firedAmmo.isCompressed || weapon.tier >= 3 ? 24 : 15);

  syncPitAndAmmoUI();
}

// ==================== 固定60Hz物理・演出更新 ====================
function fixedUpdate(dt) {
  state.time += dt;
  progress.stats.playTimeSec += dt;
  input.update(dt);

  const eff = getEffectiveStats();
  const weapon = eff.weapon;

  // 1. 息止め＆弓引き絞り（チャージ）進行
  const isDrawing =
    state.reloadReady &&
    ((input.mode === 'A' && input.isHoldingBreath) ||
      (input.mode === 'B' && input.isDirectAiming));

  if (isDrawing && weapon.drawPowerBonus > 0) {
    if (!state.bowDrawSoundPlayed && weapon.route === 'bow' && state.drawCharge > 0.08) {
      state.bowDrawSoundPlayed = true;
      audio.playBowDraw();
    }
    state.drawCharge = Math.min(1, state.drawCharge + dt * 1.45);
  } else {
    state.drawCharge = Math.max(0, state.drawCharge - dt * 5.0);
    if (state.drawCharge < 0.05) {
      state.bowDrawSoundPlayed = false;
    }
  }

  // 引き絞り中は手ブレ安定性もさらに向上
  const drawCalmFactor =
    weapon.route === 'bow' && state.drawCharge > 0.2 ? 1 - state.drawCharge * 0.28 : 1.0;
  const targetBreath = (input.isHoldingBreath ? eff.breathSwayRatio : 1.0) * drawCalmFactor;
  state.breathFactor += (targetBreath - state.breathFactor) * Math.min(1, dt * 11);

  // 2. 8の字リサージュ曲線＋微ノイズによる手ブレ
  const t = state.time;
  const swayAmp = eff.swayStrength * state.breathFactor;
  const noiseX = Math.sin(t * 3.7 + 0.4) * 0.18 + Math.sin(t * 6.1 + 1.9) * 0.08;
  const noiseY = Math.cos(t * 4.3 + 1.1) * 0.18 + Math.sin(t * 5.7 + 0.3) * 0.08;
  const swayX = (Math.sin(t * 1.18) + noiseX) * BASE_SWAY_X * swayAmp;
  const swayY = (Math.sin(t * 2.36) * 0.62 + noiseY) * BASE_SWAY_Y * swayAmp;

  state.reticleX = clamp(input.aimX + swayX, 12, STAGE_CONFIG.width - 12);
  state.reticleY = clamp(input.aimY + swayY, 44, STAGE_CONFIG.height - 46);

  // 3. ハイショット／ローショットホバー判定（対物ライフル等は sweetZoneBonus でわずかに広い）
  const hover = inspectAimTarget(
    world.prizes,
    state.reticleX,
    state.reticleY,
    weapon.sweetZoneBonus || 0
  );
  state.isHighHover = Boolean(hover && hover.isHighShot);
  state.isLowHover = Boolean(hover && hover.isLowShot);

  // 4. 銃・弦・祝福フラッシュ減衰
  if (state.gunRecoil > 0) {
    state.gunRecoil = Math.max(0, state.gunRecoil - dt * 5.4);
  }
  if (state.gunCockAnim > 0) {
    state.gunCockAnim = Math.max(0, state.gunCockAnim - dt * 4.2);
  }
  if (state.stringTwang > 0) {
    state.stringTwang = Math.max(0, state.stringTwang - dt * 3.2);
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

  // 6. 装填進行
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
    const ammo = ev.ammoSpec;
    const weapon = ev.weaponSpec;
    const punchTier =
      (ammo && ammo.isCompressed ? (ammo.totalMass >= 3.5 ? 3 : ammo.totalMass >= 1.8 ? 2 : 1) : 0) +
      (weapon && weapon.tier >= 3 ? 1 : 0);

    state.hitstopTimer = isCritical ? 0.05 : 0.03;
    addScreenShake((isCritical ? 5.0 : 2.8) + Math.min(3, punchTier) * 0.65);
    audio.playHit(ev.material, isCritical, Math.min(3, punchTier));
    audio.vibrate(isCritical ? [20, 20, 32] : 22);

    if (ev.isPiercedHit) {
      spawnSweetSparks(ev.x, ev.y, ['#ffffff', '#ffe07a', '#5ce8ff']);
      spawnPopup(ev.x, ev.y - 18, 'PIERCE!', '#9bf3ff', 15, 'rgba(110, 235, 255, 0.85)');
    } else if (ev.isHighShot) {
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

    if (ev.hasSpinBoost && !ev.isPiercedHit) {
      spawnHitDust(ev.x, ev.y, '#ffd479', 7);
    }
  } else if (ev.type === 'glass_shock') {
    audio.playGlassShatter();
    spawnGlassShards(ev.x, ev.y);
    addScreenShake(4.2);
    if (ev.affectedCount > 0) {
      spawnPopup(
        ev.x,
        ev.y - 34,
        `SHATTER! ×${ev.affectedCount}`,
        '#9be8ff',
        14,
        'rgba(120, 232, 255, 0.85)'
      );
    }
  } else if (ev.type === 'weapon_shock') {
    audio.playMagicWave();
    state.rings.push({
      x: ev.x,
      y: ev.y,
      startRadius: 10,
      endRadius: ev.radius * 0.85,
      lineWidth: 3.6,
      color: ev.color || '#c07bff',
      life: 0.4,
      maxLife: 0.4,
    });
    spawnSweetSparks(ev.x, ev.y, [ev.color || '#c07bff', '#ffffff', '#ffe07a']);
    addScreenShake(4.4);
    if (ev.affectedCount > 0 && ev.weaponId !== 'catapult') {
      const label = ev.weaponId === 'plasma_cannon' ? 'PLASMA WAVE!' : 'RUNE WAVE!';
      spawnPopup(ev.x, ev.y - 34, label, ev.color || '#e4b8ff', 14, 'rgba(192, 123, 255, 0.85)');
    }
  } else if (ev.type === 'gravity_pulse') {
    audio.playGravityPulse();
    state.rings.push({
      x: ev.x,
      y: ev.y,
      startRadius: 96,
      endRadius: 8,
      lineWidth: 3.4,
      color: '#b68aff',
      life: 0.16,
      maxLife: 0.16,
    });
    spawnPopup(ev.x, ev.y - 36, 'GRAVITY!', '#d4b8ff', 16, 'rgba(160, 108, 255, 0.9)');
  } else if (ev.type === 'gravity_burst') {
    state.rings.push({
      x: ev.x,
      y: ev.y,
      startRadius: 10,
      endRadius: 145,
      lineWidth: 4.0,
      color: '#ffd866',
      life: 0.42,
      maxLife: 0.42,
    });
    spawnSweetSparks(ev.x, ev.y, ['#ffd866', '#b68aff', '#ffffff']);
    addScreenShake(5.5);
  } else if (ev.type === 'pierce') {
    audio.playPierce();
  } else if (ev.type === 'miss') {
    audio.playMiss();
    spawnCorkBounce(ev.x, ev.y);
  } else if (ev.type === 'domino_hit') {
    audio.playDominoHit(ev.material);
    spawnHitDust(ev.x, ev.y, '#ffe4a8', 8);
    addScreenShake(2.2);
  } else if (ev.type === 'fall_start') {
    progress.stats.drops += 1;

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

    const eff = getEffectiveStats();
    const pitResult = pit.addFallenPrize(
      {
        prize: ev.prize,
        chainCount,
        isOneShot: ev.isOneShot,
        isWobbleFinish: ev.isWobbleFinish,
      },
      eff.pitCapacity
    );

    if (!pitResult.stored && pitResult.overflowAutoSoldPt > 0) {
      progress.stats.soldCount += 1;
      addPoints(pitResult.overflowAutoSoldPt, true);
      hud.showStageHint(`ピット満杯！自動売却 +${formatPoints(pitResult.overflowAutoSoldPt)} Pt`);
    }

    syncPitAndAmmoUI();
    saveManager.scheduleSave();

    spawnDropCelebration(ev.x, ev.y, ev.fallDir, chainCount);
    state.celebrateFlash = Math.min(1, chainCount >= 2 ? 0.95 : 0.65);
    audio.playPrizeGet(chainCount);
    audio.vibrate(chainCount >= 2 ? [18, 25, 30, 25, 40] : [20, 25, 32]);
    addScreenShake(chainCount >= 2 ? 5.6 : 4.2);

    const item = pitResult.item;
    const labelText = pitResult.stored
      ? `IN PIT! (${formatPoints(item.sellPt)}Pt)`
      : `満杯売却 +${formatPoints(item.sellPt)}Pt`;
    spawnPopup(
      ev.x,
      ev.y - 16,
      labelText,
      pitResult.stored ? '#a8f5c8' : '#ffe57a',
      chainCount >= 2 ? 18 : 16,
      'rgba(143, 240, 179, 0.85)'
    );

    if (item.bonusTags.length > 0) {
      spawnPopup(
        ev.x,
        ev.y - 36,
        item.bonusTags.join(' '),
        chainCount >= 2 ? '#ff8a4c' : '#9be8ff',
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
function spawnEjectedShell(x, y, isEnergyVent = false) {
  if (isEnergyVent) {
    for (let i = 0; i < 6; i++) {
      state.particles.push({
        kind: 'spark',
        x,
        y,
        vx: 75 + Math.random() * 80,
        vy: -50 - Math.random() * 45,
        gravity: 160,
        size: 2.0,
        color: '#8cf2ff',
        life: 0.28 + Math.random() * 0.14,
        maxLife: 0.42,
      });
    }
    return;
  }
  state.particles.push({
    kind: 'shell',
    x,
    y,
    vx: 105 + Math.random() * 45,
    vy: -135 - Math.random() * 40,
    gravity: 460,
    rot: Math.random() * Math.PI,
    rotSpeed: 16 + Math.random() * 8,
    color: '#f2c14e',
    life: 0.55,
    maxLife: 0.55,
  });
}

function spawnMuzzleSmoke(x, y, ammo) {
  const isCompressed = Boolean(ammo && ammo.isCompressed);
  const count = isCompressed ? 10 : 6;
  for (let i = 0; i < count; i++) {
    state.particles.push({
      kind: 'smoke',
      x: x + (Math.random() - 0.5) * 8,
      y: y + (Math.random() - 0.5) * 4,
      vx: (Math.random() - 0.5) * (isCompressed ? 64 : 42),
      vy: -35 - Math.random() * (isCompressed ? 65 : 45),
      gravity: -10,
      size: 4 + Math.random() * 4,
      color: isCompressed ? 'rgba(255, 232, 185, 0.62)' : 'rgba(245, 240, 232, 0.55)',
      life: 0.28 + Math.random() * 0.16,
      maxLife: 0.44,
    });
  }
}

function spawnGlassShards(x, y) {
  state.rings.push({
    x,
    y,
    startRadius: 10,
    endRadius: 118,
    lineWidth: 3.4,
    color: '#9beeff',
    life: 0.38,
    maxLife: 0.38,
  });

  const colors = ['#e6fdff', '#8ee6ff', '#48bce8', '#ffffff'];
  for (let i = 0; i < 20; i++) {
    const angle = (Math.PI * 2 * i) / 20 + (Math.random() - 0.5) * 0.25;
    const speed = 85 + Math.random() * 145;
    state.particles.push({
      kind: 'shard',
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 35,
      gravity: 280,
      drag: 1.4,
      size: 3.2 + Math.random() * 2.6,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 16,
      color: colors[i % colors.length],
      life: 0.45 + Math.random() * 0.25,
      maxLife: 0.7,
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
    x: clamp(x, 68, STAGE_CONFIG.width - 68),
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
    <div class="stat-item"><span>解放武器</span><strong>${progress.unlockedWeapons.length} / ${WEAPON_LIST.length}</strong></div>
    <div class="stat-item"><span>総発射 / 命中</span><strong>${s.shotsFired} (${acc}%)</strong></div>
    <div class="stat-item"><span>総落下 / 売却</span><strong>${s.drops} / ${s.soldCount}</strong></div>
    <div class="stat-item"><span>圧縮弾発射</span><strong>${s.compressedShots} 回</strong></div>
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
    syncPitAndAmmoUI();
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

add50kBtn.addEventListener('click', () => {
  audio.unlock();
  addPoints(50000, true);
  saveManager.saveNow();
  renderStatsSummary();
  hud.showToast('+50,000 Pt 追加しました');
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
  syncPitAndAmmoUI();
  hud.showToast('初期パラメータに戻しました');
});

copyParamsBtn.addEventListener('click', async () => {
  const eff = getEffectiveStats();
  const ammo = pit.getActiveAmmo();
  const ballistics = evaluateAmmoBallistics(ammo, eff.baseDropForWeapon, eff.launchCapacity);
  const payload = [
    `[縁日射的 調整パラメータ]`,
    `装備武器: ${eff.weapon.name} (${eff.weapon.ammoName})`,
    `操作モード: モード${input.mode}`,
    `照準感度: ${tuning.aimSensitivity.toFixed(2)}`,
    `手ブレの強さ: ${tuning.swayStrength.toFixed(2)} (実効 ${eff.swayStrength.toFixed(2)})`,
    `弾の威力: ${tuning.bulletPower.toFixed(2)} (装填 ${ammo.name} / 総合×${(eff.weaponPowerMul * ammo.powerMultiplier).toFixed(2)})`,
    `装填時間: ${tuning.reloadTime.toFixed(2)}秒 (実効 ${eff.reloadTime.toFixed(2)}秒)`,
    `弾道ドロップ量: ${Math.round(tuning.bulletDrop)}px (現在 ${ballistics.effectiveDrop}px / ${ballistics.statusLabel})`,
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
    hud.updatePoints(progress.points, false);
    updateShopAvailability();
    syncPitAndAmmoUI();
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
updateShopAvailability();
syncPitAndAmmoUI();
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
      weapon: eff.weapon,
    });

    const reloadProgress = state.reloadReady
      ? 1
      : clamp(state.reloadElapsed / Math.max(0.05, eff.reloadTime), 0, 1);

    renderer.render({
      time: state.time,
      weapon: eff.weapon,
      prizes: world.prizes,
      activeBullet: world.activeBullet,
      particles: state.particles,
      rings: state.rings,
      popups: state.popups,
      reticleX: state.reticleX,
      reticleY: state.reticleY,
      isHoldingBreath: input.isHoldingBreath,
      drawCharge: state.drawCharge,
      stringTwang: state.stringTwang,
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
      ammoSpec: pit.getActiveAmmo(),
      lastFiredAmmo: state.lastFiredAmmo,
    });
  } catch (err) {
    reportAppError('MainLoopError', err);
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
