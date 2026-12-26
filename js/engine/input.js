import { DEFAULT_CONTROL_MODE, STAGE_CONFIG } from '../config/prizes.js?v=2.2';

const MODE_B_OFFSET_CSS_PX = 60; // 仕様：指の約60px上に照準を表示

/**
 * スマホ専用タッチ入力マネージャ
 * - モードB（デフォルト・片手向け）：ステージ上を直接ドラッグ（開始位置は指の60px上、ドラッグは感度＋ズーム補正で精密操作）→離して発射
 * - モードA：トラックパッド相対照準 ＋ 「撃つ」ボタン（長押し息止め→離して発射）
 */
export class InputController {
  constructor({
    canvas,
    trackpad,
    touchIndicator,
    fireBtn,
    getTuning,
    getCameraZoom,
    clientToStage,
    onFirstGesture,
    onFire,
  }) {
    this.canvas = canvas;
    this.trackpad = trackpad;
    this.touchIndicator = touchIndicator;
    this.fireBtn = fireBtn;
    this.getTuning = getTuning;
    this.getCameraZoom = getCameraZoom || (() => 1);
    this.clientToStage = clientToStage;
    this.onFirstGesture = onFirstGesture;
    this.onFire = onFire;

    this.mode = DEFAULT_CONTROL_MODE; // 'B' | 'A'
    this.aimX = STAGE_CONFIG.width * 0.5;
    this.aimY = 205;

    // 息止め・ドラッグ状態
    this.isHoldingBreath = false;
    this.isDirectAiming = false;
    this.directFingerStageX = 0;
    this.directFingerStageY = 0;
    this.directStillTime = 0;

    // マルチタッチ安全管理用 pointerId
    this.trackpadPointerId = null;
    this.lastPadX = 0;
    this.lastPadY = 0;
    this.firePointerId = null;
    this.directPointerId = null;
    this.lastDirectClientX = 0;
    this.lastDirectClientY = 0;

    this._bindEvents();
  }

  setMode(mode) {
    this.mode = mode === 'A' ? 'A' : 'B';
    this.resetTouchStates();
  }

  resetTouchStates() {
    this.trackpadPointerId = null;
    this.firePointerId = null;
    this.directPointerId = null;
    this.isHoldingBreath = false;
    this.isDirectAiming = false;
    this.directStillTime = 0;
    this.trackpad.classList.remove('active');
    this.touchIndicator.classList.add('hidden');
    this.fireBtn.classList.remove('holding');
  }

  /**
   * 毎フレーム呼び出し（モードBで指を静止させたときの自然な息止め判定）
   */
  update(dt) {
    if (this.mode === 'B' && this.isDirectAiming) {
      this.directStillTime += dt;
      this.isHoldingBreath = this.directStillTime > 0.24;
    }
  }

  _clampAim(x, y) {
    const padX = 16;
    const minY = 58;
    const maxY = STAGE_CONFIG.height - 54;
    this.aimX = Math.max(padX, Math.min(STAGE_CONFIG.width - padX, x));
    this.aimY = Math.max(minY, Math.min(maxY, y));
  }

  _bindEvents() {
    const unlockHandler = () => {
      this.onFirstGesture();
    };
    document.addEventListener('pointerdown', unlockHandler, { passive: true });
    document.addEventListener('touchstart', unlockHandler, { passive: true });

    const preventDefaultTouch = (e) => {
      if (
        e.target === this.canvas ||
        this.trackpad.contains(e.target) ||
        this.fireBtn.contains(e.target)
      ) {
        e.preventDefault();
      }
    };
    document.addEventListener('gesturestart', preventDefaultTouch, { passive: false });
    document.addEventListener('contextmenu', preventDefaultTouch);

    // ===== モードA：トラックパッド =====
    this.trackpad.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'A') return;
      if (this.trackpadPointerId !== null) return;
      e.preventDefault();
      this.onFirstGesture();
      this.trackpadPointerId = e.pointerId;
      this.lastPadX = e.clientX;
      this.lastPadY = e.clientY;
      try {
        this.trackpad.setPointerCapture(e.pointerId);
      } catch (_) {}
      this.trackpad.classList.add('active');
      this._updateIndicator(e.clientX, e.clientY);
    });

    this.trackpad.addEventListener('pointermove', (e) => {
      if (this.mode !== 'A' || e.pointerId !== this.trackpadPointerId) return;
      e.preventDefault();
      const dx = e.clientX - this.lastPadX;
      const dy = e.clientY - this.lastPadY;
      this.lastPadX = e.clientX;
      this.lastPadY = e.clientY;

      const tuning = this.getTuning();
      const zoom = Math.max(1, this.getCameraZoom());
      const fineFactor = this.isHoldingBreath ? 0.78 : 1.0;
      const sens = (tuning.aimSensitivity * fineFactor) / zoom;
      this._clampAim(this.aimX + dx * sens, this.aimY + dy * sens);
      this._updateIndicator(e.clientX, e.clientY);
    });

    const endTrackpad = (e) => {
      if (e.pointerId !== this.trackpadPointerId) return;
      this.trackpadPointerId = null;
      this.trackpad.classList.remove('active');
      this.touchIndicator.classList.add('hidden');
    };
    this.trackpad.addEventListener('pointerup', endTrackpad);
    this.trackpad.addEventListener('pointercancel', endTrackpad);

    // ===== モードA：「撃つ」ボタン（長押し＝息止め、離す＝発射） =====
    this.fireBtn.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'A') return;
      if (this.firePointerId !== null) return;
      e.preventDefault();
      this.onFirstGesture();
      this.firePointerId = e.pointerId;
      this.isHoldingBreath = true;
      this.fireBtn.classList.add('holding');
      try {
        this.fireBtn.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    this.fireBtn.addEventListener('pointerup', (e) => {
      if (this.mode !== 'A' || e.pointerId !== this.firePointerId) return;
      e.preventDefault();
      this.firePointerId = null;
      this.isHoldingBreath = false;
      this.fireBtn.classList.remove('holding');
      this.onFire();
    });

    this.fireBtn.addEventListener('pointercancel', (e) => {
      if (e.pointerId !== this.firePointerId) return;
      this.firePointerId = null;
      this.isHoldingBreath = false;
      this.fireBtn.classList.remove('holding');
    });

    // ===== モードB：ステージ直接オフセット照準（指の約60px上＋感度/ズーム精密追従） =====
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'B') return;
      if (this.directPointerId !== null) return;
      e.preventDefault();
      this.onFirstGesture();
      this.directPointerId = e.pointerId;
      this.isDirectAiming = true;
      this.directStillTime = 0;
      this.isHoldingBreath = false;
      this.lastDirectClientX = e.clientX;
      this.lastDirectClientY = e.clientY;
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}

      // タッチ開始瞬間は必ず指の約60px上に照準を出現させる
      const fingerStage = this.clientToStage(e.clientX, e.clientY);
      const aimStage = this.clientToStage(e.clientX, e.clientY - MODE_B_OFFSET_CSS_PX);
      this.directFingerStageX = fingerStage.x;
      this.directFingerStageY = fingerStage.y;
      this._clampAim(aimStage.x, aimStage.y);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.mode !== 'B' || e.pointerId !== this.directPointerId) return;
      e.preventDefault();

      // ステージ論理空間での移動量を算出し、照準感度と現在のズーム倍率で精密スケーリング
      const prevStage = this.clientToStage(this.lastDirectClientX, this.lastDirectClientY);
      const currStage = this.clientToStage(e.clientX, e.clientY);
      this.lastDirectClientX = e.clientX;
      this.lastDirectClientY = e.clientY;

      this.directFingerStageX = currStage.x;
      this.directFingerStageY = currStage.y;

      const dStageX = currStage.x - prevStage.x;
      const dStageY = currStage.y - prevStage.y;
      const tuning = this.getTuning();
      const zoom = Math.max(1, this.getCameraZoom());
      const sens = tuning.aimSensitivity / zoom;

      const prevX = this.aimX;
      const prevY = this.aimY;
      this._clampAim(this.aimX + dStageX * sens, this.aimY + dStageY * sens);

      const moved = Math.hypot(this.aimX - prevX, this.aimY - prevY);
      if (moved > 1.8) {
        this.directStillTime = Math.max(0, this.directStillTime - 0.1);
      }
    });

    this.canvas.addEventListener('pointerup', (e) => {
      if (this.mode !== 'B' || e.pointerId !== this.directPointerId) return;
      e.preventDefault();
      this.directPointerId = null;
      this.isDirectAiming = false;
      this.isHoldingBreath = false;
      this.directStillTime = 0;
      this.onFire();
    });

    this.canvas.addEventListener('pointercancel', (e) => {
      if (e.pointerId !== this.directPointerId) return;
      this.directPointerId = null;
      this.isDirectAiming = false;
      this.isHoldingBreath = false;
      this.directStillTime = 0;
    });
  }

  _updateIndicator(clientX, clientY) {
    const rect = this.trackpad.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    this.touchIndicator.style.left = `${x}px`;
    this.touchIndicator.style.top = `${y}px`;
    this.touchIndicator.classList.remove('hidden');
  }
}
