import { Target } from "./target.js";
import { DIFFICULTY_PRESETS } from "./storage.js";

/**
 * Core game loop, spawning, scoring, and state transitions.
 */
export class Game {
  /**
   * @param {object} deps
   * @param {HTMLCanvasElement} deps.canvas
   * @param {import('./audio.js').AudioEngine} deps.audio
   * @param {import('./particles.js').ParticleSystem} deps.particles
   * @param {import('./background.js').BackgroundRenderer} deps.background
   * @param {import('./input.js').InputHandler} deps.input
   * @param {(hud: object) => void} deps.onHudUpdate
   * @param {(result: object) => void} deps.onLevelEnd
   */
  constructor({ canvas, audio, particles, background, input, onHudUpdate, onLevelEnd }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.audio = audio;
    this.particles = particles;
    this.background = background;
    this.input = input;
    this.onHudUpdate = onHudUpdate;
    this.onLevelEnd = onLevelEnd;

    this.state = "idle"; // idle | playing | paused | ended
    this.level = null;
    this.settings = null;
    this.targets = [];
    this.rafId = null;
    this.lastTime = 0;
    this.spawnTimer = 0;
    this.spawnedCount = 0;

    this.destroyedCount = 0;
    this.correctKeys = 0;
    this.totalKeys = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.lives = 5;

    this.input.setTargetsProvider(() => this.targets);
    this.resize();
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = width;
    this.height = height;
  }

  /**
   * Start a level with the given settings.
   * @param {object} level
   * @param {object} settings
   */
  startLevel(level, settings) {
    this.level = level;
    this.settings = settings;
    const preset = DIFFICULTY_PRESETS[settings.difficulty] || DIFFICULTY_PRESETS.medium;

    this.targets = [];
    this.particles.clear();
    this.spawnTimer = 0.4;
    this.spawnedCount = 0;
    this.destroyedCount = 0;
    this.correctKeys = 0;
    this.totalKeys = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.lives = preset.lives;

    this.audio.setEnabled(settings.soundEnabled);
    this.input.setCaseSensitive(level.caseSensitive ?? settings.caseSensitive);
    this.input.setActive(true);

    this.background.loadLevel(level);
    this.state = "playing";
    this.#emitHud();

    if (!this.rafId) {
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame((t) => this.#loop(t));
    }
  }

  pause() {
    if (this.state !== "playing") return;
    this.state = "paused";
    this.input.setActive(false);
  }

  resume() {
    if (this.state !== "paused") return;
    this.state = "playing";
    this.input.setActive(true);
    this.lastTime = performance.now();
  }

  stop() {
    this.state = "idle";
    this.input.setActive(false);
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  handleHit(target) {
    this.correctKeys += 1;
    this.totalKeys += 1;
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.audio.playKeyHit();
    this.particles.emitBurst(target.x, target.y, this.level.theme.highlight, 6);
    this.#emitHud();
  }

  handleDestroy(target) {
    this.correctKeys += 1;
    this.totalKeys += 1;
    this.destroyedCount += 1;
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);

    const comboBonus = Math.min(5, 1 + Math.floor(this.combo / 5));
    this.score += 100 * target.text.length * comboBonus;

    this.targets = this.targets.filter((t) => t !== target);
    this.audio.playDestroy();
    this.particles.emitBurst(target.x, target.y, this.level.theme.primary, 18);
    this.#emitHud();

    if (this.destroyedCount >= this.level.targetCount) {
      this.#finishLevel(true);
    }
  }

  handleMiss() {
    this.totalKeys += 1;
    this.combo = 0;
    this.audio.playMiss();
    this.#emitHud();
  }

  #loop(now) {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.state === "playing") {
      this.#update(dt);
    }
    this.#render();

    if (this.state !== "idle") {
      this.rafId = requestAnimationFrame((t) => this.#loop(t));
    } else {
      this.rafId = null;
    }
  }

  #update(dt) {
    const preset = DIFFICULTY_PRESETS[this.settings.difficulty] || DIFFICULTY_PRESETS.medium;
    const speedMult = this.settings.speedMultiplier * preset.speedScale;
    const spawnInterval = (this.level.spawnIntervalMs / 1000) * preset.spawnScale / this.settings.speedMultiplier;

    const progress = this.destroyedCount / this.level.targetCount;
    this.background.update(dt, progress, this.width, this.height);

    // Spawn targets while remaining quota exists (allow respawn if missed)
    const activeNeeded = this.level.targetCount - this.destroyedCount;
    if (this.targets.length < activeNeeded) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.#spawnTarget(speedMult);
        this.spawnTimer = spawnInterval;
      }
    }

    const bottomLimit = this.height - 24;
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const target = this.targets[i];
      target.update(dt, this.width);

      if (target.y >= bottomLimit) {
        if (this.input.lockedTarget === target) {
          this.input.clearLock();
        }
        this.particles.emitBurst(target.x, bottomLimit, "#f87171", 14);
        this.targets.splice(i, 1);
        this.lives -= 1;
        this.combo = 0;
        this.audio.playLifeLost();
        this.#emitHud();

        if (this.lives <= 0) {
          this.#finishLevel(false);
          return;
        }
      }
    }

    this.particles.update(dt);
  }

  #spawnTarget(speedMult) {
    const pool = this.level.targets;
    const text = pool[Math.floor(Math.random() * pool.length)];
    const margin = 80;
    const x = margin + Math.random() * Math.max(40, this.width - margin * 2);

    // 25% chance to enter from left/right border near the top
    const roll = Math.random();
    let spawnFrom = "top";
    let spawnX = x;
    let spawnY = -28;
    if (roll < 0.12) {
      spawnFrom = "left";
      spawnX = 20;
      spawnY = 70 + Math.random() * 80;
    } else if (roll < 0.24) {
      spawnFrom = "right";
      spawnX = this.width - 20;
      spawnY = 70 + Math.random() * 80;
    }

    const speed = this.level.fallSpeed * speedMult * (0.9 + Math.random() * 0.25);
    this.targets.push(
      new Target({
        text,
        x: spawnX,
        y: spawnY,
        speed,
        skin: this.level.skin,
        theme: this.level.theme,
        spawnFrom,
      })
    );
    this.spawnedCount += 1;
  }

  #render() {
    this.ctx.clearRect(0, 0, this.width, this.height);
    if (this.level) {
      this.background.draw(this.ctx, this.width, this.height);
    }
    for (const target of this.targets) {
      target.draw(this.ctx);
    }
    this.particles.draw(this.ctx);
  }

  #getAccuracy() {
    if (this.totalKeys === 0) return 100;
    return Math.round((this.correctKeys / this.totalKeys) * 100);
  }

  #emitHud() {
    this.onHudUpdate({
      levelId: this.level.id,
      destroyed: this.destroyedCount,
      targetCount: this.level.targetCount,
      remaining: Math.max(0, this.level.targetCount - this.destroyedCount),
      accuracy: this.#getAccuracy(),
      score: this.score,
      combo: this.combo,
      lives: this.lives,
    });
  }

  #finishLevel(won) {
    this.state = "ended";
    this.input.setActive(false);
    if (won) {
      this.audio.playLevelComplete();
    } else {
      this.audio.playGameOver();
    }
    this.onLevelEnd({
      won,
      levelId: this.level.id,
      score: this.score,
      accuracy: this.#getAccuracy(),
      destroyed: this.destroyedCount,
      maxCombo: this.maxCombo,
    });
  }
}
