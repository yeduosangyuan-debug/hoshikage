/**
 * Web Audio API によるプロシージャル効果音 & 安全なハプティクス制御
 * 外部音声ファイルは一切使用せず、すべてコードで合成する。
 */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
    this.unlocked = false;
  }

  /**
   * 最初のユーザー操作（pointerdown / touchstart）で必ず呼ぶ
   */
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

    // iOS Safari 向けに無音1サンプル再生して確実にオーディオグラフを起こす
    if (!this.unlocked && this.ctx) {
      try {
        const silent = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.ctx.destination);
        src.start(0);
        this.unlocked = true;
      } catch (_) {
        // 無視
      }
    }
  }

  /**
   * 非対応端末（iOS Safari 等）でも絶対にエラーを出さない振動ラッパー
   */
  vibrate(pattern) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch (_) {
      // 非対応時は静かに無視
    }
  }

  _ensureReady() {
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
   * コルク発射「ポンッ！」
   */
  playShoot() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;

    // 1. コルクの空洞共鳴ポップ（急上昇→急降下スイープ）
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.022);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.11);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.45, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);

    // 2. 圧縮空気の破裂パフ
    this._playNoiseBurst(now, 0.045, 1100, 'bandpass', 1.4, 0.28);
  }

  /**
   * 材質別の命中音（紙箱「ボコッ」・瓶「カンッ」・木箱「ゴツッ」）
   */
  playHit(material, isSweetSpot = false) {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;

    if (material === 'paper') {
      // 紙箱「ボコッ」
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
      // ラムネ瓶「カンッ」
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
    } else {
      // 木箱「ゴツッ」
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

      // 硬い木のコン鳴り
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

    // 上端スイートスポット命中の気持ちいい倍音アクセント
    if (isSweetSpot) {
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

  /**
   * ドミノ接触音（隣とぶつかった音）
   */
  playDominoHit(material) {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    if (material === 'glass') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2600, now);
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

  /**
   * 外れ（背板にコルクが当たった乾いた音）
   */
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

  /**
   * 落下着地音（紙箱・木箱「ゴトッ」／瓶「カラン」）
   */
  playFallLand(material) {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;

    if (material === 'glass') {
      // カラン…コロッ（2回バウンド）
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
    } else {
      // ゴトッ（重い木箱ほど低く深く）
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

  /**
   * 装填完了（コッキング）「ガチャッ」
   */
  playCock() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;

    // 1段目「ガ」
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

    // 2段目「チャッ」（55ms後）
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

  /**
   * 景品落下獲得時の華やかな縁日風ジングル（「チリン♪」和音アルペジオ）
   */
  playPrizeGet(chainCount = 1) {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    const pitchBoost = Math.pow(1.08, Math.min(4, Math.max(0, chainCount - 1)));
    // ヨナ抜き音階（和風・縁日感のある明るい響き：C6 - E6 - G6 - C7）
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
   * 景品補充の軽い木音
   */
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
