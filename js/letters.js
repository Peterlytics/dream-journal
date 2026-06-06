const CHARS = "abcdefghijklmnopqrstuvwxyzæøåéèêëàâäüöß".split("");
const WORDS = [
  "drift", "soft", "light", "dream", "float", "mist", "calm",
  "ether", "hush", "glow", "wander", "feel", "path", "still",
  "bloom", "haze", "lilt", "veil", "pulse", "rest",
];

export class LetterField {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.options = {
      density: options.density ?? 28,
      speed: options.speed ?? 1,
      opacity: options.opacity ?? 0.55,
      interactive: options.interactive ?? false,
      fontFamily: options.fontFamily ?? '"Cormorant Garamond", Georgia, serif',
      colors: options.colors ?? ["#b8a9d4", "#c5ddd0", "#f0d4dc", "#9a94a8", "#d4c8e8"],
      useWords: options.useWords ?? true,
      ...options,
    };
    this.particles = [];
    this.pointer = { x: -999, y: -999, active: false };
    this.raf = null;
    this.running = false;
    this._onResize = () => this.resize();
    this._onMove = (e) => this.handlePointer(e);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    this.w = rect.width;
    this.h = rect.height;
    this.canvas.width = this.w * dpr;
    this.canvas.height = this.h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  spawn(count) {
    const { density, useWords, colors } = this.options;
    const n = count ?? density;
    for (let i = 0; i < n; i++) {
      const isWord = useWords && Math.random() > 0.55;
      this.particles.push({
        x: Math.random() * this.w,
        y: Math.random() * this.h,
        vx: (Math.random() - 0.5) * 0.6 * this.options.speed,
        vy: (Math.random() - 0.5) * 0.6 * this.options.speed,
        char: isWord
          ? WORDS[Math.floor(Math.random() * WORDS.length)]
          : CHARS[Math.floor(Math.random() * CHARS.length)],
        size: isWord
          ? 14 + Math.random() * 10
          : 18 + Math.random() * 22,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.02,
        opacity: 0.15 + Math.random() * 0.45,
        color: colors[Math.floor(Math.random() * colors.length)],
        isWord,
      });
    }
  }

  handlePointer(e) {
    const rect = this.canvas.getBoundingClientRect();
    const touch = e.touches?.[0];
    const clientX = touch?.clientX ?? e.clientX;
    const clientY = touch?.clientY ?? e.clientY;
    this.pointer.x = clientX - rect.left;
    this.pointer.y = clientY - rect.top;
    this.pointer.active = true;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.resize();
    if (this.particles.length === 0) this.spawn();
    window.addEventListener("resize", this._onResize);

    if (this.options.interactive) {
      this.canvas.parentElement?.addEventListener("mousemove", this._onMove);
      this.canvas.parentElement?.addEventListener("touchmove", this._onMove, { passive: true });
      this.canvas.parentElement?.addEventListener("mouseleave", () => {
        this.pointer.active = false;
      });
    }

    const tick = () => {
      if (!this.running) return;
      this.update();
      this.draw();
      this.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this._onResize);
    if (this.options.interactive) {
      this.canvas.parentElement?.removeEventListener("mousemove", this._onMove);
      this.canvas.parentElement?.removeEventListener("touchmove", this._onMove);
    }
  }

  update() {
    const { interactive } = this.options;
    for (const p of this.particles) {
      if (interactive && this.pointer.active) {
        const dx = p.x - this.pointer.x;
        const dy = p.y - this.pointer.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        if (dist < 120) {
          const force = (120 - dist) / 120;
          p.vx += (dx / dist) * force * 0.08;
          p.vy += (dy / dist) * force * 0.08;
        }
      }

      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.rotSpeed;
      p.vx *= 0.995;
      p.vy *= 0.995;

      if (p.x < -40) p.x = this.w + 40;
      if (p.x > this.w + 40) p.x = -40;
      if (p.y < -40) p.y = this.h + 40;
      if (p.y > this.h + 40) p.y = -40;
    }
  }

  draw() {
    const { ctx, w, h } = this;
    ctx.clearRect(0, 0, w, h);

    for (const p of this.particles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = p.opacity * this.options.opacity;
      ctx.fillStyle = p.color;
      ctx.font = `${p.isWord ? "italic " : ""}${p.size}px ${this.options.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(p.char, 0, 0);
      ctx.restore();
    }
  }
}

export function createLoaderField(canvas) {
  return new LetterField(canvas, {
    density: 45,
    speed: 1.4,
    opacity: 0.7,
    interactive: false,
    useWords: true,
  });
}

export function createAmbientField(canvas) {
  return new LetterField(canvas, {
    density: 22,
    speed: 0.5,
    opacity: 1,
    interactive: false,
    useWords: true,
  });
}

export function createComposeField(canvas) {
  return new LetterField(canvas, {
    density: 12,
    speed: 0.35,
    opacity: 0.65,
    interactive: true,
    useWords: true,
  });
}

export function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
