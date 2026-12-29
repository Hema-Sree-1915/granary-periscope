(() => {
  "use strict";

  const GAME_WIDTH = 960;
  const GAME_HEIGHT = 570;

  const GameState = {
    TITLE: "TITLE",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    LEVEL_COMPLETE: "LEVEL_COMPLETE",
    BOSS_INTRO: "BOSS_INTRO",
    VICTORY: "VICTORY",
    GAME_OVER: "GAME_OVER",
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

      this._bindMobileControls();
    }

    _bindMobileControls() {
      const dirButtons = document.querySelectorAll("[data-key]");
      for (const btn of dirButtons) {
        const key = btn.getAttribute("data-key");
        const release = () => {
          this.keys.delete(key);
          btn.classList.remove("is-active");
        };

        btn.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          this.keys.add(key);
          btn.classList.add("is-active");
        });
        btn.addEventListener("pointerup", release);
        btn.addEventListener("pointercancel", release);
        btn.addEventListener("pointerleave", release);
      }

      const boostBtn = document.querySelector('[data-action="boost"]') || document.querySelector('[data-action="scan"]');
      if (boostBtn) {
        boostBtn.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          this.justPressed.add("Space");
          boostBtn.classList.add("is-active");
        });
        const releaseBoost = () => boostBtn.classList.remove("is-active");
        boostBtn.addEventListener("pointerup", releaseBoost);
        boostBtn.addEventListener("pointercancel", releaseBoost);
        boostBtn.addEventListener("pointerleave", releaseBoost);
      }

      const deliverBtn = document.querySelector('[data-action="deliver"]');
      if (deliverBtn) {
        deliverBtn.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          this.justPressed.add("Enter");
          deliverBtn.classList.add("is-active");
        });
        const releaseDeliver = () => deliverBtn.classList.remove("is-active");
        deliverBtn.addEventListener("pointerup", releaseDeliver);
        deliverBtn.addEventListener("pointercancel", releaseDeliver);
        deliverBtn.addEventListener("pointerleave", releaseDeliver);
      }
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
      this.dashTimer = 0;
      this.dashDuration = 0.22;
      this.dashCooldownTimer = 0;
      this.dashCooldown = 1.6;
      this.dashSpeed = 980;
      this.dashAngle = 0;
    }

    triggerDash(angle) {
      if (this.dashCooldownTimer > 0) return false;
      this.dashTimer = this.dashDuration;
      this.dashCooldownTimer = this.dashCooldown;
      this.dashAngle = angle;
      this.scanTimer = this.scanDuration;
      return true;
    }

    update(dt, input) {
      if (this.dashCooldownTimer > 0) {
        this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - dt);
      }

      if (this.dashTimer > 0) {
        this.dashTimer = Math.max(0, this.dashTimer - dt);
        this.x += Math.cos(this.dashAngle) * this.dashSpeed * dt;
        this.y += Math.sin(this.dashAngle) * this.dashSpeed * dt;
      } else {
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
      }

      const minX = 48;
      const maxX = GAME_WIDTH - 48;
      const minY = 108;
      const maxY = 480;
      this.x = Math.max(minX, Math.min(maxX, this.x));
      this.y = Math.max(minY, Math.min(maxY, this.y));

      if (this.scanTimer > 0) {
        this.scanTimer = Math.max(0, this.scanTimer - dt);
      }
    }

    triggerScan() {
      this.scanTimer = this.scanDuration;
    }

    render(ctx, invulnTimer = 0) {
      ctx.save();
      const isBlinking = invulnTimer > 0 && Math.floor(invulnTimer * 14) % 2 === 0;

      ctx.fillStyle = "rgba(7, 10, 14, 0.78)";
      ctx.beginPath();
      ctx.rect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2, true);
      ctx.fill();

      ctx.strokeStyle = isBlinking ? "#ef4444" : "#5c7089";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = isBlinking ? "rgba(239, 68, 68, 0.75)" : "rgba(130, 210, 175, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius * 0.65, 0, Math.PI * 2);
      ctx.stroke();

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

      ctx.fillStyle = "#82d2af";
      ctx.beginPath();
      ctx.arc(this.x, this.y, 2.5, 0, Math.PI * 2);
      ctx.fill();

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

  const WORLDS = [
    {
      name: "GOLDEN HARVEST",
      bgTop: "#1b160d",
      bgMid: "#2a2112",
      bgBottom: "#141009",
      accent: "#e3b341",
      siloColor: "#3a2e19",
      beamColor: "#141009",
      enemyCount: 2,
      hopperCount: 1,
      enemySpeed: 95,
      enemyColor: "#ff7b54",
      theme: "harvest",
    },
    {
      name: "MECHANICAL MADNESS",
      bgTop: "#14181f",
      bgMid: "#222834",
      bgBottom: "#0f1217",
      accent: "#7aa2f7",
      siloColor: "#2d3545",
      beamColor: "#10141b",
      enemyCount: 4,
      hopperCount: 2,
      enemySpeed: 135,
      enemyColor: "#f7768e",
      theme: "mechanical",
    },
    {
      name: "NEON PRISM RUSH",
      bgTop: "#120b24",
      bgMid: "#1e113a",
      bgBottom: "#0b0716",
      accent: "#00f5d4",
      siloColor: "#2a1852",
      beamColor: "#0e081c",
      enemyCount: 6,
      hopperCount: 3,
      enemySpeed: 170,
      enemyColor: "#ff2a85",
      theme: "neon",
    },
    {
      name: "GOLDEN FORTRESS",
      bgTop: "#18130a",
      bgMid: "#2b200e",
      bgBottom: "#0d0a05",
      accent: "#ffe08a",
      siloColor: "#3d2d12",
      beamColor: "#120d06",
      enemyCount: 8,
      hopperCount: 4,
      enemySpeed: 205,
      enemyColor: "#ff4d4d",
      theme: "fortress",
    },
  ];

  class GranaryWorld {
    constructor() {
      this.worldIndex = 0;
      this.config = WORLDS[0];
      this.time = 0;

      this.dustMotes = Array.from({ length: 42 }, () => ({
        x: Math.random() * GAME_WIDTH,
        y: Math.random() * GAME_HEIGHT,
        r: 1 + Math.random() * 1.8,
        vy: 8 + Math.random() * 16,
        vx: (Math.random() - 0.5) * 10,
        alpha: 0.2 + Math.random() * 0.45,
      }));

      this.chutes = [
        { id: "A", x: 180, y: 455, radius: 42, label: "CHUTE A", color: "#3b82f6" },
        { id: "B", x: 780, y: 455, radius: 42, label: "CHUTE B", color: "#f97316" },
      ];

      this.grainNodes = [];
      this.crystals = [];
      this.enemies = [];
      this.hoppers = [];
      this.collectEffects = [];
      this.crystalParticles = [];
      this.deliveryEffects = [];
      this.damageParticles = [];
      this.dashParticles = [];
      this.victoryParticles = [];
      this.victoryTimer = 0;
      this.boss = null;
      this.prism = {
        x: GAME_WIDTH / 2,
        y: GAME_HEIGHT / 2 - 15,
        angle: -Math.PI / 2,
        rotationSpeed: 2.4,
      };
      this.alignedChuteId = null;
      this.setWorld(0);
    }

    setWorld(index) {
      this.worldIndex = Math.min(index, WORLDS.length - 1);
      this.config = WORLDS[this.worldIndex];
      this.spawnGrainNodes(12);
      this.spawnCrystals(3);
      this.spawnEnemies(this.config.enemyCount, this.config.enemySpeed);
      this.spawnHoppers(this.config.hopperCount);
      this.spawnBossIfFortress();
    }

    spawnBossIfFortress() {
      if (this.worldIndex === 3) {
        this.boss = {
          name: "GRANARY GUARDIAN",
          x: GAME_WIDTH / 2,
          y: 175,
          r: 34,
          hp: 5,
          maxHp: 5,
          patternTimer: 0,
          hitCooldown: 0,
        };
      } else {
        this.boss = null;
      }
    }

    spawnHoppers(count) {
      this.hoppers = Array.from({ length: count }, (_, i) => ({
        x: 180 + i * 180,
        y: 220 + (i % 2) * 70,
        vx: (i % 2 === 0 ? 1 : -1) * (110 + i * 20),
        vy: -80 - i * 25,
        r: 17,
        rot: 0,
        rotSpeed: (i % 2 === 0 ? 1 : -1) * 4.2,
        bounceFlash: 0,
      }));
    }

    spawnCrystals(count = 3) {
      this.crystals = Array.from({ length: count }, (_, i) => ({
        x: 200 + i * 280 + (Math.random() * 40 - 20),
        y: 160 + (i % 2) * 140 + (Math.random() * 30 - 15),
        phase: Math.random() * Math.PI * 2,
        collected: false,
      }));
    }

    spawnGrainNodes(count = 12) {
      const cols = 4;
      const rows = Math.ceil(count / cols);
      this.grainNodes = Array.from({ length: count }, (_, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        return {
          x: 130 + col * 220 + (Math.random() * 50 - 25),
          y: 140 + row * 105 + (Math.random() * 28 - 14),
          phase: Math.random() * Math.PI * 2,
          collected: false,
        };
      });
    }

    spawnEnemies(count, speed) {
      this.enemies = Array.from({ length: count }, (_, i) => {
        const isHorizontal = i % 2 === 0;
        return {
          x: 140 + ((i * 150) % 680),
          y: 130 + ((i * 95) % 300),
          vx: isHorizontal ? speed * (i % 4 === 0 ? 1 : -1) : 0,
          vy: isHorizontal ? 0 : speed * (i % 4 === 1 ? 1 : -1),
          r: 15,
          phase: i * 0.9,
        };
      });
    }

    spawnGrainNodes(count) {
      this.grainNodes = Array.from({ length: count }, (_, i) => ({
        x: 160 + ((i * 135) % 640) + (Math.random() * 40 - 20),
        y: 150 + (i % 3) * 85 + (Math.random() * 30 - 15),
        collected: false,
      }));
    }

    update(dt, input) {
      this.time += dt;
      if (input) {
        if (input.isDown("KeyQ")) this.prism.angle -= this.prism.rotationSpeed * dt;
        if (input.isDown("KeyE")) this.prism.angle += this.prism.rotationSpeed * dt;
      }
      this.alignedChuteId = this.getAlignedChute();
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

      for (const enemy of this.enemies) {
        enemy.x += enemy.vx * dt;
        enemy.y += enemy.vy * dt;
        if (enemy.x < 40 || enemy.x > GAME_WIDTH - 40) enemy.vx *= -1;
        if (enemy.y < 100 || enemy.y > 470) enemy.vy *= -1;
      }

      const gravity = 420;
      for (const h of this.hoppers) {
        h.vy += gravity * dt;
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        h.rot += h.rotSpeed * dt;
        if (h.bounceFlash > 0) h.bounceFlash = Math.max(0, h.bounceFlash - dt);

        if (h.x < 50 || h.x > GAME_WIDTH - 50) {
          h.vx *= -1;
          h.x = Math.max(50, Math.min(GAME_WIDTH - 50, h.x));
        }
        if (h.y >= 470) {
          h.y = 470;
          h.vy = -310;
          h.bounceFlash = 0.25;
        }
        if (h.y < 110) {
          h.y = 110;
          h.vy = Math.abs(h.vy);
        }
      }

      for (let i = this.collectEffects.length - 1; i >= 0; i--) {
        const fx = this.collectEffects[i];
        fx.age += dt;
        if (fx.age >= fx.duration) {
          this.collectEffects.splice(i, 1);
        }
      }

      for (let i = this.crystalParticles.length - 1; i >= 0; i--) {
        const p = this.crystalParticles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.age += dt;
        if (p.age >= p.duration) {
          this.crystalParticles.splice(i, 1);
        }
      }

      for (let i = this.deliveryEffects.length - 1; i >= 0; i--) {
        const fx = this.deliveryEffects[i];
        fx.age += dt;
        if (fx.age >= fx.duration) {
          this.deliveryEffects.splice(i, 1);
        }
      }

      for (let i = this.damageParticles.length - 1; i >= 0; i--) {
        const p = this.damageParticles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.age += dt;
        if (p.age >= p.duration) {
          this.damageParticles.splice(i, 1);
        }
      }

      for (let i = this.dashParticles.length - 1; i >= 0; i--) {
        const p = this.dashParticles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.age += dt;
        if (p.age >= p.duration) {
          this.dashParticles.splice(i, 1);
        }
      }

      for (let i = this.victoryParticles.length - 1; i >= 0; i--) {
        const p = this.victoryParticles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 120 * dt;
        p.age += dt;
        if (p.age >= p.duration) {
          this.victoryParticles.splice(i, 1);
        }
      }

      if (this.victoryTimer > 0) {
        this.victoryTimer = Math.max(0, this.victoryTimer - dt);
      }

      if (this.boss && this.boss.hp > 0) {
        this.boss.patternTimer += dt;
        if (this.boss.hitCooldown > 0) {
          this.boss.hitCooldown = Math.max(0, this.boss.hitCooldown - dt);
        }
        const phase = Math.floor(this.boss.patternTimer / 4) % 2;
        if (phase === 0) {
          // Pattern 0: Figure-eight sweep
          this.boss.x = GAME_WIDTH / 2 + Math.sin(this.boss.patternTimer * 1.4) * 300;
          this.boss.y = 195 + Math.sin(this.boss.patternTimer * 2.8) * 55;
        } else {
          // Pattern 1: Swooping dive patrol
          this.boss.x = GAME_WIDTH / 2 + Math.cos(this.boss.patternTimer * 1.8) * 260;
          this.boss.y = 280 + Math.sin(this.boss.patternTimer * 2.2) * 130;
        }
      }
    }

    spawnVictoryExplosion() {
      this.victoryTimer = 1.8;
      const colors = ["#ffe08a", "#00f5d4", "#c77dff", "#60a5fa", "#fb923c", "#f472b6"];
      for (let i = 0; i < 36; i++) {
        const ang = (i / 36) * Math.PI * 2 + Math.random() * 0.2;
        const spd = 110 + Math.random() * 190;
        this.victoryParticles.push({
          x: GAME_WIDTH / 2,
          y: GAME_HEIGHT / 2 - 20,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 60,
          r: 3 + Math.random() * 3.5,
          color: colors[i % colors.length],
          age: 0,
          duration: 1.1 + Math.random() * 0.4,
        });
      }
    }

    spawnDashParticle(x, y) {
      this.dashParticles.push({
        x: x + (Math.random() * 14 - 7),
        y: y + (Math.random() * 14 - 7),
        vx: (Math.random() - 0.5) * 40,
        vy: (Math.random() - 0.5) * 40,
        r: 3 + Math.random() * 3,
        age: 0,
        duration: 0.35,
      });
    }

    spawnDamageParticles(x, y) {
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
        const spd = 80 + Math.random() * 110;
        this.damageParticles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 2.5 + Math.random() * 2.5,
          age: 0,
          duration: 0.55,
        });
      }
    }

    spawnDeliveryEffect(chuteId, amount) {
      const chute = this.chutes.find((c) => c.id === chuteId);
      if (!chute) return;
      this.deliveryEffects.push({
        x: chute.x,
        y: chute.y,
        color: chute.color,
        text: `+${amount * 100} DELIVERED!`,
        age: 0,
        duration: 0.8,
      });
    }

    collectCrystalsByTouch(x, y, touchRadius = 26) {
      let collectedCount = 0;
      for (const crystal of this.crystals) {
        if (crystal.collected) continue;
        const bobY = crystal.y + Math.sin(this.time * 3.5 + crystal.phase) * 6;
        if (Math.hypot(crystal.x - x, bobY - y) <= touchRadius) {
          crystal.collected = true;
          collectedCount += 1;
          for (let i = 0; i < 12; i++) {
            const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
            const spd = 65 + Math.random() * 90;
            this.crystalParticles.push({
              x: crystal.x,
              y: bobY,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              r: 2.5 + Math.random() * 2.5,
              age: 0,
              duration: 0.65,
            });
          }
        }
      }
      return collectedCount;
    }

    collectByTouch(x, y, touchRadius = 26) {
      let collectedCount = 0;
      for (const node of this.grainNodes) {
        if (node.collected) continue;
        const bobY = node.y + Math.sin(this.time * 3 + node.phase) * 5;
        if (Math.hypot(node.x - x, bobY - y) <= touchRadius) {
          node.collected = true;
          collectedCount += 1;
          this.collectEffects.push({ x: node.x, y: bobY, age: 0, duration: 0.55 });
        }
      }
      if (collectedCount > 0 && this.grainNodes.every((n) => n.collected)) {
        this.spawnGrainNodes(12);
      }
      return collectedCount;
    }

    checkEnemyCollision(x, y) {
      for (const enemy of this.enemies) {
        if (Math.hypot(enemy.x - x, enemy.y - y) <= enemy.r + 14) {
          return true;
        }
      }
      for (const h of this.hoppers) {
        if (Math.hypot(h.x - x, h.y - y) <= h.r + 14) {
          return true;
        }
      }
      if (this.boss && this.boss.hp > 0 && Math.hypot(this.boss.x - x, this.boss.y - y) <= this.boss.r + 14) {
        return true;
      }
      return false;
    }

    damageBossAt(x, y, radius = 48) {
      if (!this.boss || this.boss.hp <= 0 || this.boss.hitCooldown > 0) return false;
      if (Math.hypot(this.boss.x - x, this.boss.y - y) <= this.boss.r + radius) {
        this.boss.hp -= 1;
        this.boss.hitCooldown = 0.55;
        this.spawnDamageParticles(this.boss.x, this.boss.y);
        if (this.boss.hp <= 0) {
          this.spawnVictoryExplosion();
        }
        return true;
      }
      return false;
    }

    isLaserAlignedWithBoss() {
      if (!this.boss || this.boss.hp <= 0) return false;
      const dx = Math.cos(this.prism.angle);
      const dy = Math.sin(this.prism.angle);
      const vx = this.boss.x - this.prism.x;
      const vy = this.boss.y - this.prism.y;
      const proj = vx * dx + vy * dy;
      if (proj <= 0) return false;
      const perpDist = Math.abs(vx * dy - vy * dx);
      return perpDist <= this.boss.r * 1.1;
    }

    getAlignedChute() {
      const dx = Math.cos(this.prism.angle);
      const dy = Math.sin(this.prism.angle);
      for (const chute of this.chutes) {
        const vx = chute.x - this.prism.x;
        const vy = chute.y - this.prism.y;
        const proj = vx * dx + vy * dy;
        if (proj <= 0) continue;
        const perpDist = Math.abs(vx * dy - vy * dx);
        if (perpDist <= chute.radius * 0.85) {
          return chute.id;
        }
      }
      return null;
    }

    interactAt(x, y, radius) {
      const scanRadius = radius * 0.65;

      // Check delivery chutes first
      for (const chute of this.chutes) {
        if (Math.hypot(chute.x - x, chute.y - y) <= scanRadius) {
          return { type: "chute", chuteId: chute.id };
        }
      }

      // Check collectible grain nodes
      let collectedCount = 0;
      for (const node of this.grainNodes) {
        if (!node.collected && Math.hypot(node.x - x, node.y - y) <= scanRadius) {
          node.collected = true;
          collectedCount += 1;
        }
      }

      if (collectedCount > 0) {
        if (this.grainNodes.every((n) => n.collected)) {
          this.spawnGrainNodes(12);
        }
        return { type: "grain", count: collectedCount };
      }

      return { type: "none" };
    }

    render(ctx) {
      const cfg = this.config;
      const t = this.time;

      // Black and white gradient backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
      bg.addColorStop(0, "#000000");
      bg.addColorStop(0.65, "#262626");
      bg.addColorStop(1, "#ffffff");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

      // Subtle architectural grid pattern
      ctx.save();
      ctx.strokeStyle =
        cfg.theme === "neon"
          ? "rgba(0, 245, 212, 0.16)"
          : cfg.theme === "mechanical"
            ? "rgba(122, 162, 247, 0.12)"
            : "rgba(255, 224, 138, 0.07)";
      ctx.lineWidth = 1;
      const gridOffset = cfg.theme === "neon" ? (t * 24) % 48 : 0;
      for (let gx = 0; gx < GAME_WIDTH; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, GAME_HEIGHT);
        ctx.stroke();
      }
      for (let gy = gridOffset; gy < GAME_HEIGHT; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(GAME_WIDTH, gy);
        ctx.stroke();
      }
      ctx.restore();

      // World-specific animated background decorations
      ctx.save();
      if (cfg.theme === "harvest") {
        for (let i = 0; i < 3; i++) {
          const beamX = 180 + i * 280 + Math.sin(t * 0.6 + i) * 18;
          const beamGrad = ctx.createLinearGradient(beamX, 0, beamX + 80, GAME_HEIGHT);
          beamGrad.addColorStop(0, "rgba(255, 224, 138, 0.16)");
          beamGrad.addColorStop(1, "rgba(255, 224, 138, 0)");
          ctx.fillStyle = beamGrad;
          ctx.beginPath();
          ctx.moveTo(beamX, 0);
          ctx.lineTo(beamX + 90, 0);
          ctx.lineTo(beamX + 170, GAME_HEIGHT);
          ctx.lineTo(beamX + 40, GAME_HEIGHT);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = "rgba(227, 179, 65, 0.35)";
        ctx.lineWidth = 2;
        for (let wx = 30; wx < GAME_WIDTH; wx += 28) {
          const sway = Math.sin(t * 2 + wx * 0.05) * 6;
          ctx.beginPath();
          ctx.moveTo(wx, 490);
          ctx.quadraticCurveTo(wx + sway, 465, wx + sway * 1.4, 445);
          ctx.stroke();
        }
      } else if (cfg.theme === "mechanical") {
        const gears = [
          { x: 220, y: 230, r: 58, speed: 0.7 },
          { x: 480, y: 200, r: 72, speed: -0.5 },
          { x: 740, y: 250, r: 52, speed: 0.9 },
        ];
        ctx.strokeStyle = "rgba(122, 162, 247, 0.28)";
        ctx.lineWidth = 3;
        for (const g of gears) {
          ctx.save();
          ctx.translate(g.x, g.y);
          ctx.rotate(t * g.speed);
          ctx.beginPath();
          ctx.arc(0, 0, g.r, 0, Math.PI * 2);
          ctx.stroke();
          for (let a = 0; a < 8; a++) {
            const ang = (a / 8) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ang) * (g.r - 10), Math.sin(ang) * (g.r - 10));
            ctx.lineTo(Math.cos(ang) * (g.r + 10), Math.sin(ang) * (g.r + 10));
            ctx.stroke();
          }
          ctx.restore();
        }
      } else if (cfg.theme === "neon") {
        for (let i = 0; i < 6; i++) {
          const px = 110 + i * 150;
          const py = 180 + Math.sin(t * 1.5 + i) * 28;
          ctx.strokeStyle = i % 2 === 0 ? "rgba(0, 245, 212, 0.4)" : "rgba(255, 42, 133, 0.4)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(px, py - 22);
          ctx.lineTo(px + 18, py);
          ctx.lineTo(px, py + 22);
          ctx.lineTo(px - 18, py);
          ctx.closePath();
          ctx.stroke();
        }
      } else if (cfg.theme === "fortress") {
        ctx.fillStyle = "rgba(255, 224, 138, 0.14)";
        for (let bx = 40; bx < GAME_WIDTH; bx += 110) {
          ctx.fillRect(bx, 54, 46, 36);
        }
        for (let tx = 140; tx < GAME_WIDTH; tx += 220) {
          const pulse = 0.22 + Math.sin(t * 4 + tx) * 0.08;
          const torch = ctx.createRadialGradient(tx, 160, 4, tx, 160, 58);
          torch.addColorStop(0, `rgba(255, 224, 138, ${pulse})`);
          torch.addColorStop(1, "rgba(255, 160, 40, 0)");
          ctx.fillStyle = torch;
          ctx.beginPath();
          ctx.arc(tx, 160, 58, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Architectural beams & silos
      ctx.fillStyle = cfg.beamColor;
      for (let x = 80; x < GAME_WIDTH; x += 200) {
        ctx.fillRect(x, 0, 22, GAME_HEIGHT);
      }
      ctx.fillRect(0, 90, GAME_WIDTH, 16);

      ctx.fillStyle = cfg.siloColor;
      ctx.fillRect(140, 170, 140, 320);
      ctx.fillRect(410, 130, 140, 360);
      ctx.fillRect(680, 190, 140, 300);

      ctx.fillStyle = "#101318";
      ctx.fillRect(0, 490, GAME_WIDTH, 80);

      // Delivery Chutes A & B
      for (const chute of this.chutes) {
        const isAligned = this.alignedChuteId === chute.id;
        ctx.save();
        ctx.strokeStyle = isAligned ? "#00f5d4" : chute.color;
        ctx.lineWidth = isAligned ? 4 : 2.5;
        if (isAligned) {
          ctx.shadowColor = "#00f5d4";
          ctx.shadowBlur = 16;
        }
        ctx.fillStyle = "rgba(15, 20, 28, 0.85)";
        ctx.beginPath();
        ctx.arc(chute.x, chute.y, chute.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isAligned ? "#00f5d4" : chute.color;
        ctx.font = "700 12px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(isAligned ? `${chute.label} [LOCKED]` : chute.label, chute.x, chute.y + 4);
        ctx.restore();
      }

      // Collectible Grain Nodes with floating & glowing animation
      for (const node of this.grainNodes) {
        if (node.collected) continue;
        const bobY = node.y + Math.sin(this.time * 3 + node.phase) * 5;
        const glowPulse = 12 + Math.sin(this.time * 5 + node.phase) * 5;
        ctx.save();
        ctx.shadowColor = "#ffe08a";
        ctx.shadowBlur = glowPulse;
        ctx.fillStyle = "#ffe08a";
        ctx.strokeStyle = "#e3b341";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(node.x, bobY, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Collection ring & +25 floating effects
      for (const fx of this.collectEffects) {
        const p = fx.age / fx.duration;
        const alpha = 1 - p;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 224, 138, ${alpha})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, 10 + p * 28, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 224, 138, ${alpha})`;
        ctx.font = "700 13px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("+25", fx.x, fx.y - 12 - p * 20);
        ctx.restore();
      }

      // Glowing Purple Energy Crystals
      for (const crystal of this.crystals) {
        if (crystal.collected) continue;
        const bobY = crystal.y + Math.sin(this.time * 3.5 + crystal.phase) * 6;
        const glow = 14 + Math.sin(this.time * 6 + crystal.phase) * 6;
        ctx.save();
        ctx.shadowColor = "#c77dff";
        ctx.shadowBlur = glow;
        ctx.fillStyle = "#c77dff";
        ctx.strokeStyle = "#e0aaff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(crystal.x, bobY - 13);
        ctx.lineTo(crystal.x + 10, bobY);
        ctx.lineTo(crystal.x, bobY + 13);
        ctx.lineTo(crystal.x - 10, bobY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Crystal burst particles
      for (const p of this.crystalParticles) {
        const alpha = 1 - p.age / p.duration;
        ctx.save();
        ctx.fillStyle = `rgba(199, 125, 255, ${alpha})`;
        ctx.shadowColor = "#c77dff";
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const mote of this.dustMotes) {
        ctx.fillStyle = `rgba(235, 220, 185, ${mote.alpha})`;
        ctx.beginPath();
        ctx.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Central Rotating Energy Prism & Laser Beam
      ctx.save();
      const px = this.prism.x;
      const py = this.prism.y;
      const ang = this.prism.angle;
      const beamLen = 560;
      const bx = px + Math.cos(ang) * beamLen;
      const by = py + Math.sin(ang) * beamLen;

      // Laser beam glow & animated energy pulse
      const aligned = Boolean(this.alignedChuteId);
      ctx.strokeStyle = aligned ? "rgba(0, 245, 212, 0.42)" : "rgba(0, 245, 212, 0.25)";
      ctx.lineWidth = aligned ? 13 : 10;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(bx, by);
      ctx.stroke();

      ctx.strokeStyle = aligned ? "#ffffff" : "#00f5d4";
      ctx.lineWidth = aligned ? 3.5 : 2.5;
      ctx.shadowColor = "#00f5d4";
      ctx.shadowBlur = aligned ? 20 : 14;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // Animated energy pulses along the laser beam
      ctx.setLineDash([12, 22]);
      ctx.lineDashOffset = -(this.time * 180);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rotating prism body
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.shadowColor = "#c77dff";
      ctx.shadowBlur = 16 + Math.sin(this.time * 5) * 4;
      ctx.fillStyle = "rgba(199, 125, 255, 0.35)";
      ctx.strokeStyle = "#e0aaff";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(0, 15);
      ctx.lineTo(-18, 0);
      ctx.lineTo(0, -15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Delivery burst effects
      for (const fx of this.deliveryEffects) {
        const p = fx.age / fx.duration;
        const alpha = 1 - p;
        ctx.save();
        ctx.strokeStyle = fx.color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, 42 + p * 45, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.font = "800 14px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(fx.text, fx.x, fx.y - 48 - p * 22);
        ctx.restore();
      }

      // Dash trail particles
      for (const p of this.dashParticles) {
        const alpha = 1 - p.age / p.duration;
        ctx.save();
        ctx.fillStyle = `rgba(0, 245, 212, ${alpha})`;
        ctx.shadowColor = "#00f5d4";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * alpha, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Damage burst particles
      for (const p of this.damageParticles) {
        const alpha = 1 - p.age / p.duration;
        ctx.save();
        ctx.fillStyle = `rgba(239, 68, 68, ${alpha})`;
        ctx.shadowColor = "#ef4444";
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Victory colourful particle explosion & banner
      for (const p of this.victoryParticles) {
        const alpha = 1 - p.age / p.duration;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (this.victoryTimer > 0) {
        const alpha = Math.min(1, this.victoryTimer);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffe08a";
        ctx.shadowColor = "#e3b341";
        ctx.shadowBlur = 18;
        ctx.font = "900 32px system-ui, sans-serif";
        ctx.fillText("LEVEL COMPLETE!", GAME_WIDTH / 2, GAME_HEIGHT / 2 - 50);
        ctx.restore();
      }

      // Red Mechanical Guards
      for (const enemy of this.enemies) {
        ctx.save();
        ctx.translate(enemy.x, enemy.y);
        const pulse = 10 + Math.sin(this.time * 7 + enemy.phase) * 4;
        ctx.shadowColor = "#ef4444";
        ctx.shadowBlur = pulse;

        // Rotating outer mechanical ring
        ctx.save();
        ctx.rotate(this.time * 3 + enemy.phase);
        ctx.strokeStyle = "#f87171";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, enemy.r + 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Red chassis & glowing core
        ctx.fillStyle = "#b91c1c";
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, enemy.r - 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#fecaca";
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Mechanical Hopper Enemies (Rotating Gears)
      for (const h of this.hoppers) {
        ctx.save();
        ctx.translate(h.x, h.y);
        if (h.bounceFlash > 0) {
          ctx.strokeStyle = `rgba(251, 191, 36, ${h.bounceFlash * 3})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, h.r + 10 * (1 - h.bounceFlash * 4), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.rotate(h.rot);
        ctx.shadowColor = "#f59e0b";
        ctx.shadowBlur = 10;
        ctx.fillStyle = "#475569";
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, h.r - 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 8 gear teeth
        for (let t = 0; t < 8; t++) {
          const ang = (t / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * (h.r - 4), Math.sin(ang) * (h.r - 4));
          ctx.lineTo(Math.cos(ang) * (h.r + 4), Math.sin(ang) * (h.r + 4));
          ctx.stroke();
        }

        ctx.fillStyle = "#fbbf24";
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // GRANARY GUARDIAN (Final Boss in Golden Fortress)
      if (this.boss && this.boss.hp > 0) {
        const b = this.boss;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.shadowColor = b.hitCooldown > 0 ? "#ffffff" : "#ef4444";
        ctx.shadowBlur = 20;

        // Rotating outer armor ring
        ctx.save();
        ctx.rotate(this.time * 2.2);
        ctx.strokeStyle = "#ffe08a";
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, b.r + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Boss chassis
        ctx.fillStyle = b.hitCooldown > 0 ? "#fca5a5" : "#7f1d1d";
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Glowing core
        ctx.fillStyle = "#ffe08a";
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();

        // Visible Boss Health Bar
        const barW = 76;
        const barH = 8;
        ctx.fillStyle = "rgba(0, 0, 0, 0.75)";
        ctx.fillRect(-barW / 2, -b.r - 22, barW, barH);
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(-barW / 2 + 1, -b.r - 21, ((barW - 2) * b.hp) / b.maxHp, barH - 2);
        ctx.restore();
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
      this.lastTime = 0;
      this.fps = 60;

      this.hudElements = {
        grain: document.getElementById("hud-grain"),
        score: document.getElementById("hud-score"),
        combo: document.getElementById("hud-combo"),
        level: document.getElementById("hud-level"),
        lives: document.getElementById("hud-lives"),
        chuteAText: document.getElementById("hud-chute-a-text"),
        chuteABar: document.getElementById("hud-chute-a-bar"),
        chuteBText: document.getElementById("hud-chute-b-text"),
        chuteBBar: document.getElementById("hud-chute-b-bar"),
        deliveryText: document.getElementById("hud-delivery-text"),
        deliveryBar: document.getElementById("hud-delivery-bar"),
      };

      this.startScreen = document.getElementById("startScreen");
      this.startBtn = document.getElementById("startAdventureBtn");
      if (this.startBtn) {
        this.startBtn.addEventListener("click", () => this.startAdventure());
      }

      this.completeScreen = document.getElementById("levelCompleteScreen");
      this.completeStars = document.getElementById("completeStars");
      this.completeBonus = document.getElementById("completeBonus");
      this.completeNextWorld = document.getElementById("completeNextWorld");
      this.unlockBtn = document.getElementById("unlockNextWorldBtn");
      if (this.unlockBtn) {
        this.unlockBtn.addEventListener("click", () => this.unlockNextWorld());
      }

      this.bossIntroScreen = document.getElementById("bossIntroScreen");
      this.beginBossBtn = document.getElementById("beginBossBattleBtn");
      if (this.beginBossBtn) {
        this.beginBossBtn.addEventListener("click", () => {
          if (this.bossIntroScreen) {
            this.bossIntroScreen.classList.add("is-hidden");
          }
          this.state = GameState.PLAYING;
        });
      }

      this.victoryScreen = document.getElementById("legendaryVictoryScreen");
      this.victoryScore = document.getElementById("victoryScore");
      this.playAgainBtn = document.getElementById("playAgainBtn");
      if (this.playAgainBtn) {
        this.playAgainBtn.addEventListener("click", () => {
          if (this.victoryScreen) {
            this.victoryScreen.classList.add("is-hidden");
          }
          this.startAdventure();
        });
      }

      this.pauseScreen = document.getElementById("pauseScreen");
      this.resumeBtn = document.getElementById("resumeGameBtn");
      this.restartFromPauseBtn = document.getElementById("restartFromPauseBtn");
      if (this.resumeBtn) {
        this.resumeBtn.addEventListener("click", () => this.resumeGame());
      }
      if (this.restartFromPauseBtn) {
        this.restartFromPauseBtn.addEventListener("click", () => this.restartGame());
      }

      this.gameOverScreen = document.getElementById("gameOverScreen");
      this.gameOverScore = document.getElementById("gameOverScore");
      this.restartGameBtn = document.getElementById("restartGameBtn");
      if (this.restartGameBtn) {
        this.restartGameBtn.addEventListener("click", () => this.restartGame());
      }

      this.resetStats();
    }

    pauseGame() {
      if (this.state !== GameState.PLAYING) return;
      this.state = GameState.PAUSED;
      if (this.pauseScreen) {
        this.pauseScreen.classList.remove("is-hidden");
      }
    }

    resumeGame() {
      if (this.state !== GameState.PAUSED) return;
      if (this.pauseScreen) {
        this.pauseScreen.classList.add("is-hidden");
      }
      this.state = GameState.PLAYING;
    }

    restartGame() {
      for (const el of [this.pauseScreen, this.gameOverScreen, this.completeScreen, this.bossIntroScreen, this.victoryScreen]) {
        if (el) el.classList.add("is-hidden");
      }
      this.startAdventure();
    }

    startAdventure() {
      this.resetStats();
      this.world.spawnGrainNodes(12);
      if (this.startScreen) {
        this.startScreen.classList.add("is-hidden");
      }
      this.state = GameState.PLAYING;
    }

    resetStats() {
      this.collectedGrain = 0;
      this.score = 0;
      this.combo = 1;
      this.maxCombo = 8;
      this.comboTimer = 0;
      this.comboDuration = 3.5;
      this.level = 1;
      this.lives = 3;
      this.invulnTimer = 0;
      this.chuteA = { delivered: 0, target: 6 };
      this.chuteB = { delivered: 0, target: 6 };
      this.world.setWorld(0);
      this.updateHUD();
    }

    showLevelComplete() {
      const stars = Math.max(1, Math.min(3, this.lives));
      const bonus = 250 + this.lives * 50;
      this.score += bonus;
      this.updateHUD();

      try {
        const prev = Number(localStorage.getItem("granary_periscope_unlocked_world") || "1");
        localStorage.setItem("granary_periscope_unlocked_world", String(Math.max(prev, this.level + 1)));
      } catch {
        // Ignore storage errors
      }

      const nextWorld = WORLDS[Math.min(this.level, WORLDS.length - 1)];
      if (this.completeStars) {
        this.completeStars.textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
      }
      if (this.completeBonus) {
        this.completeBonus.textContent = `Bonus Points: +${bonus}`;
      }
      if (this.completeNextWorld) {
        this.completeNextWorld.textContent = `Next World: ${nextWorld.name}`;
      }
      if (this.completeScreen) {
        this.completeScreen.classList.remove("is-hidden");
      }

      this.world.spawnVictoryExplosion();
      this.playVictorySound();
      this.state = GameState.LEVEL_COMPLETE;
    }

    unlockNextWorld() {
      if (this.completeScreen) {
        this.completeScreen.classList.add("is-hidden");
      }
      this.advanceLevel();
      if (this.level === 4 && this.bossIntroScreen) {
        this.bossIntroScreen.classList.remove("is-hidden");
        this.state = GameState.BOSS_INTRO;
      } else {
        this.state = GameState.PLAYING;
      }
    }

    advanceLevel() {
      this.level += 1;
      this.chuteA = { delivered: 0, target: 6 };
      this.chuteB = { delivered: 0, target: 6 };
      this.world.setWorld(this.level - 1);
      this.updateHUD();
    }

    updateHUD() {
      const {
        grain,
        score,
        combo,
        level,
        lives,
        chuteAText,
        chuteABar,
        chuteBText,
        chuteBBar,
        deliveryText,
        deliveryBar,
      } = this.hudElements;

      if (grain) grain.textContent = String(this.collectedGrain);
      if (score) score.textContent = String(this.score);
      if (combo) combo.textContent = `${this.combo}x`;
      if (level) level.textContent = String(this.level);
      if (lives) lives.textContent = String(this.lives);

      const chuteAPct = Math.min(100, Math.round((this.chuteA.delivered / this.chuteA.target) * 100));
      const chuteBPct = Math.min(100, Math.round((this.chuteB.delivered / this.chuteB.target) * 100));

      if (chuteAText) chuteAText.textContent = `${this.chuteA.delivered} / ${this.chuteA.target}`;
      if (chuteABar) chuteABar.style.width = `${chuteAPct}%`;

      if (chuteBText) chuteBText.textContent = `${this.chuteB.delivered} / ${this.chuteB.target}`;
      if (chuteBBar) chuteBBar.style.width = `${chuteBPct}%`;

      const totalDelivered = this.chuteA.delivered + this.chuteB.delivered;
      const totalTarget = this.chuteA.target + this.chuteB.target;
      const totalPct = totalTarget > 0 ? Math.min(100, Math.round((totalDelivered / totalTarget) * 100)) : 0;

      if (deliveryText) deliveryText.textContent = `${totalPct}%`;
      if (deliveryBar) deliveryBar.style.width = `${totalPct}%`;
    }

    playTone(freqStart, freqEnd, duration, type = "sine", vol = 0.08) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!this.audioCtx) {
          this.audioCtx = new AudioCtx();
        }
        const now = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freqStart, now);
        if (freqEnd !== freqStart) {
          osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
        }
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.01);
      } catch {
        // Ignore audio errors when blocked by browser policy
      }
    }

    playGrainSound() {
      this.playTone(520, 780, 0.12, "sine", 0.07);
    }

    playDeliverySound() {
      this.playTone(440, 880, 0.22, "triangle", 0.09);
    }

    playDamageSound() {
      this.playTone(180, 75, 0.25, "sawtooth", 0.09);
    }

    playVictorySound() {
      this.playTone(523.25, 1046.5, 0.38, "triangle", 0.1);
    }

    playDashSound() {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!this.audioCtx) {
          this.audioCtx = new AudioCtx();
        }
        const now = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(660, now + 0.16);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.19);
      } catch {
        // Ignore audio errors when blocked by browser policy
      }
    }

    playCrystalSound() {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!this.audioCtx) {
          this.audioCtx = new AudioCtx();
        }
        const now = this.audioCtx.currentTime;
        const notes = [587.33, 880, 1174.66];
        notes.forEach((freq, idx) => {
          const osc = this.audioCtx.createOscillator();
          const gain = this.audioCtx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + idx * 0.055);
          gain.gain.setValueAtTime(0.08, now + idx * 0.055);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.18);
          osc.connect(gain);
          gain.connect(this.audioCtx.destination);
          osc.start(now + idx * 0.055);
          osc.stop(now + idx * 0.055 + 0.19);
        });
      } catch {
        // Ignore audio errors when blocked by browser policy
      }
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
      if (this.state === GameState.TITLE || this.state === GameState.GAME_OVER) {
        this.world.update(dt);
        if (this.input.wasPressed("Enter") || this.input.wasPressed("Space") || this.input.pointer.clicked) {
          this.startAdventure();
        }
        return;
      }

      if (this.input.wasPressed("KeyP") || this.input.wasPressed("Escape")) {
        if (this.state === GameState.PLAYING) {
          this.pauseGame();
        } else if (this.state === GameState.PAUSED) {
          this.resumeGame();
        }
      }

      if (this.state !== GameState.PLAYING) {
        return;
      }

      this.world.update(dt, this.input);
      this.periscope.update(dt, this.input);

      if (this.comboTimer > 0) {
        this.comboTimer = Math.max(0, this.comboTimer - dt);
        if (this.comboTimer === 0 && this.combo > 1) {
          this.combo = 1;
          this.updateHUD();
        }
      }

      const touchedGrain = this.world.collectByTouch(this.periscope.x, this.periscope.y);
      if (touchedGrain > 0) {
        this.collectedGrain += touchedGrain;
        this.score += touchedGrain * 25 * this.combo;
        this.combo = Math.min(this.maxCombo, this.combo + 1);
        this.comboTimer = this.comboDuration;
        this.playGrainSound();
        this.updateHUD();
      }

      const touchedCrystals = this.world.collectCrystalsByTouch(this.periscope.x, this.periscope.y);
      if (touchedCrystals > 0) {
        this.score += touchedCrystals * 150;
        this.lives += touchedCrystals;
        this.playCrystalSound();
        this.updateHUD();
      }

      if (this.invulnTimer > 0) {
        this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      } else if (this.world.checkEnemyCollision(this.periscope.x, this.periscope.y)) {
        this.lives = Math.max(0, this.lives - 1);
        this.invulnTimer = 1.25;
        this.world.spawnDamageParticles(this.periscope.x, this.periscope.y);
        this.playDamageSound();
        this.updateHUD();
        if (this.lives <= 0) {
          if (this.gameOverScore) {
            this.gameOverScore.textContent = `Final Score: ${this.score}`;
          }
          if (this.gameOverScreen) {
            this.gameOverScreen.classList.remove("is-hidden");
          }
          this.state = GameState.GAME_OVER;
          return;
        }
      }

      if (this.input.wasPressed("Enter") && this.world.isLaserAlignedWithBoss()) {
        if (this.world.damageBossAt(this.world.boss.x, this.world.boss.y, 60)) {
          this.score += 200;
          if (this.world.boss && this.world.boss.hp <= 0) {
            this.score += 1000;
            this.playVictorySound();
            this.updateHUD();
            if (this.victoryScore) {
              this.victoryScore.textContent = `Final Score: ${this.score}`;
            }
            if (this.victoryScreen) {
              this.victoryScreen.classList.remove("is-hidden");
            }
            this.state = GameState.VICTORY;
            return;
          }
          this.playDamageSound();
          this.updateHUD();
        }
      }

      if (this.input.wasPressed("Enter") && this.collectedGrain > 0 && this.world.alignedChuteId) {
        const chute = this.world.chutes.find((c) => c.id === this.world.alignedChuteId);
        if (chute && Math.hypot(chute.x - this.periscope.x, chute.y - this.periscope.y) <= 135) {
          const targetChute = chute.id === "A" ? this.chuteA : this.chuteB;
          const needed = targetChute.target - targetChute.delivered;
          const deliveredNow = Math.min(this.collectedGrain, needed);

          if (deliveredNow > 0) {
            targetChute.delivered += deliveredNow;
            this.collectedGrain -= deliveredNow;
            this.score += deliveredNow * 100;
            this.world.spawnDeliveryEffect(chute.id, deliveredNow);
            this.playDeliverySound();
            this.updateHUD();

            if (this.chuteA.delivered >= this.chuteA.target && this.chuteB.delivered >= this.chuteB.target) {
              this.showLevelComplete();
            }
          }
        }
      }

      if (this.input.wasPressed("Space")) {
        if (this.periscope.triggerDash(this.world.prism.angle)) {
          this.invulnTimer = Math.max(this.invulnTimer, this.periscope.dashDuration + 0.1);
          this.playDashSound();
        }
      }

      if (this.periscope.dashTimer > 0) {
        this.world.spawnDashParticle(this.periscope.x, this.periscope.y);
        if (this.world.damageBossAt(this.periscope.x, this.periscope.y, 48)) {
          this.score += 200;
          if (this.world.boss && this.world.boss.hp <= 0) {
            this.score += 1000;
            this.playVictorySound();
          } else {
            this.playDamageSound();
          }
          this.updateHUD();
        }
      }

      if (this.input.wasPressed("Space") || this.input.pointer.clicked) {
        this.periscope.triggerScan();
        let result = this.world.interactAt(this.periscope.x, this.periscope.y, this.periscope.radius);

        if (result.type !== "chute" && this.world.alignedChuteId && this.collectedGrain > 0) {
          result = { type: "chute", chuteId: this.world.alignedChuteId };
        }

        if (result.type === "grain") {
          this.collectedGrain += result.count;
          this.score += result.count * 25;
          this.updateHUD();
        } else if (result.type === "chute" && this.collectedGrain > 0) {
          const targetChute = result.chuteId === "A" ? this.chuteA : this.chuteB;
          const needed = targetChute.target - targetChute.delivered;
          const deliveredNow = Math.min(this.collectedGrain, needed);

          if (deliveredNow > 0) {
            targetChute.delivered += deliveredNow;
            this.collectedGrain -= deliveredNow;
            this.score += deliveredNow * 100;
            this.updateHUD();

            if (this.chuteA.delivered >= this.chuteA.target && this.chuteB.delivered >= this.chuteB.target) {
              this.showLevelComplete();
            }
          }
        }
      }
    }

    render() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

      this.world.render(ctx);
      this.periscope.render(ctx, this.invulnTimer);

      // World banner
      ctx.save();
      ctx.fillStyle = this.world.config.accent;
      ctx.font = "700 13px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`WORLD ${this.level}: ${this.world.config.name}`, 18, 28);
      ctx.restore();

      if (this.state === GameState.PAUSED) {
        this._renderOverlay(ctx, "PAUSED", "Press P or ESC to Resume");
      } else if (this.state === GameState.GAME_OVER) {
        this._renderOverlay(ctx, "GAME OVER", "Press SPACE, ENTER, or Click to Restart");
      }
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
