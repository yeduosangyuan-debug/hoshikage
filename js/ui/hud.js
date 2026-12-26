/**
 * ポイント数値フォーマット・装備中武器バッジ・装填中の弾スペックHUD・回収ピットUI管理
 */

import { WEAPON_ROUTES } from '../config/weapons.js?v=3.0';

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
    ammoHudBoxEl,
    ammoHudNameEl,
    ammoHudMetaEl,
    ammoHudStatusEl,
    weaponBadgeBtnEl,
    weaponBadgeIconEl,
    weaponBadgeNameEl,
    weaponBadgeSwitchEl,
    pitSlotsEl,
    pitCountEl,
    sellBtnEl,
    compressBtnEl,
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
    this.ammoHudBoxEl = ammoHudBoxEl;
    this.ammoHudNameEl = ammoHudNameEl;
    this.ammoHudMetaEl = ammoHudMetaEl;
    this.ammoHudStatusEl = ammoHudStatusEl;
    this.weaponBadgeBtnEl = weaponBadgeBtnEl;
    this.weaponBadgeIconEl = weaponBadgeIconEl;
    this.weaponBadgeNameEl = weaponBadgeNameEl;
    this.weaponBadgeSwitchEl = weaponBadgeSwitchEl;
    this.pitSlotsEl = pitSlotsEl;
    this.pitCountEl = pitCountEl;
    this.sellBtnEl = sellBtnEl;
    this.compressBtnEl = compressBtnEl;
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
   * 装備中武器バッジ（アイコン・名前・クイック持ち替え表示）を更新
   */
  updateEquippedWeapon(weapon, unlockedCount = 1) {
    if (!weapon) return;
    if (this.weaponBadgeIconEl) {
      this.weaponBadgeIconEl.textContent = ROUTE_ICON_MAP[weapon.route] || '🔫';
    }
    if (this.weaponBadgeNameEl) {
      this.weaponBadgeNameEl.textContent = weapon.shortName;
    }
    if (this.weaponBadgeSwitchEl) {
      this.weaponBadgeSwitchEl.textContent = unlockedCount > 1 ? '⇄' : 'ショップ';
    }
  }

  /**
   * 銃の左横HUDに装填中の弾（標準弾or圧縮弾・質量・材質・予測飛距離ステータス）を表示する
   */
  updateAmmoHud(ammo, ballistics, weapon) {
    const stdName = weapon ? weapon.ammoName : 'コルク栓';
    if (this.ammoLabelEl) {
      this.ammoLabelEl.textContent = ammo.isCompressed ? '圧縮弾' : weapon ? weapon.shortName : 'コルク';
      this.ammoLabelEl.classList.toggle('is-compressed', Boolean(ammo.isCompressed));
    }
    if (!this.ammoHudBoxEl) return;

    this.ammoHudBoxEl.classList.toggle('compressed', Boolean(ammo.isCompressed));
    this.ammoHudNameEl.textContent = ammo.isCompressed
      ? `${ammo.name} [${ammo.materialSummary}]`
      : stdName;

    const traits = [];
    if (ammo.isCompressed) {
      if (ammo.spinBonus > 1.08) traits.push('スピン');
      if (ammo.glassShock > 0) traits.push('飛散');
      if (ammo.pierceCount > 0) traits.push('貫通');
    } else if (weapon && weapon.drawPowerBonus > 0) {
      traits.push('引き絞り');
    }
    const traitSuffix = traits.length > 0 ? ` ・${traits.join('/')}` : '';
    const totalMul = weapon ? weapon.powerMul * ammo.powerMultiplier : ammo.powerMultiplier;
    this.ammoHudMetaEl.textContent = `${ammo.totalMass.toFixed(1)}kg ×${totalMul.toFixed(1)}${traitSuffix}`;

    this.ammoHudStatusEl.textContent = ballistics.statusLabel;
    this.ammoHudStatusEl.className = `ammo-status-pill status-${ballistics.status}`;
  }

  updatePit({ items, pitCapacity, totalSellPt, pressCapacity, hasCompressedAmmo }) {
    if (!this.pitSlotsEl) return;

    this.pitCountEl.textContent = `${items.length}/${pitCapacity}`;
    this.pitCountEl.classList.toggle('full', items.length >= pitCapacity);

    if (items.length === 0) {
      this.pitSlotsEl.innerHTML = '<span class="pit-empty-text">落ちた景品がここに溜まります</span>';
    } else {
      const chips = items
        .map((it) => {
          const matClass = `mat-${it.materialGroup || 'paper_wood'}`;
          const hasBonus = it.bonusTags && it.bonusTags.length > 0;
          return `<span class="pit-chip ${matClass}${hasBonus ? ' has-bonus' : ''}" style="background:${it.color};border-color:${it.accent}" title="${it.name} (${it.sellPt}Pt)">${it.shortName}</span>`;
        })
        .join('');
      this.pitSlotsEl.innerHTML = chips;
    }

    const hasItems = items.length > 0;
    this.sellBtnEl.disabled = !hasItems;
    this.sellBtnEl.textContent = hasItems
      ? `💰 売却 +${formatPoints(totalSellPt)}`
      : '💰 売却';
    this.sellBtnEl.classList.toggle('ready', hasItems);

    const canCompress = hasItems && !hasCompressedAmmo;
    this.compressBtnEl.disabled = !canCompress;
    if (hasCompressedAmmo) {
      this.compressBtnEl.textContent = '🗜️ 装填済';
      this.compressBtnEl.classList.remove('ready');
      this.compressBtnEl.classList.add('loaded');
    } else {
      const takeCount = Math.min(items.length, pressCapacity);
      this.compressBtnEl.textContent = hasItems ? `🗜️ 圧縮(${takeCount})` : '🗜️ 圧縮';
      this.compressBtnEl.classList.toggle('ready', canCompress);
      this.compressBtnEl.classList.remove('loaded');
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
