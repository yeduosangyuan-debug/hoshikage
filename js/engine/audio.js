/**
 * Web Audio API によるプロシージャル効果音 & 安全なハプティクス制御
 * 弾種 Tier 0〜3 の発射音・命中音差別化、金属材質音、購入「チャリン！」、棚一掃ファンファーレに対応。
 */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
    this.unlocked = false;
    this.muted = false;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.noiseBuffer = this._createNoiseBuffer(this.ctx, 1.0);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.unlocked && this.ctx) {
      try {
        const silent = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.ctx.destination);
        src.start(0);
        this.unlocked = true;
      } catch (_) {}
    }
  }

  vibrate(pattern) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch (_) {}
  }

  _ensureReady() {
    if (this.muted) return false;
    if (!this.ctx) {
      this.unlock();
    }
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  _createNoiseBuffer(ctx, durationSec) {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /**
   * 武器別プロシージャル発射音（全12種・3系統の特徴を音で表現）
   */
  playShoot(ammoOrTier = 0, weapon = null) {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    const wid = weapon ? weapon.id : 'cork_gun';

    // === ルートB：弓・ボウガン系 ===
    if (wid === 'slingshot') {
      // パチンコ：「パチンッ！」ゴム弾き
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.025);
      osc.frequency.exponentialRampToValueAtTime(170, now + 0.09);
      g.gain.setValueAtTime(0.36, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
      this._playNoiseBurst(now, 0.035, 1600, 'bandpass', 1.6, 0.22);
      return;
    }

    if (wid === 'crossbow' || wid === 'compound_bow' || wid === 'ballista') {
      // 弓・ボウガン・バリスタ：「ビィン！シュッ！」弦振動＋風切り
      const heavy = wid === 'ballista';
      const twang = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      twang.type = 'sawtooth';
      const baseF = heavy ? 115 : wid === 'compound_bow' ? 210 : 175;
      twang.frequency.setValueAtTime(baseF * 1.45, now);
      twang.frequency.exponentialRampToValueAtTime(baseF, now + 0.18);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(heavy ? 650 : 1200, now);
      flt.Q.setValueAtTime(3.0, now);
      tg.gain.setValueAtTime(heavy ? 0.44 : 0.34, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.28 : 0.2));
      twang.connect(flt);
      flt.connect(tg);
      tg.connect(this.ctx.destination);
      twang.start(now);
      twang.stop(now + 0.3);

      // 風切り「シュッ！」
      this._playNoiseBurst(now + 0.015, 0.09, heavy ? 1400 : 2800, 'bandpass', 1.3, 0.28);
      if (heavy) {
        this._playLowPunch(now, 120, 42, 0.42, 0.18);
      }
      return;
    }

    // === ルートC：異次元・ロマン系 ===
    if (wid === 'catapult') {
      // 卓上カタパルト：「バチンッ！」木製アーム振り上げ
      this._playLowPunch(now, 240, 75, 0.46, 0.14);
      this._playNoiseBurst(now, 0.055, 880, 'bandpass', 1.2, 0.34);
      return;
    }

    if (wid === 'rune_rod') {
      // 魔導ルーンロッド：「キィン…ボゥン！」神秘共鳴
      [880, 1320, 1760].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.015);
        osc.frequency.exponentialRampToValueAtTime(f * 1.25, now + 0.18);
        g.gain.setValueAtTime(0.14, now + idx * 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now + idx * 0.015);
        osc.stop(now + 0.24);
      });
      this._playLowPunch(now + 0.02, 220, 95, 0.26, 0.18);
      return;
    }

    if (wid === 'plasma_cannon') {
      // プラズマ砲：「ズバァン！」SFプラズマ放電
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.22);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(3400, now);
      flt.frequency.exponentialRampToValueAtTime(380, now + 0.22);
      g.gain.setValueAtTime(0.36, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
      this._playLowPunch(now, 160, 48, 0.45, 0.2);
      return;
    }

    if (wid === 'gravity_sling') {
      // グラビティ・スリング：「ギュゥゥン…ドォン！」重力収束解放
      const wub = this.ctx.createOscillator();
      const wg = this.ctx.createGain();
      wub.type = 'sine';
      wub.frequency.setValueAtTime(420, now);
      wub.frequency.exponentialRampToValueAtTime(62, now + 0.26);
      wg.gain.setValueAtTime(0.48, now);
      wg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      wub.connect(wg);
      wg.connect(this.ctx.destination);
      wub.start(now);
      wub.stop(now + 0.3);

      const shimmer = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(1480, now);
      shimmer.frequency.exponentialRampToValueAtTime(520, now + 0.22);
      sg.gain.setValueAtTime(0.16, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      shimmer.connect(sg);
      sg.connect(this.ctx.destination);
      shimmer.start(now);
      shimmer.stop(now + 0.25);
      return;
    }

    // === ルートA：スタンダード重火器 ===
    if (wid === 'railgun') {
      // タクティカル・レールガン：「ビシュウゥン！」電磁加速音
      const zap = this.ctx.createOscillator();
      const zg = this.ctx.createGain();
      zap.type = 'sawtooth';
      zap.frequency.setValueAtTime(2400, now);
      zap.frequency.exponentialRampToValueAtTime(220, now + 0.2);
      zg.gain.setValueAtTime(0.32, now);
      zg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      zap.connect(zg);
      zg.connect(this.ctx.destination);
      zap.start(now);
      zap.stop(now + 0.23);
      this._playLowPunch(now, 175, 42, 0.56, 0.24);
      this._playNoiseBurst(now, 0.09, 3600, 'highpass', 1.2, 0.32);
      return;
    }

    if (wid === 'amr_sniper') {
      // 対物スナイパーライフル：「ドォン！」
      this._playLowPunch(now, 165, 38, 0.62, 0.24);
      this._playNoiseBurst(now, 0.12, 820, 'lowpass', 0.8, 0.45);
      this._playNoiseBurst(now, 0.05, 2200, 'bandpass', 1.4, 0.28);
      return;
    }

    if (wid === 'air_rifle') {
      // 競技用エアライフル：「バシュッ！」
      this._playLowPunch(now, 210, 82, 0.44, 0.12);
      this._playNoiseBurst(now, 0.06, 1500, 'bandpass', 1.3, 0.34);
      return;
    }

    // 縁日コルク銃（装填中の弾ランクに応じて重みと響きが変化）
    const ammoTier =
      ammoOrTier && typeof ammoOrTier === 'object' ? ammoOrTier.soundTier || 0 : Number(ammoOrTier) || 0;
    const isHeavyAmmo = ammoTier >= 2;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isHeavyAmmo ? 155 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(isHeavyAmmo ? 420 : 520, now + 0.022);
    osc.frequency.exponentialRampToValueAtTime(isHeavyAmmo ? 82 : 115, now + 0.11);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isHeavyAmmo ? 0.5 : 0.45, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.125);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
    this._playNoiseBurst(now, 0.048, isHeavyAmmo ? 1400 : 1100, 'bandpass', 1.4, isHeavyAmmo ? 0.32 : 0.28);
  }

  _playLowPunch(startTime, startF, endF, volume, duration) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startF, startTime);
    osc.frequency.exponentialRampToValueAtTime(endF, startTime + duration);
    g.gain.setValueAtTime(0.001, startTime);
    g.gain.linearRampToValueAtTime(volume, startTime + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  /**
   * 弓・ボウガン引き絞り時の「ギギッ…」張力音
   */
  playBowDraw() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.linearRampToValueAtTime(255, now + 0.09);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  /**
   * 武器持ち替え時の気持ちいい「カチャッ♪」音
   */
  playEquip() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    this._playNoiseBurst(now, 0.025, 2200, 'bandpass', 2.2, 0.2);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now + 0.03);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.09);
    g.gain.setValueAtTime(0.14, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now + 0.03);
    osc.stop(now + 0.12);
  }

  /**
   * 魔力波紋／プラズマ衝撃波の着弾共鳴音
   */
  playMagicWave() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    [520, 780, 1040].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.65, now + 0.22);
      g.gain.setValueAtTime(idx === 0 ? 0.18 : 0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    });
  }

  /**
   * グラビティ・スリングの重力収束→解放音
   */
  playGravityPulse() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.28);
    g.gain.setValueAtTime(0.38, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  /**
   * プレス機で景品を押し固める圧縮SE：「ギューン→ガシャン！」
   */
  playCompress() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;

    // 1. 圧縮ノイズ（ギュッ）
    this._playNoiseBurst(now, 0.08, 620, 'bandpass', 1.2, 0.26);

    // 2. 重厚な「ガシャン！」ロック音（65ms後）
    const t = now + 0.065;
    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(170, t);
    thud.frequency.exponentialRampToValueAtTime(48, t + 0.14);
    tg.gain.setValueAtTime(0.48, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    thud.connect(tg);
    tg.connect(this.ctx.destination);
    thud.start(t);
    thud.stop(t + 0.17);

    const clang = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    clang.type = 'square';
    clang.frequency.setValueAtTime(860, t);
    clang.frequency.exponentialRampToValueAtTime(520, t + 0.09);
    cg.gain.setValueAtTime(0.16, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    clang.connect(cg);
    cg.connect(this.ctx.destination);
    clang.start(t);
    clang.stop(t + 0.11);
    this._playNoiseBurst(t, 0.06, 2200, 'bandpass', 1.8, 0.28);
  }

  /**
   * ガラス圧縮弾の飛散ショック音：「パリンッ・シャラン！」
   */
  playGlassShatter() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    [2450, 3280, 4420, 5600].forEach((f, idx) => {
      const t = now + idx * 0.018;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f + (Math.random() - 0.5) * 180, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
    this._playNoiseBurst(now, 0.08, 4800, 'highpass', 1.0, 0.24);
  }

  /**
   * 金属圧縮弾の貫通音：「キィンッ！」
   */
  playPierce() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1900, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.12);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /**
   * 材質別＆弾種別命中音（紙箱・瓶・木箱・金属）
   */
  playHit(material, isCritical = false, ammoTier = 0) {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;

    if (material === 'paper') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(62, now + 0.095);
      gain.gain.setValueAtTime(0.42, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
      this._playNoiseBurst(now, 0.06, 520, 'lowpass', 0.9, 0.26);
    } else if (material === 'glass') {
      const freqs = [2180, 3420, 5150];
      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * (1 + (Math.random() - 0.5) * 0.02), now);
        const amp = idx === 0 ? 0.24 : idx === 1 ? 0.15 : 0.08;
        const dur = idx === 0 ? 0.22 : 0.14;
        gain.gain.setValueAtTime(amp, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      });
      this._playNoiseBurst(now, 0.018, 4200, 'highpass', 1.0, 0.16);
    } else if (material === 'metal') {
      // ブリキ・特賞ラジコン：「ガキンッ！」
      const freqs = [740, 1490, 2680];
      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = idx === 0 ? 'square' : 'triangle';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.88, now + 0.16);
        gain.gain.setValueAtTime(idx === 0 ? 0.22 : 0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.2);
      });
      this._playNoiseBurst(now, 0.04, 2400, 'bandpass', 2.0, 0.25);
    } else {
      // 木箱・プラモ大箱：「ゴツッ」
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(245, now);
      osc.frequency.exponentialRampToValueAtTime(84, now + 0.085);
      gain.gain.setValueAtTime(0.48, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);

      const knock = this.ctx.createOscillator();
      const knockGain = this.ctx.createGain();
      knock.type = 'sine';
      knock.frequency.setValueAtTime(640, now);
      knock.frequency.exponentialRampToValueAtTime(420, now + 0.045);
      knockGain.gain.setValueAtTime(0.18, now);
      knockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      knock.connect(knockGain);
      knockGain.connect(this.ctx.destination);
      knock.start(now);
      knock.stop(now + 0.055);
      this._playNoiseBurst(now, 0.035, 950, 'bandpass', 1.5, 0.22);
    }

    // 弾種 Tier 1〜3 は重い着弾インパクト層を追加
    if (ammoTier >= 1) {
      const punch = this.ctx.createOscillator();
      const pg = this.ctx.createGain();
      punch.type = 'sine';
      punch.frequency.setValueAtTime(110 + ammoTier * 15, now);
      punch.frequency.exponentialRampToValueAtTime(38, now + 0.09 + ammoTier * 0.025);
      pg.gain.setValueAtTime(0.14 + ammoTier * 0.1, now);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.11 + ammoTier * 0.03);
      punch.connect(pg);
      pg.connect(this.ctx.destination);
      punch.start(now);
      punch.stop(now + 0.16 + ammoTier * 0.03);
    }

    if (isCritical) {
      const ping = this.ctx.createOscillator();
      const pingGain = this.ctx.createGain();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(1180, now + 0.01);
      ping.frequency.exponentialRampToValueAtTime(1760, now + 0.12);
      pingGain.gain.setValueAtTime(0.001, now);
      pingGain.gain.linearRampToValueAtTime(0.16, now + 0.015);
      pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      ping.connect(pingGain);
      pingGain.connect(this.ctx.destination);
      ping.start(now);
      ping.stop(now + 0.16);
    }
  }

  playDominoHit(material) {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    if (material === 'glass' || material === 'metal') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(material === 'glass' ? 2600 : 1420, now);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } else {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.055);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    }
  }

  playMiss() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.05);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playFallLand(material) {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;

    if (material === 'glass') {
      [0, 0.09].forEach((offset, i) => {
        const t = now + offset;
        const baseF = i === 0 ? 1950 : 2380;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseF, t);
        gain.gain.setValueAtTime(i === 0 ? 0.19 : 0.11, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.21);
      });
    } else if (material === 'metal') {
      // ガシャン！
      [0, 0.07].forEach((offset, i) => {
        const t = now + offset;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(i === 0 ? 620 : 980, t);
        osc.frequency.exponentialRampToValueAtTime(240, t + 0.15);
        gain.gain.setValueAtTime(i === 0 ? 0.26 : 0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.18);
      });
      this._playNoiseBurst(now, 0.09, 1800, 'bandpass', 1.4, 0.24);
    } else {
      const heavy = material === 'wood';
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(heavy ? 115 : 145, now);
      osc.frequency.exponentialRampToValueAtTime(heavy ? 42 : 58, now + 0.14);
      gain.gain.setValueAtTime(heavy ? 0.44 : 0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
      this._playNoiseBurst(now, 0.075, heavy ? 380 : 620, 'lowpass', 0.8, 0.22);
    }
  }

  playCock() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;

    this._playNoiseBurst(now, 0.032, 1800, 'bandpass', 2.2, 0.22);
    const click1 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    click1.type = 'square';
    click1.frequency.setValueAtTime(720, now);
    click1.frequency.exponentialRampToValueAtTime(340, now + 0.025);
    g1.gain.setValueAtTime(0.11, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    click1.connect(g1);
    g1.connect(this.ctx.destination);
    click1.start(now);
    click1.stop(now + 0.035);

    const t2 = now + 0.055;
    this._playNoiseBurst(t2, 0.028, 3200, 'bandpass', 2.6, 0.24);
    const click2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    click2.type = 'triangle';
    click2.frequency.setValueAtTime(1480, t2);
    click2.frequency.exponentialRampToValueAtTime(880, t2 + 0.035);
    g2.gain.setValueAtTime(0.16, t2);
    g2.gain.exponentialRampToValueAtTime(0.001, t2 + 0.042);
    click2.connect(g2);
    g2.connect(this.ctx.destination);
    click2.start(t2);
    click2.stop(t2 + 0.045);
  }

  playPrizeGet(chainCount = 1) {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    const pitchBoost = Math.pow(1.08, Math.min(4, Math.max(0, chainCount - 1)));
    const notes = chainCount >= 2 ? [1046.5, 1318.5, 1568.0, 2093.0] : [1046.5, 1318.5, 1568.0];

    notes.forEach((baseFreq, idx) => {
      const t = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * pitchBoost, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(idx === notes.length - 1 ? 0.16 : 0.12, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /**
   * ショップ強化購入時の爽快な「チャリン♪」
   */
  playPurchase() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    const notes = [
      { f: 1760, t: 0, dur: 0.16, amp: 0.18 },
      { f: 2349.3, t: 0.06, dur: 0.28, amp: 0.22 },
      { f: 3520, t: 0.06, dur: 0.18, amp: 0.09 },
    ];
    notes.forEach(({ f, t, dur, amp }) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + t);
      gain.gain.setValueAtTime(0.001, now + t);
      gain.gain.linearRampToValueAtTime(amp, now + t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + t);
      osc.stop(now + t + dur + 0.02);
    });
  }

  /**
   * 棚一掃ボーナス（ALL CLEAR!）の華やかな縁日ファンファーレ
   */
  playAllClear() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    const chord = [783.99, 1046.5, 1318.51, 1567.98, 2093.0];
    chord.forEach((f, idx) => {
      const t = now + idx * 0.06;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx >= 3 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  playRestock() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    [0, 0.08, 0.16].forEach((offset, idx) => {
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280 + idx * 55, t);
      osc.frequency.exponentialRampToValueAtTime(170, t + 0.05);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.065);
    });
  }

  _playNoiseBurst(startTime, duration, freq, filterType, q, volume) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.01);
  }
}
