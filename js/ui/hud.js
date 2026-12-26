/**
 * ポイント数値フォーマット & HUD表示管理
 * - 1,000未満は整数表記、1,000以上は K / M / B / T 表記
 */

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

  updateAmmoLabel(ammoShortName) {
    if (this.ammoLabelEl) {
      this.ammoLabelEl.textContent = ammoShortName;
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

  updateReload({ reloadReady, reloadElapsed, effectiveReloadTime, isHoldingBreath, mode }) {
    const progress = reloadReady
      ? 1
      : Math.max(0, Math.min(1, reloadElapsed / Math.max(0.05, effectiveReloadTime)));

    this.reloadFillEl.style.transform = `scaleX(${progress.toFixed(4)})`;

    if (reloadReady) {
      this.reloadStatusEl.textContent = 'OK';
      this.reloadStatusEl.classList.remove('reloading');
      this.fireBtnEl.classList.remove('reloading');
      if (isHoldingBreath && mode === 'A') {
        this.fireBtnLabelEl.textContent = '狙う';
        this.fireBtnSubEl.textContent = '離して発射!';
      } else {
        this.fireBtnLabelEl.textContent = '撃つ';
        this.fireBtnSubEl.textContent = '長押し:息止め';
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
