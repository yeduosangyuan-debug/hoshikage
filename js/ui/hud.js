/**
 * ポイント数値フォーマット・装備中武器バッジ・装備中弾/矢バッジ・装填ゲージHUD管理
 */

import { AMMO_ROUTE_LABELS } from '../config/ammo.js?v=4.0';
import { WEAPON_ROUTES } from '../config/weapons.js?v=4.0';

const ROUTE_ICON_MAP = Object.fromEntries(WEAPON_ROUTES.map((r) => [r.id, r.icon]));

export function formatPoints(value) {
  const n = Math.max(0, Math.floor(Number(value) || 0));
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1_000).toFixed(1)}K`;
  if (n < 1_000_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n < 1_000_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  return `${(n / 1_000_000_000_000).toFixed(1)}T`;
}

export function formatDuration(seconds) {
  const sec = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}分${String(s).padStart(2, '0')}秒`;
}

export class HudController {
  constructor({
    pointsEl,
    ammoLabelEl,
    ammoBadgeBtnEl,
    ammoBadgeIconEl,
    ammoBadgeNameEl,
    ammoBadgeMetaEl,
    ammoBadgeSwitchEl,
    weaponBadgeBtnEl,
    weaponBadgeIconEl,
    weaponBadgeNameEl,
    weaponBadgeSwitchEl,
    reloadFillEl,
    reloadStatusEl,
    fireBtnEl,
    fireBtnLabelEl,
    fireBtnSubEl,
    shopBadgeEl,
    stageHintEl,
    toastEl,
  }) {
    this.pointsEl = pointsEl;
    this.ammoLabelEl = ammoLabelEl;
    this.ammoBadgeBtnEl = ammoBadgeBtnEl;
    this.ammoBadgeIconEl = ammoBadgeIconEl;
    this.ammoBadgeNameEl = ammoBadgeNameEl;
    this.ammoBadgeMetaEl = ammoBadgeMetaEl;
    this.ammoBadgeSwitchEl = ammoBadgeSwitchEl;
    this.weaponBadgeBtnEl = weaponBadgeBtnEl;
    this.weaponBadgeIconEl = weaponBadgeIconEl;
    this.weaponBadgeNameEl = weaponBadgeNameEl;
    this.weaponBadgeSwitchEl = weaponBadgeSwitchEl;
    this.reloadFillEl = reloadFillEl;
    this.reloadStatusEl = reloadStatusEl;
    this.fireBtnEl = fireBtnEl;
    this.fireBtnLabelEl = fireBtnLabelEl;
    this.fireBtnSubEl = fireBtnSubEl;
    this.shopBadgeEl = shopBadgeEl;
    this.stageHintEl = stageHintEl;
    this.toastEl = toastEl;

    this.lastDisplayedPoints = -1;
    this.pointsPopTimer = null;
    this.reloadFlashTimer = null;
    this.hintTimer = null;
    this.toastTimer = null;
  }

  updatePoints(points, animate = false) {
    const rounded = Math.max(0, Math.floor(points || 0));
    if (rounded !== this.lastDisplayedPoints) {
      this.lastDisplayedPoints = rounded;
      this.pointsEl.textContent = formatPoints(rounded);
      if (animate) {
        this.pointsEl.classList.remove('pop');
        void this.pointsEl.offsetWidth;
        this.pointsEl.classList.add('pop');
        clearTimeout(this.pointsPopTimer);
        this.pointsPopTimer = setTimeout(() => {
          this.pointsEl.classList.remove('pop');
        }, 300);
      }
    }
  }

  /**
   * 装備中武器バッジ（右横）と装填中弾・矢バッジ（左横）を同期更新
   */
  updateLoadoutBadges({ weapon, ammo, totalPowerMul, unlockedWeaponCount, unlockedRouteAmmoCount }) {
    if (weapon) {
      if (this.weaponBadgeIconEl) {
        this.weaponBadgeIconEl.textContent = ROUTE_ICON_MAP[weapon.route] || '🔫';
      }
      if (this.weaponBadgeNameEl) {
        this.weaponBadgeNameEl.textContent = weapon.shortName;
      }
      if (this.weaponBadgeSwitchEl) {
        this.weaponBadgeSwitchEl.textContent = unlockedWeaponCount > 1 ? '⇄' : '強化';
      }
    }

    if (ammo) {
      const rLabel = AMMO_ROUTE_LABELS[ammo.route] || AMMO_ROUTE_LABELS.firearm;
      if (this.ammoLabelEl) {
        this.ammoLabelEl.textContent = ammo.shortName;
      }
      if (this.ammoBadgeIconEl) {
        this.ammoBadgeIconEl.textContent = rLabel.icon;
      }
      if (this.ammoBadgeNameEl) {
        this.ammoBadgeNameEl.textContent = ammo.shortName;
      }
      if (this.ammoBadgeMetaEl) {
        this.ammoBadgeMetaEl.textContent = `威力×${(totalPowerMul || 1).toFixed(1)}`;
      }
      if (this.ammoBadgeSwitchEl) {
        this.ammoBadgeSwitchEl.textContent = unlockedRouteAmmoCount > 1 ? '⇄' : '強化';
      }
    }
  }

  updateShopBadge(affordableCount) {
    if (!this.shopBadgeEl) return;
    if (affordableCount > 0) {
      this.shopBadgeEl.textContent = String(affordableCount);
      this.shopBadgeEl.classList.remove('hidden');
    } else {
      this.shopBadgeEl.classList.add('hidden');
    }
  }

  updateReload({ reloadReady, reloadElapsed, effectiveReloadTime, isHoldingBreath, mode, weapon }) {
    const progress = reloadReady
      ? 1
      : Math.max(0, Math.min(1, reloadElapsed / Math.max(0.05, effectiveReloadTime)));

    this.reloadFillEl.style.transform = `scaleX(${progress.toFixed(4)})`;

    const isBow = weapon && weapon.route === 'bow';
    if (reloadReady) {
      this.reloadStatusEl.textContent = 'OK';
      this.reloadStatusEl.classList.remove('reloading');
      this.fireBtnEl.classList.remove('reloading');
      if (isHoldingBreath && mode === 'A') {
        this.fireBtnLabelEl.textContent = isBow ? '引く' : '狙う';
        this.fireBtnSubEl.textContent = '離して発射!';
      } else {
        this.fireBtnLabelEl.textContent = '撃つ';
        this.fireBtnSubEl.textContent = isBow ? '長押し:引き絞り' : '長押し:息止め';
      }
    } else {
      this.reloadStatusEl.textContent = '装填';
      this.reloadStatusEl.classList.add('reloading');
      this.fireBtnEl.classList.add('reloading');
      this.fireBtnLabelEl.textContent = '装填';
      this.fireBtnSubEl.textContent = `${Math.max(0, effectiveReloadTime - reloadElapsed).toFixed(2)}s`;
    }
  }

  triggerReloadReadyFlash() {
    this.reloadFillEl.classList.add('ready-flash');
    clearTimeout(this.reloadFlashTimer);
    this.reloadFlashTimer = setTimeout(() => {
      this.reloadFillEl.classList.remove('ready-flash');
    }, 180);
  }

  showStageHint(msg, durationMs = 1900) {
    this.stageHintEl.textContent = msg;
    this.stageHintEl.classList.add('visible');
    clearTimeout(this.hintTimer);
    this.hintTimer = setTimeout(() => {
      this.stageHintEl.classList.remove('visible');
    }, durationMs);
  }

  showToast(msg, durationMs = 1800) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, durationMs);
  }
}
