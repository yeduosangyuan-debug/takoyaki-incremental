/**
 * Web Audio API プロシージャル効果音エンジン（外部音声ファイル不使用）
 * - 高速自動回転時に耳疲れしないよう、極小クールダウンによる音声スロットル付き
 */

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
    this.enabled = true;
    this.lastPlayedAt = new Map();
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this._createNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _createNoiseBuffer() {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.8);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.25 * white) / 1.25;
      data[i] = last * 2.1;
    }
    this.noiseBuffer = buffer;
  }

  _ready(key, minGapMs = 0) {
    if (!this.enabled) return false;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return false;
    if (minGapMs > 0) {
      const nowMs = performance.now();
      const prev = this.lastPlayedAt.get(key) || 0;
      if (nowMs - prev < minGapMs) return false;
      this.lastPlayedAt.set(key, nowMs);
    }
    return true;
  }

  /** 生地投入: ジュワッ */
  playPour(isAuto = false) {
    if (!this._ready('pour', isAuto ? 110 : 32) || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(950, now + 0.16);
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    const vol = isAuto ? 0.06 : 0.15;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now, Math.random() * 0.3, 0.19);
  }

  /** クルッと返し */
  playFlip(chain = 1, isAuto = false) {
    if (!this._ready('flip', isAuto ? 95 : 28)) return;
    const now = this.ctx.currentTime;
    const pitchBoost = Math.pow(1.045, Math.min(chain - 1, 14));

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320 * pitchBoost, now);
    osc.frequency.exponentialRampToValueAtTime(640 * pitchBoost, now + 0.075);

    const gain = this.ctx.createGain();
    const vol = isAuto ? 0.06 : 0.14;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** ジャスト返し */
  playJustFlip(chain = 1, isAuto = false) {
    if (!this._ready('just', isAuto ? 110 : 32)) return;
    this.playFlip(chain, isAuto);
    const now = this.ctx.currentTime;
    const pitchBoost = Math.pow(1.035, Math.min(chain - 1, 12));
    const freqs = [880 * pitchBoost, 1318.5 * pitchBoost];
    const vol = isAuto ? 0.05 : 0.11;

    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqs[i], now + i * 0.025);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + i * 0.025);
      gain.gain.linearRampToValueAtTime(vol, now + i * 0.025 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.025 + 0.19);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.025);
      osc.stop(now + i * 0.025 + 0.21);
    }
  }

  /** 生焼け誤タッチ */
  playRawJiggle() {
    if (!this._ready('raw', 70)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.06);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  /** 回収・提供 */
  playCollect(freshness = 2.0, isAuto = false) {
    if (!this._ready('collect', isAuto ? 100 : 32)) return;
    const now = this.ctx.currentTime;
    const base = freshness >= 1.6 ? 784 : 659;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.setValueAtTime(base * 1.25, now + 0.045);

    const gain = this.ctx.createGain();
    const vol = isAuto ? 0.055 : 0.11;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** 焦げこそぎ */
  playScrape() {
    if (!this._ready('scrape', 45) || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1600, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now, Math.random() * 0.3, 0.12);
  }

  /** 具材ペイント（ぽんっ） */
  playPaint() {
    if (!this._ready('paint', 45)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.06);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** 極火モード発動 */
  playGokuka() {
    if (!this._ready('gokuka', 200) || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    filter.frequency.exponentialRampToValueAtTime(1400, now + 0.22);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.55);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.01, now);
    nGain.gain.linearRampToValueAtTime(0.26, now + 0.12);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.ctx.destination);
    src.start(now, 0, 0.62);

    const notes = [220, 330, 440, 659];
    for (let i = 0; i < notes.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(notes[i], now + i * 0.04);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1200;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + i * 0.04);
      g.gain.linearRampToValueAtTime(0.05, now + i * 0.04 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.35);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + i * 0.04);
      osc.stop(now + i * 0.04 + 0.37);
    }
  }

  /** まかない変換 */
  playMakanai() {
    if (!this._ready('makanai', 100)) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    for (let i = 0; i < notes.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], now + i * 0.045);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + i * 0.045);
      g.gain.linearRampToValueAtTime(0.11, now + i * 0.045 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.16);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.18);
    }
  }

  /** アップグレード・新食材購入 */
  playUpgrade() {
    if (!this._ready('upgrade', 40)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.3, now);
    osc.frequency.setValueAtTime(880, now + 0.05);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /** 新メニュー開発＆SNSバズ・ファンファーレ */
  playFanfare() {
    if (!this._ready('fanfare', 300)) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], now + i * 0.065);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + i * 0.065);
      g.gain.linearRampToValueAtTime(0.13, now + i * 0.065 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.34);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.36);
    }
  }
}
