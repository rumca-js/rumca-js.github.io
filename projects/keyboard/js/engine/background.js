/**
 * Loads panoramic SVG backgrounds, pans smoothly with level progress,
 * and renders optional procedural ambient overlays (clouds, waves, leaves).
 */
export class BackgroundRenderer {
  constructor() {
    this.image = null;
    this.loaded = false;
    this.level = null;
    this.panRatio = 0;
    this.targetPanRatio = 0;
    this.ambientItems = [];
  }

  loadLevel(level) {
    this.level = level;
    this.loaded = false;
    this.panRatio = 0;
    this.targetPanRatio = 0;
    this.#initAmbient(level.ambient);

    if (level.background?.asset) {
      const img = new Image();
      img.onload = () => {
        if (this.level === level) {
          this.image = img;
          this.loaded = true;
        }
      };
      img.src = level.background.asset;
    } else {
      this.image = null;
    }
  }

  update(dt, progress, width, height) {
    this.targetPanRatio = Math.max(0, Math.min(1, progress));
    // Smoothly ease pan position toward current level progress
    this.panRatio += (this.targetPanRatio - this.panRatio) * Math.min(1, dt * 3);

    for (const item of this.ambientItems) {
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.angle += item.spin * dt;

      if (item.type === "stars") {
        item.phase += dt * item.spin;
      }

      if (item.x > width + 30) item.x = -30;
      if (item.x < -30) item.x = width + 30;
      if (item.y > height + 30) {
        item.y = -20;
        item.x = Math.random() * width;
      }
    }
  }

  draw(ctx, width, height) {
    // Fallback gradient
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, this.level?.theme?.skyTop || "#0f172a");
    grad.addColorStop(1, this.level?.theme?.skyBottom || "#1e293b");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    if (this.loaded && this.image) {
      const imgAspect = this.image.width / this.image.height;
      const drawHeight = height;
      const drawWidth = Math.max(width, drawHeight * imgAspect);
      const maxOffset = Math.max(0, drawWidth - width);

      const dir = this.level?.background?.scroll?.direction || "ltr";
      const t = dir === "rtl" ? 1 - this.panRatio : this.panRatio;
      const offsetX = dir === "none" ? -maxOffset / 2 : -maxOffset * t;

      ctx.drawImage(this.image, offsetX, 0, drawWidth, drawHeight);
    }

    this.#drawAmbient(ctx);
  }

  #initAmbient(type) {
    this.ambientItems = [];
    if (!type || type === "none") return;

    const counts = { leaves: 18, stars: 45, rain: 55, matrix: 32, fog: 10, motes: 12 };
    const count = counts[type] || 12;
    const matrixChars = "01{}[]<>/=*+";

    for (let i = 0; i < count; i++) {
      let vx = 12 + Math.random() * 18;
      let vy = 0;
      let size = 20 + Math.random() * 30;
      let spin = 0;
      let alpha = 0.25 + Math.random() * 0.35;

      if (type === "leaves") {
        vx = 18 + Math.random() * 25;
        vy = 28 + Math.random() * 32;
        size = 6 + Math.random() * 6;
        spin = (Math.random() - 0.5) * 2.5;
      } else if (type === "stars") {
        vx = 0;
        vy = 0;
        size = 1.2 + Math.random() * 2;
        spin = 1.5 + Math.random() * 2.5;
        alpha = 0.4 + Math.random() * 0.6;
      } else if (type === "rain") {
        vx = -40;
        vy = 420 + Math.random() * 220;
        size = 14 + Math.random() * 12;
        alpha = 0.25 + Math.random() * 0.25;
      } else if (type === "matrix") {
        vx = 0;
        vy = 90 + Math.random() * 130;
        size = 14;
        alpha = 0.22 + Math.random() * 0.35;
      } else if (type === "fog") {
        vx = 18 + Math.random() * 22;
        vy = 0;
        size = 110 + Math.random() * 120;
        alpha = 0.08 + Math.random() * 0.1;
      }

      this.ambientItems.push({
        type,
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        vx,
        vy,
        size,
        angle: Math.random() * Math.PI * 2,
        spin,
        phase: Math.random() * Math.PI * 2,
        alpha,
        char: matrixChars[Math.floor(Math.random() * matrixChars.length)],
      });
    }
  }

  #drawAmbient(ctx) {
    for (const item of this.ambientItems) {
      ctx.save();
      ctx.globalAlpha = item.alpha;

      if (item.type === "leaves") {
        ctx.translate(item.x, item.y);
        ctx.rotate(item.angle);
        ctx.fillStyle = "#f97316";
        ctx.beginPath();
        ctx.ellipse(0, 0, item.size, item.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.type === "stars") {
        ctx.globalAlpha = item.alpha * (0.45 + 0.55 * Math.sin(item.phase));
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.type === "rain") {
        ctx.strokeStyle = "#93c5fd";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(item.x, item.y);
        ctx.lineTo(item.x - 3, item.y + item.size);
        ctx.stroke();
      } else if (item.type === "matrix") {
        ctx.fillStyle = "#22c55e";
        ctx.font = "600 14px ui-monospace, monospace";
        ctx.fillText(item.char, item.x, item.y);
      } else if (item.type === "fog") {
        ctx.fillStyle = "#e2e8f0";
        ctx.beginPath();
        ctx.ellipse(item.x, item.y, item.size, item.size * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.type === "motes") {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.size * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
