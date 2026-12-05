/**
 * Hybrid Audio Engine:
 * - Default zero-asset Web Audio API synthesizer (inspired by projects/keyboard/js/engine/audio.js)
 * - Optional MP3/OGG file playback & looping ambient tracks from assets/audio/
 */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.ambientAudio = null;
    this.currentAmbient = null;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled && this.ambientAudio) {
      this.ambientAudio.pause();
    } else if (this.enabled && this.ambientAudio) {
      this.ambientAudio.play().catch(() => {});
    }
  }

  #ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  #tone({ freq, endFreq = freq, duration = 0.08, type = "sine", gain = 0.12, delay = 0 }) {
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

  play(soundName) {
    if (!this.enabled || !soundName) return;

    if (soundName.endsWith(".mp3") || soundName.endsWith(".ogg") || soundName.endsWith(".wav")) {
      const audio = new Audio(`assets/audio/${soundName}`);
      audio.volume = 0.4;
      audio.play().catch(() => {});
      return;
    }

    switch (soundName) {
      case "step":
        this.#tone({ freq: 140, endFreq: 90, duration: 0.05, type: "triangle", gain: 0.07 });
        break;
      case "hit":
        this.#tone({ freq: 190, endFreq: 60, duration: 0.12, type: "sawtooth", gain: 0.16 });
        break;
      case "miss":
        this.#tone({ freq: 320, endFreq: 180, duration: 0.09, type: "sine", gain: 0.06 });
        break;
      case "chop":
        this.#tone({ freq: 220, endFreq: 80, duration: 0.1, type: "square", gain: 0.12 });
        break;
      case "door":
        this.#tone({ freq: 160, endFreq: 240, duration: 0.14, type: "triangle", gain: 0.1 });
        break;
      case "sit":
        this.#tone({ freq: 260, endFreq: 200, duration: 0.1, type: "sine", gain: 0.08 });
        break;
      case "trap":
        this.#tone({ freq: 480, endFreq: 110, duration: 0.2, type: "sawtooth", gain: 0.16 });
        break;
      case "spell":
        this.#tone({ freq: 520, endFreq: 880, duration: 0.18, type: "sine", gain: 0.11 });
        this.#tone({ freq: 660, endFreq: 1040, duration: 0.18, type: "triangle", gain: 0.08, delay: 0.06 });
        break;
      case "shout":
        this.#tone({ freq: 300, endFreq: 420, duration: 0.22, type: "sawtooth", gain: 0.1 });
        break;
      case "ui":
      default:
        this.#tone({ freq: 440, endFreq: 520, duration: 0.05, type: "sine", gain: 0.06 });
        break;
    }
  }

  setAmbient(track) {
    if (!track || track === this.currentAmbient) return;
    this.currentAmbient = track;
    if (this.ambientAudio) {
      this.ambientAudio.pause();
      this.ambientAudio = null;
    }
    if (track.endsWith(".mp3") || track.endsWith(".ogg")) {
      const audio = new Audio(`assets/audio/${track}`);
      audio.loop = true;
      audio.volume = 0.25;
      this.ambientAudio = audio;
      if (this.enabled) {
        audio.play().catch(() => {});
      }
    }
  }
}
