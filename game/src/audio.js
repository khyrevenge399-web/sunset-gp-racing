// Synthesised sound: everything is WebAudio oscillators and filtered noise,
// no audio files. Engine hum follows speed, plus skid, scrape, chime and beeps.
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.skidGain = null;
    this.skidSrc = null;
    this.lastBeep = 0;
    this.userGestured = false;
    // Audio may only start after a user gesture; remember it so the engine
    // never spams resume attempts (and console warnings) before then.
    const gesture = () => { this.userGestured = true; };
    window.addEventListener('keydown', gesture);
    window.addEventListener('mousedown', gesture);
  }

  /** Must be called from a user gesture at least once. Safe to call anytime. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && this.userGestured) this.ctx.resume().catch(() => {});
      return;
    }
    if (!this.userGestured) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 60;
      this.engineOsc.connect(this.engineGain);
      this.engineOsc.start();
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineOsc2.frequency.value = 30;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.4;
      this.engineOsc2.connect(g2);
      g2.connect(this.engineGain);
      this.engineOsc2.start();
      // Looping noise for skids, through a band-pass filter.
      const len = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      this.skidSrc = this.ctx.createBufferSource();
      this.skidSrc.buffer = buf;
      this.skidSrc.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 1.2;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      this.skidSrc.connect(filter);
      filter.connect(this.skidGain);
      this.skidGain.connect(this.ctx.destination);
      this.skidSrc.start();
    } catch (e) {
      this.ctx = null;
    }
  }

  /** Continuous engine + skid levels, called every frame while racing. */
  update(speed, maxSpeed, drifting, racing) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const ratio = Math.min(1, Math.max(0, speed / maxSpeed));
    const target = racing ? 0.05 + ratio * 0.075 : 0;
    this.engineGain.gain.setTargetAtTime(target, t, 0.08);
    this.engineOsc.frequency.setTargetAtTime(55 + ratio * 165, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(28 + ratio * 82, t, 0.06);
    this.skidGain.gain.setTargetAtTime(drifting && racing ? 0.05 : 0, t, 0.05);
  }

  tone(freq, dur, type, vol, when = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime + when;
      const osc = this.ctx.createOscillator();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol || 0.15, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    } catch (e) { /* sound is optional */ }
  }

  beep(final) {
    if (!this.ctx) return;
    this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'sine', 0.22);
  }

  lapChime() {
    this.tone(660, 0.16, 'sine', 0.2);
    this.tone(880, 0.3, 'sine', 0.2, 0.12);
  }

  finishFanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.22, i * 0.13));
  }

  thud() {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(120, t);
      osc.frequency.exponentialRampToValueAtTime(45, t + 0.15);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    } catch (e) { /* sound is optional */ }
  }

  boost() {
    this.tone(300, 0.35, 'sawtooth', 0.08);
    this.tone(600, 0.3, 'sine', 0.12, 0.05);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.engineGain) this.engineGain.gain.value = 0;
    if (this.skidGain) this.skidGain.gain.value = 0;
    return this.muted;
  }
}
