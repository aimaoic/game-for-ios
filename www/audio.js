// 零依赖 Web Audio 音效合成器（适配 iPhone Safari 首次触屏自动解锁）
class SoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) this.unlock();
    return this.enabled;
  }

  tone(freqStart, freqEnd, duration, type = "triangle", gainVal = 0.12) {
    if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  noise(duration, gainVal = 0.12, lowpass = 900) {
    if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * duration);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(lowpass, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  playArrow()     { this.tone(720, 320, 0.08, "triangle", 0.07); }
  playMagic()     { this.tone(520, 980, 0.14, "sine", 0.09); }
  playRocket()    { this.tone(180, 65, 0.22, "sawtooth", 0.10); this.noise(0.18, 0.10, 700); }
  playExplosion() { this.tone(130, 35, 0.28, "sawtooth", 0.16); this.noise(0.28, 0.18, 520); }
  playBuild()     { this.tone(260, 440, 0.12, "triangle", 0.14); setTimeout(() => this.tone(440, 660, 0.12, "triangle", 0.12), 70); }
  playSell()      { this.tone(660, 880, 0.09, "sine", 0.11); setTimeout(() => this.tone(880, 1170, 0.11, "sine", 0.10), 60); }
  playGold()      { this.tone(980, 1320, 0.07, "sine", 0.06); }
  playSword()     { this.tone(420, 180, 0.06, "square", 0.04); }
  playWaveHorn()  { this.tone(196, 220, 0.25, "sawtooth", 0.13); setTimeout(() => this.tone(220, 294, 0.40, "sawtooth", 0.14), 220); }
  playMeteor()    { this.tone(240, 42, 0.50, "sawtooth", 0.20); this.noise(0.48, 0.24, 650); }
  playLeak()      { this.tone(280, 120, 0.25, "sawtooth", 0.16); }
  playVictory()   {
    [392, 494, 587, 784].forEach((f, idx) => {
      setTimeout(() => this.tone(f, f, 0.25, "triangle", 0.14), idx * 120);
    });
  }
  playDefeat()    {
    [330, 294, 247, 196].forEach((f, idx) => {
      setTimeout(() => this.tone(f, f * 0.94, 0.28, "sawtooth", 0.12), idx * 150);
    });
  }
}

window.SFX = new SoundFX();
