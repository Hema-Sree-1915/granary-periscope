(() => {
  "use strict";

  const GAME_WIDTH = 960;
  const GAME_HEIGHT = 570;

  const GameState = {
    TITLE: "TITLE",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
  };

  class InputManager {
    constructor(canvas) {
      this.canvas = canvas;
      this.keys = new Set();
      this.justPressed = new Set();
      this.pointer = {
        x: GAME_WIDTH / 2,
        y: GAME_HEIGHT / 2,
        active: false,
        clicked: false,
      };

      this._bindEvents();
    }

    _bindEvents() {
      window.addEventListener("keydown", (e) => {
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
          e.preventDefault();
        }
        if (!this.keys.has(e.code)) {
          this.justPressed.add(e.code);
        }
        this.keys.add(e.code);
      });

      window.addEventListener("keyup", (e) => {
        this.keys.delete(e.code);
      });

      this.canvas.addEventListener("mousemove", (e) => {
        this._updatePointer(e);
        this.pointer.active = true;
      });

      this.canvas.addEventListener("mousedown", (e) => {
        this._updatePointer(e);
        this.pointer.active = true;
        this.pointer.clicked = true;
      });

      this.canvas.addEventListener("mouseleave", () => {
        this.pointer.active = false;
      });
    }

    _updatePointer(e) {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = GAME_WIDTH / rect.width;
      const scaleY = GAME_HEIGHT / rect.height;
      this.pointer.x = Math.max(0, Math.min(GAME_WIDTH, (e.clientX - rect.left) * scaleX));
      this.pointer.y = Math.max(0, Math.min(GAME_HEIGHT, (e.clientY - rect.top) * scaleY));
    }

    isDown(code) {
      return this.keys.has(code);
    }

    wasPressed(code) {
      return this.justPressed.has(code);
    }

    endFrame() {
      this.justPressed.clear();
      this.pointer.clicked = false;
    }
  }

  class Periscope {
    constructor() {
      this.x = GAME_WIDTH / 2;
      this.y = GAME_HEIGHT / 2;
      this.radius = 125;
      this.speed = 320;
      this.scanTimer = 0;
      this.scanDuration = 0.35;
    }

    update(dt, input) {
      let dx = 0;
      let dy = 0;

      if (input.isDown("ArrowLeft") || input.isDown("KeyA")) dx -= 1;
      if (input.isDown("ArrowRight") || input.isDown("KeyD")) dx += 1;
      if (input.isDown("ArrowUp") || input.isDown("KeyW")) dy -= 1;
      if (input.isDown("ArrowDown") || input.isDown("KeyS")) dy += 1;

      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy);
        this.x += (dx / len) * this.speed * dt;
        this.y += (dy / len) * this.speed * dt;
      } else if (input.pointer.active) {
        const lerp = 1 - Math.exp(-12 * dt);
        this.x += (input.pointer.x - this.x) * lerp;
        this.y += (input.pointer.y - this.y) * lerp;
      }

      this.x = Math.max(this.radius * 0.4, Math.min(GAME_WIDTH - this.radius * 0.4, this.x));
      this.y = Math.max(this.radius * 0.4, Math.min(GAME_HEIGHT - this.radius * 0.4, this.y));

      if (this.scanTimer > 0) {
        this.scanTimer = Math.max(0, this.scanTimer - dt);
      }
    }

    triggerScan() {
      this.scanTimer = this.scanDuration;
    }

    render(ctx) {
      ctx.save();

      // Darken area outside the periscope lens
      ctx.fillStyle = "rgba(7, 10, 14, 0.78)";
      ctx.beginPath();
      ctx.rect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2, true);
      ctx.fill();

      // Lens rim
      ctx.strokeStyle = "#5c7089";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Inner reticle ring
      ctx.strokeStyle = "rgba(130, 210, 175, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius * 0.65, 0, Math.PI * 2);
      ctx.stroke();

      // Crosshairs
      const gap = 14;
      const arm = this.radius * 0.85;
      ctx.beginPath();
      ctx.moveTo(this.x - arm, this.y);
      ctx.lineTo(this.x - gap, this.y);
      ctx.moveTo(this.x + gap, this.y);
      ctx.lineTo(this.x + arm, this.y);
      ctx.moveTo(this.x, this.y - arm);
      ctx.lineTo(this.x, this.y - gap);
      ctx.moveTo(this.x, this.y + gap);
      ctx.lineTo(this.x, this.y + arm);
      ctx.stroke();

      // Center dot
      ctx.fillStyle = "#82d2af";
      ctx.beginPath();
      ctx.arc(this.x, this.y, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Scan pulse effect
      if (this.scanTimer > 0) {
        const progress = 1 - this.scanTimer / this.scanDuration;
        ctx.strokeStyle = `rgba(130, 210, 175, ${1 - progress})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius * (0.2 + 0.8 * progress), 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  class GranaryWorld {
    constructor() {
      this.dustMotes = Array.from({ length: 42 }, () => ({
        x: Math.random() * GAME_WIDTH,
        y: Math.random() * GAME_HEIGHT,
        r: 1 + Math.random() * 1.8,
        vy: 8 + Math.random() * 16,
        vx: (Math.random() - 0.5) * 10,
        alpha: 0.2 + Math.random() * 0.45,
      }));

      this.markers = [
        { x: 210, y: 240, label: "SILO A", scanned: false },
        { x: 480, y: 195, label: "LOFT B", scanned: false },
        { x: 750, y: 280, label: "HOPPER C", scanned: false },
        { x: 340, y: 410, label: "BIN D", scanned: false },
        { x: 640, y: 430, label: "CHUTE E", scanned: false },
      ];
    }

    update(dt) {
      for (const mote of this.dustMotes) {
        mote.x += mote.vx * dt;
        mote.y += mote.vy * dt;
        if (mote.y > GAME_HEIGHT) {
          mote.y = -4;
          mote.x = Math.random() * GAME_WIDTH;
        }
        if (mote.x < 0) mote.x = GAME_WIDTH;
        if (mote.x > GAME_WIDTH) mote.x = 0;
      }
    }

    scanAt(x, y, radius) {
      let newlyScanned = 0;
      for (const marker of this.markers) {
        if (!marker.scanned && Math.hypot(marker.x - x, marker.y - y) <= radius * 0.65) {
          marker.scanned = true;
          newlyScanned += 1;
        }
      }
      return newlyScanned;
    }

    render(ctx) {
      // Granary interior backdrop gradient
      const bg = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
      bg.addColorStop(0, "#19202b");
      bg.addColorStop(0.65, "#232a33");
      bg.addColorStop(1, "#16191f");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

      // Structural beams / rafters
      ctx.fillStyle = "#12161d";
      for (let x = 80; x < GAME_WIDTH; x += 200) {
        ctx.fillRect(x, 0, 22, GAME_HEIGHT);
      }
      ctx.fillRect(0, 90, GAME_WIDTH, 16);

      // Grain silos / storage silhouettes
      ctx.fillStyle = "#2b323c";
      ctx.fillRect(140, 170, 140, 320);
      ctx.fillRect(410, 130, 140, 360);
      ctx.fillRect(680, 190, 140, 300);

      // Floor
      ctx.fillStyle = "#101318";
      ctx.fillRect(0, 490, GAME_WIDTH, 80);

      // Inspection markers
      for (const marker of this.markers) {
        ctx.save();
        ctx.strokeStyle = marker.scanned ? "#82d2af" : "#e3b341";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(marker.x, marker.y, 16, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = marker.scanned ? "#82d2af" : "#e3b341";
        ctx.font = "600 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(marker.label, marker.x, marker.y - 22);
        ctx.restore();
      }

      // Floating grain dust motes
      for (const mote of this.dustMotes) {
        ctx.fillStyle = `rgba(235, 220, 185, ${mote.alpha})`;
        ctx.beginPath();
        ctx.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.input = new InputManager(canvas);
      this.world = new GranaryWorld();
      this.periscope = new Periscope();
      this.state = GameState.TITLE;
      this.score = 0;
      this.lastTime = 0;
      this.fps = 60;
    }

    start() {
      this.lastTime = performance.now();
      const loop = (now) => {
        const rawDt = (now - this.lastTime) / 1000;
        const dt = Math.min(rawDt, 0.05);
        this.lastTime = now;
        if (rawDt > 0) {
          this.fps = Math.round(0.9 * this.fps + 0.1 * (1 / rawDt));
        }

        this.update(dt);
        this.render();
        this.input.endFrame();

        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }

    update(dt) {
      if (this.state === GameState.TITLE) {
        this.world.update(dt);
        if (this.input.wasPressed("Enter") || this.input.wasPressed("Space") || this.input.pointer.clicked) {
          this.state = GameState.PLAYING;
        }
        return;
      }

      if (this.input.wasPressed("KeyP") || this.input.wasPressed("Escape")) {
        this.state = this.state === GameState.PLAYING ? GameState.PAUSED : GameState.PLAYING;
      }

      if (this.state !== GameState.PLAYING) {
        return;
      }

      this.world.update(dt);
      this.periscope.update(dt, this.input);

      if (this.input.wasPressed("Space") || this.input.pointer.clicked) {
        this.periscope.triggerScan();
        this.score += this.world.scanAt(this.periscope.x, this.periscope.y, this.periscope.radius);
      }
    }

    render() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

      this.world.render(ctx);
      this.periscope.render(ctx);
      this._renderHUD(ctx);

      if (this.state === GameState.TITLE) {
        this._renderOverlay(ctx, "GRANARY PERISCOPE", "Press SPACE, ENTER, or Click to Start");
      } else if (this.state === GameState.PAUSED) {
        this._renderOverlay(ctx, "PAUSED", "Press P or ESC to Resume");
      }
    }

    _renderHUD(ctx) {
      ctx.save();
      ctx.fillStyle = "rgba(11, 14, 19, 0.72)";
      ctx.fillRect(14, 14, 240, 56);
      ctx.strokeStyle = "#2a3444";
      ctx.lineWidth = 1;
      ctx.strokeRect(14, 14, 240, 56);

      ctx.fillStyle = "#e6edf3";
      ctx.font = "700 14px system-ui, sans-serif";
      ctx.fillText("GRANARY PERISCOPE", 26, 36);

      ctx.fillStyle = "#82d2af";
      ctx.font = "500 12px system-ui, sans-serif";
      ctx.fillText(`SCANNED: ${this.score} / ${this.world.markers.length}`, 26, 56);

      ctx.fillStyle = "rgba(230, 237, 243, 0.6)";
      ctx.font = "500 12px monospace";
      ctx.textAlign = "right";
      ctx.fillText(`FPS ${this.fps}`, GAME_WIDTH - 18, 30);
      ctx.restore();
    }

    _renderOverlay(ctx, title, subtitle) {
      ctx.save();
      ctx.fillStyle = "rgba(11, 14, 19, 0.72)";
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

      ctx.textAlign = "center";
      ctx.fillStyle = "#e6edf3";
      ctx.font = "800 40px system-ui, sans-serif";
      ctx.fillText(title, GAME_WIDTH / 2, GAME_HEIGHT / 2 - 16);

      ctx.fillStyle = "#82d2af";
      ctx.font = "500 16px system-ui, sans-serif";
      ctx.fillText(subtitle, GAME_WIDTH / 2, GAME_HEIGHT / 2 + 24);
      ctx.restore();
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    const canvas = document.getElementById("gameCanvas");
    if (!canvas) return;
    const game = new Game(canvas);
    game.start();
  });
})();
