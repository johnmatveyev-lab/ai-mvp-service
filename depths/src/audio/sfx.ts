// Procedurally synthesized SFX + ambient drone via WebAudio.
// (Howler is used only as a convenient global volume/unlock helper for the
// autoplay policy; all sounds are generated, no audio files ship with the game.)
import { Howler } from 'howler';

type SfxName =
  | 'hit' | 'kill' | 'hurt' | 'dodge' | 'pickup' | 'ui' | 'swing'
  | 'shoot' | 'explode' | 'stairs' | 'boon' | 'boss' | 'slam' | 'deny';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private droneNodes: AudioNode[] = [];
  volume = 0.7;
  musicVolume = 0.5;

  private ensure(): AudioContext | null {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ctx.destination);
        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.musicVolume * 0.4;
        this.musicGain.connect(this.master);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx.state === 'running' ? this.ctx : null;
  }

  unlock() {
    this.ensure();
    try { Howler.autoUnlock = true; } catch { /* noop */ }
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }
  setMusicVolume(v: number) {
    this.musicVolume = v;
    if (this.musicGain) this.musicGain.gain.value = v * 0.4;
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain = 0.2, slide = 0) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(this.master);
    o.start();
    o.stop(ctx.currentTime + dur + 0.02);
  }

  private noise(dur: number, gain = 0.15, lowpass = 2000) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lowpass;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(this.master);
    src.start();
  }

  play(name: SfxName) {
    switch (name) {
      case 'hit': this.tone(220, 0.08, 'square', 0.14, -80); this.noise(0.06, 0.1, 3000); break;
      case 'kill': this.tone(160, 0.25, 'sawtooth', 0.18, -120); this.noise(0.18, 0.14, 1500); break;
      case 'hurt': this.tone(110, 0.3, 'sawtooth', 0.22, -60); this.noise(0.2, 0.12, 900); break;
      case 'dodge': this.noise(0.12, 0.08, 5000); this.tone(500, 0.1, 'sine', 0.06, 300); break;
      case 'pickup': this.tone(880, 0.09, 'sine', 0.1, 220); this.tone(1320, 0.12, 'sine', 0.07, 200); break;
      case 'ui': this.tone(660, 0.06, 'sine', 0.08); break;
      case 'swing': this.noise(0.08, 0.06, 4500); break;
      case 'shoot': this.tone(760, 0.1, 'square', 0.08, -400); break;
      case 'explode': this.noise(0.4, 0.25, 700); this.tone(70, 0.4, 'sine', 0.25, -30); break;
      case 'stairs': this.tone(330, 0.4, 'sine', 0.12, -180); this.tone(165, 0.6, 'sine', 0.1, -80); break;
      case 'boon': this.tone(523, 0.15, 'sine', 0.1, 100); this.tone(784, 0.25, 'sine', 0.08, 100); this.tone(1046, 0.35, 'sine', 0.06, 50); break;
      case 'boss': this.tone(55, 1.2, 'sawtooth', 0.2, -15); this.noise(0.8, 0.1, 400); break;
      case 'slam': this.tone(60, 0.35, 'sine', 0.3, -25); this.noise(0.3, 0.2, 500); break;
      case 'deny': this.tone(180, 0.15, 'square', 0.08, -60); break;
    }
  }

  // Low ambient drone per theme; restarts on theme change.
  startDrone(rootHz: number) {
    const ctx = this.ensure();
    if (!ctx || !this.musicGain) return;
    this.stopDrone();
    for (const mult of [1, 1.5, 2.01]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = rootHz * mult;
      g.gain.value = mult === 1 ? 0.5 : 0.12;
      const lfo = ctx.createOscillator();
      const lfoG = ctx.createGain();
      lfo.frequency.value = 0.07 + Math.random() * 0.1;
      lfoG.gain.value = 0.06;
      lfo.connect(lfoG).connect(g.gain);
      o.connect(g).connect(this.musicGain);
      o.start(); lfo.start();
      this.droneNodes.push(o, lfo, g);
    }
  }

  stopDrone() {
    for (const n of this.droneNodes) {
      try { (n as OscillatorNode).stop?.(); } catch { /* already stopped */ }
      try { n.disconnect(); } catch { /* noop */ }
    }
    this.droneNodes = [];
  }
}

export const sfx = new AudioEngine();
