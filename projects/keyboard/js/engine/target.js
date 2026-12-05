/**
 * Represents a falling character or word target on the canvas.
 */
export class Target {
  /**
   * @param {object} opts
   * @param {string} opts.text
   * @param {number} opts.x
   * @param {number} opts.y
   * @param {number} opts.speed
   * @param {string} opts.skin
   * @param {object} opts.theme
   * @param {"top" | "left" | "right"} [opts.spawnFrom]
   */
  constructor({ text, x, y, speed, skin = "bubble", theme, spawnFrom = "top" }) {
    this.text = text;
    this.typedCount = 0;
    this.x = x;
    this.y = y;
    this.speed = speed;
    this.skin = skin;
    this.theme = theme;
    this.isLocked = false;
    this.age = 0;
    this.swayPhase = Math.random() * Math.PI * 2;
    this.swayAmp = skin === "leaf" ? 28 : 10;
    this.vx = spawnFrom === "left" ? 80 : spawnFrom === "right" ? -80 : 0;

    // Approximate visual radius / pill dimensions
    this.height = 42;
    this.width = Math.max(46, text.length * 16 + 24);
  }

  /** @returns {string} Next expected character to type. */
  get nextChar() {
    return this.text[this.typedCount] || "";
  }

  /** @returns {boolean} True when all characters have been typed. */
  get isComplete() {
    return this.typedCount >= this.text.length;
  }

  /**
   * Advance target position and spawn/sway animation.
   * @param {number} dt Delta time in seconds.
   * @param {number} canvasWidth
   */
  update(dt, canvasWidth) {
    this.age += dt;
    this.y += this.speed * dt;

    // Ease horizontal entry velocity to zero
    if (Math.abs(this.vx) > 1) {
      this.x += this.vx * dt;
      this.vx *= Math.pow(0.05, dt);
    }

    // Gentle horizontal sway
    this.x += Math.sin(this.age * 2 + this.swayPhase) * this.swayAmp * dt;

    const margin = this.width / 2 + 12;
    this.x = Math.max(margin, Math.min(canvasWidth - margin, this.x));
  }

  /**
   * Draw the target shape and dynamically highlighted text.
   * @param {CanvasRenderingContext2D} ctx
   */
  draw(ctx) {
    const scale = Math.min(1, this.age / 0.22);
    const alpha = Math.min(1, this.age / 0.18);

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;

    this.#drawContainer(ctx);
    this.#drawText(ctx);

    ctx.restore();
  }

  #drawContainer(ctx) {
    const w = this.width;
    const h = this.height;
    const r = this.skin === "leaf" ? 10 : h / 2;

    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, r);

    ctx.fillStyle = this.isLocked
      ? "rgba(15, 23, 42, 0.92)"
      : "rgba(15, 23, 42, 0.72)";
    ctx.fill();

    ctx.lineWidth = this.isLocked ? 3 : 2;
    ctx.strokeStyle = this.isLocked
      ? this.theme.highlight
      : this.theme.primary;
    ctx.stroke();

    if (this.isLocked) {
      ctx.shadowColor = this.theme.highlight;
      ctx.shadowBlur = 14;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }

  #drawText(ctx) {
    ctx.font = "700 20px 'JetBrains Mono', ui-monospace, monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    const fullWidth = ctx.measureText(this.text).width;
    let cursorX = -fullWidth / 2;

    for (let i = 0; i < this.text.length; i++) {
      const ch = this.text[i];
      ctx.fillStyle = i < this.typedCount ? this.theme.highlight : "#f8fafc";
      ctx.fillText(ch, cursorX, 1);
      cursorX += ctx.measureText(ch).width;
    }
  }
}
