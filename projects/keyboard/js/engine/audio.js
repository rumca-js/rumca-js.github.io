/**
 * Web Audio API sound synthesizer for typing feedback and game events.
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  #ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  #tone({ freq, endFreq = freq, duration = 0.08, type = "sine", gain = 0.14, delay = 0 }) {
    const ctx = this.#ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    vol.gain.setValueAtTime(gain, now);
    vol.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(vol);
    vol.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playKeyHit() {
    this.#tone({ freq: 520, endFreq: 680, duration: 0.06, type: "triangle", gain: 0.1 });
  }

  playDestroy() {
    this.#tone({ freq: 440, endFreq: 880, duration: 0.12, type: "sine", gain: 0.16 });
    this.#tone({ freq: 660, endFreq: 1100, duration: 0.1, type: "triangle", gain: 0.08, delay: 0.03 });
  }

  playMiss() {
    this.#tone({ freq: 180, endFreq: 120, duration: 0.09, type: "sawtooth", gain: 0.08 });
  }

  playLifeLost() {
    this.#tone({ freq: 240, endFreq: 90, duration: 0.25, type: "sawtooth", gain: 0.16 });
  }

  playLevelComplete() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      this.#tone({ freq, duration: 0.18, type: "triangle", gain: 0.14, delay: idx * 0.09 });
    });
  }

  playGameOver() {
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((freq, idx) => {
      this.#tone({ freq, duration: 0.22, type: "sawtooth", gain: 0.12, delay: idx * 0.12 });
    });
  }
}
